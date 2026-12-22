// sw.js - Solo Marco installs, opens instantly offline, and takes nudge answers right on the lock screen.
const CACHE = 'solo-20261222103207';
const SHELL = ['./', 'index.html', 'base.css', 'solo.css', 'manifest.webmanifest', 'src/app.js', 'src/face.js', 'src/voice.js', 'src/chat.js', 'src/brain.js', 'src/backup.js', 'src/works.js', 'src/habit.js',
  'src/nudge.js', 'src/config.js', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/badge-96.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  const keep = [CACHE, 'solo-inbox', 'solo-cfg'];
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => !keep.includes(k)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;     // the cloud and fonts go to the network
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit || new Response('Offline', { status: 503, statusText: 'Offline' }));
    return hit || fresh;
  }));
});

// A nudge from the cloud: { title, body, tag, day, kind, actions:[{action,title}], replies:{action: line} }
self.addEventListener('push', e => {
  let m = {};
  try { m = e.data.json(); } catch { m = { title: 'Marco', body: e.data?.text() }; }
  // Also check for a newer sw.js, so a fix to how nudges look reaches the phone without opening the app first.
  e.waitUntil(Promise.all([show(m), self.registration.update().catch(() => {})]));
});
// Android puts the title on one line with the site name (ori-blip.github.io), so a habit's name was cut to "Put on Teâ€¦".
// The title is just Marco; the message (habit name first) goes in the body, which has the whole width (Ori, 2026-12-21).
const join = (t, b) => !t ? b : !b ? t : t + (/[.?!â€¦]$/.test(t) ? ' ' : '. ') + b;
// The closed notification shows one line of the body, so it must fit (Ori, 2026-12-22: "Sleep report? Tonigâ€¦", then
// "Slept ok? Tonightâ€™s the comâ€¦"). The phone showed 27 letters next to the face on the right, so FIT is 25: the whole
// message is cut into sentences and only the first ones that fit are kept (the question always comes first).
const FIT = 25;
const fit = (t, b) => {
  const all = join(t, b), s = all.split(/(?<=[.?!â€¦])\s+/);
  let out = s.shift() || '';
  for (const x of s) { if ((out + ' ' + x).length > FIT) break; out += ' ' + x; }
  return out;
};
const show = m => self.registration.showNotification('Marco', {
  body: fit((m.title || '').replace(/^Marco$/, ''), m.body || ''), tag: m.tag || 'marco', renotify: true, icon: 'icons/icon-192.png', badge: 'icons/badge-96.png',
  actions: m.actions || [], data: m,
});

// A button on the nudge: keep the answer for the app, tell the cloud (so it stays quiet), and reply in Marco's voice.
// action = "<kind>:<value>", e.g. "sleep:3", "day:1", "gut:1", "done:move", "later:move", "on:<habit id>"
// "on" = a cue push's On it (spec 2C): seen only. It logs nothing (the app only counts the day as not silent), no reply.
self.addEventListener('notificationclick', e => {
  const n = e.notification, m = n.data || {};
  n.close();
  if (!e.action) {
    e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      const open = list.find(c => c.url.startsWith(self.registration.scope));
      return open ? open.focus() : self.clients.openWindow(self.registration.scope + (m.open || ''));
    }));
    return;
  }
  const [k, raw] = e.action.split(':'), v = /^\d+$/.test(raw) ? +raw : raw;
  e.waitUntil((async () => {
    const ans = { day: m.day, k, v, at: Date.now() };
    await (await caches.open('solo-inbox')).put(`a/${ans.at}`, new Response(JSON.stringify(ans)));
    try {
      const cfg = await (await (await caches.open('solo-cfg')).match('cfg'))?.json();
      if (cfg?.fn) await fetch(cfg.fn, { method: 'POST', headers: { apikey: cfg.key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ secret: cfg.secret, answer: ans }) });
    } catch {}
    if (k === 'on') return;
    // A rough day: one more tap, only today.
    if (k === 'day' && v < 3) {
      return show({ title: 'Gut part of it?', body: 'Just curious. 1 tap.', tag: 'marco', day: m.day,
        actions: [{ action: 'gut:1', title: 'Yes' }, { action: 'gut:0', title: 'No' }], replies: { 'gut:1': 'Noted. Thanks for telling me.', 'gut:0': 'Noted. Thanks for telling me.' } });
    }
    const reply = m.replies?.[e.action];
    if (reply) return show({ title: reply, body: m.after || '', tag: 'marco', day: m.day });
  })());
});

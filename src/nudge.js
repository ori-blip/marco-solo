// Nudges: web push through Solo Marco's own cloud function (supabase/functions/nudges).
// The phone keeps a random secret; the cloud only knows that secret, the push address and today's snapshot.
import { CLOUD, FN } from './config.js';

export const cloudReady = () => !!FN;
export const pushOk = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const call = (body) => fetch(FN, {
  method: body ? 'POST' : 'GET',
  headers: { apikey: CLOUD.key, 'Content-Type': 'application/json' },
  body: body ? JSON.stringify(body) : undefined,
}).then(r => { if (!r.ok) throw new Error('cloud ' + r.status); return r.json(); });

const b64 = s => {
  const p = '='.repeat((4 - (s.length % 4)) % 4), raw = atob((s + p).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
};

// The service worker needs the secret to record answers given on the lock screen.
export async function shareConfig(secret) {
  try {
    const c = await caches.open('solo-cfg');
    await c.put('cfg', new Response(JSON.stringify({ fn: FN, key: CLOUD.key, secret })));
  } catch {}
}

export async function turnOn(secret, state) {
  if (!cloudReady() || !pushOk()) throw new Error('not here');
  if (await Notification.requestPermission() !== 'granted') throw new Error('blocked');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64((await call()).key) });
  await shareConfig(secret);
  await call({ secret, sub: sub.toJSON(), state });
}

export async function turnOff(secret) {
  try { await call({ secret, off: true }); } catch {}
  try { const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); await sub?.unsubscribe(); } catch {}
}

// Today's snapshot, so the cloud knows what to nudge (and stays quiet about what's done).
// done(ok) feeds the data health alert (spec 5d rule 3b): ok = the cloud has this phone (ok: 1). Offline isn't a failure.
let t;
export function sync(secret, state, done) {
  if (!cloudReady()) return;
  clearTimeout(t);
  t = setTimeout(() => call({ secret, state }).then(j => done?.(j?.ok === 1), () => { if (navigator.onLine !== false) done?.(false); }), 1500);
}

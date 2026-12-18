// Solo Marco: Marco lives in the app, no device. One screen (design/solo/today-v3-LOCKED.png), rhythm in RHYTHM.md.
// Everything is saved on this phone first (works offline). The cloud sends nudges (src/nudge.js) and answers chat (src/chat.js); it stores no health data.
import { marco, ORB_DARK, ICONS, ICON_WORDS } from './face.js';
import { line, say, kind } from './voice.js';
import * as N from './nudge.js';
import { openChat } from './chat.js';
import { digest, aliases, todayKey, dayNow, insights, tidy } from './brain.js';
import { openWorks } from './works.js';
import { cardHtml, formHtml, formIcon, flexLine, buddyHtml, BUDDY_N, onDay, scheduleText, iconPath } from './habit.js';
import { CLOUD } from './config.js';
import * as B from './backup.js';

const KEY = 'solo-marco-1';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID?.() ?? String(Math.random()).slice(2) + Date.now());

// ---------- state ----------
const fresh = () => ({
  spicy: true,
  habits: [
    { id: 'move', name: 'Move', sub: 'Cardio or lifting', icon: 'gym' },
    { id: 'feel', name: 'Feel', sub: 'How was today?', icon: 'heart', check: true },   // = the evening check-in
    { id: 'off', name: 'Screens off', sub: 'Phone away by 10 PM', icon: 'moon' },
  ],
  v: 1, todos: [], days: {}, seen: null, secret: uid(), notes: [], gone: [],
  nudge: { on: false, wake: 510, mid: 780, eve: 1230 },      // minutes: 8:30, 1:00 PM, 8:30 PM
});
let S;
try { S = JSON.parse(localStorage.getItem(KEY)) || fresh(); } catch { S = fresh(); }
tidy(S);
S.v ??= 1; S.notes ??= []; S.gone ??= []; S.bk ??= B.newCode(); S.known ??= [];
S.tapped ??= Object.values(S.days).some(D => Object.keys(D.done || {}).length > 0);   // has ticked a habit before                // older saves: add the newer fields
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} N.sync(S.secret, snapshot()); B.schedule(S, CLOUD.key); };

const pad = n => String(n).padStart(2, '0');
const dk = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const day = (k = todayKey()) => (S.days[k] ??= { done: {}, skip: [] });
// Clock minutes; midnight to 4 AM still belongs to the evening before (so 1 AM = 1500).
const mins = () => { const d = new Date(), m = d.getHours() * 60 + d.getMinutes(); return m < 240 ? m + 1440 : m; };
const isDone = (h, D = day()) => h.check ? D.day != null : !!D.done[h.id];
// How often, as in the Marco app: set days (h.days, bit 0 = Sunday) or N a week (h.goal); paused = off.
const dueToday = h => h.check || (!h.paused && (h.goal ? weekCount(h) < h.goal : onDay(h, dayNow().getDay())));
// Habits are things you do; the Feel check-in is Marco's question, not a habit (Ori's home pass, 2026-12-18): it's not counted.
const live = () => S.habits.filter(h => !h.check && (isDone(h) || dueToday(h)));      // today's habits: due, or done anyway
const doneN = () => S.habits.filter(h => !h.check && isDone(h)).length;
// Marco's 6 moods (same faces and colours as the Marco gadget). Solo habits have no deadlines,
// so the clock stands in for "late": waiting after noon, restless at 6 PM, grumpy at 9 PM if habits are still open.
// Heartbroken only when you come back after 2+ days away, until your first tap. Done = proud.
let missed = false;                                      // set at start when you were away 2+ days
function mood() {
  if (live().length && doneN() >= live().length) return 5;
  if (missed) return 4;
  const open = live().some(h => !h.check && !isDone(h)), m = mins();
  if (!open) return 0;
  return m >= 21 * 60 ? 3 : m >= 18 * 60 ? 2 : m >= 12 * 60 ? 1 : 0;
}
const soft = () => day().day === 1;                     // rough day: no roasting today
const spicy = () => S.spicy && !soft();

// This week (Mon-Sun): how many days each habit was done.
function weekCount(h) {
  const d = dayNow(), back = (d.getDay() + 6) % 7;
  let n = 0;
  for (let i = 0; i <= back; i++) { const x = new Date(d); x.setDate(d.getDate() - i); const D = S.days[dk(x)]; if (D && isDone(h, D)) n++; }
  return n;
}

// What Marco asks on home (his big line + the bottom buttons). Only his check-ins (Ori, 2026-12-17: clean open,
// nothing picked, no Done/Later; you tick a habit by tapping its tile). The gut question only comes right after a
// Rough or Meh answer, and is gone an hour later, so it never shows up out of context.
function queue() {
  const D = day(), m = mins(), out = [];
  if (D.day != null && D.day < 3 && D.gut == null && D.dayAt && Date.now() - D.dayAt < 3600e3 && !D.skip.includes('gut')) out.push({ type: 'gut' });
  if (m >= 18 * 60 && D.day == null && !D.skip.includes('day')) out.push({ type: 'day' });
  if (m >= 4 * 60 && m < 12 * 60 && D.sleep == null && !D.skip.includes('sleep')) out.push({ type: 'sleep' });
  return out;
}

// What the cloud needs to send the right nudge (and nothing when it's done).
function snapshot() {
  const D = day();
  return {
    day: todayKey(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone, spicy: spicy(), times: S.nudge,
    habits: S.habits.filter(h => !h.check).map(h => ({ id: h.id, name: h.name, kind: kind(h), done: !!D.done[h.id] })),
    sleep: D.sleep != null, feel: D.day != null,
  };
}

// ---------- pieces ----------
const svg = (d, c = 'rgba(246,238,243,.9)', s = 16) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const HEART = '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z"/>';
const iconOf = h => {
  const k = h.icon || ICON_WORDS.find(([re]) => re.test(h.name))?.[1];
  if (k === 'heart') return svg(HEART);
  if (h.icon && ICONS[h.icon]) return svg(ICONS[h.icon]);
  const d = iconPath(h.name); if (d) return svg(d);
  return `<span class="ini">${esc([...h.name.trim()][0]?.toUpperCase() ?? '?')}</span>`;
};
const chk = (s = 14, c = '#10251C') => `<svg width="${s}" height="${s}" viewBox="0 0 14 14"><path d="M3 7.4l2.6 2.6L11 4.4" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const GEAR = `<svg viewBox="0 0 24 24" fill="none" stroke="rgba(246,238,243,.55)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>`;
const DUO = `<svg viewBox="0 0 24 24" fill="none" stroke="rgba(246,238,243,.55)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.8"/><path d="M17.5 14.2A5 5 0 0 1 21.5 19"/></svg>`;
const SPARK = `<svg viewBox="0 0 24 24" fill="none" stroke="rgba(246,238,243,.55)" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"><path d="M12 3.5l1.9 5.6 5.6 1.9-5.6 1.9L12 18.5l-1.9-5.6L4.5 11l5.6-1.9z"/><path d="M19 17v4M17 19h4"/></svg>`;
const ASKBAR = `<div class="askbar" data-act="chat" role="button">Ask Marco anything…<span><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#1A1420" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z"/></svg></span></div>`;
const PLUS = `<svg viewBox="0 0 24 24" fill="none" stroke="rgba(246,238,243,.85)" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`;
const ASK = {
  sleep: { t: 'How’d you sleep?', s: 'Morning check-in', o: [['😴', 'Rough'], ['😐', 'Okay'], ['😎', 'Great']] },
  day: { t: 'How was today?', s: 'Evening check-in', o: [['😖', 'Rough'], ['😐', 'Meh'], ['😎', 'Good']] },
  gut: { t: 'Gut part of it?', s: 'Just curious', o: [['👍', 'Yes'], ['👎', 'No']] },
};

let boopM = null, boopT;                                 // tap Marco: his happy face for a moment
let fx = null;                                           // one-shot hop + burst on the next render
function face() {
  const f = fx; fx = null;
  return `<div class="mw${f ? ' hop' : boopM != null ? ' boop' : ''}" data-act="boop" role="button" aria-label="Marco"><div class="msh"></div>${f ? burst() : ''}<div class="mbox">${marco(mood(), live().length, doneN(), { fresh: f?.seg ?? -1, close: !!f?.close, joy: boopM != null })}</div></div>`;
}
function burst() {
  let s = '<div class="burst" aria-hidden="true">';
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * 2 * Math.PI + (k % 2) * .17, r = 104 + (k % 3) * 22, z = 7 + (k % 3) * 2.5;
    s += `<i style="--dx:${(Math.cos(a) * r).toFixed(0)}px;--dy:${(Math.sin(a) * r).toFixed(0)}px;--z:${z}px;background:${['#3FB58C', '#7FDDB8', '#C4F5E1'][k % 3]};animation-delay:${100 + (k % 3) * 50}ms"></i>`;
  }
  return s + '</div>';
}

// Home (LOCKED 2026-12-18, design/solo/home-c-middle.png, right): today's check-in as a soft pill on Marco's line
// (the day's answer once given, else last night's sleep; tap to change), and one "What's working" card, only when proven.
function checkPill() {
  const D = day(), k = D.day != null ? 'day' : D.sleep != null ? 'sleep' : null;
  if (!k) return `<span class="pill" data-act="feel" role="button">🙂 Check in</span>`;       // missed the question: still one tap away
  const [e, w] = ASK[k].o[D[k] - 1];
  return `<span class="pill" data-act="feel" role="button" aria-label="Change how you are">${e} ${k === 'day' ? `${w} day` : `Slept ${w.toLowerCase()}`}</span>`;
}
function worksCard() {
  if (S.habits.filter(h => !h.check).length === 0) return '';
  const w = getI().habits.find(x => x.proven && x.good && S.habits.some(h => h.id === x.id)); if (!w) return '';
  return `<div class="hw" data-act="ww" role="button"><div class="wo"><svg width="19" height="19" viewBox="0 0 24 24" fill="#10251C"><path d="M12 3.5l1.9 5.6 5.6 1.9-5.6 1.9L12 18.5l-1.9-5.6L4.5 11l5.6-1.9z"/></svg></div>
    <div class="wt"><b class="serif">${esc(w.name)}, ${w.to === 'sleep' ? 'better nights' : 'better days'}</b><span><em>${esc(w.big)}</em> ${esc(w.small)}</span></div>
    <svg class="wc" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgba(246,238,243,.45)" stroke-width="2.2" stroke-linecap="round"><path d="m9 6 6 6-6 6"/></svg></div>`;
}
// ---------- the one screen ----------
function home() {
  const q = queue(), now = q[0], n = doneN(), tot = live().length, D = day(), ann = announcing();
  let title, sub, l2 = '', acts = ASKBAR;
  if (now) {
    if (now.type === 'gut') { const [e, w] = ASK.day.o[D.day - 1]; title = `${w} day. Gut part of it?`; sub = `<span class="chip">${e} ${w}, saved</span> · 1 more tap`; }
    else { title = ASK[now.type].t; sub = `<b>${ASK[now.type].s}</b> · 1 tap`; }
    acts = picks(now.type);
  } else if (ann) {
    title = `${esc(ann.name)} is working`; l2 = ' ok" data-act="ww" role="button';
    sub = `${ann.to === 'sleep' ? 'You sleep better after it' : 'Your days go better'} · <span class="lav">See why ›</span>`;
  } else if (!tot) {
    title = 'Add a habit'; sub = '<b>Tap +</b> · Marco’s waiting';
  } else if (n === tot) {
    title = 'All done'; sub = `<b>${n} of ${tot}</b> · Marco sleeps happy`;
  } else {
    const h = live().find(x => !x.check && !isDone(x));
    title = h ? esc(say(h, spicy(), todayKey())) : 'Almost there';
    sub = S.tapped ? `<b>${tot - n} left today</b>` : '<b>Tap the circle when it’s done</b>';
  }
  const tiles = S.habits.filter(h => !h.check).map(h => {
    const ok = isDone(h, D);                                 // same look for every tile, the Feel check-in too (Ori, 2026-12-17)
    const rest = !ok && !dueToday(h), wc = weekCount(h);
    const line = h.paused ? 'Paused' : h.goal ? `<em>${wc}</em>/${h.goal} this week` : rest ? 'Rest day' : `<em>${wc}</em> this week`;
    return `<div class="tile${ok ? ' ok' : ''}${rest ? ' rest' : ''}" data-act="habit" data-id="${h.id}" role="button">
      <div class="ring" data-act="tick" data-id="${h.id}" role="button">${ok ? chk() : iconOf(h)}</div><b>${esc(h.name)}</b><span>${line}</span></div>`;
  }).join('');
  // Up to 3 to-dos between the habits and the buttons (Ori, 2026-12-17). 1-2 sit centred in the free space,
  // 3 start just under the habits. If the phone is too short for all of them, fitTodos() hides the last ones into "N more".
  const open = S.todos.filter(t => !t.done), shown = open.slice(0, 3);
  const todo = shown.map((x, i) => `<div class="todo" data-act="todo" data-id="${x.id}" role="button"><div class="bx"></div><b>${esc(x.name)}</b>${i === shown.length - 1 && open.length > shown.length ? `<span class="more" data-act="all" role="button">${open.length - shown.length} more</span>` : ''}</div>`).join('');
  // Layout (Ori, 2026-12-17): Marco and his line on top, the habits right under them (room for 6),
  // then the next to-do (a small gap below the habits), free space, and the buttons for what Marco asks at the bottom.
  return `<div class="V3 lay-d${S.habits.length > 3 ? ' six' : ''}"><div class="wash" style="--mood:${ORB_DARK[mood()]};--top:#120B11"></div>
    <div class="top"><h1 class="serif">Marco</h1><a class="ib frd${S.ann && !S.ann.seen ? ' dot' : ''}" data-act="ww" role="button" aria-label="What’s working">${SPARK}</a><a class="ib" data-act="friends" role="button" aria-label="Friends">${DUO}</a><a class="ib" data-act="menu" role="button" aria-label="Settings">${GEAR}</a></div>
    <i class="g0"></i>${face()}
    ${said ? `<h2 class="serif said">${esc(said)}</h2>` : `<h2 class="serif">${title}</h2>`}<div class="l2${l2}">${sub}${now || l2 || !S.tapped ? '' : checkPill()}</div>
    <div class="lbl"><h3>Habits</h3><a class="ib s" data-act="log" role="button" aria-label="Log anything">${PLUS}</a></div>
    <div class="hab">${tiles}</div><div class="tz n${shown.length}" data-open="${open.length}">${todo}${shown.length < 3 && !ann ? worksCard() : ''}</div>
    <div class="next"><div class="acts">${acts}</div></div></div>`;
}

// ---------- sheets ----------
// Back goes back one step (Ori, 2026-12-17, the Bowerbird rule): every sheet adds one Back step, so the phone's Back
// returns to the sheet before it (Backup -> Settings), then closes it. Only from home does Back leave the app.
// A sheet redrawing itself (same title) is not a new step.
const shBack = []; let shSkip = 0;
const titleOf = s => (s.match(/<h3>(.*?)<\/h3>/) || [])[1];
function sheet(html) {
  const o = document.getElementById('sheet'), sh = o.querySelector('.sh');
  if (o.hidden) { shBack.length = 0; history.pushState({ sheet: 1, pg: layers.length }, ''); }
  else if (titleOf(sh.innerHTML) !== titleOf(html)) { shBack.push(sh.innerHTML); history.pushState({ sheet: 1, pg: layers.length }, ''); }
  sh.innerHTML = html; o.hidden = false;
}
const closeSheet = () => {
  const o = document.getElementById('sheet'); if (o.hidden) return;
  o.hidden = true; const n = shBack.length + 1; shBack.length = 0;
  shSkip++; history.go(-n);   // take our steps back off (one popstate for the whole jump)
};
addEventListener('popstate', () => {
  if (shSkip) { shSkip--; return; }
  const o = document.getElementById('sheet'); if (o.hidden) return;
  if (shBack.length) o.querySelector('.sh').innerHTML = shBack.pop(); else o.hidden = true;
});
const picks = k => ASK[k].o.map(([e, w], i) =>
  `<div class="pick3" data-act="ans" data-k="${k}" data-v="${k === 'gut' ? (i === 0 ? 1 : 0) : i + 1}" role="button"><span>${e}</span>${w}</div>`).join('');
// Already answered: that button is lit; tap another to change it, tap it again to clear it (Ori, 2026-12-17).
const askSheet = k => { const v = day()[k];
  sheet(`<h3>${ASK[k].t}</h3><div class="acts">${picks(k).replace(v != null && k !== 'gut' ? `data-v="${v}" role="button"` : '\0', `data-v="${v}" role="button" aria-pressed="true"`)}</div><div class="lnk" data-act="close" role="button">Close</div>`); };
// The Feel tile: one card for how you feel, last night and today (Ori, 2026-12-17). Your answers are lit;
// tap another to change, tap a lit one to clear. Marco's morning and evening questions fill in the same answers.
function feelSheet() { const D = day();
  const row = (k, lab) => `<div class="flab soft">${lab}</div><div class="acts">${picks(k).replace(D[k] != null ? `data-v="${D[k]}" role="button"` : '\0', `data-v="${D[k]}" role="button" aria-pressed="true"`)}</div>`;
  sheet(`<h3>How are you?</h3><div class="feel2">${row('sleep', 'Sleep last night')}${row('day', 'Today')}</div><div class="lnk" data-act="close" role="button">Done</div>`); }
// Step 2 in the Feel card, right after a Rough or Meh answer (Ori, 2026-12-17).
const gutStep = () => { const [e, w] = ASK.day.o[day().day - 1];
  sheet(`<div class="gstep"><span>${e} ${w}, saved</span><i>Step 2 of 2</i></div><h3>Gut part of it?</h3><div class="acts">${picks('gut')}</div><div class="lnk" data-act="gutskip" role="button">Skip</div>`); };
// Full pages and the habit card, as in the Marco app (habit.js). One layer; Back steps through it.
// Bowerbird's rules (2026-12-17): each page or card is its own layer with its own history step; home stays in the
// DOM underneath and is never redrawn on Back (only if something changed); a layer animates in once, and out at once.
const layers = []; let pg = null, homeKey = '';
function page(html, cls = 'pg', push = true) {
  if (!push && pg) { pg.classList.add('still'); pg.innerHTML = html; fitPage(); return; }   // redraw in place: no second slide-in (Ori's video, 2026-12-18)
  if (!layers.length) homeKey = JSON.stringify(S);
  const el = document.createElement('div'); el.className = cls + ' in'; el.innerHTML = html;
  document.body.appendChild(el); layers.push(el); pg = el; fitPage();
  history.pushState({ pg: layers.length }, '');
  document.documentElement.classList.add('lock');
}
// One close at a time: a second tap (Save twice, Back + X) does nothing until the first close lands, so nothing runs
// twice and we never step back out of the app. If the browser drops the Back step, the layers close anyway.
// Closing starts on the tap itself: the layers leave at once, then ONE history.go(-n) catches history up (Bowerbird).
// While that step is in flight, extra taps are ignored (no double Save/Delete, never stepping out of the app).
let closing = false, closeT;
function closePage(all = false) {
  if (!layers.length || closing) return;
  const n = all ? layers.length : 1;
  settle(layers.length - n); closing = true;
  history.go(-n);
  clearTimeout(closeT); closeT = setTimeout(() => { closing = false; }, 500);   // if the step never arrives, unlock anyway
}
function dropLayer(el) {
  el.classList.remove('in'); el.classList.add('out');
  setTimeout(() => el.remove(), 200);
}
function settle(keep) {
  while (layers.length > keep) dropLayer(layers.pop());
  pg = layers[layers.length - 1] || null;
  if (!pg) { document.documentElement.classList.remove('lock'); if (JSON.stringify(S) !== homeKey) render(); }
}
// Every history step carries the page depth under it ({pg: n}), so Back from a sheet or chat never drops the pages below.
addEventListener('popstate', () => {
  if (closing) { closing = false; clearTimeout(closeT); return; }          // our own step: the layers already match
  if (layers.length) settle(Math.min(history.state?.pg ?? 0, layers.length));
});
window.soloDepth = () => layers.length;
// Restored by Android at an old depth with nothing open: start clean, so the first Back isn't a dead press.
if (history.state && (history.state.pg || history.state.sheet || history.state.chat || history.state.works)) history.replaceState(null, '');
const openCard = (h, pick, again) => page(cardHtml(h, S, dayNow(), { pick }), 'ov', !again);
const afterSheet = go => { if (!document.getElementById('sheet').hidden) { addEventListener('popstate', () => setTimeout(go, 30), { once: true }); closeSheet(); } else go(); };
let buddyAt = 0;
// What's working: proven links from brain.js, worked out once per day (or when habits change).
let I = null, Ik = '';
function getI() { const k = `${todayKey()}|${Object.keys(S.days).length}|${S.habits.map(h => h.id + h.name).join()}`; if (k !== Ik) { I = insights(S); Ik = k; } return I; }
const announcing = () => (S.ann && !S.ann.seen && S.ann.day === todayKey() ? S.ann : null);
// A habit newly proven to help: Marco says it once on home that day, and the ✦ gets a dot until you look.
function checkNew() {
  const good = getI().habits.filter(h => h.good), fresh = good.find(h => !S.known.includes(h.id));
  if (!fresh) return;
  S.known = [...new Set([...S.known, ...good.map(h => h.id)])];
  S.ann = { id: fresh.id, name: fresh.name, to: fresh.to, day: todayKey(), seen: false };
  save(); if (document.getElementById('sheet').hidden) render();
}
function showWorks() {
  if (S.ann) S.ann.seen = true; save(); render();
  const go = () => openWorks({ I: getI(), icon: id => iconOf(S.habits.find(h => h.id === id) || { name: '?' }), onClose: () => render() });
  if (!document.getElementById('sheet').hidden) { addEventListener('popstate', () => setTimeout(go, 30), { once: true }); closeSheet(); } else go();
}
const nameSheet = (what) => {
  sheet(`<h3>${what === 'todo' ? 'Add a to-do' : 'New habit'}</h3><form data-form="${what}"><input id="nm" maxlength="38" autocomplete="off" placeholder="${what === 'todo' ? 'Call the bank' : 'Read 10 pages'}">${what === 'todo' ? `<div class="acts"><div class="pri" data-act="save" data-k="todo" data-first="1" role="button">Do first</div><div class="lt wide" data-act="save" data-k="todo" role="button">Later</div></div>` : `<div class="pri" data-act="save" data-k="habit" role="button">Add</div>`}</form><div class="lnk" data-act="close" role="button">Cancel</div>`);
  setTimeout(() => document.getElementById('nm')?.focus(), 60);
};
const fmt = m => { const h = Math.floor(m / 60), h12 = h % 12 || 12; return `${h12}${m % 60 ? ':' + pad(m % 60) : ''} ${h < 12 ? 'AM' : 'PM'}`; };
const timeSel = (k, from, to) => {
  let o = '';
  for (let m = from; m <= to; m += 30) o += `<option value="${m}"${S.nudge[k] === m ? ' selected' : ''}>${fmt(m)}</option>`;
  return `<select data-time="${k}">${o}</select>`;
};
function settings() {
  const cloud = N.cloudReady() && N.pushOk();
  sheet(`<h3>Settings</h3>
    <div class="set"><b>Marco’s jokes</b><div class="seg"><span class="${S.spicy ? 'on' : ''}" data-act="voice" data-v="1" role="button">Spicy</span><span class="${S.spicy ? '' : 'on'}" data-act="voice" data-v="0" role="button">Nice</span></div></div>
    <div class="set"><b>Phone check-ins<i class="sub soft">Max 3 a day</i></b>${cloud
      ? `<div class="seg"><span class="${S.nudge.on ? 'on' : ''}" data-act="nudge" data-v="1" role="button">On</span><span class="${S.nudge.on ? '' : 'on'}" data-act="nudge" data-v="0" role="button">Off</span></div>`
      : '<span class="soft">Coming soon</span>'}</div>${note ? `<div class="note soft">${esc(note)}</div>` : ''}
    ${cloud && S.nudge.on ? `<div class="times"><label><span>😴</span>How’d you sleep?${timeSel('wake', 360, 660)}</label><label><span>💪</span>Habit reminder${timeSel('mid', 660, 900)}</label><label><span>🌙</span>How was today?${timeSel('eve', 1080, 1290)}</label></div>` : ''}
    
    <div class="set" data-act="backup" role="button"><b>Backup<i class="sub soft">${backedUp()}</i></b><span class="go">Your code</span></div>
    <div class="lnk" data-act="close" role="button">Close</div>`);
}
const backedUp = () => { const t = B.lastBackup(); if (!t) return 'Not yet'; const m = Math.round((Date.now() - t) / 6e4);
  return m < 2 ? 'Saved just now' : m < 60 ? `Saved ${m} min ago` : m < 1440 ? `Saved ${Math.round(m / 60)} h ago` : `Saved ${Math.round(m / 1440)} days ago`; };
// Backup: the code unlocks your data on any phone. Restore replaces what's on this phone (asks first).
const backupSheet = (msg = '') => sheet(`<h3>Backup</h3><div class="bk-code">${S.bk}</div>
  <div class="soft bk-note">${msg ? esc(msg) : 'Type it on a new phone to get it all back.'}</div>
  <div class="acts"><div class="pri" data-act="bkcopy" role="button">Copy code</div></div>
  <form data-form="restore" class="bk-in"><input id="bkc" maxlength="24" autocomplete="off" autocapitalize="characters" placeholder="Restore from a code"><button class="lt" data-act="save" type="submit">Restore</button></form>
  <div class="lnk" data-act="close" role="button">Close</div>`);
let restoring = null;
async function restore(code) {
  if (!B.codeOk(code)) return backupSheet('That code doesn’t look right.');
  if (B.normCode(code) === S.bk) return backupSheet('That’s this phone’s own code.');
  backupSheet('Looking for it…');
  try { restoring = await B.pull(code, CLOUD.key); }
  catch (e) { return backupSheet(e.message === 'none' ? 'No backup for that code.' : e.message === 'bad' ? 'Couldn’t open that backup.' : 'No connection. Try again.'); }
  const n = Object.keys(restoring.state.days || {}).length;
  sheet(`<h3>Replace this phone’s data?</h3><div class="soft bk-note">${n} day${n === 1 ? '' : 's'} of history, ${(restoring.state.habits || []).length} habits. What’s on this phone now is replaced.</div>
    <div class="acts"><div class="pri" data-act="bkyes" role="button">Replace</div></div><div class="lnk" data-act="backup" role="button">Cancel</div>`);
}
const UP = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#C3B1FF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>`;
const todoList = () => sheet(`<h3>To-dos</h3><div class="tl">${S.todos.filter(x => !x.done).map((x, i) => `<div class="todo" data-act="todo" data-id="${x.id}" role="button"><div class="bx"></div><b>${esc(x.name)}</b>${i ? `<a class="up" data-act="up" data-id="${x.id}" role="button" aria-label="Do first">${UP}</a>` : '<span class="soft first">first</span>'}</div>`).join('')}</div><div class="hint soft">Hold to move · swipe left to delete</div><div class="lnk" data-act="close" role="button">Close</div>`);
const logSheet = () => sheet(`<h3>Log</h3><div class="logs">
  <div data-act="addtodo" role="button"><span>✓</span>To-do</div>${S.habits.length < 6 ? '<div data-act="addhabit" role="button"><span>＋</span>New habit</div>' : ''}
</div>
  <div class="lnk" data-act="close" role="button">Close</div>`);

// ---------- press and hold a to-do, then drag it to a new place ----------
let drag = null, held = 0;
// Swipe a to-do left (from the right) to delete it. Works on the home row and in the list.
document.addEventListener('pointerdown', e => {
  const row = e.target.closest('.todo');
  if (!row || e.target.closest('.up, .more')) return;
  const x0 = e.clientX, y0 = e.clientY, inList = !!row.closest('.tl, .tz');
  let swipe = false, dx = 0;
  const timer = inList ? setTimeout(() => {
    const list = row.parentElement, rows = [...list.children].filter(c => c.classList.contains('todo')), r = row.getBoundingClientRect();
    drag = { row, list, y0, h: r.height + 10, from: rows.indexOf(row), to: rows.indexOf(row), n: rows.length };
    row.classList.add('lift'); list.classList.add('dragging'); buzz();
  }, 350) : 0;
  const move = ev => {
    if (drag) return;
    dx = ev.clientX - x0; const dy = ev.clientY - y0;
    if (!swipe && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { swipe = true; clearTimeout(timer); row.classList.add('swiping'); }
    else if (!swipe && Math.abs(dy) > 8) { clearTimeout(timer); off(); }
    if (swipe) { row.style.transform = `translateX(${Math.min(0, dx)}px)`; row.classList.toggle('kill', dx < -100); }
  };
  const up = () => {
    clearTimeout(timer); off();
    if (drag) return drop();
    if (!swipe) return;
    held = Date.now(); row.classList.remove('swiping');
    if (dx < -100) {
      const id = row.dataset.id; row.style.transform = 'translateX(-110%)'; row.style.opacity = '0'; navigator.vibrate?.(15);
      setTimeout(() => { S.todos = S.todos.filter(x => x.id !== id); toast(spicy() ? 'Deleted. Never happened.' : 'Deleted'); save(); render(); if (inList && !document.getElementById('sheet').hidden) { S.todos.some(x => !x.done) ? todoList() : closeSheet(); } }, 180);
    } else { row.style.transform = ''; row.classList.remove('kill'); }
  };
  const off = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
});
document.addEventListener('pointermove', e => {
  if (!drag) return;
  e.preventDefault();
  const dy = e.clientY - drag.y0, to = Math.max(0, Math.min(drag.n - 1, drag.from + Math.round(dy / drag.h)));
  drag.row.style.transform = `translateY(${dy}px) scale(1.03)`;
  if (to !== drag.to) {
    drag.to = to;
    [...drag.list.children].filter(c => c.classList.contains('todo')).forEach((el, i) => {
      if (el === drag.row) return;
      const shift = drag.from < to ? (i > drag.from && i <= to ? -1 : 0) : (i >= to && i < drag.from ? 1 : 0);
      el.style.transform = shift ? `translateY(${shift * drag.h}px)` : '';
    });
    navigator.vibrate?.(8);
  }
}, { passive: false });
function drop() {
  const { from, to } = drag, drag0 = drag; drag = null; held = Date.now();
  // Reorder only the rows that were on screen; every other to-do keeps its place.
  const ids = [...drag0.list.children].filter(c => c.classList.contains('todo')).map(r => r.dataset.id), moved = ids.splice(from, 1)[0];
  ids.splice(to, 0, moved);
  const order = ids.map(id => S.todos.find(x => x.id === id)), set = new Set(ids);
  let k = 0;
  S.todos = S.todos.map(x => (set.has(x.id) ? order[k++] : x));
  save(); render();
  if (!document.getElementById('sheet').hidden) todoList();
}
document.addEventListener('touchmove', e => { if (drag || hdrag) e.preventDefault(); }, { passive: false });

// ---------- press and hold a habit tile, then drag it to a new place in the grid (Ori, 2026-12-17) ----------
let hdrag = null;
document.addEventListener('pointerdown', e => {
  const tile = e.target.closest('.hab .tile'); if (!tile || layers.length) return;
  const x0 = e.clientX, y0 = e.clientY;
  const timer = setTimeout(() => {
    const tiles = [...tile.parentElement.querySelectorAll('.tile')], slots = tiles.map(t => t.getBoundingClientRect());
    const from = tiles.indexOf(tile);
    hdrag = { tile, tiles, slots, from, to: from, x0, y0 };
    tile.classList.add('lift'); tile.parentElement.classList.add('dragging'); buzz();
  }, 380);
  const move = ev => { if (!hdrag && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) { clearTimeout(timer); off(); } };
  const up = () => { clearTimeout(timer); off(); if (hdrag) hdrop(); };
  const off = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
});
document.addEventListener('pointermove', e => {
  if (!hdrag) return;
  e.preventDefault();
  const { tile, tiles, slots, from } = hdrag, dx = e.clientX - hdrag.x0, dy = e.clientY - hdrag.y0, me = slots[from];
  tile.style.transform = `translate(${dx}px,${dy}px) scale(1.06)`;
  const cx = me.left + me.width / 2 + dx, cy = me.top + me.height / 2 + dy;           // where the lifted tile's middle is now
  let to = from, best = Infinity;
  slots.forEach((r, i) => { const d = Math.hypot(r.left + r.width / 2 - cx, r.top + r.height / 2 - cy); if (d < best) { best = d; to = i; } });
  if (to === hdrag.to) return;
  hdrag.to = to; navigator.vibrate?.(8);
  const order = tiles.map((_, i) => i); order.splice(from, 1); order.splice(to, 0, from);   // order[slot] = tile index
  order.forEach((ti, slot) => { if (ti === from) return; const a = slots[ti], b = slots[slot]; tiles[ti].style.transform = slot === ti ? '' : `translate(${b.left - a.left}px,${b.top - a.top}px)`; });
}, { passive: false });
function hdrop() {
  const { from, to, tiles } = hdrag; hdrag = null; held = Date.now();
  const ids = tiles.map(t => t.dataset.id), moved = ids.splice(from, 1)[0]; ids.splice(to, 0, moved);
  const by = Object.fromEntries(S.habits.map(h => [h.id, h]));
  if (from !== to && ids.every(id => by[id])) { S.habits = [...S.habits.filter(h => h.check), ...ids.map(id => by[id])]; save(); }
  render();
}

// ---------- actions ----------
let toastT, note = '';
let said = null;                                        // Marco's reaction: shown in his big line for a moment
function toast(t) {
  said = t;
  clearTimeout(toastT); toastT = setTimeout(() => { said = null; if (document.getElementById('sheet').hidden) render(); }, 2600);
}
const buzz = () => navigator.vibrate?.(18);

function doneHabit(h) {
  missed = false;
  const before = doneN(), D = day();
  D.done[h.id] = 1; D.skip = D.skip.filter(i => i !== h.id);
  const all = doneN() >= live().length;
  fx = { seg: before, close: all }; buzz();
  toast(line(all ? 'all' : 'done', spicy()));
}
function answer(k, v) {
  const D = day(), before = doneN();
  D[k] = v; D.skip = D.skip.filter(i => i !== k);
  if (k === 'day') { D.dayAt = Date.now(); fx = { seg: before, close: doneN() >= live().length }; buzz(); if (v < 3) return; }
  toast(k === 'gut' ? line('gut', spicy()) : line(k, spicy(), v - 1));
}

// Apply one thing Marco logged from the chat. Returns the chip text ("Couldn’t …" when it didn't apply).
// Marco names habits h1..h6 and to-dos t1..tN (brain.js aliases); d = "yesterday" logs on the day before.
const LV = ['', 'rough', 'okay', 'great'];
const norm = x => String(x ?? '').normalize('NFKC').replace(/[\u2018\u2019\u201B\u2032]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/\s+/g, ' ').trim().toLowerCase();
function chatAct({ k, v, d, to } = {}, dayKey = todayKey(), A0) {
  const A = A0 || aliases(S), key = whichDay(d, dayKey);
  if (key == null) return `Couldn’t: I can only change the last 14 days`;
  const D = S.days[key] ?? { done: {}, skip: [] }, keep = () => day(key), when = key === todayKey() ? '' : key === whichDay('yesterday', todayKey()) ? ' (yesterday)' : ` (${key.slice(5)})`;
  const text = String(v ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 38), newName = String(to ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 38);
  const h = S.habits.find(x => x.id === A.h[v] || norm(x.name) === norm(v));
  const t = S.todos.find(x => !x.done && (x.id === A.t[v] || norm(x.name) === norm(v)));
  const lvl = (lo, hi) => { const n = Number(String(v).trim()); return String(v).trim() !== '' && Number.isInteger(n) && n >= lo && n <= hi ? n : null; };
  const no = what => `Couldn’t ${what}`;
  const isToday = key === todayKey();
  switch (k) {
    case 'done':
      if (!h) return no('find that habit');
      if (h.check) return no('tick the check-in: tell me how the day went');
      if (!D.done[h.id]) { if (isToday) doneHabit(h); else keep().done[h.id] = 1; }
      return `✓ ${h.name}${when}`;
    case 'undo': if (!h || !D.done[h.id]) return no('un-tick that'); delete D.done[h.id]; return `↺ ${h.name} un-ticked${when}`;
    case 'sleep': case 'day': {
      const n = lvl(1, 3); if (n == null) return no(`log ${k}`);
      if (isToday) answer(k, n); else keep()[k] = n;
      return `${k === 'sleep' ? 'Sleep' : 'Day'}: ${LV[n]}${when}`;
    }
    case 'gut': { const n = lvl(0, 1); if (n == null) return no('log gut'); if (isToday) answer('gut', n); else keep().gut = n; return `Gut part of it: ${n ? 'yes' : 'no'}${when}`; }
    case 'belly': {                                              // a gut note, any day (Ori, 2026-12-18): 1 bad, 2 meh, 3 good + a few words
      const n = lvl(1, 3); if (n == null) return no('log that gut note');
      keep().belly = { v: n, ...(newName ? { t: newName } : {}) };
      return `Gut: ${['bad', 'meh', 'good'][n - 1]}${newName ? ` (${newName})` : ''}${when}`;
    }
    case 'clear': {                                              // wipe one logged answer
      if (!['sleep', 'day', 'gut', 'belly'].includes(text) || D[text] == null) return no('find that entry');
      delete D[text]; if (text === 'day') delete D.gut;
      return `Cleared ${text === 'day' ? 'day rating' : text}${when}`;
    }
    case 'todo':
      if (!text) return no('add an empty to-do');
      if (S.todos.some(x => !x.done && norm(x.name) === norm(text))) return `Already on your list: ${text}`;
      S.todos.push({ id: uid(), name: text, done: false }); return `+ To-do: ${text}`;
    case 'todo_done': if (!t) return no('find that to-do'); t.done = true; return `✓ ${t.name}`;
    case 'todo_remove': if (!t) return no('find that to-do'); S.todos = S.todos.filter(x => x !== t); return `Removed to-do: ${t.name}`;
    case 'todo_rename': if (!t || !newName) return no('rename that to-do'); { const old = t.name; t.name = newName; return `Renamed: ${old} → ${newName}`; }
    case 'todo_first': if (!t) return no('find that to-do'); S.todos = [t, ...S.todos.filter(x => x !== t)]; return `First up: ${t.name}`;
    case 'habit': {
      if (!text) return no('add that habit');
      if (h) return `Already a habit: ${h.name}`;
      if (S.habits.length >= 6) return no('add it: 6 habits max');
      const back = (S.gone || []).find(g => norm(g.name) === norm(text));          // bring back an old one with its history
      S.habits.push(back ? { ...back } : { id: uid(), name: text, sub: 'Habit' });
      if (back) S.gone = S.gone.filter(g => g !== back);
      return `+ Habit: ${back?.name ?? text}${back ? ' (history kept)' : ''}`;
    }
    case 'habit_remove':
      if (!h) return no('find that habit');
      if (h.check) return no('remove the evening check-in');
      if (S.habits.length <= 1) return no('remove your last habit');
      S.gone = [...(S.gone || []).filter(g => g.id !== h.id), { ...h }].slice(-30);
      S.habits = S.habits.filter(x => x !== h); return `Removed habit: ${h.name} (history kept)`;
    case 'habit_rename': if (!h || !newName) return no('rename that habit'); { const old = h.name; h.name = newName; h.kind = 'any'; return `Renamed: ${old} → ${newName}`; }
    case 'food': {                                               // v = what it was, to = "kcal|protein grams"
      const m = /^(\d{1,4})\|(\d{1,3})$/.exec(newName.replace(/\s/g, ''));
      if (!text || !m || +m[1] > 5000) return no('log that food');
      const F = keep(); F.food = [...(F.food || []), { n: text, kcal: +m[1], p: +m[2] }].slice(-20);
      return `🍽 ${text}: ${m[1]} kcal, ${m[2]}g protein${when}`;
    }
    case 'food_remove': {
      const i = (D.food || []).findLastIndex(f => norm(f.n) === norm(v));
      if (i < 0) return no('find that food');
      const [f] = D.food.splice(i, 1); return `Removed: ${f.n}${when}`;
    }
    case 'voice': if (!['spicy', 'nice'].includes(text)) return no('change my voice'); S.spicy = text === 'spicy'; return `Voice: ${text}`;
    case 'nudge_time': {                                         // to = "HH:MM"
      const R = { wake: [360, 660], mid: [660, 900], eve: [1080, 1290] }[text], m = /^(\d{1,2}):(\d{2})$/.exec(newName);
      if (!R || !m) return no('change that time');
      const min = Math.round((+m[1] * 60 + +m[2]) / 30) * 30;
      if (min < R[0] || min > R[1]) return no(`set it then (${fmt(R[0])}–${fmt(R[1])})`);
      S.nudge[text] = min; return `${{ wake: 'Sleep check', mid: 'Habit reminder', eve: 'Day check' }[text]}: ${fmt(min)}`;
    }
    case 'remember': {
      const note = String(v ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 120); if (!note) return;
      S.notes = [...(S.notes || []).filter(x => norm(x) !== norm(note)), note].slice(-12); return `Remembered: ${note}`;
    }
    case 'forget': {
      const q = norm(v), before = (S.notes || []).length; if (!q) return no('find that memory');
      S.notes = (S.notes || []).filter(x => !norm(x).includes(q));
      return S.notes.length < before ? 'Forgotten' : no('find that memory');
    }
  }
  return no('do that');
}
// "today", "yesterday" or a YYYY-MM-DD within the last 14 days (never the future); null otherwise.
function whichDay(d, from) {
  const base = new Date(from + 'T12:00');
  if (!d || d === 'today') return from;
  if (d === 'yesterday') { base.setDate(base.getDate() - 1); return dk(base); }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || dk(new Date(d + 'T12:00')) !== d) return null;     // no 02-30
  const diff = Math.round((base - new Date(d + 'T12:00')) / 864e5);
  return diff >= 0 && diff <= 14 ? d : null;
}

function act(a, el) {
  if (closing) return;                                   // a page is closing: ignore the extra tap
  const id = el.dataset.id, D = day();
  const h = S.habits.find(x => x.id === id), t = S.todos.find(x => x.id === id);
  switch (a) {
    case 'done': {
      const n = queue()[0]; if (!n) return;
      if (n.type === 'habit') doneHabit(n.h); else { n.t.done = true; toast(line('todo', spicy())); }
      break;
    }
    case 'later': {
      const n = queue()[0]; if (!n) return;
      const key = n.type === 'habit' ? n.h.id : n.t.id;
      D.skip = [...D.skip.filter(i => i !== key), key];
      toast(line('later', spicy()));
      break;
    }
    case 'ans': {
      const k = el.dataset.k, v = +el.dataset.v, inSheet = !!el.closest('#sheet');
      const feel = !!el.closest('.feel2');
      if (el.getAttribute('aria-pressed') === 'true') { delete D[k]; if (k === 'day') { delete D.gut; delete D.dayAt; } save(); render(); if (feel) feelSheet(); else closeSheet(); break; }
      answer(k, v);
      if (inSheet && k === 'day' && v < 3) gutStep(); else if (feel) feelSheet(); else if (inSheet) closeSheet();
      break;
    }
    case 'gutskip': D.skip = [...D.skip.filter(i => i !== 'gut'), 'gut']; closeSheet(); break;
    case 'habit':                                        // the tile: its card (Mark done / Undo, Edit)
      if (!h) return;
      if (h.check) { feelSheet(); return; }
      openCard(h); return;
    case 'feel': feelSheet(); return;
    case 'tick':                                         // the circle: done in one tap
      if (!h) return;
      if (h.check) { feelSheet(); return; }
      if (D.done[h.id]) { openCard(h); return; }
      doneHabit(h); S.tapped = true;
      break;
    case 'cdone': if (h && !D.done[h.id]) { doneHabit(h); S.tapped = true; save(); closePage(); } return;
    case 'cyday': if (h) openCard(h, el.classList.contains('sel') ? null : el.dataset.k, true); return;   // select / unselect a past day
    case 'cydone': if (h) { day(el.dataset.k).done[h.id] = 1; save(); toast(spicy() ? 'Logged. I believe you.' : 'Logged'); openCard(h, null, true); } return;
    case 'cyundo': if (h) { delete day(el.dataset.k).done[h.id]; save(); toast('Undone'); openCard(h, null, true); } return;
    case 'cclose': case 'pgback': closePage(); return;
    case 'hedit': if (h) page(formHtml(h)); return;
    case 'hflex': { const f = el.closest('form'), on = !f.classList.contains('weekly'); f.classList.toggle('weekly', on); el.setAttribute('aria-checked', on);
      el.querySelector('.tg').classList.toggle('on', on); document.getElementById('flexTx').innerHTML = flexLine(on, +document.getElementById('goal').value); return; }
    case 'hstep': { const g = document.getElementById('goal'), n = Math.min(6, Math.max(1, +g.value + +el.dataset.v)); g.value = n;
      document.getElementById('wkTx').textContent = `${n}× a week`; document.getElementById('flexTx').innerHTML = flexLine(true, n); return; }
    case 'hsave': {
      const f = el.closest('form'), v = document.getElementById('n').value.trim(); if (!v) return document.getElementById('n').focus();
      let x = S.habits.find(y => y.id === f.dataset.id);
      if (!x) { if (S.habits.length >= 6) return; x = { id: uid(), sub: 'Habit' }; S.habits.push(x); }
      x.name = v; delete x.icon; delete x.days; delete x.goal;
      if (f.classList.contains('weekly')) x.goal = +document.getElementById('goal').value;
      else { const bits = [...f.querySelectorAll('.dz input')].reduce((a, i) => a | (i.checked ? 1 << +i.id.slice(1) : 0), 0); if (bits && bits !== 0x7F) x.days = bits; }
      save(); closePage(true); return;
    }
    case 'hpause': if (h) { h.paused = !h.paused; save(); toast(h.paused ? 'Paused' : 'Back on'); closePage(true); } return;
    case 'hdel':
      if (!h) return;
      if (S.habits.length <= 1) return void toast('Keep at least one habit');
      if (!el.dataset.sure) { el.dataset.sure = 1; el.textContent = 'Tap again to delete'; return; }
      S.gone = [...(S.gone || []).filter(g => g.id !== h.id), { ...h }].slice(-30);
      S.habits = S.habits.filter(y => y.id !== h.id); save(); closePage(true); return;
    case 'undo': if (h && D.done[h.id]) { delete D.done[h.id]; if (pg) { save(); closePage(); } else closeSheet(); toast(spicy() ? 'Undone. Never happened.' : 'Undone'); } break;
    case 'ww': showWorks(); return;
    case 'boop': {                                        // tap Marco: happy face in his own colour + one smooth squish.
      const w = document.querySelector('.mw'), box = w?.querySelector('.mbox');    // Only the face changes (no full redraw).
      if (!box) return;
      const draw = joy => { box.innerHTML = marco(mood(), live().length, doneN(), { joy }); };
      boopM = 1; buzz(); clearTimeout(boopT); draw(true);
      w.classList.remove('boop', 'hop'); void w.offsetWidth; w.classList.add('boop');
      boopT = setTimeout(() => { boopM = null; w.classList.remove('boop'); if (box.isConnected) draw(false); }, 1100);
      return;
    }
    case 'todo': if (!t) return; t.done = true; toast(line('todo', spicy())); closeSheet(); break;
    case 'all': todoList(); return;
    case 'up': {
      if (!t) return;
      S.todos = [t, ...S.todos.filter(x => x !== t)]; D.skip = D.skip.filter(i => i !== t.id);
      save(); render(); todoList(); return;
    }
    case 'log': logSheet(); return;
    case 'ask': askSheet(el.dataset.k); return;
    case 'addtodo': nameSheet('todo'); return;
    case 'addhabit': afterSheet(() => page(formHtml())); return;
    case 'save': {
      const v = document.getElementById('nm')?.value.trim(); if (!v) return;
      if (el.dataset.k === 'todo') { const x = { id: uid(), name: v, done: false }; el.dataset.first ? S.todos.unshift(x) : S.todos.push(x); }
      else if (S.habits.length < 6) S.habits.push({ id: uid(), name: v, sub: 'Habit' });
      closeSheet();
      break;
    }
    case 'menu': settings(); return;
    case 'chat': openChat({ S, key: CLOUD.key, face: () => marco(mood(), 0, 0), digest: () => digest(S), aliases: () => aliases(S), today: () => todayKey(), apply: chatAct, save: () => { save(); }, onClose: () => render(), refresh: () => render() }); return;
    // Friends: the Buddy "Coming soon" slides from the Marco app (Ori 2026-12-17). "I want this" saves the interest.
    case 'friends': buddyAt = 0; page(buddyHtml(0), 'pg'); return;
    case 'bnext': buddyAt = Math.min(BUDDY_N - 1, buddyAt + 1); page(buddyHtml(buddyAt), 'pg', false); return;
    case 'bwant': S.friendsWant = S.friendsWant || new Date().toISOString(); save(); page(buddyHtml(0, true), 'pg', false); return;
    case 'voice': S.spicy = el.dataset.v === '1'; save(); settings(); render(); return;
    case 'nudge': nudge(el.dataset.v === '1'); return;
    case 'rm':
      if (h) S.gone = [...(S.gone || []).filter(g => g.id !== h.id), { ...h }].slice(-30);   // keep the name so history still reads right
      S.habits = S.habits.filter(x => x.id !== id); save(); settings(); render(); return;
    case 'close': closeSheet(); return;
    case 'backup': backupSheet(); return;
    case 'bkcopy': navigator.clipboard?.writeText(S.bk).then(() => backupSheet('Copied.'), () => backupSheet('Hold the code to copy it.')); return;
    case 'bkyes': if (restoring) { localStorage.setItem(KEY, JSON.stringify({ ...restoring.state, secret: S.secret, nudge: { ...restoring.state.nudge, on: S.nudge.on } })); localStorage.removeItem('solo-backup-at'); localStorage.removeItem('solo-backup-sig'); location.reload(); } return;
  }
  save(); render();
}

async function nudge(on) {
  try {
    if (on) { await N.turnOn(S.secret, snapshot()); S.nudge.on = true; note = ''; }
    else { await N.turnOff(S.secret); S.nudge.on = false; note = ''; }
  } catch (e) {
    note = String(e.message) === 'blocked' ? 'Blocked in your phone settings' : 'Couldn’t reach the cloud. Try again.';
  }
  save(); settings();
}

// Answers given on the lock screen (sw.js keeps them until the app opens).
async function inbox() {
  try {
    const c = await caches.open('solo-inbox');
    for (const r of await c.keys()) {
      const m = await (await c.match(r)).json(); await c.delete(r);
      const D = day(m.day);
      if (m.k === 'done') D.done[m.v] = 1;
      else if (m.k === 'later') D.skip = [...D.skip.filter(i => i !== m.v), m.v];
      else if (['sleep', 'day', 'gut'].includes(m.k)) D[m.k] = m.v;
    }
  } catch {}
}

// ---------- start ----------
const app = document.getElementById('app');
// Mood colour (Ori, 2026-12-17): the Marco app's tint (mood 24% into the base at the top, a soft glow behind Marco),
// painted on the whole page so it reaches both edges, and fading to near-black at the very top so it melts into a dark status bar.
function washAt(m) {
  const A = /^#[0-9a-f]{6}$/i.test(m) ? [1, 3, 5].map(i => parseInt(m.slice(i, i + 2), 16)) : null, B = [18, 11, 17]; if (!A) return;
  const r = document.documentElement.style; r.setProperty('--mood', m);
  r.setProperty('--sb', '#' + A.map((v, i) => Math.round(v * .24 + B[i] * .76).toString(16).padStart(2, '0')).join(''));
}
// Marco's line fades in when its words change (a toast and back), instead of jumping (Ori, 2026-12-17).
let lastLine = null;
function render() {
  app.innerHTML = home(); fit(); fitTodos(); fitTiles();
  const w = app.querySelector('.wash'), r = document.documentElement.style;   // the mood colour fills the whole screen (behind the page)
  if (w) washAt(w.style.getPropertyValue('--mood').trim());
  const h = app.querySelector('.V3 h2'), t = h?.textContent;
  if (h && lastLine != null && t !== lastLine) h.classList.add('swap');
  lastLine = t ?? null;
}
// Not enough room for every to-do row: drop the last ones and count them in "N more" on the last row left.
function fitTodos() {
  const z = app.querySelector('.tz'); if (!z) return;
  const rows = () => [...z.querySelectorAll('.todo')];
  if (z.querySelector('.todo') && z.scrollHeight > z.clientHeight + 1) z.querySelector('.hw')?.remove();       // to-dos come first: the card gives way
  while (rows().length > 1 && z.scrollHeight > z.clientHeight + 1) {
    rows().at(-1).remove();
    const left = rows(), last = left.at(-1), extra = +z.dataset.open - left.length;
    last.querySelector('.more')?.remove();
    last.insertAdjacentHTML('beforeend', `<span class="more" data-act="all" role="button">${extra} more</span>`);
    z.className = `tz n${left.length}`;
  }
}
// Habit names stay one line: shrink each name until it fits (never below 11px), no "…" (Ori, 2026-12-17).
function shrink(el, min = 9) {                          // one line, always: smaller letters until it fits
  el.style.fontSize = ''; let f = parseFloat(getComputedStyle(el).fontSize);
  while (el.scrollWidth > el.clientWidth && f > min) el.style.fontSize = (f -= .5) + 'px';
}
function fitTiles() { app.querySelectorAll('.tile b').forEach(b => shrink(b)); app.querySelectorAll('.hw .wt b').forEach(b => shrink(b, 14)); }
const fitPage = () => { if (!pg) return; pg.querySelectorAll('.open2 h4').forEach(h => shrink(h, 14)); const n = pg.querySelector('#n'); if (n) shrink(n, 18); };
// Marco's big line always stays one row: shrink the letters until it fits (never below 18px).
function fit() {
  const h = app.querySelector('.V3 h2'); if (!h) return;
  h.style.fontSize = '';
  let f = parseFloat(getComputedStyle(h).fontSize);
  while (h.scrollWidth > h.clientWidth && f > 18) h.style.fontSize = (f -= 1) + 'px';
}

document.addEventListener('click', e => { if (Date.now() - held < 400) return; const el = e.target.closest('[data-act]'); if (el) { e.stopPropagation(); act(el.dataset.act, el); } });
document.addEventListener('submit', e => { if (e.target.id === 'habit') { e.preventDefault(); return void act('hsave', e.target.querySelector('[data-act=hsave]')); } if (!e.target.dataset.form) return; e.preventDefault();
  if (e.target.dataset.form === 'restore') return void restore(document.getElementById('bkc').value);
  act('save', e.target.querySelector('[data-first]') || e.target.querySelector('[data-act=save]')); });
document.addEventListener('input', e => { if (e.target.id !== 'n') return; const i = document.getElementById('ico'); if (i) { i.innerHTML = formIcon(e.target.value); i.classList.toggle('empty', !e.target.value.trim()); } shrink(e.target, 18); });
document.addEventListener('change', e => { const k = e.target.dataset?.time; if (k) { S.nudge[k] = +e.target.value; save(); } });
document.getElementById('sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });
// Small phones: home and the cards shrink evenly (solo.css --z) instead of squeezing (Ori, 2026-12-17). Designed for 360 x 660 and up.
function scaleApp() { const z = Math.min(1, innerHeight / 660, innerWidth / 360); document.documentElement.style.setProperty('--z', z < .99 ? z.toFixed(3) : 1); }
scaleApp();
addEventListener('resize', () => { scaleApp(); render(); });
const refit = () => { fit(); fitTiles(); fitPage(); };
document.fonts?.ready.then(refit); document.fonts?.addEventListener?.('loadingdone', refit);   // names measured again once the real font is in, so none is cut
document.addEventListener('visibilitychange', async () => { if (!document.hidden) { await inbox(); save(); render(); setTimeout(checkNew, 400); } });
setInterval(() => { if (!document.hidden && document.getElementById('sheet').hidden) render(); }, 60_000);   // new day, evening check-in

(async () => {
  await inbox();
  const gap = S.seen ? (Date.parse(todayKey()) - Date.parse(S.seen)) / 864e5 : 0;
  S.seen = todayKey();
  save(); render();
  if (gap >= 2) { missed = true; render(); toast(line('back', spicy())); }
  setTimeout(checkNew, 400);
  const want = new URLSearchParams(location.search).get('do');
  if (want === 'todo') nameSheet('todo'); else if (want === 'day' || want === 'sleep') askSheet(want);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
  if (S.nudge.on) N.shareConfig(S.secret);
})();
document.addEventListener('contextmenu', e => { if (e.target.closest('.todo')) e.preventDefault(); });

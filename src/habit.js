// Habit card, Add / Edit habit and the Friends teaser: the Marco app's own screens (app/src/ui.js: openCard,
// habitForm, buddy), reused for Solo (Ori, 2026-12-17: "these designs are already done, just give me those").
// Solo habits: days = bitmask, bit 0 = Sunday (0x7F = every day), goal = N a week (flexible), paused.
// Left out on purpose: the "done by" time and per-habit reminders (Solo has no deadlines; Marco's check-ins remind).
import { marco, ICONS, ICON_WORDS } from './face.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const dk = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const every = h => !h.goal && (!h.days || h.days === 0x7F);
export const onDay = (h, wday) => !h.paused && (h.goal ? true : every(h) || !!(h.days >> wday & 1));
export function scheduleText(h) {
  if (h.goal) return `${h.goal}× a week`;
  if (every(h)) return 'Every day';
  if (h.days === 0x3E) return 'Weekdays';
  if (h.days === 0x41) return 'Weekends';
  return [1, 2, 3, 4, 5, 6, 0].filter(i => h.days >> i & 1).map(i => NAMES[i]).join(', ');
}

// Day states for the card (same words as the Marco app): done, missed, off, pending (today, not yet), future.
function states(h, S, today) {
  const out = [];
  let first = null;
  for (const [k, D] of Object.entries(S.days)) if (D?.done?.[h.id] && (!first || k < first)) first = k;
  for (let i = 400; i >= 0; i--) {
    const d = new Date(today); d.setDate(today.getDate() - i); const k = dk(d), done = !!S.days[k]?.done?.[h.id];
    const st = done ? 'done' : i === 0 ? (onDay(h, d.getDay()) ? 'pending' : 'off') : (!first || k < first || h.goal || !onDay(h, d.getDay())) ? 'off' : 'missed';
    out.push({ date: k, d, state: st });
  }
  return out;
}
function streaks(list) {
  let run = 0, best = 0, cur = 0;
  for (const x of list) { if (x.state === 'done') { run++; best = Math.max(best, run); } else if (x.state === 'missed') run = 0; }
  for (let i = list.length - 1; i >= 0; i--) { const s = list[i].state; if (s === 'done') cur++; else if (s === 'missed') break; }
  return { cur, best };
}

// The habit card (openCard): name, schedule, Streak / Best / This month, the month, one main action + Edit.
export function cardHtml(h, S, today, { icon, pick }) {
  const list = states(h, S, today), { cur, best } = streaks(list), last = list[list.length - 1];
  // Forgot a day (Ori, 2026-12-18): tap one of the last 7 days, then confirm with the main button ("Mark Tue").
  const past = h.paused ? [] : list.slice(-8, -1), sel = past.find(x => x.date === pick), selOn = sel?.state === 'done';
  const dname = x => x === list[list.length - 2] ? 'yesterday' : x.d.toLocaleDateString('en-US', { weekday: 'short' });
  const month = list.filter(x => x.d.getMonth() === today.getMonth() && x.d.getFullYear() === today.getFullYear());
  const counted = month.filter(x => x.state === 'done' || x.state === 'missed');
  const pct = counted.length ? Math.round(100 * month.filter(x => x.state === 'done').length / counted.length) : 0;
  const lead = (month[0].d.getDay() + 6) % 7, dim = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  let cal = 'MTWTFSS'.split('').map(L => `<b>${L}</b>`).join('') + '<i class="e"></i>'.repeat(lead + month[0].d.getDate() - 1);
  for (const x of month) cal += past.includes(x)
    ? `<i class="${x.state === 'done' ? 'done' : 'missed'} yd${x === sel ? ' sel' : ''}" data-act="cyday" data-id="${h.id}" data-k="${x.date}" role="button" aria-label="${dname(x)}: ${x.state === 'done' ? 'done' : 'not done'}"></i>`
    : `<i class="${x.state}"></i>`;
  for (let k = today.getDate() + 1; k <= dim; k++) cal += '<i class="future"></i>';
  const mName = today.toLocaleDateString('en-US', { month: 'long' });
  const action = sel ? `<button class="btn2${selOn ? '' : ' main'}" data-act="${selOn ? 'cyundo' : 'cydone'}" data-id="${h.id}" data-k="${sel.date}">${selOn ? 'Undo' : 'Mark'} ${dname(sel)}</button>`
    : last.state === 'done' ? `<button class="btn2" data-act="undo" data-id="${h.id}">Undo today</button>`
    : `<button class="btn2 main" data-act="cdone" data-id="${h.id}">Mark done</button>`;
  return `<div class="dim" data-act="cclose"></div><div class="open2" role="dialog">
    <div class="hd"><div><h4>${esc(h.name)}</h4><div class="soft sub2">${h.paused ? 'Paused' : esc(scheduleText(h))}</div></div><button class="x" data-act="cclose" aria-label="Close">&#x2715;</button></div>
    <div class="stats2"><div><b>${cur}</b><span>Streak</span></div><div><b>${best}</b><span>Best</span></div><div><b>${pct}%</b><span>This month</span></div></div>
    <div class="mh">${esc(mName)}</div><div class="cal2">${cal}</div>${!sel && past.some(x => x.state !== 'done' && month.includes(x)) ? '<div class="ydh">Forgot a day? Tap it</div>' : ''}
    <div class="acts">${action}<button class="btn2" data-act="hedit" data-id="${h.id}">Edit habit</button></div></div>`;
}

// Add / Edit habit (habitForm): icon, the name, the 7 days or "Flexible: N days a week", one Save; Pause · Delete.
const CAL = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="rgba(246,238,243,.75)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>`;
const BACK = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="rgba(246,238,243,.85)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>`;
export const flexLine = (on, n) => on ? `<b>Flexible</b> · ${n} days a week` : 'Flexible days';
// More icons for common habit words (Solo only; face.js's list is generated from the Marco app). Checked first.
const MORE = {
  smile: '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><path d="M9 9h.01M15 9h.01"/>',
  phoneoff: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/><path d="M3 3l18 18"/>',
  apple: '<path d="M12 6.5c0-1.4 1-3.5 3-3.5"/><path d="M12 6.5C10.5 5 8 5 6.5 6.5 4 9 5 15 8 18.5c1.3 1.5 2.7 1.5 4 .5 1.3 1 2.7 1 4-.5 3-3.5 4-9.5 1.5-12C16 5 13.5 5 12 6.5z"/>',
  pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  laptop: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M2 20h20"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  wallet: '<rect x="2" y="6" width="20" height="14" rx="2"/><path d="M2 10h20"/><path d="M16 15h2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
  pulse: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  sparkle: '<path d="M12 3l1.9 5.8L20 10.7l-6.1 1.9L12 18.5l-1.9-5.9L4 10.7l6.1-1.9z"/>',
  broom: '<path d="m13 11 9-9"/><path d="M14.6 12.6c.8.8.9 2.1.2 3L10 22l-8-8 6.4-4.8c.9-.7 2.2-.6 3 .2Z"/><path d="m6.8 10.4 6.8 6.8"/>',
};
const MORE_WORDS = [[/feel|mood|happy|check.?in/i, 'smile'], [/screen|phone|scroll|social|tiktok|insta|youtube|\btv\b/i, 'phoneoff'],
  [/alcohol|beer|wine|booze|smok|vape|sugar|junk|soda|caffeine/i, 'ban'], [/\beat|food|meal|cook|veg|fruit|protein|breakfast|lunch|dinner|snack/i, 'apple'],
  [/journal|write|writing|diary/i, 'pen'], [/call|text|family|friend|mom|dad|parents/i, 'chat'], [/\bwork\b|code|focus|deep|email|inbox/i, 'laptop'],
  [/music|guitar|piano|sing|practi[cs]e/i, 'music'], [/money|budget|save|saving|spend/i, 'wallet'], [/outside|sunlight|daylight|\bsun\b/i, 'sun'], [/^move|cardio|sport|active|\bmove\b/i, 'pulse'],
  [/floss|teeth|brush|skin|shower|bath|self.?care/i, 'sparkle'],
  [/clean|tidy|dishes|laundry|chores?/i, 'broom']];
const SVG = (d, col) => `<svg viewBox="0 0 24 24" fill="none" stroke="${col}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
// The best icon path for a habit name, or '' for none.
export function iconPath(name) {
  const n = String(name || ''), m = MORE_WORDS.find(([re]) => re.test(n))?.[1];
  if (m) return MORE[m];
  const k = ICON_WORDS.find(([re]) => re.test(n))?.[1]; return k ? ICONS[k] : '';
}
export function formIcon(name) {
  const n = (name || '').trim(), d = iconPath(n);
  if (!n) return SVG(ICONS.sprout, '#F6EEF3');
  return d ? SVG(d, 'rgba(246,238,243,.85)') : `<span class="ini">${esc([...n][0].toUpperCase())}</span>`;
}
export function formHtml(h) {
  const edit = !!h, name = h?.name ?? '', days = h?.days || 0x7F, weekly = (h?.goal ?? 0) > 0, n = weekly ? h.goal : 3;
  let dz = '';
  for (let k = 0; k < 7; k++) { const bit = (k + 1) % 7; dz += `<input type="checkbox" id="d${bit}" ${days & (1 << bit) ? 'checked' : ''}><label for="d${bit}">${'MTWTFSS'[k]}</label>`; }
  return `<div class="wash" style="--mood:#3A3340;--top:#1B1419"></div>
  <form id="habit" class="se${weekly ? ' weekly' : ''}" data-id="${edit ? h.id : ''}" autocomplete="off" novalidate>
    <div class="se-top"><a class="ib" data-act="pgback" role="button" aria-label="Back">${BACK}</a></div>
    <div class="ico${name ? '' : ' empty'}" id="ico">${formIcon(name)}</div>
    <div class="nmw"><input id="n" class="nmx" dir="auto" maxlength="18" placeholder="New habit" value="${esc(name)}" aria-label="Habit name"></div>
    <div class="mid3">
      <div class="dz">${dz}</div>
      <div class="wk" aria-live="polite"><button type="button" class="stp" data-act="hstep" data-v="-1" aria-label="Fewer">&minus;</button><span id="wkTx">${n}× a week</span><button type="button" class="stp" data-act="hstep" data-v="1" aria-label="More">+</button></div>
      <input type="hidden" id="goal" value="${n}">
      <i class="gp"></i>
      <button type="button" class="q flex" data-act="hflex" role="switch" aria-checked="${weekly}">${CAL}<span id="flexTx">${flexLine(weekly, n)}</span><i class="tg${weekly ? ' on' : ''}"></i></button>
    </div>
    <div class="foot2"><button class="go" data-act="hsave" type="button">${edit ? 'Save' : 'Add habit'}</button>
      <div class="quiet${edit ? '' : ' ghost0'}">${edit ? `<button type="button" class="lnk" data-act="hpause" data-id="${h.id}">${h.paused ? 'Resume' : 'Pause'}</button><span>·</span><button type="button" class="lnk red" data-act="hdel" data-id="${h.id}">Delete</button>` : '&nbsp;'}</div></div>
  </form>`;
}

// Friends: the Buddy "Coming soon" slides (buddy), unchanged.
const B_GYM = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#120B11" stroke-width="2.2" stroke-linecap="round"><path d="M6.5 6.5l11 11M21 21l-1-1M3 3l1 1M18 22l4-4M2 6l4-4M3 10l7-7M14 21l7-7"/></svg>`;
const B_X = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="rgba(246,238,243,.85)" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>`;
const bDots = (days, cls, proof = -1) => `<div class="d7">${[0, 1, 2, 3, 4, 5, 6].map(k => `<i class="${days.includes(k) ? cls : ''}">${k === proof ? '<em>📸</em>' : ''}</i>`).join('')}</div>`;
const bCard = (extra, proof = false) => `<div class="bc"><div class="bc-h"><div class="ic">${B_GYM}</div><div><b>Gym</b><span>3× a week with Sam</span></div></div>
  <div class="row2"><span class="who">You</span>${bDots([0, 2], 'y')}<span class="n">2</span></div>
  <div class="row2"><span class="who">Sam</span>${bDots([1], 's', proof ? 1 : -1)}<span class="n">1</span></div>
  <div class="days7"><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span><span>S</span></div>${extra}</div>`;
const B_CONF = ['#4CC99A', '#F2BE3A', '#C3B1FF', '#F7A04F', '#5AB8F0', '#E064A8'];
const bConfetti = () => `<div class="cf">${[...Array(24).keys()].map(k => k / 24 * 360).filter(d => !(d > 55 && d < 125) && !(d > 240 && d < 300)).map((d, k) => { const a = d * Math.PI / 180, r = 132 + (k % 3) * 12;
  return `<i style="left:${150 + Math.cos(a) * r}px;top:${150 + Math.sin(a) * r}px;background:${B_CONF[k % 6]};transform:rotate(${k * 37}deg)"></i>`; }).join('')}</div>`;
export const BUDDY_N = 5;
const slides = () => [
  [`<div class="o-b"><div class="peek">${marco(5, 0, 0)}</div><div class="card">
    <div class="top"><span class="av">${marco(5, 0, 0)}</span>Marco<time>now</time></div>
    <div class="msg"><b>Sam</b> wants to do Gym with you.</div>
    <div class="habit"><span class="ic">${B_GYM}</span><span><b>Gym</b> · 3× a week</span><span class="join">Join</span></div></div></div>`,
   'Do it together', 'Invite a friend. <b>No Marco needed.</b>', ''],
  [bCard(`<div class="chips"><span class="lead">You're ahead · 2–1</span><span class="pf">Sam · 📸 proof</span></div>`, true), 'Side by side', 'One habit, both your weeks.', ''],
  [`<div class="dev2">${marco(1, 0, 0)}<div class="buddy-dot">S</div><div class="ping"><i></i>Sam checked in</div><div class="vs">You <em>2</em> – 1 Sam</div></div>`,
   'Marco keeps score', 'Ahead, he\'s smug. Behind, <b>worried</b>.', 'On both your phones'],
  [bCard(`<div class="stake"><span class="cup">☕</span><div><b>Loser buys coffee</b><span>Agreed by you and Sam</span></div></div><div class="alt">or <b>50 push-ups</b></div>`), 'Play for something', 'Pick a stake. Settle it on Sunday.', ''],
  [`<div class="dev2">${bConfetti()}${marco(5, 0, 0)}<div class="win">YOU WIN</div><div class="vs">You <em>3</em> – 2 Sam</div></div>`, 'Sunday, a winner', 'Marco calls it. Sam owes you a coffee.', ''],
];
const bSlide = ([art, h, p, cap]) => `<section class="sl"><div class="art">${art}</div><i class="gp2"></i><h2>${h}</h2><p>${p}</p><div class="cap">${cap || '&nbsp;'}</div></section>`;
export const buddyFoot = at => at < BUDDY_N - 1
  ? `<button type="button" class="go nx" data-act="bnext">Next</button><div class="quiet">&nbsp;</div>`
  : `<button type="button" class="go" data-act="bwant">I want this</button><div class="quiet"><button type="button" class="lnk" data-act="pgback">Maybe later</button></div>`;
export function buddyHtml(at = 0, got = false) {
  const head = `<div class="wash" style="--mood:${got ? '#2E6B57' : '#3A3340'};--top:${got ? '#1C2A23' : '#1B1419'}"></div>`;
  if (got) return `${head}<div class="bd"><div class="bd-top"><button type="button" class="ib" data-act="pgback" aria-label="Close">${B_X}</button></div>
    <div class="trk"><section class="sl got"><div class="art"><div class="dev2">${marco(5, 0, 0)}</div></div><i class="gp2"></i><h2>Got it!</h2><p>Marco will tell you when it's ready.</p><div class="cap">&nbsp;</div></section></div>
    <div class="bd-foot"><button type="button" class="go" data-act="pgback">Done</button><div class="quiet">&nbsp;</div></div></div>`;
  return `${head}<div class="bd"><div class="bd-top"><button type="button" class="ib" data-act="pgback" aria-label="Close">${B_X}</button><div class="prog">${slides().map((_, j) => `<i class="${j === at ? 'on' : ''}"></i>`).join('')}</div></div>
    <div class="trk" style="transform:translateX(${-at * 100}%)">${slides().map(bSlide).join('')}</div>
    <div class="bd-foot">${buddyFoot(at)}</div></div>`;
}

// Marco's brain: turns everything on this phone into a compact text digest for the chat.
// Reviewed 2026-12-17 by three reviewers (Claude Opus, Fable, adversarial QA); fixes from that review are in here.
//
// Patterns: see the rules above patterns(). Born from OMNI's correlation engine, which showed the same link many
// times, flipped, with no direction. Known-truth suite: tools/brain-truth.mjs (must pass before any change here).
//  - gut is only asked after a rough day, so it's reported as a count, never compared.
//  - belly = a gut note from chat, any day (1 bad, 2 meh, 3 good + a few words). Too irregular for the stats: it goes
//    in the day rows, with what was eaten that day and the day before, so Marco can spot food links himself.
const pad = n => String(n).padStart(2, '0');
export const dk = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// The day starts at 4 AM (Ori, 2026-12-17): something ticked at 1 AM still counts for the day before.
export const DAY_START_H = 4;
export const dayNow = (now = new Date()) => new Date(now.getTime() - DAY_START_H * 3600e3);
export const todayKey = (now = new Date()) => dk(dayNow(now));
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const hm = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const clean = s => String(s).replace(/[\r\n\t]+/g, ' ').replace(/"/g, "'").trim();

function lastDays(n, from = new Date()) {
  const out = [], d = new Date(from);
  for (let i = 0; i < n; i++) { out.push(dk(d)); d.setDate(d.getDate() - 1); }
  return out;                                                     // newest first
}

// Short names for the AI: h1..h6 for habits, t1.. for to-dos. chatAct maps them back.
export function aliases(S) {
  const h = {}, t = {};
  S.habits.forEach((x, i) => { h['h' + (i + 1)] = x.id; });
  S.todos.filter(x => !x.done).slice(0, 30).forEach((x, i) => { t['t' + (i + 1)] = x.id; });
  return { h, t, hOf: id => Object.keys(h).find(k => h[k] === id) };
}

// Seeded random numbers, so the same data always gives the same answer.
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) ^ Math.imul(s ^ (s >>> 13), 3266489917)) >>> 0) / 4294967296; }
// Permutation test. pairs: [groupBool, value, stratum, dayIndex, block]. Returns { p, gap } (gap = with - without).
//  - values are first detrended (centred on their two-week block), so "both slowly got better" isn't a finding;
//  - labels are only shuffled WITHIN a stratum (the control: what already happened, x weekday/weekend), and
//    values are centred on their stratum's mean, so weekends or an earlier cause can't pass as this one;
//  - streaks: if both series run in streaks, neighbouring days aren't separate evidence, so the result is
//    weakened by Bartlett's factor (1 + r1*r2) / (1 - r1*r2) from each series' day-to-day correlation.
const ncdf = z => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2);
  const q = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - q : q; };
const nquant = p => { let lo = -9, hi = 9; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (ncdf(m) < p) lo = m; else hi = m; } return (lo + hi) / 2; };
function lag1(pairs, f) {                                         // day-to-day correlation over consecutive days
  const by = new Map(pairs.map(p => [p[3], f(p)])), x = [], y = [];
  for (const [d, v] of by) if (by.has(d + 1)) { x.push(v); y.push(by.get(d + 1)); }
  if (x.length < 8) return 0;
  const mx = x.reduce((a, b) => a + b) / x.length, my = y.reduce((a, b) => a + b) / y.length;
  let sxy = 0, sxx = 0, syy = 0; x.forEach((v, i) => { sxy += (v - mx) * (y[i] - my); sxx += (v - mx) ** 2; syy += (y[i] - my) ** 2; });
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
}
const centre = (v, keyOf) => { const g = {}; v.forEach((x, i) => (g[keyOf(i)] ??= []).push(i));
  for (const ix of Object.values(g)) { const m = ix.reduce((a, i) => a + v[i], 0) / ix.length; ix.forEach(i => { v[i] -= m; }); } return g; };
function perm(pairs, seed, R = 2000) {
  const v = pairs.map(p => p[1]);
  centre(v, i => pairs[i][4]);                                    // detrend
  const groups = centre(v, i => pairs[i][2]);                     // like with like
  const g = pairs.map(p => p[0]), n1 = g.filter(Boolean).length, tot = v.reduce((a, b) => a + b, 0);
  const gapOf = lab => { let s = 0; lab.forEach((x, i) => { if (x) s += v[i]; }); return s / n1 - (tot - s) / (v.length - n1); };
  const idx = Object.values(groups).filter(ix => ix.length > 1);
  const gap = gapOf(g), obs = Math.abs(gap), r = rng(seed), lab = g.slice();
  let hit = 0;
  for (let k = 0; k < R; k++) {
    for (const ix of idx) for (let a = ix.length - 1; a > 0; a--) { const b = Math.floor(r() * (a + 1)); [lab[ix[a]], lab[ix[b]]] = [lab[ix[b]], lab[ix[a]]]; }
    if (Math.abs(gapOf(lab)) >= obs - 1e-9) hit++;
  }
  let p = (hit + 1) / (R + 1);
  const rr = lag1(pairs, q => q[0] ? 1 : 0) * lag1(pairs, q => q[1]);
  if (rr > 0) p = Math.min(1, 2 * (1 - ncdf(nquant(1 - p / 2) / Math.sqrt((1 + rr) / (1 - rr)))));
  return { p, gap };
}

// Patterns, built to avoid OMNI's problem (the same link shown 4 times, flipped, in an endless loop):
//  1. Forward in time only. A day runs: last night's sleep -> today's habits -> how today went -> tonight's sleep.
//  2. No echoes: each link is checked against what already happened (yesterday's habit, last night's sleep).
//  3. One line per thing you can change (sleep or a habit), listing everything it leads to. Both directions of
//     one link ("sleep -> Gym" and "Gym -> sleep") become one "feeds each other" line, never two.
//  4. Only differences big enough to notice in real life (MIN), and one "start here": the thing that leads to the
//     most. Never "how the day went" as a cause: that's the result we care about, not a lever.
const Q = 0.05;                                                    // false-finding rate (Benjamini-Hochberg)
const MIN = { day: 0.3, sleep: 0.3, habit: 0.2 };                  // smallest difference worth saying (1-3 scale / share)
export function patterns(S, keys, today, raw = false) {
  const past = keys.filter(k => k !== today && S.days[k]);
  const pos = Object.fromEntries(keys.map((k, i) => [k, i]));     // 0 = today, counting back
  const shift = (k, n) => { const d = new Date(k + 'T12:00'); d.setDate(d.getDate() + n); return dk(d); };
  const D = k => S.days[k], done = (k, h) => !!D(k)?.done?.[h.id];
  const we = k => { const w = new Date(k + 'T12:00').getDay(); return w === 0 || w === 6 ? 'we' : 'wd'; };
  const row = (k, x, y, ctl) => [x, y, `${we(k)}:${ctl}`, -pos[k], Math.floor(pos[k] / 14)];
  const cnt = (ks, f) => `${ks.filter(f).length} of ${ks.length}`;
  const habits = S.habits.filter(h => !h.check);
  const tests = [];
  const add = (t, ks, xf, yf, ctl, seed) => {
    const rows = ks.map(k => row(k, xf(k), yf(k), ctl(k)));
    const y = rows.filter(r => r[0]).length;
    if (y < 7 || rows.length - y < 7) return;
    tests.push({ ...t, ks, xf, yf, ctl, seed, ...perm(rows, seed) });
  };
  const withDay = past.filter(k => D(k).day != null), withSleep = past.filter(k => D(k).sleep != null);
  const sleptTonight = past.filter(k => D(shift(k, 1))?.sleep != null);
  // Sleep is compared as "great vs not", or "rough vs not" for someone who rarely sleeps great (Fable round 4).
  const split = withSleep.filter(k => D(k).sleep === 3).length >= 7 ? 3 : 1, good = k => split === 3 ? D(k).sleep === 3 : D(k).sleep !== 1;
  const SL = split === 3 ? 'great sleep' : 'okay-or-better sleep';
  // last night's sleep -> how today went (control: yesterday's day)
  add({ lever: 'sleep', to: 'day' }, withDay.filter(k => D(k).sleep != null), good, k => D(k).day, k => D(shift(k, -1))?.day ?? 'u', 7);
  habits.forEach((h, i) => {
    // last night's sleep -> doing the habit today (control: did it yesterday)
    add({ lever: 'sleep', to: 'habit', h }, withSleep, good, k => done(k, h) ? 1 : 0, k => D(shift(k, -1)) ? +done(shift(k, -1), h) : 'u', 11 + i);
    // habit -> how today went (control: last night's sleep, which could drive both)
    add({ lever: h, to: 'day' }, withDay, k => done(k, h), k => D(k).day, k => D(k).sleep ?? 'u', 31 + i);
    // habit -> tonight's sleep (control: last night's sleep)
    add({ lever: h, to: 'sleep' }, sleptTonight, k => done(k, h), k => D(shift(k, 1)).sleep, k => D(k).sleep ?? 'u', 51 + i);
  });
  // Benjamini-Hochberg across every test, then the "big enough to notice" bar.
  tests.sort((a, b) => a.p - b.p);
  let cut = -1; tests.forEach((t, i) => { if (t.p <= Q * (i + 1) / tests.length) cut = i; });
  const real = tests.filter((t, i) => i <= cut && Math.abs(t.gap) >= MIN[t.to]);
  // Words for one link, with the counts behind it.
  const avg = (ks, f) => ks.reduce((a, k) => a + f(k), 0) / ks.length;
  const say = t => {
    const yes = t.ks.filter(k => t.xf(k)), no = t.ks.filter(k => !t.xf(k)), up = t.gap > 0;
    if (Math.sign(avg(yes, t.yf) - avg(no, t.yf)) !== Math.sign(t.gap)) {     // plain counts point the other way: don't show them
      const by = t.lever === 'sleep' ? 'what happened the day before' : "last night's sleep";
      return `${up ? 'better' : 'worse'} ${t.to === 'day' ? 'days' : t.to === 'sleep' ? 'sleep that night' : `odds of ${t.h.name}`} once ${by} is taken into account (plain counts hide it)`;
    }
    if (t.to === 'habit') return `you did ${t.h.name} ${cnt(yes, k => t.yf(k))} days vs ${cnt(no, k => t.yf(k))} otherwise (${up ? 'more' : 'less'})`;
    const what = t.to === 'day' ? 'days' : 'nights';
    return `${up ? 'better' : 'worse'} ${t.to === 'day' ? (t.lever === 'sleep' ? 'days' : 'days (same day: they go together, which came first is unknown)') : "sleep that night"}: rough ${what} ${cnt(yes, k => t.yf(k) === 1)} vs ${cnt(no, k => t.yf(k) === 1)}, great ${cnt(yes, k => t.yf(k) === 3)} vs ${cnt(no, k => t.yf(k) === 3)}`;
  };
  // Group by lever. Sleep -> habit and habit -> sleep together = one "feeds each other" line under the habit.
  const lines = new Map();
  // "Start here" score: every effect on one 0-1 scale (1-3 ratings / 2), helping or hurting alike; a same-day
  // habit -> day link counts half, since it can't show which came first.
  const size = t => Math.abs(t.gap) / (t.to === 'habit' ? 1 : 2) * (t.to === 'day' && t.lever !== 'sleep' ? 0.5 : 1);
  const put = (key, name, t) => { const L = lines.get(key) ?? { name, parts: [], score: 0, hurts: 0, helps: 0 }; L.parts.push(t); L.score += size(t); L[t.gap > 0 ? 'helps' : 'hurts']++; lines.set(key, L); };
  for (const t of real) {
    if (t.lever === 'sleep' && t.to === 'habit' && real.some(u => u.lever === t.h && u.to === 'sleep')) { put(t.h.id, t.h.name, { ...t, loop: true }); continue; }
    if (t.lever === 'sleep') put('sleep', SL, t); else put(t.lever.id, t.lever.name, t);
  }
  // Chains read in order, as one line: "after great sleep you do Gym more -> on Gym days, better days".
  const one = (name, t) => t.to === 'sleep' ? `${name} -> ${say(t)}` : `${name === SL ? `after ${SL}` : `on ${name} days`}: ${say(t)}`;
  const sl = lines.get('sleep');
  if (sl) sl.parts = sl.parts.map(t => {
    const next = t.to === 'habit' && lines.get(t.h.id);
    if (!next) return t;
    lines.delete(t.h.id); sl.score += next.score;
    return { ...t, ends: next.parts.map(u => u.to), chain: next.parts.map(u => u.loop ? `${t.h.name} and sleep feed each other: after ${SL} ${say(u)}` : one(t.h.name, u)).join('; ') };
  });
  // Drop the direct "sleep -> better days" only if the chain explains it: re-test it among days alike in that habit.
  if (sl) sl.parts = sl.parts.filter(t => {
    if (t.to !== 'day') return true;
    const via = sl.parts.filter(c => c.ends?.includes('day')).map(c => c.h);
    if (!via.length) return true;
    const rows = t.ks.map(k => row(k, t.xf(k), t.yf(k), `${t.ctl(k)}:${via.map(h => +done(k, h)).join('')}`));
    return perm(rows, t.seed + 900).p < 0.10;                      // still there on its own: keep it (lean to keeping)
  });
  const ranked = [...lines.values()].sort((a, b) => b.score - a.score || b.parts.length - a.parts.length);
  if (raw) return { real, split, D };                               // for the What's working page (insights)
  const out = ranked.slice(0, 3).map((L, i) => {
    const loop = L.parts.find(t => t.loop), rest = L.parts.filter(t => !t.loop);
    const bits = rest.map(t => one(L.name, t) + (t.chain ? `, and then ${t.chain}` : ''));
    if (loop) bits.push(`${L.name} and sleep feed each other: after ${SL} ${say(loop)}`);
    return `${i === 0 ? `[strong, start here${L.hurts && !L.helps ? ': cut back' : ''}] ` : '[strong] '}${bits.join('; ')}`;
  });
  if (out.length) return out;
  const hint = tests.find(t => t.p < 0.01 && Math.abs(t.gap) >= MIN[t.to]);   // one weak lead at most, clearly labelled
  return hint ? [`[hint] ${one(hint.lever === 'sleep' ? SL : hint.lever.name, hint)}`] : [];
}

function streak(S, h) {
  let n = 0; const d = dayNow();
  if (!S.days[dk(d)]?.done?.[h.id]) d.setDate(d.getDate() - 1);   // today not done yet doesn't break it
  while (S.days[dk(d)]?.done?.[h.id]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function weekCounts(S, h) {                                        // Mon-Sun: this week so far, last week
  const d = dayNow(), back = (d.getDay() + 6) % 7;
  const n = (from, len) => { let c = 0; for (let i = from; i < from + len; i++) { const x = new Date(d); x.setDate(d.getDate() - i); if (S.days[dk(x)]?.done?.[h.id]) c++; } return c; };
  return `${n(0, back + 1)} this week, ${n(back + 1, 7)} last week`;
}

// Food logged from photos or chat: [{ n, kcal, p }] per day. Returns the day's totals, or null.
const num = v => (Number.isFinite(+v) && +v > 0 ? Math.min(+v, 20000) : 0);       // a broken entry counts as 0, never NaN
const food = D => D?.food?.length ? { kcal: Math.round(D.food.reduce((a, f) => a + num(f.kcal), 0)), p: Math.round(D.food.reduce((a, f) => a + num(f.p), 0)) } : null;
export function digest(S, now = new Date()) {
  S = tidy(structuredClone(S));
  const L = dayNow(now), A = aliases(S), keys = lastDays(42, L), today = dk(L), T = S.days[today] || { done: {}, skip: [] };
  const name = id => S.habits.find(h => h.id === id)?.name ?? (S.gone || []).find(g => g.id === id)?.name;
  const hs = S.habits.map((h, i) => h.check
    ? `h${i + 1}="${clean(h.name)}" (evening "how was today" check-in; it's logged with the day action, not done)`
    : `h${i + 1}="${clean(h.name)}"${h.sub && h.sub !== 'Habit' ? ` (${clean(h.sub)})` : ''}: ${weekCounts(S, h)}, streak ${streak(S, h)}`);
  const todos = Object.entries(A.t).map(([a, id]) => `${a}="${clean(S.todos.find(t => t.id === id).name)}"`);
  const rows = keys.filter(k => k !== today && S.days[k]).map(k => {
    const D = S.days[k], ids = Object.keys(D.done || {}).filter(id => D.done[id]);
    const hab = ids.map(id => A.hOf(id) || (name(id) ? `"${clean(name(id))}"` : null)).filter(Boolean);
    const F = food(D), B = D.belly;
    const ate = (B?.v ?? 3) < 3 || (S.days[dk(new Date(new Date(k + 'T12:00').getTime() + 864e5))]?.belly?.v ?? 3) < 3 ? (D.food || []).map(f => clean(f.n)).slice(0, 5) : [];
    return `${k.slice(5)} ${WD[new Date(k + 'T12:00').getDay()]}${D.sleep != null ? ` s${D.sleep}` : ''}${F ? ` f${F.kcal}/${F.p}` : ''}${D.day != null ? ` d${D.day}` : ''}${D.gut != null ? ` g${D.gut}` : ''}${B ? ` b${B.v}${B.t ? ` "${clean(B.t)}"` : ''}` : ''}${ate.length ? ` ate[${ate.join('; ')}]` : ''} ${hab.length ? hab.join(' ') : '-'}`;
  });
  const openNow = S.habits.filter(h => !h.check && !T.done?.[h.id]).map(h => A.hOf(h.id));
  const later = (T.skip || []).map(id => A.hOf(id)).filter(Boolean);
  const rough = keys.filter(k => k !== today && S.days[k]?.day === 1), gutYes = rough.filter(k => S.days[k].gut === 1).length;
  const p = patterns(S, keys, today);
  return [
    `now ${today} ${WD[L.getDay()]}, clock ${pad(now.getHours())}:${pad(now.getMinutes())} (the day starts at 4 AM), voice=${S.spicy ? 'spicy' : 'nice'}${T.day === 1 ? ', TODAY IS A ROUGH DAY: be kind, no teasing' : ''}`,
    `habits (${S.habits.length} of 6 max): ${hs.join(' · ')}`,
    `today: sleep ${T.sleep ?? '?'}, day ${T.day ?? '?'}${T.gut != null ? `, gut ${T.gut}` : ''}${T.belly ? `, gut note ${T.belly.v}${T.belly.t ? ` "${clean(T.belly.t)}"` : ''}` : ''}; done ${Object.keys(T.done || {}).map(id => A.hOf(id)).filter(Boolean).join(' ') || 'nothing yet'}; open ${openNow.join(' ') || 'none'}${later.length ? `; tapped Later on ${later.join(' ')}` : ''}`,
    `food today: ${T.food?.length ? T.food.map(f => `"${clean(f.n)}" ${num(f.kcal)} kcal ${num(f.p)}g protein`).join(' · ') + ` (total ${food(T).kcal} kcal, ${food(T).p}g protein)` : 'nothing logged'}`,
    `open to-dos in order: ${todos.length ? todos.join(' · ') : 'none'}`,
    `settings: voice ${S.spicy ? 'spicy' : 'nice'}; phone check-ins ${S.nudge?.on ? 'on' : 'off'} at wake=${hm(S.nudge?.wake ?? 510)} mid=${hm(S.nudge?.mid ?? 780)} eve=${hm(S.nudge?.eve ?? 1230)}`,
    `removed habits (history kept, can come back): ${(S.gone || []).map(g => `"${clean(g.name)}"`).join(' ') || 'none'}`,
    `suggested this week (don't offer again): ${(S.offered || []).filter(o => Date.now() - o.at < 7 * 864e5 && !S.habits.some(h => h.name.toLowerCase() === o.n.toLowerCase())).map(o => `"${clean(o.n)}"`).join(' ') || 'none'}`,
    `remembered: ${(S.notes || []).length ? S.notes.map(n => clean(n)).join(' · ') : 'nothing yet'}`,
    `past days, newest first. s = sleep the night before (1 rough, 2 okay, 3 great), d = how the day went (same scale), f = food logged (kcal/protein g, only what was logged), g = after a rough day, was the gut part of it (1 yes, 0 no), b = gut note (1 bad, 2 meh, 3 good) with their words, ate[...] = foods logged that day (shown around bad or meh gut days); then habits ticked; "-" = app opened, nothing ticked. Days not listed = app not opened. Unticked can also mean forgot to tick.`,
    ...(rows.length ? rows : ['(none yet)']),
    `gut: part of ${gutYes} of ${rough.length} rough days; gut notes: ${(() => { const b = keys.filter(k => S.days[k]?.belly); return b.length ? `${b.length} (bad ${b.filter(k => S.days[k].belly.v === 1).length}, meh ${b.filter(k => S.days[k].belly.v === 2).length}, good ${b.filter(k => S.days[k].belly.v === 3).length})` : 'none yet'; })()}`,
    `patterns (forward in time, one line per thing they can change; [strong] = probably real, [hint] = could be coincidence): ${p.length ? '\n' + p.join('\n') : 'not enough data yet'}`,
  ].join('\n');
}

// What's working (Ori, 2026-12-17): the same proven links as the chat's patterns, as numbers for the screen.
// Only links that passed every check above. A habit with none yet is "testing" (about 21 days of data are needed).
export const NEED_DAYS = 21;
export function insights(S, now = new Date()) {
  S = tidy(structuredClone(S));
  const L = dayNow(now), keys = lastDays(42, L), today = dk(L);
  const { real, split, D } = patterns(S, keys, today, true);
  const past = keys.filter(k => k !== today && S.days[k]);
  const share = (ks, f) => ks.length ? ks.filter(f).length / ks.length : 0;
  const goodN = v => split === 3 ? v === 3 : v !== 1;
  const x = r => r >= 1.95 ? `${Math.round(r)}×` : `${r.toFixed(1)}×`;
  // One link as a big number + a few words. Helps: "2×" more good nights/days; or fewer rough ones if that says it better.
  const stat = t => {
    const yes = t.ks.filter(k => t.xf(k)), no = t.ks.filter(k => !t.xf(k));
    const good = t.to === 'sleep' ? goodN : v => v === 3, word = t.to === 'sleep' ? (split === 3 ? 'great nights' : 'good nights') : 'good days';
    const gw = share(yes, k => good(t.yf(k))), gn = share(no, k => good(t.yf(k)));
    const rw = share(yes, k => t.yf(k) === 1), rn = share(no, k => t.yf(k) === 1);
    if (t.gap > 0) {
      if (gn > 0 && gw / gn >= 1.2) return { big: x(gw / gn), small: word };
      if (rw > 0 && rn / rw >= 1.2) return { big: x(rn / rw), small: `fewer rough ${t.to === 'sleep' ? 'nights' : 'days'}` };
      if (gn === 0 && gw > 0) return { big: `${Math.round(gw * 10)} of 10`, small: word };
      return { big: 'Better', small: t.to === 'sleep' ? 'sleep' : 'days' };
    }
    return { big: 'Worse', small: t.to === 'sleep' ? 'sleep' : 'days' };
  };
  const size = t => Math.abs(t.gap) / 2 * (t.to === 'day' ? 0.5 : 1);
  const habits = S.habits.filter(h => !h.check).map(h => {
    const links = real.filter(t => t.lever === h && (t.to === 'sleep' || t.to === 'day')).sort((a, b) => size(b) - size(a));
    const first = past.filter(k => D(k).done?.[h.id]).at(-1);                 // oldest day it was ticked
    const days = first ? past.filter(k => k >= first).length : 0;
    const helps = links.filter(t => t.gap > 0).map(t => t.to === 'sleep' ? 'better sleep' : 'better days');
    const hurts = links.filter(t => t.gap < 0).map(t => t.to === 'sleep' ? 'worse sleep' : 'worse days');
    return { id: h.id, name: h.name, proven: links.length > 0, good: links.length > 0 && links[0].gap > 0, to: links[0]?.to,
      score: links.reduce((a, t) => a + size(t), 0), ...(links.length ? stat(links[0]) : {}), helps, hurts, days };
  }).sort((a, b) => (b.proven - a.proven) || (b.score - a.score) || (b.days - a.days));
  const sd = real.find(t => t.lever === 'sleep' && t.to === 'day' && t.gap > 0);
  // Great nights -> good days: "8 of 10 times" when most are; otherwise how many times likelier ("2× more good days").
  let chain = null;
  if (sd) {
    const gw = share(sd.ks.filter(k => sd.xf(k)), k => sd.yf(k) === 3), gn = share(sd.ks.filter(k => !sd.xf(k)), k => sd.yf(k) === 3);
    const c = gw >= .5 ? { big: `${Math.round(gw * 10)} of 10`, small: 'times' } : gn > 0 && gw / gn >= 1.2 ? { big: x(gw / gn), small: 'more good days' } : { big: 'Better', small: 'days after' };
    chain = { ...c, night: split === 3 ? 'Great' : 'Good' };
  }
  return { habits, chain, days: past.length };
}

// Repair saved data (old versions, a bad backup, a bad AI action): no NaN, no ghosts, nothing that can crash a screen.
export function tidy(x) {
  const ok = (v, a, b) => Number.isInteger(+v) && +v >= a && +v <= b && v !== '' && v != null;
  x.habits = (Array.isArray(x.habits) ? x.habits : []).filter(h => h && h.id != null && String(h.name ?? '').trim()).slice(0, 6);
  x.todos = (Array.isArray(x.todos) ? x.todos : []).filter(t => t && t.id != null && String(t.name ?? '').trim());
  const days = {};
  for (const [k, D] of Object.entries(x.days && typeof x.days === 'object' ? x.days : {})) {
    if (!/^\d{4}-\d\d-\d\d$/.test(k) || !D || typeof D !== 'object') continue;
    D.done = D.done && typeof D.done === 'object' ? D.done : {}; D.skip = Array.isArray(D.skip) ? D.skip : [];
    for (const f of ['sleep', 'day']) if (D[f] != null) { if (ok(D[f], 1, 3)) D[f] = +D[f]; else delete D[f]; }
    if (D.gut != null) { if (ok(D.gut, 0, 1)) D.gut = +D.gut; else delete D.gut; }
    if (D.food != null && !Array.isArray(D.food)) delete D.food;
    days[k] = D;
  }
  x.days = days; return x;
}

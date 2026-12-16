// Marco's brain: turns everything on this phone into a compact text digest for the chat.
// Reviewed 2026-12-17 by three reviewers (Claude Opus, Fable, adversarial QA); fixes from that review are in here.
//
// Patterns: the idea comes from OMNI's correlation engine, made honest for 1-3 taps and small numbers:
//  - only finished days (today is left out), only days the app was opened,
//  - at least 7 days on each side, a seeded permutation test that only compares like with like (weekday vs
//    weekend, same two-week stretch), then Benjamini-Hochberg (q = 0.05) across every test, so running many tests
//    doesn't manufacture "findings",
//  - at most 3 lines, written as counts, tagged [strong] or [hint]. Known-truth suite (tools/brain-truth.mjs): with
//    nothing real a false [strong] shows up for 1-4% of users, traps included; strong real effects are found 97-100%.
//  - gut is only asked after a rough day, so it's reported as a count, never compared.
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
const nextKey = k => { const d = new Date(k + 'T12:00'); d.setDate(d.getDate() + 1); return dk(d); };

// Short names for the AI: h1..h6 for habits, t1.. for to-dos. chatAct maps them back.
export function aliases(S) {
  const h = {}, t = {};
  S.habits.forEach((x, i) => { h['h' + (i + 1)] = x.id; });
  S.todos.filter(x => !x.done).slice(0, 30).forEach((x, i) => { t['t' + (i + 1)] = x.id; });
  return { h, t, hOf: id => Object.keys(h).find(k => h[k] === id) };
}

// Seeded random numbers, so the same data always gives the same answer.
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) ^ Math.imul(s ^ (s >>> 13), 3266489917)) >>> 0) / 4294967296; }
// Two-sided permutation test. pairs: [groupBool, value, stratum, dayIndex].
//  - Labels are only shuffled WITHIN a stratum (weekday/weekend x two-week stretch), and values are centred on
//    their stratum's mean, so "you do X on weekends and weekends are nicer" or "both slowly got better" can't
//    pass as X helping, and a real effect that weekends hide still shows (tools/brain-truth.mjs, traps C, D, F3).
//  - Streaks: if the habit comes in streaks AND the value carries over from day to day, neighbouring days are
//    not separate evidence. The result is weakened by Bartlett's factor (1 + r1*r2) / (1 - r1*r2), from the
//    day-to-day correlation of each series (trap F2).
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
function perm(pairs, seed, R = 2000) {
  const groups = {}; pairs.forEach((p, i) => (groups[p[2]] ??= []).push(i));
  const v = pairs.map(p => p[1]);
  for (const ix of Object.values(groups)) { const m = ix.reduce((a, i) => a + pairs[i][1], 0) / ix.length; ix.forEach(i => { v[i] = pairs[i][1] - m; }); }
  const g = pairs.map(p => p[0]), n1 = g.filter(Boolean).length, tot = v.reduce((a, b) => a + b, 0);
  const gap = lab => { let s = 0; lab.forEach((x, i) => { if (x) s += v[i]; }); return s / n1 - (tot - s) / (v.length - n1); };
  const idx = Object.values(groups).filter(ix => ix.length > 1);
  const obs = Math.abs(gap(g)), r = rng(seed), lab = g.slice();
  let hit = 0;
  for (let k = 0; k < R; k++) {
    for (const ix of idx) for (let a = ix.length - 1; a > 0; a--) { const b = Math.floor(r() * (a + 1)); [lab[ix[a]], lab[ix[b]]] = [lab[ix[b]], lab[ix[a]]]; }
    if (Math.abs(gap(lab)) >= obs - 1e-9) hit++;
  }
  const p = (hit + 1) / (R + 1), rr = lag1(pairs, q => q[0] ? 1 : 0) * lag1(pairs, q => q[1]);
  if (rr <= 0) return p;
  const z = nquant(1 - p / 2) / Math.sqrt((1 + rr) / (1 - rr));
  return Math.min(1, 2 * (1 - ncdf(z)));
}

const Q = 0.05;                                                    // false-finding rate (Benjamini-Hochberg)
export function patterns(S, keys, today) {
  const done = (k, h) => !!S.days[k]?.done?.[h.id];
  const past = keys.filter(k => k !== today && S.days[k]);
  const pos = Object.fromEntries(keys.map((k, i) => [k, i]));               // 0 = today, counting back
  const st = k => { const w = new Date(k + 'T12:00').getDay(); return `${w === 0 || w === 6 ? 'we' : 'wd'}${Math.floor(pos[k] / 14)}`; };
  const tests = [];
  const add = (text, pairs, seed) => {
    const y = pairs.filter(p => p[0]).length, n = pairs.length - y;
    if (y < 7 || n < 7) return;
    tests.push({ text, p: perm(pairs, seed) });
  };
  const LV = ['', 'rough', 'okay', 'great'];
  const share = (ks, f) => `${ks.filter(f).length} of ${ks.length}`;
  S.habits.filter(h => !h.check).forEach((h, i) => {
    // habit -> how the day went (same day)
    const dd = past.filter(k => S.days[k].day != null);
    const dy = dd.filter(k => done(k, h)), dn = dd.filter(k => !done(k, h));
    add(`${h.name}: rough days ${share(dy, k => S.days[k].day === 1)} with it vs ${share(dn, k => S.days[k].day === 1)} without; great days ${share(dy, k => S.days[k].day === 3)} vs ${share(dn, k => S.days[k].day === 3)}`,
      dd.map(k => [done(k, h), S.days[k].day, st(k), -pos[k]]), 11 + i);
    // habit -> the next night's sleep
    const ns = past.filter(k => S.days[nextKey(k)]?.sleep != null);
    const sy = ns.filter(k => done(k, h)), sn = ns.filter(k => !done(k, h)), sl = k => S.days[nextKey(k)].sleep;
    add(`${h.name} -> that night's sleep: rough ${share(sy, k => sl(k) === 1)} with it vs ${share(sn, k => sl(k) === 1)} without; great ${share(sy, k => sl(k) === 3)} vs ${share(sn, k => sl(k) === 3)}`,
      ns.map(k => [done(k, h), sl(k), st(k), -pos[k]]), 31 + i);
    // last night's sleep -> doing the habit (great sleep vs not)
    const ss = past.filter(k => S.days[k].sleep != null);
    const gs = ss.filter(k => S.days[k].sleep === 3), os = ss.filter(k => S.days[k].sleep !== 3);
    add(`after great sleep you did ${h.name} ${share(gs, k => done(k, h))} days vs ${share(os, k => done(k, h))} after ${LV[1]}/${LV[2]} sleep`,
      ss.map(k => [S.days[k].sleep === 3, done(k, h) ? 1 : 0, st(k), -pos[k]]), 51 + i);
  });
  // Benjamini-Hochberg at q = Q; [hint] = p < 0.01 but not strong.
  const m = tests.length;
  tests.sort((a, b) => a.p - b.p);
  let cut = -1; tests.forEach((t, i) => { if (t.p <= Q * (i + 1) / m) cut = i; });
  const strong = tests.filter((t, i) => i <= cut).slice(0, 3).map(t => `[strong] ${t.text}`);
  const hint = tests.find((t, i) => i > cut && t.p < 0.01);     // at most one weak signal, clearly labelled
  return strong.length < 3 && hint ? [...strong, `[hint] ${hint.text}`] : strong;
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

export function digest(S, now = new Date()) {
  const L = dayNow(now), A = aliases(S), keys = lastDays(42, L), today = dk(L), T = S.days[today] || { done: {}, skip: [] };
  const name = id => S.habits.find(h => h.id === id)?.name ?? (S.gone || []).find(g => g.id === id)?.name;
  const hs = S.habits.map((h, i) => h.check
    ? `h${i + 1}="${clean(h.name)}" (evening "how was today" check-in; it's logged with the day action, not done)`
    : `h${i + 1}="${clean(h.name)}"${h.sub && h.sub !== 'Habit' ? ` (${clean(h.sub)})` : ''}: ${weekCounts(S, h)}, streak ${streak(S, h)}`);
  const todos = Object.entries(A.t).map(([a, id]) => `${a}="${clean(S.todos.find(t => t.id === id).name)}"`);
  const rows = keys.filter(k => k !== today && S.days[k]).map(k => {
    const D = S.days[k], ids = Object.keys(D.done || {}).filter(id => D.done[id]);
    const hab = ids.map(id => A.hOf(id) || (name(id) ? `"${clean(name(id))}"` : null)).filter(Boolean);
    return `${k.slice(5)} ${WD[new Date(k + 'T12:00').getDay()]}${D.sleep != null ? ` s${D.sleep}` : ''}${D.day != null ? ` d${D.day}` : ''}${D.gut != null ? ` g${D.gut}` : ''} ${hab.length ? hab.join(' ') : '-'}`;
  });
  const openNow = S.habits.filter(h => !h.check && !T.done?.[h.id]).map(h => A.hOf(h.id));
  const later = (T.skip || []).map(id => A.hOf(id)).filter(Boolean);
  const rough = keys.filter(k => k !== today && S.days[k]?.day === 1), gutYes = rough.filter(k => S.days[k].gut === 1).length;
  const p = patterns(S, keys, today);
  return [
    `now ${today} ${WD[L.getDay()]}, clock ${pad(now.getHours())}:${pad(now.getMinutes())} (the day starts at 4 AM), voice=${S.spicy ? 'spicy' : 'nice'}${T.day === 1 ? ', TODAY IS A ROUGH DAY: be kind, no teasing' : ''}`,
    `habits (${S.habits.length} of 6 max): ${hs.join(' · ')}`,
    `today: sleep ${T.sleep ?? '?'}, day ${T.day ?? '?'}${T.gut != null ? `, gut ${T.gut}` : ''}; done ${Object.keys(T.done || {}).map(id => A.hOf(id)).filter(Boolean).join(' ') || 'nothing yet'}; open ${openNow.join(' ') || 'none'}${later.length ? `; tapped Later on ${later.join(' ')}` : ''}`,
    `open to-dos in order: ${todos.length ? todos.join(' · ') : 'none'}`,
    `settings: voice ${S.spicy ? 'spicy' : 'nice'}; phone check-ins ${S.nudge?.on ? 'on' : 'off'} at wake=${hm(S.nudge?.wake ?? 510)} mid=${hm(S.nudge?.mid ?? 780)} eve=${hm(S.nudge?.eve ?? 1230)}`,
    `removed habits (history kept, can come back): ${(S.gone || []).map(g => `"${clean(g.name)}"`).join(' ') || 'none'}`,
    `remembered: ${(S.notes || []).length ? S.notes.map(n => clean(n)).join(' · ') : 'nothing yet'}`,
    `past days, newest first. s = sleep the night before (1 rough, 2 okay, 3 great), d = how the day went (same scale), g = after a rough day, was the gut part of it (1 yes, 0 no); then habits ticked; "-" = app opened, nothing ticked. Days not listed = app not opened. Unticked can also mean forgot to tick.`,
    ...(rows.length ? rows : ['(none yet)']),
    `gut: part of ${gutYes} of ${rough.length} rough days`,
    `patterns (checked for chance; [strong] = probably real, [hint] = could be coincidence): ${p.length ? '\n' + p.join('\n') : 'not enough data yet'}`,
  ].join('\n');
}

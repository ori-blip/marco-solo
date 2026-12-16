// Marco's brain (small): turns everything on this phone into a compact text digest for the chat.
// Ported idea from OMNI's correlation engine, cut down for 1-3 ratings and a few habits:
// instead of a full Pearson matrix with p-values (needs months of 1-5 data), it compares
// "rating on days you did X vs days you didn't", same day and next day, and only reports a gap
// with at least 4 days on each side. Everything else is raw days, so Marco can check for himself.
const pad = n => String(n).padStart(2, '0');
const dk = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const avg = a => a.reduce((x, y) => x + y, 0) / a.length;

function lastDays(n) {
  const out = [], d = new Date();
  for (let i = 0; i < n; i++) { out.push(dk(d)); d.setDate(d.getDate() - 1); }
  return out;                                                     // newest first
}

// "On days you did Move, your day rating averaged 2.6 vs 1.8 (9 vs 7 days)."
function patterns(S, keys) {
  const habits = S.habits.filter(h => !h.check), out = [];
  const did = (k, h) => !!S.days[k]?.done?.[h.id];
  const next = k => { const d = new Date(k + 'T12:00'); d.setDate(d.getDate() + 1); return dk(d); };
  const test = (label, pairs) => {                               // pairs: [doneBool, value]
    const y = pairs.filter(p => p[0]).map(p => p[1]), n = pairs.filter(p => !p[0]).map(p => p[1]);
    if (y.length < 4 || n.length < 4) return;
    const gap = avg(y) - avg(n);
    if (Math.abs(gap) >= 0.5) out.push(`${label}: ${avg(y).toFixed(1)} with vs ${avg(n).toFixed(1)} without (${y.length}/${n.length} days)`);
  };
  for (const h of habits) {
    const logged = keys.filter(k => S.days[k]);
    test(`${h.name} -> same-day day rating`, logged.filter(k => S.days[k].day != null).map(k => [did(k, h), S.days[k].day]));
    test(`${h.name} -> same-day gut`, logged.filter(k => S.days[k].gut != null).map(k => [did(k, h), S.days[k].gut]));
    test(`${h.name} -> next night's sleep`, logged.filter(k => S.days[next(k)]?.sleep != null).map(k => [did(k, h), S.days[next(k)].sleep]));
    // the other way round: how sleep shapes the day's habits
    const sl = logged.filter(k => S.days[k].sleep != null);
    const good = sl.filter(k => S.days[k].sleep >= 3), bad = sl.filter(k => S.days[k].sleep <= 1);
    if (good.length >= 4 && bad.length >= 4) {
      const r = a => Math.round(100 * a.filter(k => did(k, h)).length / a.length);
      if (Math.abs(r(good) - r(bad)) >= 25) out.push(`${h.name} done ${r(good)}% after great sleep vs ${r(bad)}% after rough sleep`);
    }
  }
  return out;
}

function streak(S, h) {
  let n = 0; const d = new Date();
  if (!S.days[dk(d)]?.done?.[h.id]) d.setDate(d.getDate() - 1);   // today not done yet doesn't break it
  while (S.days[dk(d)]?.done?.[h.id]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

export function digest(S) {
  const now = new Date(), keys = lastDays(42);
  const hs = S.habits.map(h => h.check ? `${h.id}="${h.name}" (the evening "how was today" check-in = day rating)` : `${h.id}="${h.name}"${h.sub && h.sub !== 'Habit' ? ` (${h.sub})` : ''}`);
  const todos = S.todos.filter(t => !t.done).map(t => t.name);
  const rows = keys.filter(k => S.days[k]).map(k => {
    const D = S.days[k], ids = Object.keys(D.done || {}).filter(i => S.habits.some(h => h.id === i));
    return `${k.slice(5)} ${WD[new Date(k + 'T12:00').getDay()]}${D.sleep != null ? ` s${D.sleep}` : ''}${D.day != null ? ` d${D.day}` : ''}${D.gut != null ? ` g${D.gut}` : ''}${ids.length ? ' ' + ids.join(' ') : ''}`;
  });
  const st = S.habits.filter(h => !h.check).map(h => `${h.id} ${streak(S, h)}`).join(', ');
  const p = patterns(S, keys);
  return [
    `now ${dk(now)} ${WD[now.getDay()]} ${pad(now.getHours())}:${pad(now.getMinutes())} · voice=${S.spicy ? 'spicy' : 'nice'}`,
    `habits: ${hs.join(' · ')}`,
    `open to-dos (in order): ${todos.length ? todos.join(' | ') : 'none'}`,
    `streaks (days in a row): ${st || 'none'}`,
    `days, newest first (s=sleep last night 1 rough 2 okay 3 great, d=day rating same scale, g=gut 0 off 1 fine, then habit ids done; missing = not logged):`,
    ...(rows.length ? rows : ['(no days logged yet)']),
    `patterns (early signals, small numbers): ${p.length ? '\n' + p.join('\n') : 'not enough data yet'}`,
  ].join('\n');
}

// Marco's voice (design/solo/VOICE.md): a friend who roasts you but always has your back.
// Spicy by default, Nice in Settings. Never about body, weight or looks; every roast ends on your side.
// A rough "How was today?" turns the roasting off for the rest of the day (see app.js: soft()).

const L = {
  // Title in Marco's big line when a habit is up next. {n} = the habit's name.
  say: {
    // Titles stay one line (about 20 letters). The longer jokes live in toasts and nudges.
    move: { spicy: ['Wanna move? 10 min', 'Gym? Gym. GYM.', 'Push-up? Your turn.', 'Legs. Now. Please.'],
            nice: ['Wanna move? 10 min', 'A little movement?', '10 easy minutes?'] },
    off: { spicy: ['Phone down soon', 'Doomscroll tomorrow', 'I’m yawning. Hint.'],
           nice: ['Phone down soon?', 'Time to wind down'] },
    any: { spicy: ['{n}? Just a bit', '{n}. You want to.', '{n}. No excuses.'],
           nice: ['{n}? Just a bit', 'Time for {n}', '{n}, when ready'] },
  },
  done: { spicy: ['LET’S GOOOOOO', 'Effort? From you? Love it.', 'Okay, show-off. Nice one.', 'Suspiciously productive. Nice.', 'Superhero phase loading…'],
          nice: ['Yes! Nice one', 'Marco is so happy', 'Proud of you'] },
  all: { spicy: ['Clean sweep. Unbearable.', 'Perfect day. Framing it.'],
         nice: ['All done. Perfect day.', 'All done. Rest easy.'] },
  later: { spicy: ['Fair. I’ll be here.', 'Tomorrow-you is mad.', 'Bold strategy. Respect.'],
           nice: ['Okay, later then', 'No rush. I’ll be back.'] },
  todo: { spicy: ['Look at you. Adulting.', 'Crossed off'], nice: ['Done. One less thing.', 'Crossed off'] },
  undo: { spicy: ['Undone. I saw nothing.'], nice: ['Undone'] },
  back: { spicy: ['Ah. The legend returns.', 'YOU’RE BACK. I didn’t cry.'], nice: ['Welcome back!', 'Missed you. Let’s go.'] },
  sleep: [  // answers 1 rough, 2 okay, 3 great
    { spicy: ['Rough night. Easy mode.'], nice: ['Rough night. Go easy.'] },
    { spicy: ['Okay night. We’ll take it.'], nice: ['Okay night. We’ll take it.'] },
    { spicy: ['Great sleep? Show-off.'], nice: ['Great sleep! Love that.'] },
  ],
  day: [
    { spicy: ['Sorry. I’m here.'], nice: ['Sorry. I’m here.'] },
    { spicy: ['Meh days count too.'], nice: ['Meh days count too.'] },
    { spicy: ['Good day? Called it.'], nice: ['Good day! Love that.'] },
  ],
  gut: { spicy: ['Noted. Thanks.'], nice: ['Noted. Thanks.'] },
};

const last = {};
// One line from a list, never the same one twice in a row.
function pick(key, list) {
  if (list.length < 2) return list[0];
  let i;
  do i = Math.floor(Math.random() * list.length); while (i === last[key]);
  last[key] = i;
  return list[i];
}
// A line that stays the same all day for one item (so the title doesn't jump around on every tap).
function steady(seed, list) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) | 0;
  return list[Math.abs(h) % list.length];
}

export function line(key, spicy, i) {
  const set = i == null ? L[key] : L[key][i];
  return pick(key + (i ?? ''), set[spicy ? 'spicy' : 'nice']);
}
// Which set of lines: the built-in Move / Screens off keep theirs until renamed (then h.kind = 'any').
export const kind = h => h.kind ?? (h.id === 'move' || h.id === 'off' ? h.id : 'any');
export function say(h, spicy, day) {
  const set = L.say[kind(h)][spicy ? 'spicy' : 'nice'];
  return steady(day + h.id, set).replace('{n}', h.name);
}

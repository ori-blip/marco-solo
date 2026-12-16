// Chat with Marco (tap Marco). Full screen: back, Marco's live face, messages, "Tell Marco anything…" + mic.
// Each message sends the phone's digest (brain.js) + this session's messages to solo-chat; Marco's actions
// (tick a habit, add a to-do, log sleep...) are applied here on the phone and shown as chips.
// Review fixes (2026-12-17): one message at a time, failed messages aren't resent, only the last 3 hours are sent
// (older turns were already applied), the day is stamped when you hit send, home refreshes even if you left.
import { FN_CHAT } from './config.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const BACK = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="rgba(246,238,243,.8)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>`;
const SEND = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1A1420" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>`;
const MIC = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1A1420" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>`;
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const FAIL = { nokey: 'My brain isn’t switched on yet. Soon!', limit: 'I’m talked out for today. Tomorrow?', down: 'Brain freeze. Try again?', net: 'No signal. Try again?' };
const SESSION = 3 * 3600e3;                                     // older messages stay on screen but aren't sent

let C = null;                                                   // { S, face, apply, save, digest, refresh, el }
let lastSend = 0, busy = false;                                 // busy lives here: leaving and reopening can't double-send

export function openChat(ctx) {
  if (C?.el?.isConnected) return;
  C = { ...ctx };
  ctx.S.chat ??= [];
  const el = document.createElement('div');
  el.className = 'chat'; el.innerHTML = `
    <div class="ch-top"><a class="ch-bk" role="button" aria-label="Back">${BACK}</a><div class="ch-o"></div><div><b>Marco</b><span class="ch-st"></span></div></div>
    <div class="ch-ms"></div>
    <form class="ch-in"><input maxlength="500" autocomplete="off" enterkeyhint="send" placeholder="Tell Marco anything…"><button type="submit" aria-label="Send"></button></form>`;
  document.body.appendChild(el); C.el = el;
  requestAnimationFrame(() => el.classList.add('on'));
  history.pushState({ chat: 1 }, '');
  el.querySelector('.ch-bk').onclick = () => history.back();
  // One-tap suggestion: Marco offers a habit, one tap adds it (Ori, 2026-12-17). Nothing is added without the tap.
  el.querySelector('.ch-ms').onclick = e => {
    const b = e.target.closest('[data-sug]'), m = b && C.S.chat[+b.dataset.sug];
    if (!m?.sug || m.sugDone) return;
    const chip = C.apply({ k: 'habit', v: m.sug, d: 'today', to: '' }, C.today());
    m.sugDone = 1; m.chips = [...(m.chips || []), (chip || '').replace(/^\+ Habit:/, '✓ Added:')];
    C.save(); draw(); C.refresh?.();
  };
  const input = el.querySelector('input'), btn = el.querySelector('button');
  const setBtn = () => { btn.innerHTML = input.value.trim() || !SR ? SEND : MIC; btn.disabled = busy; };
  C.setBtn = setBtn;
  input.oninput = setBtn; setBtn();
  el.querySelector('form').onsubmit = e => {
    e.preventDefault();
    if (busy) return;
    const t = input.value.trim();
    if (!t) { if (SR && Date.now() - lastSend > 800) listen(input, setBtn); return; }
    lastSend = Date.now(); input.value = ''; send(t);
  };
  // Keep the input above the Android keyboard.
  const vv = window.visualViewport;
  if (vv) { const fit = () => { if (!el.isConnected) return vv.removeEventListener('resize', fit); el.style.height = vv.height + 'px'; scrollEnd(); }; vv.addEventListener('resize', fit); fit(); }
  draw();
}

addEventListener('popstate', () => { if (C?.el?.isConnected) close(); });
function close() {
  const el = C.el; C.open = false; el.classList.remove('on');
  el.remove();                                                  // gone at once, so tapping Marco again works
  C.onClose?.();
}

function listen(input, setBtn) {
  const r = new SR(); r.lang = navigator.language || 'en-US'; r.interimResults = true;
  C.el.classList.add('rec'); input.placeholder = 'Listening…';
  r.onresult = e => { input.value = [...e.results].map(x => x[0].transcript).join(''); setBtn(); };
  r.onend = () => { C.el.classList.remove('rec'); input.placeholder = 'Tell Marco anything…'; if (input.value.trim()) C.el.querySelector('form').requestSubmit(); };
  r.onerror = () => r.stop();
  r.start();
}

const same = (a, b) => String(a).toLowerCase().replace(/[^a-z0-9]+/g, '') === String(b).toLowerCase().replace(/[^a-z0-9]+/g, '');
const recent = (S, n) => (S.offered || []).some(o => same(o.n, n) && Date.now() - o.at < 7 * 864e5);   // offered this week already
const scrollEnd = () => { const ms = C?.el?.querySelector('.ch-ms'); if (ms) ms.scrollTop = ms.scrollHeight; };
function draw() {
  const { S, el } = C;
  if (!el.isConnected) return;
  el.querySelector('.ch-o').innerHTML = C.face();
  el.querySelector('.ch-st').textContent = busy ? 'typing…' : 'Here for you';
  const hello = !S.chat.length ? `<div class="ch-m ch-mc">${S.spicy ? 'Spill. What happened today?' : 'Hi! How’s today going?'}<span class="ch-hint">Try “did gym” or “why am I tired?”</span><span class="ch-hint">I read your Marco data to answer. Marco’s cloud saves nothing.</span></div>` : '';
  el.querySelector('.ch-ms').innerHTML = hello + S.chat.map((m, i) =>
    `<div class="ch-m ${m.r === 'u' ? 'ch-me' : 'ch-mc'}${m.err ? ' ch-err' : ''}">${esc(m.t)}${(m.chips || []).map(c => `<span class="ch-tag${c.startsWith('Couldn’t') ? ' no' : ''}">${esc(c)}</span>`).join('')}${m.sug && !m.sugDone ? `<a class="ch-try" data-sug="${i}" role="button">＋ Try “${esc(m.sug)}”</a>` : ''}</div>`).join('')
    + (busy ? '<div class="ch-m ch-mc ch-dots"><i></i><i></i><i></i></div>' : '');
  C.setBtn?.(); scrollEnd();
}

async function send(t) {
  const { S } = C, at = Date.now(), dayKey = C.today();   // the day you meant, even if the reply lands after midnight
  const mine = { r: 'u', t, at };
  S.chat.push(mine);
  busy = true; draw();
  const A = C.aliases();                                      // the names Marco sees in this digest
  const msgs = S.chat.filter(m => !m.err && (m.at ?? 0) > at - SESSION).slice(-8).map(m => ({ r: m.r, t: m.t }));
  let out;
  try {
    const r = await fetch(FN_CHAT, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: C.key },
      body: JSON.stringify({ secret: S.secret, data: C.digest(), msgs }) });
    out = await r.json().catch(() => ({ error: 'down' }));
  } catch { out = { error: 'net' }; }
  busy = false;
  if (out?.error || typeof out?.reply !== 'string') {
    mine.err = 1;                                                // this message is not sent again
    S.chat.push({ r: 'm', t: FAIL[out?.error] || FAIL.down, err: 1, at: Date.now() });
  } else {
    const chips = (out.actions || []).map(a => C.apply(a, dayKey, A)).filter(Boolean);
    const sug = typeof out.suggest?.name === 'string' ? out.suggest.name.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 38) : '';
    const fresh = sug && S.habits.length < 6 && !S.habits.some(h => same(h.name, sug)) && !recent(S, sug);
    if (fresh) S.offered = [...(S.offered || []), { n: sug, at: Date.now() }].slice(-20);
    S.chat.push({ r: 'm', t: out.reply, chips, at: Date.now(), ...(fresh ? { sug } : {}) });
  }
  S.chat = S.chat.slice(-60);
  C.save(); draw();
  if (!C.el.isConnected) C.refresh?.();                          // left the chat before the reply: update home
}

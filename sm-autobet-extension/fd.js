// On FanDuel: when the extension sends a Sharp Money bet (after opening its add-to-slip link), this
// checks the slip holds ONLY that bet at the alert price or better, types the stake, counts down
// (Cancel stops it), then presses Place bet. Any doubt -> it skips and leaves the slip alone.
(() => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const visible = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
  const enabled = el => !el.disabled && el.getAttribute('aria-disabled') !== 'true';
  const label = el => (el.innerText || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
  const PLACE = /^(place\b|bet \$|place bet)/i, SKIP = /(remove|clear|cancel|share|login|log in|deposit)/i;
  const MULTI = /(place\s+[2-9]\d*\s+bets\b|\b[2-9]\d*\s+bets\b(?!\S*\$)|parlay|same game|sgp)/i;   // "Place 2 bets" -- never the $ in "Place $60 bet"
  const centsOf = a => a < 0 ? -a - 100 : 100 - a;
  const am = p => (p > 0 ? '+' : '') + p;

  let bar = null;
  function show(html, color) {
    if (!bar) { bar = document.createElement('div'); bar.style.cssText = 'position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:2147483647;padding:10px 16px;border-radius:12px;font:700 14px system-ui,sans-serif;color:#fff;box-shadow:0 6px 24px rgba(0,0,0,.4);display:flex;gap:12px;align-items:center'; }
    if (!bar.isConnected) document.body.appendChild(bar);
    bar.style.display = 'flex'; bar.style.background = color || '#1e293b'; bar.innerHTML = html;
  }
  const hideLater = ms => setTimeout(() => { if (bar) bar.style.display = 'none'; }, ms);

  // FanDuel's "Place $60 bet / TO WIN: $44.12" isn't always a <button>: take a real button if there is one, else the smallest
  // clickable box whose text starts with "Place" (the click bubbles up to FanDuel's handler)
  const placeBtn = () => {
    const ok = el => visible(el) && enabled(el) && PLACE.test(label(el)) && !SKIP.test(label(el)) && label(el).length < 80;
    const b = [...document.querySelectorAll('button, [role="button"]')].find(ok); if (b) return b;
    const c = [...document.querySelectorAll('a, div, span, p')].filter(ok); if (!c.length) return null;
    c.sort((x, y) => { const rx = x.getBoundingClientRect(), ry = y.getBoundingClientRect(); return rx.width * rx.height - ry.width * ry.height; });
    const leaf = c[0]; let el = leaf;   // climb to the clickable box (pointer cursor) around that text
    for (let i = 0; i < 5 && el.parentElement; i++) { if (getComputedStyle(el).cursor === 'pointer') return el; el = el.parentElement; }
    return leaf; };
  // every input on the page, shadow DOM included
  const allInputs = () => { const out = [], walk = root => { root.querySelectorAll('input').forEach(i => out.push(i)); root.querySelectorAll('*').forEach(el => { if (el.shadowRoot) walk(el.shadowRoot); }); }; walk(document); return out; };
  const typable = i => visible(i) && !i.disabled && !i.readOnly && /^(text|number|tel|)$/i.test(i.type || '') && !/search|email|user|pass|promo|code|zip/i.test([i.placeholder, i.getAttribute('aria-label'), i.name, i.id, i.autocomplete].join(' '));
  // the stake box(es) for THIS bet: typable inputs whose surrounding box names the player
  const stakeInputs = last => allInputs().filter(typable).filter(i => slipOf(i, last, 9));
  const describe = () => allInputs().filter(i => visible(i)).slice(0, 6).map(i => `[${i.type || 'text'}${i.placeholder ? ' "' + i.placeholder + '"' : ''}${i.getAttribute('aria-label') ? ' aria "' + i.getAttribute('aria-label') + '"' : ''}${i.inputMode ? ' ' + i.inputMode : ''}${i.disabled ? ' disabled' : ''}${i.readOnly ? ' readonly' : ''}]`).join(' ') || 'no inputs';
  function slipOf(inp, last, depth = 14) {   // nearest box around the stake input that names the player (never the page itself or our own banner)
    let el = inp; for (let i = 0; i < depth && el && el !== document.body && el !== document.documentElement; i++, el = el.parentElement) {
      if (bar && el.contains(bar)) return null; if (last && (el.innerText || '').toLowerCase().includes(last)) return el; } return null; }
  function priceIn(el) {
    const txt = (el.innerText || '').replace(/\u2212/g, '-');
    const m = txt.match(/(?:^|[^\d.,$])([+-]\d{3,5}(?![\d.,])|EVEN|EVS)/im); if (!m) return null;   // odds glued to text too ("Threes-132")
    return /^EV/i.test(m[1]) ? 100 : Number(m[1]);
  }
  function typeStake(inp, v) {
    inp.focus();
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(inp, ''); inp.dispatchEvent(new Event('input', { bubbles: true }));
    setter.call(inp, String(v)); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true }));
  }

  async function placeBet(bet, cfg) {
    const what = `${bet.player} ${bet.side === 'over' ? 'o' : bet.side === 'under' ? 'u' : ''}${bet.line ?? ''} ${bet.market} (alert ${am(bet.price)})`;
    const skip = reason => { show(`🤖 Skipped: ${what} — ${reason}`, '#b91c1c'); hideLater(8000); return { status: 'skipped', reason }; };
    show(`🤖 Auto-bet: loading ${what}…`);
    // signed out? (a Log in / Join button showing, or FanDuel's login screen) -> tell the extension, it switches off
    const loggedOut = () => [...document.querySelectorAll('button, a, [role="button"]')].some(el => visible(el) && /^(log ?in|sign ?in|login|log in to bet|join now)$/i.test(label(el)))
      || /please log ?in|log in to (place|continue|bet)|session (has )?expired/i.test((document.body.innerText || '').slice(0, 20000));
    await sleep(1500);
    if (loggedOut()) { show(`🔒 FanDuel is signed out — auto-bet turned OFF. Log in, then turn it back on.`, '#b91c1c'); return { status: 'loggedout', reason: 'signed out' }; }
    // 1) the slip: exactly one stake box, the bet's player in it, a single-bet Place button
    const last = String(bet.player || '').trim().split(/\s+/).pop().toLowerCase();
    let inputs = null;
    for (let i = 0; i < 60; i++) { const s = stakeInputs(last); if (s.length) { inputs = s; break; } await sleep(500); }   // up to 30s (location check)
    if (!inputs) { if (loggedOut()) { show(`🔒 FanDuel is signed out — auto-bet turned OFF.`, '#b91c1c'); return { status: 'loggedout', reason: 'signed out' }; }
      return skip(`couldn't find the stake box — inputs seen: ${describe()}${document.querySelectorAll('iframe').length ? ' · ' + document.querySelectorAll('iframe').length + ' iframe(s)' : ''}`); }
    if (inputs.length !== 1) return skip('slip has other bets in it — clear it');
    const inp = inputs[0];
    const slip = slipOf(inp, last); if (!slip) return skip('that bet is not in the slip');
    const okPrice = () => { const p = priceIn(slip); if (p == null) return { ok: false, why: "couldn't read the slip price" };
      // OK at the price Sharp Money showed (plus the cents you allow) -- and, for a borrowed play, down to 10c worse than the book it borrows
      const lim = Math.max(centsOf(bet.price) + (Number(cfg.centsWorse) || 0), bet.floorC != null ? Number(bet.floorC) : -1e9);
      return centsOf(p) <= lim ? { ok: true, p } : { ok: false, why: `price moved to ${am(p)}` }; };
    let pc = okPrice(); if (!pc.ok) return skip(pc.why);
    // 2) stake
    typeStake(inp, cfg.stake); await sleep(400);
    let btn = null; for (let i = 0; i < 10 && !btn; i++) { btn = placeBtn(); if (!btn) await sleep(300); }
    if (!btn) return skip('no Place button');
    if (MULTI.test(label(btn))) return skip(`slip reads "${label(btn).slice(0, 40)}"`);
    // 3) countdown you can cancel (price re-checked every second)
    let cancelled = false;
    for (let s = Math.max(0, Math.round(Number(cfg.delaySec) || 0)); s > 0; s--) {
      show(`🤖 Betting $${cfg.stake} on ${what} at ${am(pc.p)} in ${s}s <button id="smabX" style="padding:6px 12px;border-radius:8px;border:0;background:#fff;color:#111;font-weight:800;cursor:pointer">Cancel</button>`, '#0f766e');
      document.getElementById('smabX').onclick = () => { cancelled = true; };
      for (let k = 0; k < 10 && !cancelled; k++) await sleep(100);
      if (cancelled) return skip('cancelled by you');
      pc = okPrice(); if (!pc.ok) return skip(pc.why);
    }
    btn = placeBtn(); if (!btn || MULTI.test(label(btn))) return skip('Place button changed');
    const restore = async () => {};   // FanDuel's Accept odds movements switch is left exactly as you set it
    pc = okPrice(); if (!pc.ok) return skip(pc.why);   // last price check right before pressing
    // press Enter in the stake box, like you do (your Enter extension / FanDuel presses Place); only if nothing happened
    // after 3s does it click the Place button itself -- never both
    const enter = t => inp.dispatchEvent(new KeyboardEvent(t, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
    // Only clicks Place itself if Enter changed NOTHING on the page for 4s (no receipt, no spinner, no slip change) --
    // if anything moved at all, the bet may be in, and it is never pressed a second time.
    const snap = () => (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 30000);
    const before = snap();
    inp.focus(); enter('keydown'); enter('keypress'); enter('keyup');
    let changed = false; for (let i = 0; i < 8 && !changed; i++) { await sleep(500); changed = snap() !== before; }
    if (!changed) { const b2 = placeBtn(); if (b2 && !MULTI.test(label(b2))) b2.click(); }
    // 4) confirmation (a price-change prompt is never accepted)
    for (let i = 0; i < 24; i++) {
      await sleep(500);
      const body = (document.body.innerText || '').slice(0, 20000).replace(/accept odds movements?/ig, '');   // the slip's own setting, not a prompt
      if (/(odds|price|line)s? (have |has )?(changed|moved)|accept (new )?(odds|price|changes)\b/i.test(body)) { await restore(); show(`⚠️ FanDuel flagged a price change on ${what} — check the slip`, '#a16207'); hideLater(10000); return { status: 'pending', reason: 'FanDuel flagged a price change after Place — check FanDuel', got: pc.p, stake: cfg.stake }; }
      if (/bets? placed|placed successfully|bet receipt|(bet|wager) (has been |was |is )?(placed|accepted|confirmed)|successfully placed/i.test(body)) { await restore(); show(`✅ Placed $${cfg.stake}: ${what} at ${am(pc.p)}`, '#15803d'); hideLater(8000); return { status: 'placed', got: pc.p, stake: cfg.stake }; }
    }
    await restore(); show(`🤖 Pressed Place on ${what} — check FanDuel to confirm`, '#a16207'); hideLater(10000);
    return { status: 'pending', reason: 'pressed Place, no receipt seen', got: pc.p, stake: cfg.stake };
  }

  chrome.runtime.onMessage.addListener((msg, _s, reply) => {
    if (!msg || msg.type !== 'placeBet') return;
    placeBet(msg.bet, msg.cfg).then(reply, e => reply({ status: 'skipped', reason: 'error: ' + (e && e.message) }));
    return true;
  });
})();

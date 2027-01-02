// SM Auto-Bet: one bet at a time. Sharp Money alert -> checks (on, not already bet, daily cap) -> FanDuel tab
// opens the bet's add-to-slip link -> fd.js checks the price, types the stake, counts down, presses Place.
const DEF = { on: false, stake: 60, dailyMax: 600, delaySec: 5, centsWorse: 0, maxAgeSec: 300, gapSec: 120 };
const get = k => new Promise(r => chrome.storage.local.get(k, v => r(v)));
const set = o => new Promise(r => chrome.storage.local.set(o, r));
const etDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
let queue = [], busy = false, current = null; const latest = {}, quietLogged = {};
const RETRY_MS = 3 * 60e3;   // a play it skipped (price, slip...) is tried again 3 min later if it's still a play
const unmark = async id => { const d = (await get('done')).done || {}; d[id] = 0; await set({ done: d }); };
// ON / OFF is yours alone: stays on until you tap it off (Sharp Money's own time windows decide what gets sent).
// The one exception: FanDuel signed out -> it turns itself off and tells you, so nothing piles up.
async function isOn() { const { abOn = false } = await get('abOn'); paintBadge(abOn); return abOn; }
async function paintBadge(on) { const { abOut = false } = await get('abOut');
  chrome.action.setBadgeText({ text: on ? 'ON' : abOut ? 'OUT' : '' }); chrome.action.setBadgeBackgroundColor({ color: on ? '#16a34a' : '#dc2626' }); }
chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && (ch.abOn || ch.abOut)) isOn(); });
chrome.runtime.onStartup.addListener(() => isOn());
chrome.runtime.onInstalled.addListener(() => isOn());
async function signedOut(smTab, base) {
  await set({ abOn: false, abOut: true });
  await log({ ...base, status: 'skipped', reason: 'FanDuel is signed out — auto-bet turned OFF. Log back in, then turn it on.' }, smTab);
  try { chrome.notifications.create('smabOut', { type: 'basic', iconUrl: 'icon.png', title: 'SM Auto-Bet turned OFF', message: 'FanDuel signed you out. Log back in, then turn auto-bet on again.', priority: 2 }); } catch (e) {}
  queue.length = 0;
}

async function log(entry, smTab) {
  const { abLog = [] } = await get('abLog');
  abLog.unshift({ ...entry, t: Date.now() }); await set({ abLog: abLog.slice(0, 200) });
  if (smTab != null) chrome.tabs.sendMessage(smTab, { type: 'smResult', result: entry }).catch(() => {});
}

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg && msg.type === 'smBet') {   // Sharp Money re-posts every live play each scan: keep ONE queue entry per play, with its latest price
    const b = msg.bet; latest[b.id] = b;
    if (!queue.some(q => q.bet.id === b.id) && current !== b.id) queue.push({ bet: b, smTab: sender.tab && sender.tab.id });
    run(); }
});

async function fdTab() {
  const tabs = await chrome.tabs.query({ url: ['https://*.sportsbook.fanduel.com/*', 'https://sportsbook.fanduel.com/*'] });
  return tabs[0] || null;
}
function waitLoaded(tabId, ms = 20000) {
  return new Promise(res => {
    const t = setTimeout(() => { chrome.tabs.onUpdated.removeListener(fn); res(false); }, ms);
    function fn(id, info) { if (id === tabId && info.status === 'complete') { clearTimeout(t); chrome.tabs.onUpdated.removeListener(fn); res(true); } }
    chrome.tabs.onUpdated.addListener(fn);
  });
}
async function ask(tabId, msg) {   // the page's script may need a moment after load
  for (let i = 0; i < 20; i++) {
    try { return await chrome.tabs.sendMessage(tabId, msg); } catch (e) { await new Promise(r => setTimeout(r, 500)); }
  }
  return { status: 'skipped', reason: 'FanDuel page did not answer' };
}

async function run() {
  if (busy) return; busy = true;
  try {
    while (queue.length) {
      let { bet, smTab } = queue.shift(); bet = latest[bet.id] || bet;
      const manual = /\|m\d+$/.test(bet.id);
      const cfg = { ...DEF, ...(await get('cfg')).cfg };
      const base = { id: bet.id, player: bet.player, side: bet.side, line: bet.line, market: bet.market, price: bet.price, via: bet.via || null, money: bet.money ?? null };
      if (!(await isOn())) { if (manual) await log({ ...base, status: 'skipped', reason: 'auto-bet is off' }, smTab); continue; }
      if (Date.now() - (bet.at || 0) > cfg.maxAgeSec * 1000) continue;   // stale copy: Sharp Money re-posts it next scan if it's still a play
      const { done = {}, retry = {} } = await get(['done', 'retry']);
      if (done[bet.id]) continue;                                   // each play bets once, ever
      if ((retry[bet.id] || 0) > Date.now()) continue;              // skipped recently: wait for the retry time
      const day = etDay(), { spent = {} } = await get('spent');
      if ((spent[day] || 0) + cfg.stake > cfg.dailyMax) { if (!quietLogged[day + bet.id]) { quietLogged[day + bet.id] = 1; await log({ ...base, status: 'skipped', reason: `daily max $${cfg.dailyMax} reached` }, smTab); } continue; }
      const sig = `${day}|${bet.player}|${bet.side}|${bet.line}|${bet.market}`.toLowerCase();
      const { sigs = {} } = await get('sigs');
      if (sigs[sig]) { if (manual) await log({ ...base, status: 'skipped', reason: 'already bet this today' }, smTab); continue; }
      current = bet.id; sigs[sig] = Date.now(); await set({ sigs });   // marked before betting, cleared only if it's skipped before Place
      // gap between bets: wait until gapSec after the last bet it placed (the price is re-checked when it's this bet's turn)
      const { lastBetAt = 0 } = await get('lastBetAt'), wait = lastBetAt + cfg.gapSec * 1000 - Date.now();
      if (wait > 0) {
        await new Promise(r => setTimeout(r, wait));
        bet = latest[bet.id] || bet;   // freshest price Sharp Money sent while it waited
        if (!(await isOn())) { current = null; continue; }
        if (Date.now() - (bet.at || 0) > cfg.maxAgeSec * 1000) { current = null; continue; }   // no longer a play (SM stopped sending it)
      }
      done[bet.id] = Date.now(); await set({ done });                // marked before betting: a crash can't cause a second bet

      let tab = await fdTab();
      if (tab) await chrome.tabs.update(tab.id, { url: bet.url });
      else tab = await chrome.tabs.create({ url: bet.url, active: false });
      await waitLoaded(tab.id);
      const r = await ask(tab.id, { type: 'placeBet', bet, cfg });
      current = null;
      if (r.status === 'loggedout') { await unmark(bet.id); await signedOut(smTab, base); continue; }
      if (r.status === 'skipped' || r.status === 'loggedout') { const s4 = (await get('sigs')).sigs || {}; s4[sig] = 0; await set({ sigs: s4 }); }
      if (r.status === 'skipped') { await unmark(bet.id); const r2 = (await get('retry')).retry || {}; r2[bet.id] = Date.now() + RETRY_MS; await set({ retry: r2 }); }
      if (r.status === 'placed' || r.status === 'pending') { const s3 = (await get('sigs')).sigs || {}; s3[sig] = Date.now(); await set({ lastBetAt: Date.now(), sigs: s3 }); }
      if (r.status === 'placed' || r.status === 'pending') { const s2 = (await get('spent')).spent || {}; s2[day] = (s2[day] || 0) + cfg.stake; await set({ spent: s2 }); }
      await log({ ...base, ...r }, smTab);
    }
  } finally { busy = false; }
}

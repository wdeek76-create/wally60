// SM Auto-Bet: one bet at a time. Sharp Money alert -> checks (on, not already bet, daily cap) -> FanDuel tab
// opens the bet's add-to-slip link -> fd.js checks the price, types the stake, counts down, presses Place.
const DEF = { on: false, stake: 60, dailyMax: 600, delaySec: 5, centsWorse: 0, maxAgeSec: 300, gapSec: 120 };
const get = k => new Promise(r => chrome.storage.local.get(k, v => r(v)));
const set = o => new Promise(r => chrome.storage.local.set(o, r));
const etDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
let queue = [], busy = false;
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
  if (msg && msg.type === 'smBet') { queue.push({ bet: msg.bet, smTab: sender.tab && sender.tab.id }); run(); }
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
      const { bet, smTab } = queue.shift();
      const cfg = { ...DEF, ...(await get('cfg')).cfg };
      const base = { id: bet.id, player: bet.player, line: bet.line, market: bet.market, price: bet.price };
      if (!(await isOn())) { await log({ ...base, status: 'skipped', reason: 'auto-bet is off' }, smTab); continue; }
      if (Date.now() - (bet.at || 0) > cfg.maxAgeSec * 1000) { await log({ ...base, status: 'skipped', reason: 'alert too old' }, smTab); continue; }
      const { done = {} } = await get('done');
      if (done[bet.id]) continue;                                   // each alert bets once, ever
      const day = etDay(), { spent = {} } = await get('spent');
      if ((spent[day] || 0) + cfg.stake > cfg.dailyMax) { await log({ ...base, status: 'skipped', reason: `daily max $${cfg.dailyMax} reached` }, smTab); continue; }
      // gap between bets: wait until gapSec after the last bet it placed (the price is re-checked when it's this bet's turn)
      const { lastBetAt = 0 } = await get('lastBetAt'), wait = lastBetAt + cfg.gapSec * 1000 - Date.now();
      if (wait > 0) {
        if (Date.now() + wait - (bet.at || 0) > cfg.maxAgeSec * 1000) { await log({ ...base, status: 'skipped', reason: `would be ${Math.round((Date.now() + wait - bet.at) / 1000)}s old after the gap between bets` }, smTab); continue; }
        await new Promise(r => setTimeout(r, wait));
        if (!(await isOn())) { await log({ ...base, status: 'skipped', reason: 'turned off while waiting' }, smTab); continue; }
      }
      done[bet.id] = Date.now(); await set({ done });                // marked before betting: a crash can't cause a second bet

      let tab = await fdTab();
      if (tab) await chrome.tabs.update(tab.id, { url: bet.url });
      else tab = await chrome.tabs.create({ url: bet.url, active: false });
      await waitLoaded(tab.id);
      const r = await ask(tab.id, { type: 'placeBet', bet, cfg });
      if (r.status === 'loggedout') { await signedOut(smTab, base); continue; }
      if (r.status === 'placed' || r.status === 'pending') await set({ lastBetAt: Date.now() });
      if (r.status === 'placed' || r.status === 'pending') { const s2 = (await get('spent')).spent || {}; s2[day] = (s2[day] || 0) + cfg.stake; await set({ spent: s2 }); }
      await log({ ...base, ...r }, smTab);
    }
  } finally { busy = false; }
}

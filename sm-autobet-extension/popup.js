const DEF = { on: false, stake: 60, dailyMax: 600, delaySec: 5, centsWorse: 0, maxAgeSec: 90 };
const etDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
const $ = id => document.getElementById(id);
chrome.storage.local.get(['cfg', 'abLog', 'spent'], ({ cfg = {}, abLog = [], spent = {} }) => {
  const c = { ...DEF, ...cfg };
  const paint = () => { $('on').textContent = c.on ? 'ON — betting alerts (tap to stop)' : 'OFF — tap to start'; $('on').style.background = c.on ? '#16a34a' : '#475569'; };
  ['stake', 'dailyMax', 'delaySec', 'centsWorse'].forEach(k => { $(k).value = c[k]; $(k).onchange = () => { const v = Number($(k).value); if (!isNaN(v) && v >= 0) { c[k] = v; chrome.storage.local.set({ cfg: c }); } }; });
  $('on').onclick = () => { c.on = !c.on; chrome.storage.local.set({ cfg: c }); paint(); };
  paint();
  $('today').textContent = `Today: $${spent[etDay()] || 0} of $${c.dailyMax} bet`;
  const am = p => (p > 0 ? '+' : '') + p;
  $('log').innerHTML = abLog.slice(0, 25).map(x => `<div>${x.status === 'placed' ? '✅' : x.status === 'pending' ? '⏳' : '⏭'} ${new Date(x.t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} ${x.player || ''} ${x.line ?? ''} ${x.market || ''}${x.got != null ? ' @ ' + am(x.got) : ''}${x.reason ? ' — ' + x.reason : ''}</div>`).join('') || '<div class="dim">No bets yet.</div>';
});

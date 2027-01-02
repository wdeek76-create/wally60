// On the Sharp Money page: passes its FanDuel alerts to the extension, the results back to the page,
// and shows a small "🤖 Auto-bet" pill bottom-right so you can SEE the page is linked (and ON / OFF).
(() => {
  const isSM = () => !!document.getElementById('smMain') || /sharp money/i.test(document.title || '');
  let pill = null;
  function paint(on, out, note) {
    if (!isSM() || !document.body) return;
    if (!pill) { pill = document.createElement('div'); pill.style.cssText = 'position:fixed;right:10px;bottom:10px;z-index:2147483647;padding:5px 10px;border-radius:999px;font:800 11px system-ui,sans-serif;color:#fff;pointer-events:none;opacity:.92;max-width:60vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis'; }
    if (!pill.isConnected) document.body.appendChild(pill);
    pill.style.background = on ? '#16a34a' : out ? '#dc2626' : '#475569';
    pill.textContent = `🤖 Auto-bet linked · ${on ? 'ON' : out ? 'OFF (FanDuel signed out)' : 'OFF'}${note ? ' · ' + note : ''}`;
  }
  let last = '';
  const refresh = () => chrome.storage.local.get(['abOn', 'abOut'], v => paint(!!v.abOn, !!v.abOut, last));
  chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && (ch.abOn || ch.abOut)) refresh(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(refresh, 500)); else setTimeout(refresh, 500);
  setInterval(refresh, 5000);

  window.addEventListener('message', ev => {
    if (ev.source !== window || !ev.data || !ev.data.smAutoBet) return;
    const b = ev.data.smAutoBet; last = `got ${b.player} ${b.line ?? ''}`; refresh();
    try { chrome.runtime.sendMessage({ type: 'smBet', bet: b }); } catch (e) { last = 'extension reloaded — refresh this page'; refresh(); }
  });
  chrome.runtime.onMessage.addListener(msg => {
    if (msg && msg.type === 'smResult') { const r = msg.result || {}; last = `${r.status === 'placed' ? '✅' : r.status === 'pending' ? '⏳' : '⏭'} ${r.player || ''} ${r.reason || ''}`.trim(); refresh(); window.postMessage({ smAutoBetResult: r }, '*'); }
  });
})();

// On the Sharp Money page: passes its FanDuel alerts to the extension, and the results back to the page.
window.addEventListener('message', ev => {
  if (ev.source !== window || !ev.data || !ev.data.smAutoBet) return;
  try { chrome.runtime.sendMessage({ type: 'smBet', bet: ev.data.smAutoBet }); } catch (e) {}
});
chrome.runtime.onMessage.addListener(msg => {
  if (msg && msg.type === 'smResult') window.postMessage({ smAutoBetResult: msg.result }, '*');
});

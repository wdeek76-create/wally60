// Runs on the NBA blender page. A bridge and nothing else: the blender asks for the RG / Tabs lineups, this passes the request to the
// background script, and hands the page text back. It reads nothing from the blender page itself.
(function () {
  const alive = () => { try { return !!(chrome.runtime && chrome.runtime.id); } catch (e) { return false; } };
  const hello = () => { if (alive()) window.postMessage({ type: "psx-hello", version: chrome.runtime.getManifest().version }, location.origin); };
  window.addEventListener("message", ev => {
    if (ev.source !== window || !ev.data || typeof ev.data !== "object") return;
    const m = ev.data;
    if (m.type === "psx-ping") { hello(); return; }
    if (m.type !== "psx-lineups-request") return;
    const back = r => window.postMessage(Object.assign({ type: "psx-lineups-result", id: m.id }, r || {}), location.origin);
    if (!alive()) { back({ rg: { err: "extension was updated: refresh this page" }, tabs: { err: "extension was updated: refresh this page" } }); return; }
    try { chrome.runtime.sendMessage({ type: "psx-lineups" }, r => { const e = chrome.runtime.lastError; back(r || { rg: { err: e ? e.message : "no answer" }, tabs: { err: e ? e.message : "no answer" } }); }); }
    catch (e) { back({ rg: { err: String(e && e.message || e) }, tabs: { err: String(e && e.message || e) } }); }
  });
  hello(); setTimeout(hello, 1500);
})();

const $ = id => document.getElementById(id);
const get = async () => Object.assign({ on: true, pages: [], lastEvery: 5 }, await chrome.storage.local.get(["on", "pages", "lastEvery"]));
const key = u => { try { const x = new URL(u); return x.origin + x.pathname.replace(/\/+$/, ""); } catch (e) { return u; } };
const ago = t => { if (!t) return ""; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "just now" : m < 60 ? m + " min ago" : Math.round(m / 60) + " h ago"; };
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
async function draw() {
  const st = await get(); $("on").checked = st.on;
  $("pages").innerHTML = st.pages.map(p => `<div class="job"><div class="row"><span class="name" title="${esc(p.url)}">${esc(p.name)}</span>
    <label>every <input type="number" min="1" max="240" value="${p.every || 5}" data-ev="${p.id}"> min</label>
    <label><input type="checkbox" data-on="${p.id}" ${p.on ? "checked" : ""}> on</label>
    <button data-now="${p.id}">NOW</button><button data-del="${p.id}">✕</button></div>
    <div class="note">${p.count ? esc(p.note || "") + " · " + ago(p.lastAt) + " · " + p.count + " so far" : esc(p.note || "first reload in about " + (p.every || 5) + " min")}</div></div>`).join("");
}
const upd = async fn => { const st = await get(); fn(st); await chrome.storage.local.set({ on: st.on, pages: st.pages, lastEvery: st.lastEvery }); draw(); };
$("on").addEventListener("change", e => upd(st => { st.on = e.target.checked; }));
$("pages").addEventListener("change", e => { const t = e.target;
  if (t.dataset.ev) upd(st => { const p = st.pages.find(x => x.id === t.dataset.ev); if (p) { p.every = Math.max(1, Math.min(240, parseInt(t.value, 10) || 5)); st.lastEvery = p.every; } });
  if (t.dataset.on) upd(st => { const p = st.pages.find(x => x.id === t.dataset.on); if (p) p.on = t.checked; }); });
$("pages").addEventListener("click", async e => { const t = e.target;
  if (t.dataset.del) upd(st => { st.pages = st.pages.filter(x => x.id !== t.dataset.del); });
  if (t.dataset.now) { t.disabled = true; await chrome.runtime.sendMessage({ type: "ktf-now", id: t.dataset.now }); draw(); } });
$("add").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !/^https?:/.test(tab.url || "")) { $("msg").textContent = "Go to the page first, then press this."; return; }
  const st = await get(); if (st.pages.some(p => key(p.url) === key(tab.url))) { $("msg").textContent = "This page is already on the list."; return; }
  let host = ""; try { host = new URL(tab.url).hostname.replace(/^www\./, ""); } catch (e) {}
  upd(s => { s.pages.push({ id: "p" + Date.now(), name: host + (tab.title ? " · " + tab.title.slice(0, 40) : ""), url: tab.url, tabId: tab.id, every: s.lastEvery || 5, on: true, lastAt: Date.now() }); }); $("msg").textContent = "Added.";
});
chrome.storage.onChanged.addListener(draw); draw();

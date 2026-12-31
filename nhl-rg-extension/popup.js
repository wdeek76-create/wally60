const $ = id => document.getElementById(id);
async function load() {
  const c = await chrome.storage.local.get({ enabled: false, interval: 5, window: 10, toolUrl: "", status: null });
  $("en").checked = c.enabled; $("iv").value = String(c.interval); $("wn").value = String(c.window); $("url").value = c.toolUrl; show(c.status);
}
function show(s) {
  if (!s) return;
  const t = new Date(s.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  $("st").innerHTML = `<b style="color:${s.ok === false ? "#f87171" : "#2dd4bf"}">${t}</b> — ${s.msg || ""}${s.checked ? `<br>${s.checked} players checked` : ""}${s.rgUpdated ? `<br>RG FPTS updated: ${s.rgUpdated}` : ""}<br>New RG Solo plays today: <b>${s.newToday || 0}</b>`;
}
$("save").onclick = async () => {
  let url = $("url").value.trim();
  if (url && !/^https:\/\//.test(url)) url = "https://" + url;
  if (url && !/\.vercel\.app/.test(url)) { try { await chrome.permissions.request({ origins: [new URL(url).origin + "/*"] }); } catch (e) {} }
  await chrome.storage.local.set({ enabled: $("en").checked, interval: Number($("iv").value), window: Number($("wn").value), toolUrl: url });
  $("save").textContent = "Saved ✓"; setTimeout(() => $("save").textContent = "Save", 1200);
};
$("run").onclick = async () => { $("run").textContent = "Checking…"; $("run").disabled = true; const s = await chrome.runtime.sendMessage({ type: "runNow" }); show(s); $("run").textContent = "Check now"; $("run").disabled = false; };
chrome.storage.onChanged.addListener(ch => { if (ch.status) show(ch.status.newValue); });
load();

const on = document.getElementById("on"), keep = document.getElementById("keep"), folder = document.getElementById("folder"), auto = document.getElementById("auto"), logEl = document.getElementById("log");
chrome.storage.local.get({ enabled: true, keepOriginal: false, folder: "PropShop", autoExport: true, log: [] }, s => {
  auto.checked = !!s.autoExport; on.checked = !!s.enabled; keep.checked = !!s.keepOriginal; folder.value = s.folder || "";
  logEl.innerHTML = s.log.length ? s.log.map(x => x.err ? `<div class="row"><span style="color:#f87171">\u26a0 ${x.err}</span><span class="m">${x.from}</span></div>` : `<div class="row"><span><span class="src ${x.src}">${x.src}</span> <b style="font-size:10px;color:${x.sport === "NFL" ? "#34d399" : "#7dd3fc"}">${x.sport || "NBA"}</b> <span class="m">${x.n} players</span></span><span><b>${x.to}</b> <span class="m">${new Date(x.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span></span></div>`).join("") : `<div class="m" style="padding:6px 0">Nothing converted yet.</div>`;
});
on.addEventListener("change", () => chrome.storage.local.set({ enabled: on.checked }));
keep.addEventListener("change", () => chrome.storage.local.set({ keepOriginal: keep.checked }));
folder.addEventListener("change", () => chrome.storage.local.set({ folder: folder.value.trim() }));   // empty = straight into Downloads
auto.addEventListener("change", () => chrome.storage.local.set({ autoExport: auto.checked }));

// Runs on theprop.shop. Notes which projections file you load into the sim (file picker or drag-and-drop) so the background script can name
// the sim results after it ("RG-NBA 2.17pm.csv" loaded → the download becomes "RGSIM-NBA 2.31pm.csv"), and shows what is loaded in a small badge.
(function () {
  const send = name => { try { chrome.runtime.sendMessage({ type: "ps-upload", name: String(name || "") }, r => { void chrome.runtime.lastError; if (r && r.src) badge(r); }); } catch (e) {} };
  document.addEventListener("change", e => { const t = e.target; if (t && t.type === "file" && t.files && t.files.length) send(t.files[0].name); }, true);
  document.addEventListener("drop", e => { const f = e.dataTransfer && e.dataTransfer.files; if (f && f.length) send(f[0].name); }, true);
  function badge(r) {
    let el = document.getElementById("ps-ext-badge");
    if (!el) { el = document.createElement("div"); el.id = "ps-ext-badge"; el.style.cssText = "position:fixed;left:12px;bottom:12px;z-index:2147483647;background:#0c0d10;color:#fff;border:1px solid #a78bfa;border-radius:10px;padding:6px 12px;font:700 12px -apple-system,Segoe UI,Roboto,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.35);cursor:pointer;"; el.title = "Loaded projections (click to hide). The next sim download is named after it."; el.onclick = () => el.remove(); document.documentElement.appendChild(el); }
    el.textContent = "Loaded: " + r.src + " " + r.sport + "  →  sim saves as " + r.src + "SIM-" + r.sport;
  }
  try { chrome.runtime.sendMessage({ type: "ps-last" }, r => { void chrome.runtime.lastError; if (r && r.src) badge(r); }); } catch (e) {}
})();

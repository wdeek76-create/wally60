// Runs on theprop.shop. Loading one of our labeled files fills the projection set's name with the source (see autofill below). When you click "Export to CSV" it reads the Projection Set that is selected on the page and tells the background
// script, so the sim results are saved under that name ("RG" selected → "RGSIM-NBA 2.31pm.csv") instead of "simulation_results.csv".
// If the set can't be read, the projections file you last loaded there (file picker or drag-and-drop) names it instead.
(function () {
  // After the extension is reloaded / updated, a tab that was already open keeps this OLD copy, cut off from the extension: nothing is named
  // and auto export goes quiet. That is said out loud instead: refresh the page once and the new copy takes over.
  const alive = () => { try { return !!(chrome.runtime && chrome.runtime.id); } catch (e) { return false; } };
  const stale = () => { if (alive()) return false; try { badge("PropShop extension was updated \u2014 refresh this page (F5) to turn it back on", true); } catch (e) {} return true; };
  const say = (msg, cb) => { if (stale()) return; try { chrome.runtime.sendMessage(msg, r => { void chrome.runtime.lastError; if (cb) cb(r); }); } catch (e) { stale(); } };
  const sport = () => { const t = (document.title + " " + ((document.querySelector("h1,h2,h3,h4") || {}).textContent || "") + " " + location.pathname).toUpperCase(); return /\bNFL\b/.test(t) ? "NFL" : /\bNBA\b/.test(t) ? "NBA" : ""; };

  // The value showing in the "Projection Set" picker: the label's own form control, whatever kind of dropdown the site uses.
  function projectionSet() {
    // theprop.shop's own picker: <label id="projection-select-label">Projection Set</label> … <div role="combobox" aria-labelledby="projection-select-label"><span>stok</span>…
    const own = document.querySelector('[role="combobox"][aria-labelledby="projection-select-label"]');
    if (own) { const sp = own.querySelector(":scope > span"); const t = ((sp || own).textContent || "").replace(/\s+/g, " ").trim(); if (t) return t; }
    const labels = [...document.querySelectorAll("label, legend, span, p, div")].filter(el => /^\s*Projection Set\s*$/i.test(el.textContent || "") && !el.querySelector("label, legend, [role=combobox], select, input"));
    for (const lab of labels) {
      let box = lab.parentElement;
      for (let up = 0; up < 5 && box; up++, box = box.parentElement) {
        const sel = box.querySelector("select");
        if (sel && sel.selectedIndex >= 0) { const t = (sel.options[sel.selectedIndex].text || "").trim(); if (t) return t; }
        const shown = box.querySelector('[role="combobox"], [aria-haspopup="listbox"], [class*="Select-select"], [class*="select__single-value"], [class*="singleValue"]');
        if (shown) { const t = (shown.value && shown.tagName === "INPUT" ? shown.value : shown.textContent || "").replace(/\s+/g, " ").trim(); if (t && !/^projection set$/i.test(t)) return t; }
        const txt = (box.innerText || "").replace(/projection set/gi, "").replace(/\s+/g, " ").trim();   // last resort: the control's text minus its label
        if (txt && txt.length <= 40 && up >= 1 && up <= 2 && !box.querySelector("button, a, h1, h2, h3, h4, h5, h6, table")) return txt;   // never past the control itself
      }
    }
    return "";
  }

  document.addEventListener("click", e => {
    const b = e.target && e.target.closest && e.target.closest("button, a, [role=button]");
    if (!b || !/export\s+to\s+csv/i.test(b.textContent || "")) return;
    say({ type: "ps-export", set: projectionSet(), sport: sport() }, r => { if (r && r.name) badge("Saved as " + r.name); });   // sent before the site builds the file
  }, true);

  // After you load one of our labeled files ("RG-NBA 2.17pm.csv") the site asks what to call the projection set: that name field is filled with
  // the source ("RG") for you. Only an EMPTY text field that is the set's name is touched — one inside a dialog, or one labelled as the set / a
  // name — never the player search or anything already typed. Nothing is submitted: you still press the site's own Save / OK.
  const setNative = (el, v) => { const d = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value"); if (d && d.set) d.set.call(el, v); else el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); };
  const labelOf = el => { let t = [el.getAttribute("placeholder"), el.getAttribute("aria-label"), el.getAttribute("name"), el.id].filter(Boolean).join(" "); try { if (el.labels) [...el.labels].forEach(l => { t += " " + l.textContent; }); } catch (e) {} const fc = el.closest('[class*="FormControl"], [class*="TextField"], [class*="form-group"], [class*="field"]'); if (fc) { const l = fc.querySelector("label, legend"); if (l) t += " " + l.textContent; } return t.toLowerCase(); };
  // theprop.shop's upload dialog ("Map CSV columns to data fields"): its first field is labelled "Projection name".
  const PN = /projection\s*(set\s*)?name/i;
  const mapDialog = () => { const ds = [...document.querySelectorAll('[role="dialog"], [class*="MuiDialog-paper"]')]; return ds.find(d => /Map CSV columns/i.test(d.textContent || "")) || ds.find(d => [...d.querySelectorAll("label")].some(l => PN.test(l.textContent || ""))) || null; };
  let lastFile = "", lastFileAt = 0;
  // The dialog's "Projection name" box, whatever is in it.
  function projNameEl(d) {
    const lab = [...d.querySelectorAll("label")].find(l => PN.test(l.textContent || ""));
    const el = (lab && lab.htmlFor && document.getElementById(lab.htmlFor)) || (lab && lab.parentElement && lab.parentElement.querySelector("input")) || d.querySelector('input[type="text"], input:not([type])');
    return el && !el.disabled && !el.readOnly ? el : null;
  }
  // Every time that dialog opens, its name box is set for you: the source of the file ("RG-NBA 9.10am.csv" -> RG) when the file is one of ours,
  // otherwise EMPTY with the cursor in it, so whatever the site put there (the last set's name, the file name) never has to be deleted by hand.
  // The file is known from the picker / drop, or failing that from the name the site itself shows in the box or the dialog. It only acts in the
  // first moments after the dialog opens and stops for good the instant you type in the box.
  const dlgAt = new WeakMap(), dlgSrc = new WeakMap(), typedIn = new WeakSet();
  document.addEventListener("input", e => { if (e.isTrusted && e.target && e.target.tagName === "INPUT") typedIn.add(e.target); }, true);
  function fixDialog() {
    const d = mapDialog(); if (!d) return false;
    const first = !dlgAt.has(d); if (first) dlgAt.set(d, Date.now());
    if (Date.now() - dlgAt.get(d) > 2500) return true;                                   // settled: yours from here on
    const el = projNameEl(d); if (!el) return true; if (typedIn.has(el)) return true;
    const inText = ((d.textContent || "").match(/[A-Za-z0-9]+?(?:PS)?-(?:MASTER-)?(?:NBA|NFL)\b[^\n"<>]{0,24}?\.csv/i) || [""])[0];
    const src = dlgSrc.get(d) || (Date.now() - lastFileAt < 120000 && srcOf(lastFile)) || srcOf(el.value) || srcOf(inText) || "";
    if (src) dlgSrc.set(d, src);                                                         // once known it stays for this dialog
    if ((el.value || "") !== src) setNative(el, src);
    if (first || document.activeElement !== el) { try { el.focus(); if (src && el.select) el.select(); } catch (e) {} }
    if (first && !stale()) badge(src ? "Projection name: " + src : "Projection name cleared \u2014 type it");
    return true;
  }
  { let q = false; const run = () => { q = false; try { fixDialog(); } catch (e) {} };
    const start = () => { try { new MutationObserver(() => { if (!q) { q = true; setTimeout(run, 30); } }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["value"] }); } catch (e) {} };
    start(); setInterval(() => { const d = mapDialog(); if (d && (!dlgAt.has(d) || Date.now() - dlgAt.get(d) < 2600)) run(); }, 200); }
  // ENTER confirms that dialog (same as pressing Confirm), unless a dropdown list is open or you are on Cancel / Reset.
  document.addEventListener("keydown", e => {
    if (e.key !== "Enter" || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
    const d = mapDialog(); if (!d) return;
    if (document.querySelector('[role="listbox"]')) return;                              // picking a column from an open dropdown
    const t = e.target, onBtn = t && t.closest && t.closest("button");
    if (onBtn && !/^\s*Confirm\s*$/i.test(onBtn.textContent || "")) return;             // Enter on Cancel / Reset does what that button does
    const ok = [...d.querySelectorAll("button")].find(b => /^\s*Confirm\s*$/i.test(b.textContent || ""));
    if (!ok || ok.disabled) return;
    e.preventDefault(); e.stopPropagation(); ok.click();
  }, true);
  function nameField() {
    if (mapDialog()) return null;                                                         // that dialog's name box is handled by fixDialog
    const inputs = [...document.querySelectorAll('input[type="text"], input:not([type]), textarea')].filter(el => !el.disabled && !el.readOnly && el.offsetParent !== null && !el.value);
    const ok = el => { const l = labelOf(el); if (/search|player|filter|line|odds|min|pts|reb|ast/.test(l)) return false; const inDialog = !!el.closest('[role="dialog"], [role="alertdialog"], [class*="Dialog"], [class*="Modal"], [class*="modal"], [class*="Popover"]'); return /projection\s*set|set\s*name|\bname\b|\btitle\b|\blabel\b/.test(l) || (inDialog && !/search/.test(l)); };
    return inputs.find(ok) || null;
  }
  let fillStop = null;
  function autofill(src) {
    if (fillStop) fillStop();
    const tryFill = () => { if (mapDialog()) { fixDialog(); return true; } const el = nameField(); if (!el) return false; setNative(el, src); try { el.focus(); el.select && el.select(); } catch (e) {} badge("Projection set named " + src); return true; };
    if (tryFill()) return;
    const mo = new MutationObserver(() => { if (tryFill()) stop(); }); const t = setTimeout(() => stop(), 20000);   // the prompt can appear a moment after the upload
    const stop = () => { try { mo.disconnect(); } catch (e) {} clearTimeout(t); fillStop = null; }; fillStop = stop;
    mo.observe(document.documentElement, { childList: true, subtree: true });
  }
  // the file loaded into the sim: names the set, and names the export if the set can't be read later
  // the source of one of our files, read from its name right away (the site may ask for the set's name before the background script answers)
  const srcOf = name => { const m = String(name || "").split(/[\\/]/).pop().match(/^([A-Za-z0-9]+?)(?:PS)?-(?:MASTER-)?(NBA|NFL)\b/i); return m ? m[1].toUpperCase() : ""; };
  const mark = name => { lastFile = String(name || "").split(/[\\/]/).pop(); lastFileAt = Date.now(); const src = srcOf(name); try { const d = document.documentElement.dataset; if (src) { d.psExtSrc = src; d.psExtAt = String(Date.now()); } else delete d.psExtSrc; } catch (e) {} if (src) autofill(src); };
  const loaded = name => say({ type: "ps-upload", name: String(name || "") }, r => { if (r && r.src) { badge("Loaded: " + r.src + " " + r.sport); } });
  // SEVERAL FILES AT ONCE: pick or drop more than one projections file and they are loaded ONE AT A TIME, the way you would by hand. For each
  // file the site's own upload runs, its "Map CSV columns" dialog opens, the name box gets the source (above) and Confirm is pressed; when the
  // dialog has closed the next file goes in. A file that is not one of ours (no source in its name), or a dialog whose Confirm is not ready,
  // waits for you: finish it and the rest follow. Nothing is simulated for you. The site's file box is switched to allow several files.
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const waitFor = (fn, ms) => new Promise(res => { const t0 = Date.now(); const iv = setInterval(() => { let v = null; try { v = fn(); } catch (e) {} if (v || Date.now() - t0 > ms) { clearInterval(iv); res(v || null); } }, 150); });
  const confirmBtn = d => [...d.querySelectorAll("button")].find(b => /^\s*Confirm\s*$/i.test(b.textContent || ""));
  const queue = []; let feeding = false;
  function giveOne(it) {
    const dt = new DataTransfer(); dt.items.add(it.file);
    if (it.via === "drop") { const tg = it.target && it.target.isConnected ? it.target : document.body; tg.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt })); return true; }
    const inp = it.target && it.target.isConnected ? it.target : document.querySelector('input[type="file"]'); if (!inp) return false;
    inp.files = dt.files; inp.dispatchEvent(new Event("change", { bubbles: true })); return true;
  }
  async function feedAll() {
    if (feeding) return; feeding = true; let n = 0, stopped = false;
    try { while (queue.length) { const it = queue.shift(), left = queue.length; n++;
        if (mapDialog() && !(await waitFor(() => !mapDialog(), 300000))) { stopped = true; break; }
        badge(`Loading file ${n} of ${n + left}: ${it.file.name}`, true);
        if (!giveOne(it)) { badge("Could not find the site's upload box \u2014 load the rest by hand", true); stopped = true; break; }
        const d = await waitFor(mapDialog, 15000);
        if (!d) { await sleep(1500); continue; }                                           // the site took it without asking
        const src = srcOf(it.file.name); let pressed = false;
        if (src) { await waitFor(() => { const el = projNameEl(d); return !el || el.value === src; }, 3000); const ok = await waitFor(() => { const b = confirmBtn(d); return b && !b.disabled ? b : null; }, 4000); if (ok && mapDialog() === d) { ok.click(); pressed = true; } }
        if (!pressed) badge(`File ${n} of ${n + left}: ${it.file.name} \u2014 finish this one (name / columns) and press Confirm, the rest follow`, true);
        if (!(await waitFor(() => !mapDialog(), 300000))) { stopped = true; break; }
        await sleep(900);
      }
      if (stopped) { queue.length = 0; badge("Stopped loading the rest \u2014 the upload dialog stayed open", true); } else badge(`Loaded ${n} files \u2014 pick a Projection Set and run`);
    } finally { feeding = false; }
  }
  const allowSeveral = () => { try { document.querySelectorAll('input[type="file"]:not([multiple])').forEach(i => { i.multiple = true; }); } catch (e) {} };
  setInterval(allowSeveral, 1000); document.addEventListener("click", allowSeveral, true);
  document.addEventListener("change", e => { const t = e.target; if (!(t && t.type === "file" && t.files && t.files.length)) return;
    if (e.isTrusted && t.files.length > 1) { const fs = [...t.files]; e.stopImmediatePropagation(); e.preventDefault(); try { t.value = ""; } catch (x) {} fs.forEach(f => queue.push({ file: f, via: "input", target: t })); feedAll(); return; }
    mark(t.files[0].name); loaded(t.files[0].name); }, true);
  document.addEventListener("drop", e => { const f = e.dataTransfer && e.dataTransfer.files; if (!(f && f.length)) return;
    if (e.isTrusted && f.length > 1) { const fs = [...f], tg = e.target; e.stopImmediatePropagation(); e.preventDefault(); fs.forEach(x => queue.push({ file: x, via: "drop", target: tg })); feedAll(); return; }
    mark(f[0].name); loaded(f[0].name); }, true);

  // AUTO EXPORT: after you press "Run simulation", the site's own "Export to CSV" is pressed for you once the run has finished, so the sim
  // file is saved (and named from the Projection Set box, as above) without a second click. "Finished" = the results changed or a loading
  // state came and went after the Run click, nothing on the page is still loading, and the results have been still for a moment.
  // Popup setting "Auto export when a sim finishes"; off = nothing here runs. Gives up quietly after 5 minutes.
  const btn = re => [...document.querySelectorAll("button")].find(b => re.test((b.textContent || "").trim()));
  const resultsSig = () => {   // the Simulation Results table: its size and edges
    const h = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].find(x => /^\s*Simulation Results\s*$/i.test(x.textContent || ""));
    const box = h && h.parentElement && h.parentElement.parentElement, tb = box && box.querySelector("table tbody");
    if (!tb) return "";
    const r = tb.rows; return r.length + "|" + (r[0] ? r[0].textContent : "") + "|" + (r[r.length - 1] ? r[r.length - 1].textContent : "");
  };
  const busy = () => { const run = btn(/^Run simulation/i) || btn(/simulat|running|loading/i); return !!document.querySelector('[role="progressbar"], [class*="CircularProgress"], [class*="LinearProgress"], [class*="Skeleton"], [aria-busy="true"]') || !!(run && (run.disabled || !/^Run simulation\s*$/i.test((run.textContent || "").trim()))); };
  // An error the page is showing: an alert / toast / snackbar (or any error-styled message) whose text reads like a failure. A sim that ends in
  // one of these is NOT exported: the results table would still hold the previous run. Errors already on the page before Run don't count.
  const ERR_RE = /\b(error|failed|failure|unable to|could not|couldn't|can't|cannot|something went wrong|invalid|not found|timed? ?out|try again)\b/i;
  const errorsNow = () => { const out = new Set();
    document.querySelectorAll('[role="alert"], [role="alertdialog"], [class*="MuiAlert"], [class*="Snackbar"], [class*="Toastify"], [class*="toast"], [class*="Toast"], [class*="error"], [class*="Error"]').forEach(el => {
      if (el.id === "ps-ext-badge" || el.closest("table, form, [role=dialog] form") || el.offsetParent === null && getComputedStyle(el).position !== "fixed") return;
      const t = (el.textContent || "").replace(/\s+/g, " ").trim(); if (!t || t.length > 300) return;
      const cls = String(el.className && el.className.baseVal != null ? el.className.baseVal : el.className || "");
      if (ERR_RE.test(t) || /MuiAlert-(standard|filled|outlined)Error|colorError|severity-error|toast.*error|Toastify__toast--error/i.test(cls)) out.add(t.slice(0, 120)); });
    return out; };
  let autoStop = null;
  function watchRun() {
    if (autoStop) autoStop();
    const before = resultsSig(), t0 = Date.now(); let moved = false, quietSince = 0;
    const errBefore = errorsNow();
    const iv = setInterval(() => {
      if (Date.now() - t0 > 5 * 60000) { stop(); return; }
      { let bad = ""; try { errorsNow().forEach(t => { if (!bad && !errBefore.has(t)) bad = t; }); } catch (e) {} if (bad) { stop(); badge("Sim error \u2014 nothing exported: " + bad.slice(0, 80)); return; } }
      const sig = resultsSig(), b = busy();
      if (b || sig !== before) moved = true;
      if (!moved || b || !sig) { quietSince = 0; last = sig; return; }
      if (sig !== last) { last = sig; quietSince = Date.now(); return; }
      if (!quietSince) quietSince = Date.now();
      if (Date.now() - quietSince < 1500) return;
      stop();
      const ex = btn(/^Export to CSV/i);
      if (ex && !ex.disabled) { badge("Sim finished: exporting"); ex.click(); }
    }, 300);
    let last = before;
    const stop = () => { clearInterval(iv); autoStop = null; }; autoStop = stop;
  }
  document.addEventListener("click", e => {
    const b = e.target && e.target.closest && e.target.closest("button");
    if (!b || !/^Run simulation/i.test((b.textContent || "").trim())) return;
    if (stale()) return;
    try { chrome.storage.local.get({ autoExport: true, enabled: true }, s => { void chrome.runtime.lastError; if (s && s.autoExport && s.enabled) watchRun(); }); } catch (err) {}
  }, true);

  // ENTER runs the simulation (same as pressing "Run simulation"): anywhere on the page except inside a dialog, a multi-line box, an open
  // dropdown, or while a button / link has the focus (Enter there does what that control does). Nothing happens while a run is under way.
  document.addEventListener("keydown", e => {
    if (e.key !== "Enter" || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.isComposing || e.repeat || e.defaultPrevented) return;
    if (document.querySelector('[role="dialog"], [role="alertdialog"], [class*="MuiDialog-paper"], [role="listbox"], [role="menu"]')) return;
    const t = e.target;
    if (t && t.closest && t.closest('textarea, button, a, select, [role="button"], [role="combobox"], [contenteditable="true"], [contenteditable=""]')) return;
    const run = btn(/^Run simulation\s*$/i); if (!run || run.disabled) return;
    e.preventDefault(); run.click();
  }, true);

  let hideT = null;
  function badge(text, sticky) {
    let el = document.getElementById("ps-ext-badge");
    if (!el) { el = document.createElement("div"); el.id = "ps-ext-badge"; el.style.cssText = "position:fixed;left:12px;bottom:12px;z-index:2147483647;background:#0c0d10;color:#fff;border:1px solid #a78bfa;border-radius:10px;padding:6px 12px;font:700 12px -apple-system,Segoe UI,Roboto,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.35);cursor:pointer;"; el.onclick = () => el.remove(); document.documentElement.appendChild(el); }
    el.textContent = text; clearTimeout(hideT); el.style.borderColor = sticky ? "#f87171" : "#a78bfa"; if (!sticky) hideT = setTimeout(() => { try { el.remove(); } catch (e) {} }, 6000);
  }
})();

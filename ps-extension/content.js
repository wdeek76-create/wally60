// Runs on theprop.shop. Loading one of our labeled files fills the projection set's name with the source (see autofill below). When you click "Export to CSV" it reads the Projection Set that is selected on the page and tells the background
// script, so the sim results are saved under that name ("RG" selected → "RGSIM-NBA 2.31pm.csv") instead of "simulation_results.csv".
// If the set can't be read, the projections file you last loaded there (file picker or drag-and-drop) names it instead.
(function () {
  const say = (msg, cb) => { try { chrome.runtime.sendMessage(msg, r => { void chrome.runtime.lastError; if (cb) cb(r); }); } catch (e) {} };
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
  function nameField() {
    const inputs = [...document.querySelectorAll('input[type="text"], input:not([type]), textarea')].filter(el => !el.disabled && !el.readOnly && el.offsetParent !== null && !el.value);
    const ok = el => { const l = labelOf(el); if (/search|player|filter|line|odds|min|pts|reb|ast/.test(l)) return false; const inDialog = !!el.closest('[role="dialog"], [role="alertdialog"], [class*="Dialog"], [class*="Modal"], [class*="modal"], [class*="Popover"]'); return /projection\s*set|set\s*name|\bname\b|\btitle\b|\blabel\b/.test(l) || (inDialog && !/search/.test(l)); };
    return inputs.find(ok) || null;
  }
  let fillStop = null;
  function autofill(src) {
    if (fillStop) fillStop();
    const tryFill = () => { const el = nameField(); if (!el) return false; setNative(el, src); try { el.focus(); el.select && el.select(); } catch (e) {} badge("Projection set named " + src); return true; };
    if (tryFill()) return;
    const mo = new MutationObserver(() => { if (tryFill()) stop(); }); const t = setTimeout(() => stop(), 20000);   // the prompt can appear a moment after the upload
    const stop = () => { try { mo.disconnect(); } catch (e) {} clearTimeout(t); fillStop = null; }; fillStop = stop;
    mo.observe(document.documentElement, { childList: true, subtree: true });
  }
  // the file loaded into the sim: names the set, and names the export if the set can't be read later
  // the source of one of our files, read from its name right away (the site may ask for the set's name before the background script answers)
  const srcOf = name => { const m = String(name || "").split(/[\\/]/).pop().match(/^([A-Za-z0-9]+?)(?:PS)?-(?:MASTER-)?(NBA|NFL)\b/i); return m ? m[1].toUpperCase() : ""; };
  const mark = name => { const src = srcOf(name); try { const d = document.documentElement.dataset; if (src) { d.psExtSrc = src; d.psExtAt = String(Date.now()); } else delete d.psExtSrc; } catch (e) {} if (src) autofill(src); };
  const loaded = name => say({ type: "ps-upload", name: String(name || "") }, r => { if (r && r.src) { badge("Loaded: " + r.src + " " + r.sport); } });
  document.addEventListener("change", e => { const t = e.target; if (t && t.type === "file" && t.files && t.files.length) { mark(t.files[0].name); loaded(t.files[0].name); } }, true);
  document.addEventListener("drop", e => { const f = e.dataTransfer && e.dataTransfer.files; if (f && f.length) { mark(f[0].name); loaded(f[0].name); } }, true);

  let hideT = null;
  function badge(text) {
    let el = document.getElementById("ps-ext-badge");
    if (!el) { el = document.createElement("div"); el.id = "ps-ext-badge"; el.style.cssText = "position:fixed;left:12px;bottom:12px;z-index:2147483647;background:#0c0d10;color:#fff;border:1px solid #a78bfa;border-radius:10px;padding:6px 12px;font:700 12px -apple-system,Segoe UI,Roboto,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.35);cursor:pointer;"; el.onclick = () => el.remove(); document.documentElement.appendChild(el); }
    el.textContent = text; clearTimeout(hideT); hideT = setTimeout(() => { try { el.remove(); } catch (e) {} }, 6000);
  }
})();

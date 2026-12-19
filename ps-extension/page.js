// Runs INSIDE theprop.shop's own page (main world). If the site asks for the projection set's name with a browser prompt, the box opens
// already filled with the source of the file just loaded ("RG"). The content script leaves that source on <html data-ps-ext-src>.
// Nothing is answered for you: the prompt still opens and you press OK (or type something else).
(function () {
  if (window.__psExtPrompt) return; window.__psExtPrompt = true;
  const orig = window.prompt;
  window.prompt = function (message, def) {
    try {
      const d = document.documentElement.dataset, src = d.psExtSrc, at = Number(d.psExtAt || 0);
      if (src && Date.now() - at < 120000 && (def == null || def === "")) { delete d.psExtSrc; return orig.call(window, message, src); }
    } catch (e) {}
    return orig.apply(window, arguments);
  };
})();

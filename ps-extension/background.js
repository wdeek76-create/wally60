// Watches finished CSV downloads. A projections file from a source we know gets a PropShop copy written next to it
// ("RG-NBA 2.17pm.csv", "STOK-MASTER-NFL 2.31pm.csv"), and the raw export is removed unless "keep original" is on.
importScripts("convert.js");

const clock = () => { const d = new Date(), h = d.getHours(), m = String(d.getMinutes()).padStart(2, "0"); return `${h % 12 || 12}.${m}${h < 12 ? "am" : "pm"}`; };   // 2.17pm
const ourOwn = name => /-(MASTER-)?(NBA|NFL|NHL) \d{1,2}\.\d{2}(?:am|pm)(?: \(\d+\))?\.csv$/i.test(name);   // never re-convert a file we wrote
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

// promise wrappers (callback style works on every Chrome version)
const sGet = defs => new Promise(res => chrome.storage.local.get(defs, res));
const sSet = obj => new Promise(res => chrome.storage.local.set(obj, res));
const dSearch = q => new Promise(res => chrome.downloads.search(q, res));
const dDownload = opts => new Promise(res => chrome.downloads.download(opts, id => res(chrome.runtime.lastError ? null : id)));

// ONE FILE AT A TIME. A source that drops several files at once (Saber by game, Stok pass / rush / rec) used to be handled by overlapping
// handlers: each read the same "parts so far", wrote back its own, and the last one won, so players from the other files were missing
// from the MASTER while their raw exports had already been deleted. Every finished download now waits its turn in this queue, so each
// merge sees everything before it, and a raw export is removed only after its players are stored and the combined file is written.
// Names of the PropShop files this extension is writing, oldest first. Once an extension listens to onDeterminingFilename (we do, to name the
// sim export), Chrome IGNORES the filename passed to downloads.download() and saves the file as "download.csv" unless that listener suggests
// the name. So the listener hands each of our own downloads its intended name from this list.
const ownNames = [];
let chain = Promise.resolve();
const enqueue = job => { chain = chain.then(job).catch(e => { console.warn("[ps-extension]", e); }); return chain; };

chrome.downloads.onChanged.addListener(delta => {
  if (!delta.state || delta.state.current !== "complete") return;
  enqueue(() => handle(delta.id));
});

async function handle(id) {
  const items = await dSearch({ id });
  const it = items && items[0]; if (!it) return;
  const name = (it.filename || "").split(/[\\/]/).pop();
  const simNamed = /SIM-(NBA|NFL|NHL) /i.test(name) || /^simulation[_ -]?results/i.test(name);   // a sim export is checked against its contents below
  if (!/\.csv$/i.test(name) || (ourOwn(name) && !simNamed)) return;
  const cfg = await sGet({ enabled: true, keepOriginal: false, folder: "PropShop" });
  if (!cfg.enabled) return;

  let text;
  try { const r = await fetch("file://" + it.filename.replace(/\\/g, "/")); text = await r.text(); }
  catch (e) { try { const r = await fetch(it.url); text = await r.text(); } catch (e2) { note("Couldn't read " + name, "Chrome blocked reading the file — turn on 'Allow access to file URLs' for this extension."); return; } }
  if (simNamed || /^[^\n]*market[^\n]*roi \(%\)/i.test(text.slice(0, 600))) { try { await handleSim(it, name, text, cfg); } catch (e) { console.warn("[ps-extension] sim", e); } return; }
  let out;
  try { out = toPropShop(text, name); } catch (e) { note("Convert failed: " + name, String(e && e.message || e)); return; }
  if (!out) return;                                             // not a projections source we know: leave it alone
  if (!out.n) { note(`${out.src}: nothing to convert`, `${name} has no projections in it yet — re-download once ${out.src} publishes numbers.`); return; }

  // A source that comes in several files the same day is merged into ONE PropShop file, and the earlier combined file is replaced:
  //   NBA — Saber (or any source) exported by game: a new file replaces the teams it covers, other teams from earlier files are kept.
  //   NFL — Stok pass / rush / rec, RotoWire master / RB-WR-TE / QB, FTN full / QB: merged per player.
  const st = await sGet({ nflParts: {} });
  const key = `${out.sport}|${out.src}|${today()}`;
  const prev = st.nflParts[key];
  let csv = out.csv, n = out.n, players = out.players, merged = false, replaceId = null;
  if (prev && Array.isArray(prev.players) && prev.players.length) {
    if (out.sport === "NFL") { players = mergeNfl(prev.players, out.players); const o = nflCsv(players); csv = o.csv; n = o.n; }
    else if (out.sport === "NHL") { /* hockey: every source is one whole file, a re-download is simply the new file */ }
    else if (out.src === "SABER") { players = mergeNba(prev.players, out.players); csv = nbaCsv(players); n = players.length; }   // NBA: only Saber comes by game
    // every other NBA source is one whole file: a re-download IS the new file, nothing from the earlier one is carried over
    merged = players.length > out.players.length || out.sport === "NFL";   // "MASTER" only when earlier files really are in it
    replaceId = out.sport === "NHL" ? null : (prev.fileId || null);   // hockey files are only renamed: an earlier one is never removed
  }

  const fname = `${out.src}-${merged ? "MASTER-" : ""}${out.sport} ${clock()}.csv`;        // "RG-NBA 2.17pm.csv", merged parts → "STOK-MASTER-NFL 2.31pm.csv"
  // the labeled files go in their own folder inside Downloads (popup setting; empty = straight into Downloads), apart from the raw exports
  const folder = String(cfg.folder || "").replace(/[\\/:*?"<>|]+/g, " ").replace(/^[\s.]+|[\s.]+$/g, "").slice(0, 60);
  const outPath = (folder ? folder + "/" : "") + fname;
  ownNames.push(outPath);   // see the naming hook below: Chrome asks it for the name of our own file too
  const newId = await dDownload({ url: "data:text/csv;charset=utf-8," + encodeURIComponent(csv), filename: outPath, conflictAction: "uniquify", saveAs: false });
  if (newId == null) { note("Couldn't write " + fname, "Chrome refused the PropShop file, so the raw export " + name + " was left in place."); return; }   // nothing is stored or removed when the output did not get written

  // store the day's parts (only today's are kept) together with the id of the file that now carries them: one write, inside the queue
  const parts = {}; Object.keys(st.nflParts).forEach(k => { if (k.endsWith("|" + today())) parts[k] = st.nflParts[k]; });
  parts[key] = { players, at: Date.now(), fileId: newId };
  await sSet({ nflParts: parts });

  // the PropShop file is the one you keep: the raw export goes (unless "keep original" is on), and so does the combined file this one supersedes
  if (!cfg.keepOriginal) removeOriginal(it.id, name);
  if (replaceId != null) removeOriginal(replaceId, "earlier " + out.src + " file");

  const s = await sGet({ log: [] });
  await sSet({ log: [{ at: Date.now(), from: name, to: fname, src: out.src, sport: out.sport, n }].concat(s.log).slice(0, 20) });
  if (out.renameOnly) { note(`${out.src} ${out.sport} renamed`, `${folder ? folder + "/" : ""}${fname}${cfg.keepOriginal ? "" : " (original removed)"}`); return; }
  note(`${out.src} ${out.sport} → PropShop`, `${n} players → ${folder ? folder + "/" : ""}${fname}${merged ? " (parts merged)" : ""}${cfg.keepOriginal ? "" : " (original removed)"}`);
}

// ── SIM RESULTS NAMING ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
// theprop.shop saves every sim as "simulation_results.csv". On the Export to CSV click the content script reports the Projection Set that
// is selected on the page; the download that follows is saved under it: "RG" → "RGSIM-NBA 2.31pm.csv", in the folder of the labeled files.
// If the set could not be read, the projections file last loaded there (within 3 hours) names it; with neither, Chrome's name stays.
const SIM_WINDOW_MS = 3 * 3600 * 1000, EXPORT_WINDOW_MS = 60 * 1000;
const parseOurName = name => { const m = String(name || "").split(/[\\/]/).pop().match(/^([A-Za-z0-9]+?)(?:PS)?-(?:MASTER-)?(NBA|NFL|NHL)\b/i); return m ? { src: m[1].toUpperCase(), sport: m[2].toUpperCase() } : null; };
const setTag = t => String(t || "").toUpperCase().replace(/[^A-Z0-9]+/g, "").replace(/SIM$/, "").slice(0, 24);   // "RG" → RG, "Saber v2" → SABERV2
const simName = (src, sport) => `${src}SIM-${sport} ${clock()}.csv`;
const SIM_DIR = "Sims";   // sim exports get their own folder inside the labeled-files folder: Downloads/PropShop/Sims/RGSIM-NBA 2.31pm.csv
let pendingExport = null;   // { src, sport, at } from the click, used by the download that follows within a minute
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg) return;
  if (msg.type === "ps-upload") { const p = parseOurName(msg.name); if (!p) { reply(null); return; } const lastUpload = { ...p, at: Date.now(), file: msg.name }; chrome.storage.local.set({ lastUpload }, () => reply(lastUpload)); return true; }
  if (msg.type === "ps-export") {
    chrome.storage.local.get({ lastUpload: null, lastExport: null, folder: "PropShop" }, s => {
      const up = s.lastUpload && Date.now() - s.lastUpload.at < SIM_WINDOW_MS ? s.lastUpload : null;
      // The Projection Set box on the page is the truth. Only when it could not be read does the file last loaded there name the export.
      const shown = setTag(msg.set);
      const src = shown || (up && up.src) || "", sport = /^(NBA|NFL|NHL)$/.test(msg.sport || "") ? msg.sport : (up && up.sport) || "NBA";
      if (!src) { pendingExport = null; reply(null); return; }
      pendingExport = { src, sport, at: Date.now(), fromBox: !!shown };
      chrome.storage.local.set({ lastExport: pendingExport });   // survives a worker restart between the click and the download
      reply({ name: simName(src, sport) });
    });
    return true;
  }
});
chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
  if (item.byExtensionId && item.byExtensionId === chrome.runtime.id) {                // a file we are writing: give it the name we chose
    const want = ownNames.shift();
    if (want) { suggest({ filename: want, conflictAction: "uniquify" }); return; }
    return;
  }
  const base = String(item.filename || "").split(/[\\/]/).pop();
  // A projections file that already carries our naming but was saved by a page (the NBA blender's own "RW-NBA 2.17pm.csv" export) goes into
  // the same folder as the files this extension writes. Only the folder changes: the file itself is not read or converted.
  if (ourOwn(base) && !/SIM-(NBA|NFL|NHL) /i.test(base)) {
    chrome.storage.local.get({ folder: "PropShop", enabled: true }, s => {
      const folder = String(s.folder || "").replace(/[\\/:*?"<>|]+/g, " ").replace(/^[\s.]+|[\s.]+$/g, "").slice(0, 60);
      if (!s.enabled || !folder) { suggest(); return; }
      suggest({ filename: folder + "/" + base, conflictAction: "uniquify" });
    });
    return true;
  }
  if (!/^simulation[_ -]?results.*\.csv$/i.test(base)) return;                       // only the sim export; everything else keeps Chrome's name
  chrome.storage.local.get({ lastUpload: null, lastExport: null, folder: "PropShop", enabled: true }, s => {
    if (!s.enabled) { suggest(); return; }
    const ex = [pendingExport, s.lastExport].find(x => x && Date.now() - x.at < EXPORT_WINDOW_MS);   // the set selected when Export was clicked
    const up = s.lastUpload && Date.now() - s.lastUpload.at < SIM_WINDOW_MS ? s.lastUpload : null;   // else the file loaded into the sim
    const u = ex || up;
    if (!u) { suggest(); return; }
    const folder = String(s.folder || "").replace(/[\\/:*?"<>|]+/g, " ").replace(/^[\s.]+|[\s.]+$/g, "").slice(0, 60);
    suggest({ filename: (folder ? folder + "/" : "") + SIM_DIR + "/" + simName(u.src, u.sport), conflictAction: "uniquify" });
  });
  return true;   // suggest() is called asynchronously
});

// ── SIM RESULTS: NAMED BY WHAT IS IN THEM ─────────────────────────────────────────────────────────────────────────────────────────────
// The click only tells us which set the page SHOWED. Exporting several sets in a row could leave every file with the first set's name, so
// once a sim export has finished it is checked against the projections this extension converted today: the Proj column of a sim is the
// projection that was loaded (rounded to 0.1; combos are the sum), so the source whose numbers it carries is the source it came from.
// If the name it got says a different source (or none), the file is rewritten under the right one. No clear match → the name is left alone.
const SIM_STAT = { points: "pts", rebounds: "reb", assists: "ast", threes: "threepm" };
const simKey = n => String(n || "").toLowerCase().replace(/[.'’]/g, "").replace(/\s+(jr|sr|ii|iii|iv|v)$/, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
function simSource(text, parts) {
  const { headers, rows } = parseCSV(text);
  const col = n => headers.find(h => h.toLowerCase().trim() === n);
  const cP = col("player"), cM = col("market"), cV = col("proj");
  if (!cP || !cM || !cV) return null;
  const scores = [];
  Object.keys(parts).forEach(k => {
    const [sport, src, day] = k.split("|"); if (sport !== "NBA" || day !== today()) return;
    const by = {}; (parts[k].players || []).forEach(p => { by[simKey(p.name)] = p; });
    let seen = 0, hit = 0;
    rows.forEach(r => {
      const p = by[simKey(r[cP])], proj = parseFloat(r[cV]); if (!p || isNaN(proj)) return;
      const toks = String(r[cM] || "").toLowerCase().replace(/^player_/, "").split("_").filter(t => t !== "made");
      let sum = 0; for (const t of toks) { const f = SIM_STAT[t]; if (!f || p[f] == null) return; sum += p[f]; }
      if (!toks.length) return;
      seen++; if (Math.abs(sum - proj) <= 0.0501 + 1e-9) hit++;
    });
    if (seen >= 15) scores.push({ src, seen, hit, rate: hit / seen });
  });
  scores.sort((a, b) => b.rate - a.rate);
  const best = scores[0], next = scores[1];
  if (!best || best.rate < 0.9 || (next && next.rate > best.rate - 0.15)) return null;   // nothing matches clearly: do not guess
  return best;
}
async function handleSim(it, name, text, cfg) {
  const st = await sGet({ nflParts: {}, lastExport: null });
  const le = [pendingExport, st.lastExport].find(x => x && x.fromBox && Date.now() - x.at < 3 * 60000);
  if (le && name.toUpperCase().startsWith(le.src + "SIM-")) return;                      // named from the box on the page: that name stands
  const best = simSource(text, st.nflParts);
  if (!best) return;
  const want = best.src + "SIM-NBA";
  if (name.toUpperCase().startsWith(want + " ")) return;                                  // already carries the right source
  const folder = String(cfg.folder || "").replace(/[\\/:*?"<>|]+/g, " ").replace(/^[\s.]+|[\s.]+$/g, "").slice(0, 60);
  const fname = simName(best.src, "NBA"), outPath = (folder ? folder + "/" : "") + SIM_DIR + "/" + fname;
  ownNames.push(outPath);
  const newId = await dDownload({ url: "data:text/csv;charset=utf-8," + encodeURIComponent(text), filename: outPath, conflictAction: "uniquify", saveAs: false });
  if (newId == null) { ownNames.pop(); return; }                                          // could not write it: the export stays as it is
  removeOriginal(it.id, name);
  const s = await sGet({ log: [] });
  await sSet({ log: [{ at: Date.now(), from: name, to: fname, src: best.src, sport: "NBA", n: best.seen }].concat(s.log).slice(0, 20) });
  note(`Sim renamed → ${fname}`, `${name} carries ${best.src}'s projections (${best.hit} of ${best.seen} lines match).`);
}

// Remove a file. Right after "complete" it can still be held by the browser / a scanner, so retry a few times before giving up
// (and say so in the log + a notification instead of silently leaving two files).
function removeOriginal(id, name, attempt) {
  attempt = attempt || 1;
  chrome.downloads.removeFile(id, () => {
    const err = chrome.runtime.lastError;
    if (!err) { chrome.downloads.erase({ id }); return; }
    if (attempt < 5) { setTimeout(() => removeOriginal(id, name, attempt + 1), attempt * 1500); return; }
    enqueue(async () => { const s = await sGet({ log: [] }); await sSet({ log: [{ at: Date.now(), from: name, to: "", src: "", n: 0, err: "original not removed: " + (err.message || "blocked") }].concat(s.log).slice(0, 20) }); });
    note("Original kept: " + name, "Chrome wouldn't delete the raw export (" + (err.message || "blocked") + "). Delete it by hand.");
  });
}
function note(title, message) {
  try { chrome.notifications.create({ type: "basic", iconUrl: "icon.png", title, message }); } catch (e) {}
}

// ── LINEUP PAGES FOR THE NBA BLENDER ─────────────────────────────────────────────────────────────────────────────────────────────────
// The blender's UPDATE LINEUPS button asks for the RotoGrinders and Tabs lineup pages. Each is opened in a background tab of this browser
// (so it is your own logged-in session), read as the same text a select-all copy gives, and the tab is closed again. The text goes to the
// blender tab that asked and nowhere else; nothing is stored.
const LINEUP_PAGES = { rg: "https://rotogrinders.com/lineups/nba", tabs: "https://app.tabsnba.com/#lineups", impact: "https://rotogrinders.com/grids/nba-dfs-injury-report-analysis-from-the-situation-room-2703084?site=fanduel" };
const sleep = ms => new Promise(r => setTimeout(r, ms));
function pageText() {   // runs inside the page
  let t = "";
  try { const sel = window.getSelection(); sel.removeAllRanges(); sel.selectAllChildren(document.body); t = sel.toString(); sel.removeAllRanges(); } catch (e) {}
  let inner = ""; try { inner = document.body.innerText || ""; } catch (e) {}
  // every piece of visible text on its own line: closest to what a hand copy gives when the page glues things together
  let nodes = ""; try { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), out = []; let n; while ((n = w.nextNode())) { const v = n.nodeValue.replace(/\s+/g, " ").trim(), p = n.parentElement; if (!v || !p || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(p.tagName)) continue; out.push(v); if (out.length > 6000) break; } nodes = out.join("\n"); } catch (e) {}
  if (!t || t.length < 200) t = inner;
  return { t, inner, nodes };
}
async function grabPage(url) {
  let tab;
  try { tab = await chrome.tabs.create({ url, active: false }); } catch (e) { return { err: "could not open the page" }; }
  let text = "", prev = -1, stable = 0, err = "", extra = null;
  try {
    for (let i = 0; i < 28; i++) {                          // up to ~45 seconds: the page has to load, then stop changing
      await sleep(i < 2 ? 2500 : 1500);
      let cur = "";
      try { const r = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: pageText }); const res = (r && r[0] && r[0].result) || ""; if (res && typeof res === "object") { cur = res.t || ""; extra = res; } else cur = res || ""; } catch (e) { err = String(e && e.message || e).slice(0, 80); continue; }
      if (cur.length > 1500 && cur.length === prev) { stable++; if (stable >= 2) { text = cur; break; } } else stable = 0;
      prev = cur.length; text = cur;
    }
  } finally { try { await chrome.tabs.remove(tab.id); } catch (e) {} }
  if (!text || text.length < 400) return { err: err || "the page came back empty (logged out?)" };
  const cut = v => String(v || "").slice(0, 400000);
  return extra ? { text: cut(text), alt: cut(extra.inner), alt2: cut(extra.nodes) } : { text };
}
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg || msg.type !== "psx-lineups") return;
  const from = (sender && sender.url) || ""; if (!/^https:\/\/nbablender-3\.vercel\.app\//.test(from)) { const no = { err: "not allowed from this page" }; reply({ rg: no, tabs: no, impact: no }); return; }
  Promise.all([grabPage(LINEUP_PAGES.rg), grabPage(LINEUP_PAGES.tabs), grabPage(LINEUP_PAGES.impact)]).then(([rg, tabs, impact]) => reply({ rg, tabs, impact })).catch(e => { const no = { err: String(e) }; reply({ rg: no, tabs: no, impact: no }); });
  return true;
});

// NHL RG Solo auto — background worker.
// Every N minutes (only while switched on): ask your SOG Blender tab whether today's morning run is done and games are left;
// if so, open RotoGrinders' NHL projected stats in a background tab, grab the CSV export (with your login), close the tab,
// and hand the CSV to the blender tab, which checks RG against current prices and logs / sends only NEW RG Solo plays.
const RG_URL = "https://rotogrinders.com/projected-stats/nhl";
const DEFAULTS = { enabled: false, interval: 5, window: 10, toolUrl: "" };
// "FPTS Updated: 4 hours ago" → minutes (null = couldn't read it).
function agoMinutes(t) {
  const m = String(t || "").toLowerCase().trim(); if (!m) return null;
  if (/just now|moments? ago|seconds? ago|less than a minute/.test(m)) return 0;
  const n = m.match(/(\d+|an?|one)\s*(second|minute|min|hour|hr|day|week|month)s?/); if (!n) return null;
  const k = /^\d+$/.test(n[1]) ? Number(n[1]) : 1, u = n[2];
  return u.startsWith("sec") ? 0 : u.startsWith("min") ? k : u.startsWith("h") ? k * 60 : u === "day" ? k * 1440 : u === "week" ? k * 10080 : k * 43200;
}
function fptsUpdatedFromHtml(html) {
  const txt = String(html || "").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
  const m = txt.match(/FPTS Updated\s*:?\s*([^:]{1,40}?ago|just now)/i) || txt.match(/(?:Projections?|Last)\s+Updated\s*:?\s*([^:]{1,40}?ago|just now)/i);
  return m ? m[1].trim() : null;
}
async function sha(text) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)); return [...new Uint8Array(b)].slice(0, 12).map(x => x.toString(16).padStart(2, "0")).join(""); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function cfg() { return Object.assign({}, DEFAULTS, await chrome.storage.local.get(Object.keys(DEFAULTS))); }
async function setStatus(s) {
  const today = new Date().toLocaleDateString("en-CA");
  const prev = (await chrome.storage.local.get("status")).status || {};
  const newToday = (prev.day === today ? prev.newToday || 0 : 0) + (s.newPlays || 0);
  const status = Object.assign({ at: Date.now(), day: today, newToday }, s);
  await chrome.storage.local.set({ status });
  chrome.action.setBadgeText({ text: newToday ? String(newToday) : "" });
  chrome.action.setBadgeBackgroundColor({ color: s.ok === false ? "#b91c1c" : "#0d9488" });
  return status;
}
async function schedule() {
  const c = await cfg();
  await chrome.alarms.clear("rgtick");
  if (c.enabled) chrome.alarms.create("rgtick", { periodInMinutes: Math.max(1, Number(c.interval) || 5), delayInMinutes: 1 });
}
chrome.runtime.onInstalled.addListener(schedule);
chrome.runtime.onStartup.addListener(schedule);
chrome.storage.onChanged.addListener(ch => { if (ch.enabled || ch.interval) schedule(); });
chrome.alarms.onAlarm.addListener(a => { if (a.name === "rgtick") run(false); });
chrome.runtime.onMessage.addListener((m, _s, reply) => { if (m && m.type === "runNow") { run(true).then(reply); return true; } });

async function exec(tabId, func, args) {
  const [r] = await chrome.scripting.executeScript({ target: { tabId }, world: "MAIN", func, args: args || [] });
  return r && r.result;
}
async function waitLoaded(tabId, ms) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const t = await chrome.tabs.get(tabId).catch(() => null); if (!t) return false; if (t.status === "complete") return true; await sleep(500); }
  return false;
}
// The blender tab: any open tab whose page has window.nhlRgBackgroundRun (your own tab first, so it isn't fighting a second copy).
async function findToolTab(c) {
  const tabs = await chrome.tabs.query({});
  const cand = tabs.filter(t => /^https:/.test(t.url || "") && (c.toolUrl ? (t.url || "").startsWith(c.toolUrl.replace(/\/+$/, "")) : /\.vercel\.app\//.test(t.url || "")));
  for (const t of cand) { try { if (await exec(t.id, () => typeof window.nhlRgBackgroundRun === "function")) return t; } catch (e) {} }
  if (!c.toolUrl) return null;
  const t = await chrome.tabs.create({ url: c.toolUrl, active: false, pinned: true });   // none open: open a pinned one
  await waitLoaded(t.id, 30000); await sleep(4000);
  try { if (await exec(t.id, () => typeof window.nhlRgBackgroundRun === "function")) return t; } catch (e) {}
  return null;
}
// Runs inside the RotoGrinders page: find the CSV export control and capture the file instead of saving it.
function captureRgCsv() {
  return (async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const label = e => [e.textContent, e.getAttribute("title"), e.getAttribute("aria-label"), e.getAttribute("href"), e.getAttribute("download"), e.className && String(e.className)].filter(Boolean).join(" ");
    const find = () => [...document.querySelectorAll("a,button,[role=button]")].find(e => /\b(csv|export)\b/i.test(label(e))) ||
      [...document.querySelectorAll("a,button,[role=button]")].find(e => /\bdownload\b/i.test(label(e)));
    let btn = null; for (let i = 0; i < 40 && !(btn = find()); i++) await wait(500);
    const um = (document.body.innerText || "").replace(/\s+/g, " ").match(/FPTS Updated\s*:?\s*([^:]{1,40}?ago|just now)/i);
    const updated = um ? um[1].trim() : null;
    if (/log ?in|sign ?in/i.test(document.title) || document.querySelector("form[action*='login']")) return { ok: false, error: "RotoGrinders wants you to log in — open rotogrinders.com and sign in" };
    if (!btn) return { ok: false, error: "couldn't find the CSV export button on " + location.pathname };
    const href = btn.getAttribute("href") || "";
    if (href && !/^(#|javascript:|blob:|data:)/i.test(href)) {
      const r = await fetch(new URL(href, location.href), { credentials: "include" });
      return { ok: r.ok, csv: await r.text(), via: "link", updated, error: r.ok ? null : "export link said " + r.status };
    }
    if (/^data:/i.test(href)) return { ok: true, csv: decodeURIComponent(href.slice(href.indexOf(",") + 1)), via: "data", updated };
    const got = new Promise(res => {
      const oc = URL.createObjectURL;
      URL.createObjectURL = function (b) { try { if (b instanceof Blob) b.text().then(t => res({ ok: true, csv: t, via: "blob" })); } catch (e) {} return oc.apply(this, arguments); };
      const ac = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () { const h = this.href || ""; if (/^data:/i.test(h)) { res({ ok: true, csv: decodeURIComponent(h.slice(h.indexOf(",") + 1)), via: "data" }); return; } if (/^blob:/i.test(h)) return; return ac.apply(this, arguments); };
      setTimeout(() => res({ ok: false, error: "clicked export but no CSV came out" }), 15000);
    });
    btn.click();
    return got.then(r => Object.assign(r, { updated }));
  })();
}
// While we grab the CSV, cancel any download RotoGrinders starts so your Downloads folder doesn't fill up.
let capturing = false;
chrome.downloads.onCreated.addListener(d => {
  if (!capturing) return;
  if (/rotogrinders|^blob:|^data:/i.test((d.url || "") + " " + (d.finalUrl || "")) || /RG-NHL/i.test(d.filename || "")) chrome.downloads.cancel(d.id).then(() => chrome.downloads.erase({ id: d.id })).catch(() => {});
});
async function getRgCsv() {
  const tab = await chrome.tabs.create({ url: RG_URL, active: false });
  capturing = true;
  try {
    await waitLoaded(tab.id, 45000); await sleep(2500);
    const r = await exec(tab.id, captureRgCsv);
    if (!r || !r.ok) throw new Error((r && r.error) || "no CSV");
    if (!/PLAYERID/i.test(r.csv) || !/\bSOG\b/i.test(r.csv)) throw new Error("got a file, but it isn't the RG NHL CSV");
    return { csv: r.csv, updated: r.updated };
  } finally { capturing = false; chrome.tabs.remove(tab.id).catch(() => {}); }
}

let running = false;
async function run(manual) {
  const c = await cfg();
  if (!manual && !c.enabled) return null;
  if (running) return setStatus({ ok: false, msg: "already running" });
  running = true;
  try {
    const tool = await findToolTab(c);
    if (!tool) return await setStatus({ ok: false, msg: c.toolUrl ? "couldn't open your SOG Blender (check the URL in settings)" : "open your SOG Blender tab (or set its URL in the extension)" });
    const st = await exec(tool.id, () => window.nhlRgBackgroundStatus());
    if (!st || !st.ok) return await setStatus({ ok: false, msg: "SOG Blender didn't answer — refresh that tab" });
    if (!st.morningDone) return await setStatus({ ok: true, msg: "waiting for today's morning model run" });
    if (st.games && !st.gamesLeft) return await setStatus({ ok: true, msg: "every game has started — done for today" });
    // Only right after RotoGrinders updates: "FPTS Updated" must be within the window, and each update is processed once.
    const win = Math.max(1, Number(c.window) || 10);
    let updated = null;
    try { const h = await fetch(RG_URL, { credentials: "include", cache: "no-store" }); if (h.ok) updated = fptsUpdatedFromHtml(await h.text()); } catch (e) {}
    let mins = agoMinutes(updated);
    if (mins != null && mins > win) return await setStatus({ ok: true, msg: `RG last updated ${updated} — waiting for a fresh update (window ${win} min)`, rgUpdated: updated });
    const got = await getRgCsv();
    if (got.updated) { updated = got.updated; mins = agoMinutes(updated); }
    if (mins != null && mins > win) return await setStatus({ ok: true, msg: `RG last updated ${updated} — waiting for a fresh update (window ${win} min)`, rgUpdated: updated });
    const hash = await sha(got.csv), { lastHash, seenHash } = await chrome.storage.local.get(["lastHash", "seenHash"]);
    if (hash === lastHash) return await setStatus({ ok: true, msg: `RG updated ${updated || "?"} — this update was already checked`, rgUpdated: updated });
    // Couldn't read "FPTS Updated": only a file that changed since the last one we saw counts as fresh (the first one just sets the baseline).
    if (mins == null) {
      await chrome.storage.local.set({ seenHash: hash });
      if (!seenHash || seenHash === hash) return await setStatus({ ok: true, msg: "couldn't read RG's update time — waiting for the CSV to change", rgUpdated: null });
    }
    const r = await exec(tool.id, csv => window.nhlRgBackgroundRun(csv), [got.csv]);
    if (r && r.ok) await chrome.storage.local.set({ lastHash: hash });
    return await setStatus({ ok: !!(r && r.ok), msg: (r ? r.reason : "no answer") + (updated ? ` · RG updated ${updated}` : ""), newPlays: (r && r.newPlays) || 0, checked: r && r.checked, rgUpdated: updated });
  } catch (e) { return await setStatus({ ok: false, msg: String(e && e.message || e) }); }
  finally { running = false; }
}

// Keep Tabs Fresh: once a minute, every page on the list that is due gets its tab reloaded. Nothing is read from a page and nothing is sent anywhere.
// The tab you are looking at is never reloaded under you: it waits until you switch away. A page whose tab was closed is reopened in the background.
const MIN_EVERY = 1, DEFAULT_EVERY = 5;
const get = async () => Object.assign({ on: true, pages: [] }, await chrome.storage.local.get(["on", "pages"]));
const key = u => { try { const x = new URL(u); return x.origin + x.pathname.replace(/\/+$/, ""); } catch (e) { return u; } };
let busy = false;

const arm = () => chrome.alarms.create("ktf-tick", { periodInMinutes: 1 });
chrome.runtime.onInstalled.addListener(arm); chrome.runtime.onStartup.addListener(arm);
chrome.alarms.onAlarm.addListener(a => { if (a.name === "ktf-tick") tick(false); });

async function findTab(p) {
  if (p.tabId != null) { try { const t = await chrome.tabs.get(p.tabId); if (t && key(t.url || t.pendingUrl || "") === key(p.url)) return t; } catch (e) {} }
  const all = await chrome.tabs.query({}); return all.find(t => key(t.url || "") === key(p.url)) || null;
}
async function looking(t) { if (!t.active) return false; try { const w = await chrome.windows.get(t.windowId); return !!w.focused; } catch (e) { return false; } }

async function refresh(p, force) {
  let t = await findTab(p);
  if (!t) { t = await chrome.tabs.create({ url: p.url, active: false }); return { tabId: t.id, note: "reopened in the background" }; }
  if (!force && await looking(t)) return { tabId: t.id, wait: true };
  await chrome.tabs.reload(t.id); return { tabId: t.id, note: "reloaded" };
}

async function tick(forceId) {
  if (busy) return; busy = true;
  try { const st = await get(); if (!st.on && !forceId) return; let changed = false;
    for (const p of st.pages) { const force = forceId === p.id; if (!force && (forceId || !p.on)) continue;
      if (!force && Date.now() - (p.lastAt || 0) < Math.max(MIN_EVERY, p.every || DEFAULT_EVERY) * 60000 - 5000) continue;
      try { const r = await refresh(p, force); p.tabId = r.tabId; if (r.wait) { p.note = "waiting: you are on this tab"; } else { p.lastAt = Date.now(); p.note = r.note; p.count = (p.count || 0) + 1; } }
      catch (e) { p.note = "failed: " + String(e && e.message || e).slice(0, 80); p.lastAt = Date.now(); }
      changed = true; }
    if (changed) { const now = await get(); const byId = new Map(st.pages.map(p => [p.id, p]));   // keep any edit made in the popup meanwhile
      await chrome.storage.local.set({ pages: now.pages.map(q => { const p = byId.get(q.id); return p ? Object.assign({}, q, { tabId: p.tabId, lastAt: p.lastAt, note: p.note, count: p.count }) : q; }) }); }
  } finally { busy = false; }
}
chrome.runtime.onMessage.addListener((m, s, reply) => { if (m && m.type === "ktf-now") { tick(m.id).then(() => reply({ ok: true })); return true; } });

# Keep Tabs Fresh (Chrome extension)

Reloads the pages you choose every few minutes while they sit in background tabs, so Stok, Saber, RotoGrinders and Tabs are up to date when you go to them.

## Install (once)
1. Chrome → `chrome://extensions` → turn on **Developer mode**.
2. **Load unpacked** → pick this folder.

## Use
1. Go to a page you want kept fresh.
2. Click the extension icon → **+ KEEP THIS TAB FRESH**.
3. Set **refresh all every N min** at the top (minimum 1). There is one timer for the whole list: every page is reloaded at the same moment. The list and the minutes are saved and are still there after Chrome restarts.

- The tab you are looking at is never reloaded under you; it is reloaded once you switch away.
- If you close a page's tab it is reopened in the background at its next turn. Remove it from the list (✕) to stop that.
- The **running** switch stops everything; each page has its own **on** switch. **NOW** reloads one page right away; **REFRESH ALL NOW** reloads them all and restarts the timer.
- It only reloads tabs. It reads nothing from the pages and sends nothing anywhere.
- Works only while Chrome is open. If a site signs you out, the reload shows its login page until you sign in again.

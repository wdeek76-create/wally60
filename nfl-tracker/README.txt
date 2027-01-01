DEPLOY (Vercel Drop — same way you deployed before)
====================================================
1. Go to vercel.com -> your project "nfl-props-tracker-1"
2. Settings -> Environment Variables -> Add:
      Name:  OPTICODDS_API_KEY
      Value: (paste your OpticOdds key)
   Save. Then add a second one:
      Name:  ROTOWIRE_API_KEY
      Value: (paste your RotoWire API key)
   Save. (The Blender tab's ROTOWIRE source pulls from it automatically.)
3. Go back to the project Overview page.
4. Drag THIS WHOLE FOLDER (nfl-props-tracker-deploy) onto the page.
   Vercel deploys it. Wait for "Ready".
5. Open the site -> click "⚙ OpticOdds" -> "Test connection".
   Should say "✓ Connected. OpticOdds returned N sports."
6. Click a game in the ticker -> "📊 Live Odds".

FILES
=====
index.html     your tracker (calls /api/odds on the same site)
blender.html   the NFL Blender — opens inside the tracker's "Blender" tab (first tab).
               To update the blender later, replace this file with the new version
               (keep the name blender.html) and redeploy.
api/odds.js    tiny server function: adds your key, calls OpticOdds, returns data
api/rotowire.js  server function for RotoWire (adds ROTOWIRE_API_KEY, the key never reaches the page)
package.json   tells Vercel the api file is modern JS

If you ever host index.html somewhere else (GitHub Pages), open ⚙ OpticOdds
in the tool and set the backend to:  https://nfl-props-tracker-1.vercel.app/api/odds

SEND TO DISCORD + SENT TRACKER
- On the Ensemble source, "📤 Send to Discord" builds the same image as "🖼 Discord Card" and
  posts it to your Discord webhook (asked for the first time; change it on the Sent tab).
  The webhook URL is saved only in this browser. Each send pings role 1555588738191589538
  (change or turn off with "Change role" on the Sent tab).
- Every pick that was actually drawn on that image is logged to the "📤 Sent" tab, at the best
  price shown on the card. Grades follow the Ensemble automatically; W / L / P on a row
  overrides by hand ("auto" hands it back). Sending the same pick again doesn't double it.
- "📤 Send Nick Card" posts the Nick Card to its OWN webhook and pings its own role (both asked
  on the first send; change either on the Sent tab). The Nick card MUST tag a role: with no role
  set it asks, and sends nothing until one is entered. Nick sends are not logged to Sent.

SENT TAB: TEXT VERSION + PASTE
- Each Send to Discord also copies the card's picks as text, one per line:
    Cam Ward: u0.5 Pass TD +174
  The Sent tab has "Copy text" buttons per week for the same thing.
- "Paste sent picks" on the Sent tab adds lines in that format (your results format works too:
  "Bo Nix: o32.5 Pass Att -115 LOSS (29) = -1.15u"). WIN/LOSS/PUSH on a line grades it; a line
  without one grades itself from any source's graded actual for that player + market.

DISCORD RECAP + STORAGE (Sent tab)
- Discord recap: pick a week -> preview, "Copy recap", or "Post to Discord" (Partners webhook,
  plain text, no role tag). Same layout as Copy Week Recap: the Week line and the pick lines are
  what went out on Discord (card prices); MTD / YTD are the overall model (Ensemble with the
  dashboard's tier + Yardage settings).
- Storage: how much of this browser's ~5 MB is used, the biggest saved items, and whether the
  Sent list's backup database works. "Clear old backup copies" removes only old cleanup backups.

BACKUP / RESTORE (Sent tab -> Storage)
- "Download backup" saves everything this site keeps in the browser to one .json file: every
  source's picks, Ensemble, Sent list, Blender bets, settings, webhooks.
- "Restore backup..." loads a backup file back (asks first; each item in the file replaces the
  current one). Use it on a new browser/computer too.
- Before the one-time headshot-image cleanup runs, the exact pick lists are copied into the
  browser database; "Undo image cleanup" puts them back if anything were ever missing.

WHERE PICKS ARE SAVED (since Oct 29)
- Source pick lists (FTN, 4for4, Rotowire, Stokastic, Dimers, Blitz, RTS, Fantasy Points) live in
  the browser's IndexedDB database (no ~10 MB limit) instead of localStorage. Moved over on the
  first load; the localStorage copies are removed to free space.
- Ensemble, hand-added picks and the deleted-picks list stay in localStorage (the Blender reads the
  Ensemble) AND get a database copy; if a localStorage save ever fails, the copy is used on reload.
- Sent tab -> Storage shows both: browser storage (and its limit) and what's in the database.
- One-time: the Oct 29 - Nov 2 board (25 Ensemble picks + their source picks) was rebuilt from the
  Nick card after it was lost to full storage.

PROPSHOP CSV IMPORT
- In PropShop, export the CSV for a source. In the tracker: pick that source -> + Paste Props ->
  "Import CSV" -> choose the file (pasting the CSV text into the box works too).
- One file = every market for that source; all its markets get ticked off for the week.
- Edge = the CSV's "ROI (%)". Props Builder rows are ignored. Per player + market + side the best
  real book is the pick; other books at that line give the worst playable price; other lines that
  clear the edge are alt lines. Game times in the file are UTC and are converted to local time.
- Importing the same file again updates picks instead of duplicating them.

STORAGE BUTTON
- "Storage" in the top bar opens the storage panel (usage, what's in the database, backup/restore).

--- Dec 24 update ---
* Import CSV(s): pick several PropShop CSV exports at once (paste modal → 📄 Import CSV(s), or the
  "Paste to which source?" box on Ensemble). Each file goes to the source its filename names
  (FTN/FTNSIM, Rotowire/RW, Stok/Stokastic, 4for4, FP, Dimers); anything it can't tell asks with a dropdown.
* Send to Partners copy: cleaner Telegram format — bold player + line, one books line (top 4) with
  depth, alts on one line. Clipboard carries bold (HTML) and **markers**.
* ✈️ Telegram (next to Send to Partners): bot token + channel. When set, Send to Partners copies AND
  (after a confirm) posts to the channel, split into several messages if long.
* Cards: big slates split into several pictures (8 tiles each, 6 on Nick's), bigger text; Discord
  sends all pages in one post.
* Main book rule: an exchange needs $500+ at/better than play-to (counting everything behind the top
  price) to be the main book (card headline, the price Sent tracks, first book in the copy). Thinner
  exchanges still show with the other books. A pick whose only books at play-to are thin exchanges
  doesn't make the card or the copy.
* Cards grouped by game (game bar with matchup, time, prop count); every book shown, no "+N more".
* Partners copy: no emojis, every book listed.
* Sent tab → 📤 Post recap: pick Partners Discord, Nick Discord and/or Telegram (the ones set up are ticked).
* Weekly 📋 (Ensemble): copies the week recap AND posts it straight to Nick's Discord + Telegram (whichever are set up), no confirm.
* ✈️ Telegram: leave the channel box empty and the tracker finds the channel itself (bot must be admin + one message posted in the channel).
* Dashboard → Odds Buckets: record/P&L/ROI by logged price (-200 or shorter … +200 or longer), all + Over/Under, with break-even win % per bucket. Ensemble dashboard = the main model's picks (same filters as the rest of the dashboard).
* Weekly tab (graded picks only — pending ones are on the Pending tab): each week grouped by day, then by game (kickoff order), each with its record. Week 📋 = whole week as before; a day's or game's 📋 = recap of just that day/game (TNF/MNF/SNF tagged), copied and posted the same way.
* Pending → Needs Manual Grade: the player's name links to his ESPN game log (ESPN search if his ESPN id isn't known).
* Send to Partners: re-checks live prices each time and leaves out any pick no book has at/better than its play-to (or no book offers at all). The play-to partners see is 10 cents worse, rounded to the next worse 5 (-143 → -155, +125 → +115); the tracker's own play-to is unchanged.
* Nick card: each pick on it is tracked at the card's live best price + book (not PropShop's odds, kept as psOdds). First card wins; re-pastes don't move it; graded picks untouched.
* Send to Discord (Partners and Nick) posts TEXT now instead of the picture: same picks, drop rules, Sent logging and Nick tracking; role ping on the first message; split under Discord's 2000-character limit; no dashes/dots as separators. Nick's text adds each pick's sources. The 🖼 card buttons still make the picture.
* Nick's 🖼 card picture is the table layout again (same dark theme); Partners card stays tiles.
* Nick's table: TRACKING PRICE column (was Best price); columns now Player · Prop · Tracking price · Books · Sources (compact one line per source: proj, edge, play-to); tile fonts/sizes.
* Tracking rule: a pick's tracking price must be Pinnacle, FanDuel, Props Builder, bet105 or an exchange with $500+ at/better than play-to. Only DraftKings (or other books) there = not on the card/copy; Nick's card drops it from tracking.

# PropShop CSV Auto-Format (Chrome extension) — NBA + NFL

Download a projections CSV the normal way and it is replaced by the PropShop version, named with the source, the sport and the time it came down: `RG-NBA 2.17pm.csv`, `STOK-NFL 2.17pm.csv`, ...
- **NBA**: Tabs, Sharpr, STOK (Data Hub Stats), RG (projections-nba), Saber, RotoWire, Dimers → `Player, Team, Minutes, Points, Rebounds, Assists, Three Pointers`
- **NFL**: Dimers, FTN, RotoWire, FantasyPts, 4for4, RTS, Stok Data Hub → `Player, Team, Pass_Att … Rec_Yds` (the NFL blender's EXPORT PS columns)
- **NFL parts are merged**: Stok's pass / rush / rec files, RotoWire's QB / RB-WR-TE / master exports and FTN's full / QB exports are merged per player across the day. Each new part writes a fresh combined file named `STOK-MASTER-NFL 2.31pm.csv` and removes the earlier one, so the MASTER file always has everything downloaded so far.
- RotoWire and FantasyPts share a layout: a file is labelled FPTS only when its name says FantasyPts, otherwise RW.
- 4for4 and RTS carry no team column, so Team is blank in their PropShop files.
Upload that to PropShop (the blender's Upload tab takes it too). Any other CSV is left alone. Output is the same as the blender's EXPORT PS button.
Want the raw export kept as well? Tick **Keep the original file too** in the toolbar popup.

## Install (once)
1. Chrome → `chrome://extensions` → turn on **Developer mode** (top right).
2. **Load unpacked** → pick this `ps-extension` folder.
3. On the extension's card click **Details** → turn on **Allow access to file URLs** (it needs this to read the downloaded file).

That's it. The toolbar icon shows the last conversions and an on/off switch.

## Notes
- Sharpr, RG and Dimers exports have no minutes column, so Minutes is blank in their PS files (PropShop accepts that).
- An export with no numbers in it yet (RG before it publishes, a header-only Sharpr file) gets a "nothing to convert" notice instead of an empty file.
- Players with no numbers (OUT) are dropped, same as the blender.
- Each file name carries the download time, so re-downloading later in the day never overwrites the earlier one.
- To update: replace the folder's files and hit the refresh arrow on the extension card.

## 2.4

- **One file at a time.** Finished downloads are processed in a strict queue. Before, a source that dropped several files at once (Saber by game, Stok pass / rush / rec) was merged by overlapping handlers and players from some files were missing from the MASTER, while their raw exports had already been deleted. Each merge now sees everything before it, and a raw export is removed only after its players are stored and the combined file is written.
- **Own folder.** The labeled PropShop files are saved in `Downloads/PropShop/` (change the name in the popup, or clear it to save straight into Downloads), apart from the raw exports.
- The previous build is kept as `ps-extension-2.3-backup.zip` in the repo root.

## 2.5

- **Sim results named after what you loaded.** On theprop.shop the extension notes the projections file you load into the sim (file picker or drag-and-drop). The `simulation_results.csv` that follows is saved as `RGSIM-NBA 2.31pm.csv` (source + SIM + sport + time) in the same folder as the labeled files. A small badge bottom-left shows what is loaded. A load older than 3 hours no longer names a sim, and any other download keeps its own name.
- Needs the new site permission for theprop.shop: after updating, reload the extension and refresh the theprop.shop tab.

## 2.6

- **Projection set named for you.** After you load one of the labeled files into the sim (`RG-NBA 2.17pm.csv`), the field where the site asks for the projection set's name is filled with the source (`RG`). Only an empty name field is touched (one in a dialog, or one labelled as the set / a name), never the player search and never text you already typed. Nothing is submitted for you.
- **Export named from the set.** On the Export to CSV click the selected Projection Set is read from the page and the download is saved as `RGSIM-NBA 2.31pm.csv`. If the set can't be read, the file last loaded names it.

## 2.7

- Fix: the labeled files (RG-NBA, SABER-NBA, ...) were saving as `download.csv` since 2.5. The sim-export naming hook made Chrome ignore the name the extension gave its own files. The hook now hands each of our files its proper name, so they save as `RG-NBA <time>.csv` in the output folder like 2.3/2.4 did.

## 2.8

- Fix: exporting several sims in a row named them all after the first set (Stok's sim saved as RGSIM). Two changes:
  - A file loaded after the last export now names the next export when the page is still showing the old set.
  - Every finished sim export is checked against the projections converted today (its Proj column is the loaded projection). If the name says the wrong source, the file is rewritten under the right one. No clear match → the name is left alone.

## 2.9

- Sim export name comes from theprop.shop's Projection Set box, read from the site's real picker (`projection-select-label`). Whatever the box shows when you click Export to CSV is the name: "stok" → `STOKSIM-NBA <time>.csv`. No order of steps matters. Only if the box can't be read does the last loaded file, then the contents check, name it.
- Upload: if the site asks for the set's name in a browser prompt, it opens prefilled with the source of the file you loaded (new `page.js`).
- NBA re-downloads: only Saber (exported by game) is combined into a MASTER file. Any other NBA source re-downloaded the same day is saved as itself (`RG-NBA <time>.csv`) with exactly what the new file holds, and replaces the earlier one.

## 3.0

- Auto export: after you press Run simulation, Export to CSV is pressed for you once the run finishes (popup switch "Auto export when a PropShop sim finishes", on by default). The file is named from the Projection Set box as before.
- Upload dialog ("Map CSV columns to data fields"): the Projection name box is filled with the source of the file you loaded (RG, STOK, SABER...) when it is empty or holds the file's own name. Anything you typed is left alone.
- Enter in that dialog presses Confirm. Not while a dropdown list is open, and Enter on Cancel / Reset still does that button.

## 3.1
- **Projection name on upload**: every time the "Map CSV columns to data fields" dialog opens, the name box is set for you. One of our files ("RG-NBA 9.10am.csv") puts in the source (RG). Any other file leaves the box empty with the cursor in it. It replaces whatever the site put there, works even when the site opens the file without a normal file picker, and stops the moment you type.
- **Sims folder**: sim exports are saved in `Sims` inside the labeled-files folder (Downloads/PropShop/Sims/RGSIM-NBA 2.31pm.csv).
- **No export on a sim error**: if the page shows an error (alert / toast) after Run simulation, auto export does nothing, so the previous run's results are not saved as a new sim.

## 3.7

- **Several files at once on theprop.shop.** Pick more than one projections file in the site's upload box (it now allows several), or drag several onto the page. They are loaded one at a time: each one's "Map CSV columns" dialog opens, the name box gets the source (RG, STOK, SABER...) and Confirm is pressed for you, then the next file goes in. A file that is not one of the labeled ones, or a dialog whose Confirm is not ready, waits for you; finish it and the rest follow. You still pick the set and press Run simulation yourself.

## 3.6

- UPDATE LINEUPS: each page is sent three ways (as a copy, as laid out, one piece of text per line) so the Blender can use whichever reads cleanly. Fixes Tabs coming back with 0 starters.

## 3.5

- UPDATE LINEUPS also fetches the RotoGrinders Situation Room grid (RG impact ratings), the same way as the two lineup pages.

## 3.4

- **Lineups for the NBA blender.** The blender's UPDATE LINEUPS button (and a Morning CSV upload) asks this extension for the RotoGrinders and Tabs lineup pages. Each is opened in a background tab of your own browser, read as the text a select-all copy gives, and closed again. The text goes only to the blender tab that asked; nothing is stored. Chrome asks you to approve the new site access (rotogrinders.com, app.tabsnba.com, nbablender-3.vercel.app) when you load this version.

## 3.3

- The NBA blender's own RotoWire export ("RW-NBA 2.17pm.csv") is now saved into the same folder as the files this extension writes (PropShop by default), instead of straight into Downloads. Only the folder changes; the file is not read or converted.

## 3.2
- **After updating the extension, refresh the theprop.shop tab.** A tab that was open during the update keeps the old copy, which can no longer name files or auto export. That tab now shows a red note saying so instead of silently doing nothing.
- **Enter runs the simulation**: same as pressing "Run simulation". Not inside a dialog, a dropdown or a multi-line box, and not while a button has the focus.

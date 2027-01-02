# SM Auto-Bet (FanDuel) — Brave / Chrome, desktop

Bets Sharp Money's FanDuel alerts for you, using your exact SM settings: the same plays SM sends
(same minimums, markets, muted windows), first alert on each play only.

## Install
1. Unzip, then `brave://extensions` → **Developer mode** → **Load unpacked** → pick `sm-autobet-extension`.
2. If you open Sharp Money as a file on your PC: on the extension's **Details** page turn on **Allow access to file URLs**.
3. Reload the Sharp Money page.

## Use
- Click the 🤖 extension icon → tap **OFF — tap to start**. The icon shows a green **ON** while it's running.
- It stays on until **you** turn it off (Sharp Money's own time windows decide what gets sent / bet).
- **FanDuel signed out?** It turns itself **off**, the icon shows a red **OUT**, you get a desktop notification and a toast in Sharp Money. Log back in and turn it on again.
- Keep **one FanDuel tab open and logged in** (location on) and the **Sharp Money page open**.
- Defaults: **$60 a bet**, **$600 a day max**, **5 s countdown** before Place, **at least 2 min between bets** (alerts that come in meanwhile wait their turn, then bet only if the price is still good; anything that would be 5+ min old is skipped), **alert price or better**. All changeable in the popup.

## What it does on each alert
1. Opens the bet's add-to-slip link in your FanDuel tab.
2. Skips (and leaves the slip alone) if: the slip has any other bet in it, the player isn't in the slip,
   the price is worse than the alert (plus the ¢ you allow), there's no Place button, or it's a parlay.
3. Types the stake, shows a countdown with **Cancel** (price re-checked every second), presses **Place bet**.
4. Never accepts a "price changed" prompt. Each alert is bet at most once, even after reloads.
5. Every play still on the Sharp Money screen is tried (new or older), once each; a skipped one is retried 3 min later if it is still a play. Borrowed plays bet down to 10c worse than the book they borrow. Stops for the day at the daily max.

Every bet / skip shows as a toast in Sharp Money and in the popup log (it does not post to your Telegram channel).

# Exchange American Odds (Brave / Chrome, desktop)

On **Novig** and **ProphetX**, every price shown as cents / percent (54¢, 54%) or a share price ($0.54)
is shown as **American odds** instead: `54¢` -> `-117`, `40¢` -> `+150`. Live prices keep converting as they move.
It only rewrites the text you see; it never clicks or changes anything on the site.

## Install / update (Brave)
1. Download this `exch-odds-extension` folder to your PC (replace the old one).
2. `brave://extensions` -> **Developer mode** on -> **Load unpacked** (or hit the reload on it if it's already there).
3. Refresh Novig / ProphetX.

**Alt+A** flips back to the site's own prices (remembered). The "AMX" pill bottom-left shows it's running; tap it to hide it.
Prices are converted as shown (no fee added); anything under 3% or over 97% (fees etc.) is left alone.


## v3.0
- American odds everywhere, all the time (like 1.2).
- **Bottom-left switch:** `AMX ON` (green) / `AMX OFF · %/¢` (grey) -- tap OFF to make an order in the site's own prices, ON when you're done. Remembered. Alt+A does the same.
- ProphetX odds include its 2% fee on winnings.
- `Win $X`: hover a price to see how much to bet to win that amount (tap to change / turn off).
- `Fill $X`: an empty bet-slip amount box gets that amount (or the smaller max shown). Never the price box, never over what you typed, never presses Place. Tap to change / turn off.


## v3.1
- Fill now works by hand: click into the amount box -> a green **Fill $300** chip appears next to it -> tap it (or press **Alt+F**) and the amount goes in. Tap the bottom `Fill` button to change the amount / turn it off.
- **⏎ Enter bets** (bottom button, on by default): pressing Enter presses the slip's Place / Submit button -- the one next to the box you're typing in. Once per 2 seconds max. Tap the button to turn it off.

## v3.2
- Hover helper removed. Instead a **yellow label right under the box you type your $ in**: "$300 wins $256 at -117 · to win $200: bet $235" (price taken from the slip; ProphetX after the fee). Live as you type.

## v3.3
- Works on 4Cx too (4cx.com / .io / .co / .us).

## v3.4
- Novig's 3% fee on winnings is baked in from Dec 1 2026 (like ProphetX's 2%): odds shown, the bet-slip label and the to-win amounts are all after the fee.

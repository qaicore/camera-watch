# camera-watch

Watches for underpriced cameras and pushes them to your phone. It covers 358 models: premium compacts, mirrorless, DSLRs, lenses, film point-and-shoots, SLRs, rangefinders, medium format and DJI.

| Source | How | Speed |
|---|---|---|
| eBay (all US) | Official Browse API (free keys) | new listings every 3 min, full sweep every 12 h, auctions ending soon hourly |
| Craigslist (NYC, Long Island, NJ) | Search results pages | every 10 min |
| r/photomarket | Reddit's public feeds (RSS, falling back to old.reddit RSS, then JSON) | every 5 min |
| Facebook Marketplace, Mercari, OfferUp, ShopGoodwill | Can't be read by a script. `watchlist.html` has one-click saved searches for the hot models instead | the apps' own alerts |

Each alert shows the price, the cost including shipping to you, the estimated resale value, your max buy price, profit if you resell locally / on r/photomarket / on eBay, and warnings (likely scam, new seller, untested).

## Start (about 2 minutes)

You need Node.js 20 or newer (no other dependencies). Check in PowerShell:

```
node --version
```

Get the code (or use **Code → Download ZIP** on GitHub and unzip it):

```
git clone https://github.com/qaicore/camera-watch
cd camera-watch
node watch.mjs
```

The first run creates `config.json` and prints an ntfy topic like `camwatch-3f9a1c2b7d4e`:

1. Install the free **ntfy** app (Android or iPhone).
2. Tap **+**, enter the topic, and keep the server as `ntfy.sh`.
3. Go back to PowerShell and press Enter.

It then does a first pass over current listings, alerts you, and keeps watching. Leave the window open. Ctrl+C stops it.

Anyone who knows your topic name can read your alerts, so don't share it. If you prefer Discord or Telegram, put a webhook URL or bot token in `config.json`.

## Add eBay (about 10 minutes, free, strongly recommended)

Without eBay keys the watcher only reads Craigslist and r/photomarket.

1. Sign up at https://developer.ebay.com (free) and confirm your email.
2. Open **Application Keysets** and create a **Production** keyset.
3. eBay asks about "Marketplace Account Deletion" notifications. Choose the exemption (opt out, you don't store eBay user data). This tool stores no eBay user data.
4. Copy **App ID (Client ID)** and **Cert ID (Client Secret)** into `config.json`:
   ```json
   "ebay": { "clientId": "YourApp-...", "clientSecret": "PRD-...", ...
   ```
5. Check it:
   ```
   node watch.mjs check
   ```

The first eBay sweep takes about 10 minutes. It checks every model, and also compares each estimated resale value against live eBay asking prices. A value can only be lowered by that check, never raised.

## Commands

```
node watch.mjs              # run continuously
node watch.mjs now          # one full sweep, then exit
node watch.mjs check        # show what each source returns
node watch.mjs test-alert   # send a sample alert to your phone
node watch.mjs pages        # rebuild watchlist.html
npm test                    # run the tests (167 of them)
```

Files it writes next to itself:

- `config.json`: your settings
- `state.json`: what it already alerted on
- `deals.html`: everything found in the last 72 hours
- `watchlist.html`: max buy prices and saved-search links
- `alerts.csv`: a log of every alert, for your records
- `debug/`: raw copies of any page a source couldn't read (and every page, after `check`). Send these if a source shows 0 listings.

## How it decides what's a deal

1. **Match the title to a model.** The matcher reads titles the way sellers write them: "G7X Mk III", "a7iii", "μ-II", "T4 Super D" (that's a T5). It skips:
   - accessories ("case for X100V", "lens hood")
   - wanted ads, rentals and repair ads
   - "for parts" listings
   - lenses listed under a camera's mount name ("Pentax 67 105mm")

   Kits are valued as body + lens, so a DSLR kit whose L lens is worth more than the asking price gets caught.
2. **Work out the max buy price.** Resale value − selling fees − insured shipping to your buyer − your minimum profit (the larger of $35 or 10%). By default it assumes you resell on r/photomarket (PayPal fees).
3. **Compare with the cost.** The cost is price + shipping to you; Craigslist is local pickup, so shipping is $0. At or under max buy is a **deal** 🔥. Up to 10% over, on a listing that takes offers, is **near** 👀: make an offer.
4. **Warn.**
   - Modern gear under 45% of its value gets a "likely scam" warning. Under 20% it's dropped.
   - Film under 25% gets "estate-type price: confirm it works".
   - eBay sellers with under 10 feedback get flagged.

## Tuning (config.json)

- `profit.sellVia`: `"photomarket"` (default), `"local"` (resell in person with no fees; more alerts), `"mercari"` (10% fee) or `"ebay"` (fewest alerts).
- `profit.minProfit` and `profit.minProfitPct`: the smallest flip worth your time (`0.1` means 10%).
- `profit.nearPct`: how far over max buy still counts as "near" (default 10%).
- `craigslist.sites`: add `"cnj"`, `"fairfield"` or `"hudsonvalley"` for a wider area.
- `notify.maxAlertsPerPass`: cap on alerts per pass (the rest go to `deals.html`).
- Values and models live in `lib/watchlist.mjs`. Change a `value` whenever you learn a better number from eBay **sold** listings. After editing a regex, run `npm test`.

If a setting is out of range or misspelled (an interval of 0, an unknown `sellVia`, a ZIP that isn't 5 digits), the watcher fixes it and prints a `config.json:` warning when it starts.

## How the code is organized

| File | What it does |
|---|---|
| `watch.mjs` | Commands, the polling schedule, and turning deals into alerts |
| `lib/watchlist.mjs` | The 358 models: resale values and how to recognize each in a title |
| `lib/match.mjs` | Title normalization, accessory/scam filters, kit valuation and the max-buy math |
| `lib/passes.mjs` | One function per source pass (eBay new listings, sweep and auctions, Craigslist, Reddit) |
| `lib/sources/` | Site-specific code: the eBay API client and the Craigslist and Reddit parsers |
| `lib/config.mjs` | Defaults, first-run setup and checks on `config.json` |
| `lib/store.mjs` | `state.json`, `alerts.csv` and `debug/` |
| `lib/notify.mjs`, `lib/pages.mjs` | Phone alerts, and `deals.html` / `watchlist.html` |
| `test/` | Unit tests plus a full sweep against saved sample pages (`npm test`) |

## Keep it running

- It needs to stay on, so stop the PC from sleeping: Settings → System → Power → Screen and sleep → Sleep: **Never** (when plugged in).
- To start it at login, open Task Scheduler → **Create Basic Task** → trigger "When I log on" → action "Start a program":
  - Program: the output of `(Get-Command node).Source`
  - Arguments: `watch.mjs`
  - Start in: the camera-watch folder
- Another option is to run it on any always-on machine (a Raspberry Pi or a $5/month VPS).

## Honest limits

- **The Craigslist and Reddit readers are unverified against the live sites.** They were written to each site's page format and tested against saved sample pages. eBay uses its official API, so it's the most dependable source. Run `node watch.mjs check` first: if a source shows 0 listings, the files in `debug/` show exactly what the site sent back, and that parser needs updating to match.
- **Craigslist has no API.** Reading its pages automatically is against its terms of use. The watcher is gentle (6 requests every 10 minutes), but Craigslist may block it; `check` would show HTTP 403. The alternative is Craigslist's own saved-search email alerts: set `craigslist.enabled` to `false`.
- **Most values are estimates.** 30 of 358 values come from the September 2026 research; the rest are estimates. eBay checks can only lower them. Before any purchase over a few hundred dollars, look at eBay **sold** listings for that model.
- **Scams are flagged, not filtered.** Test in person before paying: power on, fire the shutter, read the shutter count from a photo on your own card, check the lens with a flashlight. Never pay strangers with Zelle, gift cards or PayPal Friends & Family.
- **Facebook Marketplace can't be automated safely**, because it needs your logged-in account. Use the saved-search links in `watchlist.html`.

## License

MIT. See [LICENSE](LICENSE).

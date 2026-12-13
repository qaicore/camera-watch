#!/usr/bin/env node
// camera-watch: pushes underpriced camera listings (eBay, NYC Craigslist, r/photomarket) to your phone.
//
//   node watch.mjs             run continuously (first run creates config.json and walks you through setup)
//   node watch.mjs now         one full sweep of every source, then exit (writes deals.html)
//   node watch.mjs check       show what each source returns; use this if alerts seem quiet
//   node watch.mjs test-alert  send a sample alert to your phone
//   node watch.mjs pages       rebuild watchlist.html (max buy prices + saved-search links)

import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { WATCHLIST } from './lib/watchlist.mjs';
import { evaluate, matchTitle } from './lib/match.mjs';
import { loadConfig } from './lib/config.mjs';
import { createStore } from './lib/store.mjs';
import { createHttp } from './lib/http.mjs';
import { createEbay, ebayItemToListing, EBAY_CATEGORIES } from './lib/sources/ebay.mjs';
import { createPasses } from './lib/passes.mjs';
import { createNotifier, formatAlert } from './lib/notify.mjs';
import { writeDealsPage, writeWatchlistPage } from './lib/pages.mjs';

const HOUR = 3600_000;
const AUCTION_WINDOW_HOURS = 6; // only auctions ending this soon are worth an alert
const PRICE_DROP_REALERT = 0.97; // alert again when a listing drops 3% below the price already alerted

const COMMANDS = { run: commandRun, now: commandNow, check: commandCheck, 'test-alert': commandTestAlert, pages: commandPages };
const cmd = process.argv[2] ?? 'run';
if (!Object.hasOwn(COMMANDS, cmd)) {
  console.log(`Usage: node watch.mjs [${Object.keys(COMMANDS).join(' | ')}]`);
  process.exit(1);
}

const ROOT = path.dirname(fileURLToPath(import.meta.url));
// Config, state and pages live next to this script unless CAMERA_WATCH_DIR points elsewhere (used by tests).
const DATA_DIR = process.env.CAMERA_WATCH_DIR ? path.resolve(process.env.CAMERA_WATCH_DIR) : ROOT;
const log = (...args) => console.log(`[${new Date().toLocaleTimeString()}]`, ...args);

let loaded;
try {
  loaded = loadConfig(path.join(DATA_DIR, 'config.json'));
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
const { config, created, warnings } = loaded;
const store = createStore(DATA_DIR);
const { state } = store;
const http = createHttp(config.userAgent);
const notifier = createNotifier(config.notify, http, log);
const ebay = createEbay(config.ebay, http, state);
const passes = createPasses({ config, http, ebay, store, log });

const writeWatchlist = () => writeWatchlistPage(store.file('watchlist.html'), WATCHLIST, config, state.calibration);
const writeDeals = () => writeDealsPage(store.file('deals.html'), state.recent);

// ---------------------------------------------------------------------------------- deals & alerts

// Listings that are deals and haven't been alerted at this price yet.
function findDeals(listings) {
  const deals = new Map();
  for (const l of listings) {
    if (l.forParts) continue;
    const d = evaluate(l, WATCHLIST, config.profit, state.calibration);
    if (!d) continue;
    if (d.auction) {
      const left = Date.parse(d.auction.endsAt) - Date.now();
      if (!(left > 0 && left <= AUCTION_WINDOW_HOURS * HOUR)) continue;
    }
    const prev = state.alerted[d.id];
    if (prev && d.cost > prev.cost * PRICE_DROP_REALERT) continue;
    deals.set(d.id, d);
  }
  return [...deals.values()];
}

async function alert(deals) {
  if (!deals.length) return;
  const via = config.profit.sellVia;
  deals.sort((a, b) => (a.tier === b.tier ? 0 : a.tier === 'deal' ? -1 : 1) || b.profit[via] - a.profit[via]);
  // Record every deal before the first await, so a pass running alongside can't alert the same listing.
  for (const d of deals) {
    store.recordAlert(d);
    log(`  ${d.tier === 'deal' ? 'DEAL' : 'near'} $${Math.round(d.cost)} ${d.name} [${d.source}] profit≈$${d.profit[via]} ${d.url}`);
  }
  writeDeals();
  store.save();

  const max = config.notify.maxAlertsPerPass;
  for (const d of deals.slice(0, max)) await notifier.send(formatAlert(d));
  if (deals.length > max) {
    await notifier.send({ title: `+${deals.length - max} more camera deals`, message: 'Open deals.html in your camera-watch folder to see them all.', priority: 3, tags: ['package'] });
  }
}

async function runSource(name, fetchListings) {
  const listings = await fetchListings();
  const deals = findDeals(listings);
  log(`${name}: ${listings.length} listings checked, ${deals.length} new deal${deals.length === 1 ? '' : 's'}`);
  await alert(deals);
}

async function safely(name, fn) {
  try {
    await fn();
  } catch (err) {
    log(`${name}: ${err.message}`);
  }
}

const sweepDue = () => Date.now() - state.lastSweepAt > config.ebay.sweepEveryHours * HOUR;

async function ebaySweep() {
  log(`eBay: checking all ${WATCHLIST.length} models (about 10 minutes the first time)…`);
  await runSource('eBay sweep', passes.ebaySweep);
  writeWatchlist(); // calibration may have changed max buy prices
}

async function fullSweep({ forceEbay }) {
  if (config.reddit.enabled) await safely('r/photomarket', () => runSource('r/photomarket', passes.reddit));
  if (config.craigslist.enabled) await safely('Craigslist', () => runSource('Craigslist', passes.craigslist));
  if (ebay.enabled) {
    await safely('eBay new listings', () => runSource('eBay new listings', passes.ebayNew));
    if (forceEbay || sweepDue()) await safely('eBay sweep', ebaySweep);
    if (config.ebay.auctions) await safely('eBay auctions', () => runSource('eBay auctions', passes.ebayAuctions));
  }
  writeDeals();
}

// Repeats fn every few minutes, skipping a tick while the previous run is still going.
function every(minutes, name, fn) {
  let running = false;
  setInterval(async () => {
    if (running) return;
    running = true;
    await safely(name, fn);
    running = false;
  }, minutes * 60_000);
}

// ---------------------------------------------------------------------------------- commands

function printSetup() {
  console.log(`
Created config.json. Two quick steps:

 1. Phone alerts: install the free "ntfy" app (Android / iPhone), tap +, and subscribe to
      ${config.notify.ntfy.topic}
    (server: ntfy.sh). Anyone who knows this topic name can read it, so don't share it.

 2. Optional but recommended: add free eBay API keys to config.json (see README, about 10 minutes).
    Without them the watcher uses Craigslist and r/photomarket only.
`);
}

function printStatus() {
  for (const w of warnings) log(`config.json: ${w}`);
  const sources = [
    config.reddit.enabled && 'r/photomarket',
    config.craigslist.enabled && `Craigslist (${config.craigslist.sites.join(', ')})`,
    ebay.enabled ? 'eBay' : 'eBay: off (no API keys yet)',
  ].filter(Boolean);
  log(`Watching ${WATCHLIST.length} models on: ${sources.join(' · ')}`);
  log(`Alerts go to: ${notifier.names.join(', ') || 'nowhere! set up ntfy/Discord/Telegram in config.json'}`);
  log(`Selling via ${config.profit.sellVia}, min profit $${config.profit.minProfit} or ${Math.round(config.profit.minProfitPct * 100)}%`);
}

async function commandRun() {
  process.on('SIGINT', () => {
    store.save();
    log('Stopped. State saved.');
    process.exit(0);
  });
  if (created) {
    printSetup();
    if (process.stdin.isTTY) {
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      rl.on('SIGINT', () => process.exit(0));
      await rl.question('Press Enter once you have subscribed in the ntfy app (Ctrl+C to stop and edit config.json first)… ');
      rl.close();
    }
  }
  printStatus();
  writeWatchlist();
  log('First pass: looking for deals listed right now…');
  await fullSweep({ forceEbay: false });
  log('First pass done. Open deals.html to see everything found. Watching for new listings (Ctrl+C to stop).');

  if (config.reddit.enabled) every(config.reddit.everyMin, 'r/photomarket', () => runSource('r/photomarket', passes.reddit));
  if (config.craigslist.enabled) every(config.craigslist.everyMin, 'Craigslist', () => runSource('Craigslist', passes.craigslist));
  if (ebay.enabled) {
    every(config.ebay.newListingsEveryMin, 'eBay new listings', () => runSource('eBay new listings', passes.ebayNew));
    every(60, 'eBay hourly', async () => {
      if (config.ebay.auctions) await runSource('eBay auctions', passes.ebayAuctions);
      if (sweepDue()) await ebaySweep();
    });
  }
}

async function commandNow() {
  if (created) printSetup();
  printStatus();
  await fullSweep({ forceEbay: true });
  writeWatchlist();
  store.save();
  log('Done. Open deals.html (deals) and watchlist.html (max buy prices).');
}

async function commandCheck() {
  if (created) printSetup();
  for (const w of warnings) console.log(`config.json: ${w}`);
  const show = (listings, n = 5) => {
    for (const l of listings.slice(0, n)) {
      const { hits } = matchTitle(l.title, WATCHLIST);
      console.log(`    $${l.price ?? '?'}  ${l.title.slice(0, 90)}${hits.length ? `  -> ${hits.map((h) => h.e.name).join(' + ')}` : ''}`);
    }
  };
  const matched = (listings) => listings.filter((l) => matchTitle(l.title, WATCHLIST).hits.length).length;

  console.log('\nr/photomarket');
  if (!config.reddit.enabled) {
    console.log('  off (reddit.enabled is false)');
  } else {
    try {
      const listings = await passes.reddit({ save: true });
      console.log(`  ${listings.length} priced lines, ${matched(listings)} match the watchlist`);
      show(listings);
    } catch (err) {
      console.log(`  failed: ${err.message}`);
    }
  }

  console.log('\nCraigslist');
  if (!config.craigslist.enabled) {
    console.log('  off (craigslist.enabled is false)');
  } else {
    const clListings = await passes.craigslist({ save: true });
    console.log(`  ${clListings.length} listings across ${config.craigslist.sites.join(', ')}, ${matched(clListings)} match the watchlist`);
    show(clListings);
  }

  console.log('\neBay');
  if (!ebay.enabled) {
    console.log('  off: add clientId and clientSecret to config.json (see README)');
  } else {
    try {
      const items = (await ebay.search({ categoryId: EBAY_CATEGORIES[0].id, sort: 'newlyListed', limit: 50 })).map(ebayItemToListing);
      console.log(`  OK: ${items.length} newest digital camera listings, ${matched(items)} match the watchlist (${ebay.budgetLeft()} calls left today)`);
      show(items);
    } catch (err) {
      console.log(`  failed: ${err.message}`);
    }
  }
  // No store.save() here: a running watcher owns state.json, and check only looks.
  console.log(`\nAlerts: ${notifier.names.join(', ') || 'none configured'}`);
  console.log(`Raw responses are saved in ${path.relative(process.cwd(), store.file('debug')) || store.file('debug')}. If a source shows 0, send those files.\n`);
}

async function commandTestAlert() {
  if (!notifier.names.length) {
    console.log('No alert channel configured in config.json.');
    return;
  }
  await notifier.send({
    title: '🔥 $1,450 Fujifilm X100VI (test)',
    message: 'This is a test alert from camera-watch.\nReal alerts show cost, resale value, max buy, profit and warnings.',
    url: 'https://www.ebay.com/sch/i.html?_nkw=fujifilm+x100vi&_sop=10',
    priority: 4,
    tags: ['moneybag'],
  });
  console.log(`Sent a test alert via ${notifier.names.join(', ')}.${config.notify.ntfy.topic ? ` ntfy topic: ${config.notify.ntfy.topic}` : ''}`);
}

async function commandPages() {
  writeWatchlist();
  console.log('Wrote watchlist.html');
}

await COMMANDS[cmd]();

#!/usr/bin/env node
// camera-watch: pushes underpriced camera listings (eBay, NYC Craigslist, r/photomarket) to your phone.
//
//   node watch.mjs             run continuously (first run creates config.json and walks you through setup)
//   node watch.mjs now         one full sweep of every source, then exit (writes deals.html)
//   node watch.mjs check       show what each source returns; use this if alerts seem quiet
//   node watch.mjs test-alert  send a sample alert to your phone
//   node watch.mjs pages       rebuild watchlist.html (max buy prices + saved-search links)

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { WATCHLIST } from './lib/watchlist.mjs';
import { evaluate, matchTitle, maxBuyFor, effectiveValue, median, VINTAGE_CATS } from './lib/match.mjs';
import { createHttp } from './lib/http.mjs';
import { createEbay, ebayItemToListing, EBAY_CATEGORIES } from './lib/sources/ebay.mjs';
import { craigslistUrls, parseCraigslist } from './lib/sources/craigslist.mjs';
import { PHOTOMARKET_FEEDS, parseFeed, postToListings, isUsSalePost } from './lib/sources/reddit.mjs';
import { createNotifier, formatAlert } from './lib/notify.mjs';
import { writeDealsPage, writeWatchlistPage } from './lib/pages.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
// Config, state and pages live next to this script unless CAMERA_WATCH_DIR points elsewhere (used by tests).
const DATA_DIR = process.env.CAMERA_WATCH_DIR ? path.resolve(process.env.CAMERA_WATCH_DIR) : ROOT;
const file = (name) => path.join(DATA_DIR, name);
const log = (...args) => console.log(`[${new Date().toLocaleTimeString()}]`, ...args);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const HOUR = 3600_000;

const DEFAULT_CONFIG = {
  notify: {
    ntfy: { server: 'https://ntfy.sh', topic: '' },
    discordWebhook: '',
    telegram: { botToken: '', chatId: '' },
    maxAlertsPerPass: 12,
  },
  // sellVia: how you usually resell ("photomarket" = PayPal G&S fees + insured shipping, "local", or "ebay").
  profit: { sellVia: 'photomarket', minProfit: 35, minProfitPct: 0.1, nearPct: 0.1 },
  ebay: { clientId: '', clientSecret: '', zip: '10001', newListingsEveryMin: 3, sweepEveryHours: 12, auctions: true, dailyCallLimit: 4500, delayMs: 300 },
  craigslist: { enabled: true, sites: ['newyork', 'longisland', 'newjersey'], everyMin: 10, delayMs: 2000 },
  reddit: { enabled: true, everyMin: 5 },
  userAgent: 'windows:camera-watch:1.0 (personal deal alerts)',
};

// ---------------------------------------------------------------------------------- config & state

function deepMerge(base, over) {
  if (typeof base !== 'object' || base === null || Array.isArray(base)) return over ?? base;
  const out = { ...base };
  for (const [k, v] of Object.entries(over ?? {})) out[k] = k in base ? deepMerge(base[k], v) : v;
  return out;
}

function loadConfig() {
  const p = file('config.json');
  if (!fs.existsSync(p)) {
    const cfg = structuredClone(DEFAULT_CONFIG);
    cfg.notify.ntfy.topic = `camwatch-${crypto.randomBytes(6).toString('hex')}`;
    fs.writeFileSync(p, `${JSON.stringify(cfg, null, 2)}\n`);
    return { config: cfg, created: true };
  }
  try {
    return { config: deepMerge(DEFAULT_CONFIG, JSON.parse(fs.readFileSync(p, 'utf8'))), created: false };
  } catch (err) {
    console.error(`config.json is not valid JSON: ${err.message}\nFix it, or delete it to start over.`);
    process.exit(1);
  }
}

function loadState() {
  const empty = { alerted: {}, calibration: {}, recent: [], lastSweepAt: 0, ebayCalls: null };
  try {
    return { ...empty, ...JSON.parse(fs.readFileSync(file('state.json'), 'utf8')) };
  } catch {
    return empty;
  }
}

const { config, created } = loadConfig();
const state = loadState();
const http = createHttp(config.userAgent);
const notifier = createNotifier(config.notify, http, log);
const ebay = createEbay(config.ebay, http, state);

function saveState() {
  const cutoff = Date.now() - 45 * 24 * HOUR;
  for (const [id, a] of Object.entries(state.alerted)) if (a.at < cutoff) delete state.alerted[id];
  state.recent = state.recent.filter((d) => d.at > Date.now() - 72 * HOUR).slice(0, 500);
  const tmp = file('state.json.tmp');
  fs.writeFileSync(tmp, JSON.stringify(state));
  try {
    fs.renameSync(tmp, file('state.json'));
  } catch {
    // Windows can refuse the rename while antivirus or a sync tool holds the file; write in place instead.
    fs.writeFileSync(file('state.json'), JSON.stringify(state));
    fs.rmSync(tmp, { force: true });
  }
}

const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
function appendCsv(d) {
  const p = file('alerts.csv');
  if (!fs.existsSync(p)) fs.writeFileSync(p, 'time,tier,source,model,price,cost,resale,max_buy,profit_local,profit_photomarket,profit_ebay,flags,title,url\n');
  const row = [new Date().toISOString(), d.tier, d.source, d.name, d.price, d.cost, d.value, d.maxBuy, d.profit.local, d.profit.photomarket, d.profit.ebay, d.flags.join('; '), d.title, d.url];
  fs.appendFileSync(p, `${row.map(csvCell).join(',')}\n`);
}

// ---------------------------------------------------------------------------------- sources

// Keeps a copy of a response the parsers couldn't use, so the problem can be diagnosed from the file.
function saveDebug(name, url, res, body) {
  const dir = file('debug');
  fs.mkdirSync(dir, { recursive: true });
  const p = path.join(dir, `${name}.txt`);
  const head = [
    `URL: ${url}`,
    `Final URL: ${res.url}`,
    `Status: ${res.status}`,
    `Content-Type: ${res.headers.get('content-type') ?? ''}`,
    `Saved: ${new Date().toISOString()}`,
  ].join('\n');
  fs.writeFileSync(p, `${head}\n\n${body.slice(0, 200_000)}`);
  return path.relative(process.cwd(), p) || p;
}

async function fetchText(url) {
  const res = await http(url);
  return { res, body: await res.text() };
}

// save: also keep responses that parsed fine (the check command uses this).
async function craigslistListings({ save = false } = {}) {
  const listings = [];
  for (const site of config.craigslist.sites) {
    for (const search of craigslistUrls(site)) {
      const where = `Craigslist ${site} ${search.label}`;
      try {
        const { res, body } = await fetchText(search.url);
        const found = res.ok ? parseCraigslist(body, site) : [];
        const debugName = `craigslist-${site}-${search.key}`;
        if (!res.ok) {
          log(`${where}: HTTP ${res.status}${res.status === 403 ? ' (blocked; see README)' : ''}, saved ${saveDebug(debugName, search.url, res, body)}`);
        } else if (!found.length) {
          log(`${where}: page loaded but no listings found in it, saved ${saveDebug(debugName, search.url, res, body)}`);
        } else if (save) {
          saveDebug(debugName, search.url, res, body);
        }
        listings.push(...found);
      } catch (err) {
        log(`${where}: ${err.message}`);
      }
      await sleep(config.craigslist.delayMs * (1 + Math.random() * 1.5)); // be polite
    }
  }
  return listings;
}

// Tries each r/photomarket feed until one returns posts.
async function redditListings({ save = false } = {}) {
  const problems = [];
  for (const feed of PHOTOMARKET_FEEDS) {
    try {
      const { res, body } = await fetchText(feed.url);
      const posts = res.ok ? parseFeed(body) : [];
      if (save || !posts.length) {
        const saved = saveDebug(`reddit-${feed.key}`, feed.url, res, body);
        if (!posts.length) problems.push(`${feed.label}: HTTP ${res.status}, no posts (saved ${saved})`);
      }
      if (posts.length) {
        const forSale = posts.filter((p) => isUsSalePost(p.title));
        const listings = forSale.flatMap(postToListings);
        log(`r/photomarket via ${feed.label}: ${posts.length} posts, ${forSale.length} US for-sale posts, ${listings.length} priced lines`);
        return listings;
      }
    } catch (err) {
      problems.push(`${feed.label}: ${err.message}`);
    }
  }
  throw new Error(`no posts from any feed. ${problems.join(' | ')}`);
}

async function ebayNewListings() {
  const listings = [];
  for (const c of EBAY_CATEGORIES) {
    try {
      const items = await ebay.search({ categoryId: c.id, sort: 'newlyListed', limit: 200, minPrice: 15 });
      listings.push(...items.map(ebayItemToListing));
    } catch (err) {
      log(`eBay ${c.name}: ${err.message}`);
      if (/login failed/.test(err.message)) throw err;
    }
  }
  return listings;
}

function thresholds(e) {
  const value = effectiveValue(e, state.calibration);
  const maxBuy = maxBuyFor(value, e.size, config.profit);
  const floor = Math.round(value * (VINTAGE_CATS.has(e.cat) ? 0.08 : 0.2));
  return { value, maxBuy, floor };
}

// Compares an estimate against eBay's live asking prices (single-item listings of exactly this model).
async function calibrate(e) {
  const items = await ebay.search({
    q: e.q, categoryId: e.ebayCat ?? undefined, buyingOptions: ['FIXED_PRICE'], limit: 100,
    minPrice: Math.round(0.3 * e.value), maxPrice: Math.round(2.5 * e.value),
  });
  const prices = items
    .map(ebayItemToListing)
    .filter((l) => !l.forParts)
    .filter((l) => {
      const { hits } = matchTitle(l.title, WATCHLIST);
      return hits.length === 1 && hits[0].e.id === e.id;
    })
    .map((l) => l.price + (l.shipping ?? 0));
  state.calibration[e.id] = { median: prices.length ? Math.round(median(prices)) : null, n: prices.length, at: Date.now() };
}

// Every model, cheapest first: catches deals that were listed before the watcher started.
async function ebaySweep() {
  const listings = [];
  let done = 0;
  for (const e of WATCHLIST) {
    if (ebay.budgetLeft() < 300) {
      log('eBay: daily call budget nearly used, ending sweep early');
      break;
    }
    try {
      const cal = state.calibration[e.id];
      if (!cal || Date.now() - cal.at > 3 * 24 * HOUR) await calibrate(e);
      const { maxBuy, floor } = thresholds(e);
      if (maxBuy > floor) {
        const items = await ebay.search({
          q: e.q, categoryId: e.ebayCat ?? undefined, sort: 'price', limit: 200,
          minPrice: floor, maxPrice: Math.round(maxBuy * (1 + config.profit.nearPct)),
        });
        listings.push(...items.map(ebayItemToListing));
      }
    } catch (err) {
      log(`eBay ${e.name}: ${err.message}`);
      if (/login failed/.test(err.message)) throw err;
    }
    if (++done % 40 === 0) log(`  eBay sweep: ${done}/${WATCHLIST.length} models`);
    await sleep(config.ebay.delayMs);
  }
  state.lastSweepAt = Date.now();
  saveState();
  return listings;
}

async function ebayAuctions() {
  const listings = [];
  for (const e of WATCHLIST.filter((x) => x.hot)) {
    const { maxBuy } = thresholds(e);
    const items = await ebay.search({ q: e.q, categoryId: e.ebayCat ?? undefined, buyingOptions: ['AUCTION'], sort: 'endingSoonest', limit: 50, maxPrice: maxBuy });
    listings.push(...items.map(ebayItemToListing));
    await sleep(config.ebay.delayMs);
  }
  return listings;
}

// ---------------------------------------------------------------------------------- deals & alerts

function findDeals(listings) {
  const deals = new Map();
  for (const l of listings) {
    if (l.forParts) continue;
    const d = evaluate(l, WATCHLIST, config.profit, state.calibration);
    if (!d) continue;
    if (d.auction) {
      const left = Date.parse(d.auction.endsAt) - Date.now();
      if (!(left > 0 && left <= 6 * HOUR)) continue; // only auctions ending soon
    }
    const prev = state.alerted[d.id];
    if (prev && d.cost > prev.cost * 0.97) continue; // already alerted at this price
    deals.set(d.id, d);
  }
  return [...deals.values()];
}

async function alert(deals) {
  if (!deals.length) return;
  const via = config.profit.sellVia;
  deals.sort((a, b) => (a.tier === b.tier ? 0 : a.tier === 'deal' ? -1 : 1) || b.profit[via] - a.profit[via]);
  const max = config.notify.maxAlertsPerPass;
  for (const [i, d] of deals.entries()) {
    log(`  ${d.tier === 'deal' ? 'DEAL' : 'near'} $${Math.round(d.cost)} ${d.name} [${d.source}] profit≈$${d.profit[via]} ${d.url}`);
    if (i < max) await notifier.send(formatAlert(d));
    state.alerted[d.id] = { cost: d.cost, at: Date.now() };
    state.recent.unshift({
      at: Date.now(), id: d.id, tier: d.tier, auction: Boolean(d.auction), name: d.name, title: d.title, url: d.url, source: d.source,
      location: d.location, cost: d.cost, value: d.value, maxBuy: d.maxBuy, profit: d.profit, flags: d.flags,
    });
    appendCsv(d);
  }
  if (deals.length > max) {
    await notifier.send({ title: `+${deals.length - max} more camera deals`, message: 'Open deals.html in your camera-watch folder to see them all.', priority: 3, tags: ['package'] });
  }
  writeDealsPage(file('deals.html'), state.recent);
  saveState();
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

async function fullSweep({ forceEbay }) {
  if (config.reddit.enabled) await safely('r/photomarket', () => runSource('r/photomarket', redditListings));
  if (config.craigslist.enabled) await safely('Craigslist', () => runSource('Craigslist', craigslistListings));
  if (ebay.enabled) {
    await safely('eBay new listings', () => runSource('eBay new listings', ebayNewListings));
    if (forceEbay || Date.now() - state.lastSweepAt > config.ebay.sweepEveryHours * HOUR) {
      log(`eBay: checking all ${WATCHLIST.length} models (about 10 minutes the first time)…`);
      await safely('eBay sweep', () => runSource('eBay sweep', ebaySweep));
      writeWatchlistPage(file('watchlist.html'), WATCHLIST, config, state.calibration);
    }
    if (config.ebay.auctions) await safely('eBay auctions', () => runSource('eBay auctions', ebayAuctions));
  }
  writeDealsPage(file('deals.html'), state.recent);
}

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
  const t = config.notify.ntfy.topic;
  console.log(`
Created config.json. Two quick steps:

 1. Phone alerts: install the free "ntfy" app (Android / iPhone), tap +, and subscribe to
      ${t}
    (server: ntfy.sh). Anyone who knows this topic name can read it, so don't share it.

 2. Optional but recommended: add free eBay API keys to config.json (see README, about 10 minutes).
    Without them the watcher uses Craigslist and r/photomarket only.
`);
}

function printStatus() {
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
  if (created) {
    printSetup();
    if (process.stdin.isTTY) {
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      await rl.question('Press Enter once you have subscribed in the ntfy app (Ctrl+C to stop and edit config.json first)… ');
      rl.close();
    }
  }
  printStatus();
  writeWatchlistPage(file('watchlist.html'), WATCHLIST, config, state.calibration);
  log('First pass: looking for deals listed right now…');
  await fullSweep({ forceEbay: false });
  log(`First pass done. Open deals.html to see everything found. Watching for new listings (Ctrl+C to stop).`);

  if (config.reddit.enabled) every(config.reddit.everyMin, 'r/photomarket', () => runSource('r/photomarket', redditListings));
  if (config.craigslist.enabled) every(config.craigslist.everyMin, 'Craigslist', () => runSource('Craigslist', craigslistListings));
  if (ebay.enabled) {
    every(config.ebay.newListingsEveryMin, 'eBay new listings', () => runSource('eBay new listings', ebayNewListings));
    every(60, 'eBay hourly', async () => {
      if (config.ebay.auctions) await runSource('eBay auctions', ebayAuctions);
      if (Date.now() - state.lastSweepAt > config.ebay.sweepEveryHours * HOUR) {
        await runSource('eBay sweep', ebaySweep);
        writeWatchlistPage(file('watchlist.html'), WATCHLIST, config, state.calibration);
      }
    });
  }
  process.on('SIGINT', () => {
    saveState();
    log('Stopped. State saved.');
    process.exit(0);
  });
}

async function commandNow() {
  if (created) printSetup();
  printStatus();
  await fullSweep({ forceEbay: true });
  writeWatchlistPage(file('watchlist.html'), WATCHLIST, config, state.calibration);
  saveState();
  log(`Done. Open deals.html (deals) and watchlist.html (max buy prices).`);
}

async function commandCheck() {
  if (created) printSetup();
  const show = (listings, n = 5) => {
    for (const l of listings.slice(0, n)) {
      const { hits } = matchTitle(l.title, WATCHLIST);
      console.log(`    $${l.price ?? '?'}  ${l.title.slice(0, 90)}${hits.length ? `  -> ${hits.map((h) => h.e.name).join(' + ')}` : ''}`);
    }
  };
  const matched = (listings) => listings.filter((l) => matchTitle(l.title, WATCHLIST).hits.length).length;

  console.log('\nr/photomarket');
  try {
    const listings = await redditListings({ save: true });
    console.log(`  ${listings.length} priced lines, ${matched(listings)} match the watchlist`);
    show(listings);
  } catch (err) {
    console.log(`  failed: ${err.message}`);
  }

  console.log('\nCraigslist');
  const clListings = await craigslistListings({ save: true });
  console.log(`  ${clListings.length} listings across ${config.craigslist.sites.join(', ')}, ${matched(clListings)} match the watchlist`);
  show(clListings);

  console.log('\neBay');
  if (!ebay.enabled) console.log('  off: add clientId and clientSecret to config.json (see README)');
  else {
    try {
      const items = (await ebay.search({ categoryId: EBAY_CATEGORIES[0].id, sort: 'newlyListed', limit: 50 })).map(ebayItemToListing);
      console.log(`  OK: ${items.length} newest digital camera listings, ${matched(items)} match the watchlist`);
      show(items);
    } catch (err) {
      console.log(`  failed: ${err.message}`);
    }
  }
  console.log(`\nAlerts: ${notifier.names.join(', ') || 'none configured'}`);
  console.log(`Raw responses are saved in ${path.relative(process.cwd(), file('debug')) || file('debug')}. If a source shows 0, send those files.\n`);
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

const commands = {
  run: commandRun,
  now: commandNow,
  check: commandCheck,
  'test-alert': commandTestAlert,
  pages: async () => {
    writeWatchlistPage(file('watchlist.html'), WATCHLIST, config, state.calibration);
    console.log('Wrote watchlist.html');
  },
};

const cmd = process.argv[2] ?? 'run';
if (!commands[cmd]) {
  console.log('Usage: node watch.mjs [run | now | check | test-alert | pages]');
  process.exit(1);
}
await commands[cmd]();

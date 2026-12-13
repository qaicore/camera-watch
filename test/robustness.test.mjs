import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadConfig, validateConfig, DEFAULT_CONFIG } from '../lib/config.mjs';
import { createStore } from '../lib/store.mjs';
import { money, safeUrl } from '../lib/format.mjs';
import { createHttp } from '../lib/http.mjs';
import { createPasses } from '../lib/passes.mjs';
import { parseCraigslist } from '../lib/sources/craigslist.mjs';
import { createEbay, ebayItemToListing } from '../lib/sources/ebay.mjs';
import { postToListings } from '../lib/sources/reddit.mjs';
import { evaluate } from '../lib/match.mjs';
import { WATCHLIST } from '../lib/watchlist.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const tempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'camera-watch-unit-'));
const deal = (id, extra = {}) => ({
  id, tier: 'deal', source: 'craigslist', name: 'Ricoh GR III', price: 700, cost: 700, value: 950, maxBuy: 799,
  profit: { local: 250, photomarket: 190, ebay: -40 }, flags: [], title: 'Ricoh GR III', url: 'https://example.com', ...extra,
});

test('config: a huge interval is capped (setInterval would otherwise fire nonstop)', () => {
  const config = structuredClone(DEFAULT_CONFIG);
  config.craigslist.everyMin = 50000;
  const warnings = validateConfig(config);
  assert.equal(config.craigslist.everyMin, 1440);
  assert.match(warnings[0], /craigslist\.everyMin must be between 5 and 1440/);
});

test('config: misspelled setting names get a warning', () => {
  const dir = tempDir();
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ craigslist: { everymin: 30 }, notfy: {} }));
  const { warnings } = loadConfig(path.join(dir, 'config.json'));
  assert.deepEqual(warnings, [
    'unknown setting "craigslist.everymin" is ignored (check the spelling)',
    'unknown setting "notfy" is ignored (check the spelling)',
  ]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('store: negative profits stay numbers in alerts.csv', () => {
  const dir = tempDir();
  createStore(dir).recordAlert(deal('cl:2'));
  const row = fs.readFileSync(path.join(dir, 'alerts.csv'), 'utf8').split('\n')[1];
  assert.match(row, /,"-40",/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('store: two processes saving the same state.json keep each other\'s alerts', () => {
  const dir = tempDir();
  const running = createStore(dir); // e.g. `node watch.mjs` left open
  const oneOff = createStore(dir); // e.g. `node watch.mjs now` started meanwhile
  running.recordAlert(deal('cl:running'));
  running.save();
  oneOff.recordAlert(deal('cl:oneoff'));
  oneOff.save();
  const saved = createStore(dir).state;
  assert.deepEqual(Object.keys(saved.alerted).sort(), ['cl:oneoff', 'cl:running']);
  assert.deepEqual(saved.recent.map((d) => d.id).sort(), ['cl:oneoff', 'cl:running']);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('http: a POST (phone alert) is never retried, so one deal never arrives twice', async () => {
  const realFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    throw new Error('socket hang up');
  };
  try {
    await assert.rejects(createHttp('test')('https://ntfy.sh', { method: 'POST', body: '{}' }), /socket hang up/);
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('ebay: a brief outage at login is not fatal; rejected credentials are', async () => {
  const respond = (status) => async () => new Response('{}', { status });
  const cfg = { ...DEFAULT_CONFIG.ebay, clientId: 'x', clientSecret: 'y' };
  await assert.rejects(createEbay(cfg, respond(503), {}).search({ q: 'x' }), (err) => err.fatal === false);
  await assert.rejects(createEbay(cfg, respond(401), {}).search({ q: 'x' }), (err) => err.fatal === true);
});

test('ebay: an auction that also offers Buy It Now is priced at the Buy It Now price', () => {
  const l = ebayItemToListing({
    itemId: 'v1|7|0', title: 'Leica M6', buyingOptions: ['AUCTION', 'FIXED_PRICE'],
    price: { value: '2500.00' }, currentBidPrice: { value: '1.00' }, bidCount: 1,
  });
  assert.equal(l.price, 2500);
  assert.equal(l.auction, null);
});

test('ebay auctions: one model failing does not skip the other hot models', async () => {
  const dir = tempDir();
  const searched = [];
  const ebay = {
    budgetLeft: () => 1000,
    search: async ({ q }) => {
      searched.push(q);
      if (searched.length === 1) throw new Error('eBay search failed (400): bad filter');
      return [];
    },
  };
  const config = structuredClone(DEFAULT_CONFIG);
  config.ebay.delayMs = 0;
  const passes = createPasses({ config, http: null, ebay, store: createStore(dir), log: () => {} });
  await passes.ebayAuctions();
  assert.equal(searched.length, WATCHLIST.filter((e) => e.hot).length);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('reddit: editing a post keeps each line\'s id, so items do not alert again', () => {
  const post = { id: 't3_x', title: '[WTS][USA-NY] Fuji and Ricoh', url: 'https://www.reddit.com/r/photomarket/comments/x/', text: 'Fujifilm X100V - $1,100 shipped\nRicoh GR III - $760 shipped' };
  const before = postToListings(post);
  const after = postToListings({ ...post, text: `Price drops below!\n${post.text.replace('$1,100', '$1,050')}` });
  assert.equal(after.find((l) => l.title.startsWith('Fujifilm')).id, before.find((l) => l.title.startsWith('Fujifilm')).id);
  assert.equal(after.find((l) => l.title.startsWith('Ricoh')).id, before.find((l) => l.title.startsWith('Ricoh')).id);
});

test('check leaves disabled sources alone', () => {
  const dir = tempDir();
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ craigslist: { enabled: false }, reddit: { enabled: false } }));
  const run = spawnSync(process.execPath, ['--import', './test/helpers/fake-web.mjs', 'watch.mjs', 'check'], {
    cwd: ROOT, env: { ...process.env, CAMERA_WATCH_DIR: dir }, encoding: 'utf8',
  });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /off \(craigslist\.enabled is false\)/);
  const { requested } = JSON.parse(fs.readFileSync(path.join(dir, 'fake-web.json'), 'utf8'));
  assert.deepEqual(requested, []);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('config: first run writes config.json with a private ntfy topic', () => {
  const dir = tempDir();
  const { config, created } = loadConfig(path.join(dir, 'config.json'));
  assert.ok(created);
  assert.match(config.notify.ntfy.topic, /^camwatch-[0-9a-f]{12}$/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf8')).notify.ntfy.topic, config.notify.ntfy.topic);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('config: reads files saved with a byte-order mark and keeps defaults for missing keys', () => {
  const dir = tempDir();
  fs.writeFileSync(path.join(dir, 'config.json'), '﻿{"profit": {"sellVia": "local"}}');
  const { config, created, warnings } = loadConfig(path.join(dir, 'config.json'));
  assert.ok(!created);
  assert.deepEqual(warnings, []);
  assert.equal(config.profit.sellVia, 'local');
  assert.equal(config.profit.minProfit, DEFAULT_CONFIG.profit.minProfit);
  assert.deepEqual(config.craigslist.sites, DEFAULT_CONFIG.craigslist.sites);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('config: invalid JSON is a clear error, not a crash later', () => {
  const dir = tempDir();
  fs.writeFileSync(path.join(dir, 'config.json'), '{ "profit": ');
  assert.throws(() => loadConfig(path.join(dir, 'config.json')), /config\.json is not valid JSON/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('config: typos are fixed with a warning instead of breaking the watcher', () => {
  const config = structuredClone(DEFAULT_CONFIG);
  config.reddit.everyMin = 0; // would poll in a tight loop
  config.craigslist.everyMin = 'often';
  config.profit.sellVia = 'craigslist';
  config.profit.minProfitPct = 10; // meant 10%
  config.craigslist.sites = ['newyork', 'evil.com/x?', 'NJ'];
  config.ebay.zip = '1000';
  const warnings = validateConfig(config);
  assert.equal(config.reddit.everyMin, 2);
  assert.equal(config.craigslist.everyMin, DEFAULT_CONFIG.craigslist.everyMin);
  assert.equal(config.profit.sellVia, 'photomarket');
  assert.equal(config.profit.minProfitPct, 0.1);
  assert.deepEqual(config.craigslist.sites, ['newyork']);
  assert.equal(config.ebay.zip, '10001');
  assert.equal(warnings.length, 6);
});

test('store: alerts.csv defuses cells a spreadsheet would run as formulas', () => {
  const dir = tempDir();
  const store = createStore(dir);
  store.recordAlert({
    id: 'cl:1', tier: 'deal', source: 'craigslist', name: 'Ricoh GR III', price: 700, cost: 700, value: 950, maxBuy: 799,
    profit: { local: 250, photomarket: 190, ebay: 80 }, flags: [], title: '=HYPERLINK("http://x","click") GR III', url: 'https://example.com',
  });
  const row = fs.readFileSync(path.join(dir, 'alerts.csv'), 'utf8').split('\n')[1];
  assert.match(row, /"'=HYPERLINK\(""http:\/\/x"",""click""\) GR III"/);
  assert.equal(store.state.alerted['cl:1'].cost, 700);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('store: save forgets old alerts and old recent deals, and reloads what it kept', () => {
  const dir = tempDir();
  const store = createStore(dir);
  const old = Date.now() - 60 * 24 * 3600_000;
  store.state.alerted = { old: { cost: 1, at: old }, fresh: { cost: 2, at: Date.now() } };
  store.state.recent = [{ id: 'fresh', at: Date.now() }, { id: 'old', at: old }];
  store.save();
  const reloaded = createStore(dir).state;
  assert.deepEqual(Object.keys(reloaded.alerted), ['fresh']);
  assert.deepEqual(reloaded.recent.map((d) => d.id), ['fresh']);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('format: money and safeUrl', () => {
  assert.equal(money(1234.6), '$1,235');
  assert.equal(money(-156), '-$156');
  assert.equal(safeUrl('https://www.ebay.com/itm/1'), 'https://www.ebay.com/itm/1');
  assert.equal(safeUrl('javascript:alert(1)'), '');
  assert.equal(safeUrl(undefined), '');
});

test('craigslist: ignores links that are not Craigslist postings', () => {
  const html = '<ol>'
    + '<li class="cl-static-search-result" title="Ricoh GR III"><a href="javascript:alert(1)//7880000001.html"><div class="price">$700</div></a></li>'
    + '<li class="cl-static-search-result" title="Ricoh GR III"><a href="https://evil.example/d/x/7880000002.html"><div class="price">$700</div></a></li>'
    + '</ol>';
  assert.deepEqual(parseCraigslist(html, 'newyork'), []);
});

test('ebay: missing seller data is not reported as a new seller', () => {
  const l = ebayItemToListing({ itemId: 'v1|9|0', title: 'Ricoh GR III', price: { value: '700' }, buyingOptions: ['FIXED_PRICE'] });
  assert.deepEqual(l.flags, []);
});

test('ebay: a login failure is fatal so passes stop instead of retrying every model', async () => {
  const http = async () => new Response(JSON.stringify({ error: 'invalid_client' }), { status: 401 });
  const ebay = createEbay({ ...DEFAULT_CONFIG.ebay, clientId: 'x', clientSecret: 'y' }, http, {});
  await assert.rejects(ebay.search({ q: 'ricoh' }), (err) => err.fatal === true && /login failed \(401\)/.test(err.message));
});

test('evaluate: profit is computed for every way of selling, including mercari', () => {
  const settings = { sellVia: 'mercari', minProfit: 35, minProfitPct: 0.1, nearPct: 0.1 };
  const d = evaluate({ source: 'craigslist', id: 'cl:9', url: 'u', local: true, negotiable: false, flags: [], title: 'Ricoh GR III', price: 600 }, WATCHLIST, settings);
  assert.deepEqual(Object.keys(d.profit).sort(), ['ebay', 'local', 'mercari', 'photomarket']);
  assert.ok(Number.isFinite(d.profit.mercari));
});

test('an unknown command prints usage and creates no files', () => {
  const dir = tempDir();
  const run = spawnSync(process.execPath, ['watch.mjs', 'bogus'], { cwd: ROOT, env: { ...process.env, CAMERA_WATCH_DIR: dir }, encoding: 'utf8' });
  assert.equal(run.status, 1);
  assert.match(run.stdout, /Usage: node watch\.mjs \[run \| now \| check \| test-alert \| pages\]/);
  assert.deepEqual(fs.readdirSync(dir), []);
  fs.rmSync(dir, { recursive: true, force: true });
});

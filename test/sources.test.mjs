import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCraigslist, craigslistUrls } from '../lib/sources/craigslist.mjs';
import { parseAtom, postToListings, htmlToText } from '../lib/sources/reddit.mjs';
import { ebayItemToListing } from '../lib/sources/ebay.mjs';
import { formatAlert } from '../lib/notify.mjs';
import { evaluate } from '../lib/match.mjs';
import { WATCHLIST } from '../lib/watchlist.mjs';
import { ebayItems } from './helpers/fake-web.mjs';

const fixture = (name) => fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', name), 'utf8');
const SETTINGS = { sellVia: 'photomarket', minProfit: 35, minProfitPct: 0.1, nearPct: 0.1 };

test('craigslist: parses title, price, link and neighborhood from the static results page', () => {
  const listings = parseCraigslist(fixture('craigslist.html'), 'newyork');
  assert.equal(listings.length, 10);
  const gr = listings[0];
  assert.equal(gr.title, 'Ricoh GR III - excellent condition');
  assert.equal(gr.price, 725);
  assert.equal(gr.id, 'cl:7881234567');
  assert.equal(gr.location, 'Park Slope, newyork');
  assert.ok(gr.local);
  assert.equal(listings[1].price, 1650);
  assert.equal(listings.find((l) => l.id === 'cl:7881234575').title, 'Olympus mju ii & case');
  assert.equal(listings.find((l) => l.id === 'cl:7881234576').price, null);
});

test('craigslist: falls back to plain posting links if the markup changes', () => {
  const html = '<div><a href="https://newyork.craigslist.org/brk/pho/d/brooklyn-ricoh-gr-iii/7880000001.html">Ricoh GR III $700</a></div>';
  const [l] = parseCraigslist(html, 'newyork');
  assert.equal(l.title, 'Ricoh GR III');
  assert.equal(l.price, 700);
});

test('craigslist: searches photo/video plus brands across all for-sale sections', () => {
  const [pha, sss] = craigslistUrls('longisland');
  assert.equal(pha, 'https://longisland.craigslist.org/search/pha?sort=date');
  assert.ok(sss.startsWith('https://longisland.craigslist.org/search/sss?sort=date&query='));
  assert.ok(decodeURIComponent(sss).includes('fujifilm | fuji | ricoh'));
});

test('reddit: turns a multi-item WTS post into one listing per priced line, skipping sold lines', () => {
  const posts = parseAtom(fixture('photomarket.xml'));
  assert.equal(posts.length, 4);
  const listings = postToListings(posts[0]);
  assert.deepEqual(listings.map((l) => [l.title, l.price, l.shipping]), [
    ['Fujifilm X100V silver, like new, box - $1,050 shipped', 1050, 0],
    ['Ricoh GR IIIx - $1,150 shipped', 1150, 0],
    ['Peak Design strap - $30', 30, null],
  ]);
  assert.equal(listings[0].location, 'r/photomarket (NY/NJ/CT seller)');
  assert.equal(postToListings(posts[1]).length, 0, 'WTB posts are ignored');
  assert.equal(postToListings(posts[2]).length, 0, 'non-US posts are ignored');
  assert.equal(postToListings(posts[3])[0].price, 800);
});

test('reddit: htmlToText keeps list items on separate lines', () => {
  assert.equal(htmlToText('<ul><li>A $1</li><li>B $2</li></ul><p>C</p>'), 'A $1\nB $2\nC');
});

test('ebay: converts API items, flags new sellers and parts-only listings, marks NYC-area pickup', () => {
  const [g7x, , m6, parts, mju] = ebayItems().map(ebayItemToListing);
  assert.equal(g7x.price, 799.99);
  assert.equal(g7x.shipping, 0);
  assert.match(g7x.location, /pickup possible/);
  assert.equal(m6.price, 1200);
  assert.equal(m6.auction.bids, 5);
  assert.ok(parts.forParts);
  assert.deepEqual(mju.flags, ['new seller (2 feedback)']);
  assert.match(mju.location, /pickup possible/);
});

test('alerts show cost, value, max buy, profit per channel and warnings', () => {
  const listing = { ...ebayItemToListing(ebayItems()[4]) };
  const d = evaluate(listing, WATCHLIST, SETTINGS);
  const a = formatAlert(d);
  assert.equal(a.title, '🔥 $250 Olympus mju-II / Stylus Epic');
  assert.match(a.message, /Cost \$262 \(incl\. shipping\) · resale ~\$400 · max buy \$330/);
  assert.match(a.message, /Profit ≈ \$138 local/);
  assert.match(a.message, /new seller/);
  assert.equal(a.url, 'https://www.ebay.com/itm/5');
});

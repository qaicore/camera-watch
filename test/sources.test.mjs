import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCraigslist, craigslistUrls } from '../lib/sources/craigslist.mjs';
import { parseAtom, parseFeed, postToListings, htmlToText, isUsSalePost } from '../lib/sources/reddit.mjs';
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

test('craigslist: tolerates extra classes and relative links', () => {
  const html = `<ol><li class="cl-static-search-result cl-search-result" data-pid="1" title="Contax T2 titanium">
    <a class="posting-link" href="/que/pho/d/astoria-contax-t2/7880000009.html"><span class="label title">Contax T2 titanium</span>
    <span class="priceinfo price">$1,100</span><span class="meta location">Astoria</span></a></li></ol>`;
  const [l] = parseCraigslist(html, 'newyork');
  assert.equal(l.url, 'https://newyork.craigslist.org/que/pho/d/astoria-contax-t2/7880000009.html');
  assert.equal(l.title, 'Contax T2 titanium');
  assert.equal(l.price, 1100);
  assert.equal(l.location, 'Astoria, newyork');
});

test('craigslist: falls back to plain posting links if the markup changes', () => {
  const html = '<div><a href="https://newyork.craigslist.org/brk/pho/d/brooklyn-ricoh-gr-iii/7880000001.html">Ricoh GR III $700</a>'
    + '<a href="/brk/pho/d/brooklyn-olympus-mju-ii/7880000002.html">Olympus mju ii $180</a></div>';
  const listings = parseCraigslist(html, 'newyork');
  assert.deepEqual(listings.map((l) => [l.title, l.price, l.url]), [
    ['Ricoh GR III', 700, 'https://newyork.craigslist.org/brk/pho/d/brooklyn-ricoh-gr-iii/7880000001.html'],
    ['Olympus mju ii', 180, 'https://newyork.craigslist.org/brk/pho/d/brooklyn-olympus-mju-ii/7880000002.html'],
  ]);
});

test('craigslist: searches photo/video plus "camera" across all for-sale sections', () => {
  const [photo, all] = craigslistUrls('longisland');
  assert.equal(photo.url, 'https://longisland.craigslist.org/search/pha?sort=date');
  assert.equal(all.url, 'https://longisland.craigslist.org/search/sss?query=camera&sort=date');
  assert.deepEqual([photo.key, all.key], ['photo', 'all']);
});

test('reddit: reads the JSON feed too', () => {
  const body = JSON.stringify({ kind: 'Listing', data: { children: [{ kind: 't3', data: {
    name: 't3_abc', id: 'abc', title: '[WTS][USA-NY] Ricoh GR III', permalink: '/r/photomarket/comments/abc/wts_ricoh/',
    created_utc: 1790000000, selftext: '* Ricoh GR III, 4k shutter - $760 shipped\n* Spare battery - $20',
  } }] } });
  const [post] = parseFeed(body);
  assert.equal(post.url, 'https://www.reddit.com/r/photomarket/comments/abc/wts_ricoh/');
  const listings = postToListings(post);
  assert.deepEqual(listings.map((l) => [l.price, l.shipping]), [[760, 0], [20, null]]);
});

test('reddit: accepts entries with attributes', () => {
  const xml = '<feed><entry xml:lang="en"><id>t3_x</id><link href="https://www.reddit.com/r/photomarket/comments/x/" /><title>[WTS] Leica M6 $2,800</title><content type="html"></content></entry></feed>';
  assert.equal(parseAtom(xml).length, 1);
});

test('reddit: which post titles count as US for-sale posts', () => {
  assert.ok(isUsSalePost('[WTS][USA-NY] Fujifilm X100V'));
  assert.ok(isUsSalePost('[WTS] [US-CA] Leica M6'));
  assert.ok(isUsSalePost('[WTS][NYC] Contax T2'));
  assert.ok(isUsSalePost('[FS] Ricoh GR III'));
  assert.ok(isUsSalePost('[WTS/WTT][USA-TX] Sony a7 III'));
  assert.ok(!isUsSalePost('[WTB][USA-NY] Leica M6'));
  assert.ok(!isUsSalePost('[WTS][CAN-ON] Nikon FM2'));
  assert.ok(!isUsSalePost('[WTS][UK] Contax T3'));
  assert.ok(!isUsSalePost('[SOLD] [WTS][USA-NY] X100V'));
  assert.ok(!isUsSalePost('Which camera should I buy?'));
});

test('reddit: turns a multi-item WTS post into one listing per priced line, skipping sold lines', () => {
  const posts = parseFeed(fixture('photomarket.xml'));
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

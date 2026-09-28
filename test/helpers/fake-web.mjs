// Stand-in for the internet during tests: loaded with `node --import`, it replaces fetch() so
// watch.mjs sees fixture pages from Craigslist/Reddit/eBay and records every alert it sends.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures');
const OUT = process.env.CAMERA_WATCH_DIR;
const sent = [];
const requested = [];

export function ebayItems(now = Date.now()) {
  const seller = (score, pct) => ({ username: 'x', feedbackScore: score, feedbackPercentage: String(pct) });
  const ship = (v) => [{ shippingCostType: 'FIXED', shippingCost: { value: String(v), currency: 'USD' } }];
  return [
    { itemId: 'v1|1|0', title: 'Canon PowerShot G7 X Mark III Black', price: { value: '799.99', currency: 'USD' }, buyingOptions: ['FIXED_PRICE'], condition: 'Used', conditionId: '3000', shippingOptions: ship(0), itemLocation: { city: 'Brooklyn', stateOrProvince: 'NY', postalCode: '112**', country: 'US' }, seller: seller(1500, 99.8), itemWebUrl: 'https://www.ebay.com/itm/1' },
    { itemId: 'v1|2|0', title: 'Fujifilm X100VI Silver', price: { value: '1899.00', currency: 'USD' }, buyingOptions: ['FIXED_PRICE', 'BEST_OFFER'], condition: 'Used', conditionId: '3000', shippingOptions: ship(0), itemLocation: { postalCode: '941**', country: 'US' }, seller: seller(300, 100), itemWebUrl: 'https://www.ebay.com/itm/2' },
    { itemId: 'v1|3|0', title: 'Leica M6 TTL 0.72 black', price: { value: '1200.00', currency: 'USD' }, currentBidPrice: { value: '1200.00', currency: 'USD' }, bidCount: 5, itemEndDate: new Date(now + 2 * 3600_000).toISOString(), buyingOptions: ['AUCTION'], condition: 'Used', conditionId: '3000', shippingOptions: ship(25), itemLocation: { postalCode: '606**', country: 'US' }, seller: seller(800, 99.5), itemWebUrl: 'https://www.ebay.com/itm/3' },
    { itemId: 'v1|4|0', title: 'Sony a7 III body', price: { value: '300.00', currency: 'USD' }, buyingOptions: ['FIXED_PRICE'], condition: 'For parts or not working', conditionId: '7000', shippingOptions: ship(15), itemLocation: { postalCode: '100**', country: 'US' }, seller: seller(50, 100), itemWebUrl: 'https://www.ebay.com/itm/4' },
    { itemId: 'v1|5|0', title: 'Olympus mju II 35mm film camera', price: { value: '250.00', currency: 'USD' }, buyingOptions: ['FIXED_PRICE'], condition: 'Used', conditionId: '3000', shippingOptions: ship(12), itemLocation: { postalCode: '07030', country: 'US' }, seller: seller(2, 100), itemWebUrl: 'https://www.ebay.com/itm/5' },
  ];
}

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  requested.push(u);
  if (u.includes('craigslist.org/search/pha')) return new Response(fs.readFileSync(path.join(FIXTURES, 'craigslist.html'), 'utf8'));
  if (u.includes('craigslist.org/search/sss')) return new Response('<html><ol class="cl-static-search-results"></ol></html>');
  if (u.includes('reddit.com/r/photomarket')) return new Response(fs.readFileSync(path.join(FIXTURES, 'photomarket.xml'), 'utf8'));
  if (u.includes('/identity/v1/oauth2/token')) return json({ access_token: 'test-token', expires_in: 7200, token_type: 'Application Access Token' });
  if (u.includes('/buy/browse/v1/item_summary/search')) {
    const auth = new Headers(opts.headers).get('Authorization');
    if (auth !== 'Bearer test-token') return json({ errors: [{ message: 'bad token' }] }, 401);
    return json({ total: 5, itemSummaries: ebayItems() });
  }
  if (u.startsWith('https://ntfy.sh')) {
    sent.push(JSON.parse(opts.body));
    return json({ id: String(sent.length) });
  }
  return new Response('not found', { status: 404 });
};

process.on('exit', () => {
  if (OUT) fs.writeFileSync(path.join(OUT, 'fake-web.json'), JSON.stringify({ sent, requested }, null, 2));
});

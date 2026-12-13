// One function per source pass: fetch, parse and return listings for the deal check.

import { WATCHLIST } from './watchlist.mjs';
import { matchTitle, maxBuyFor, effectiveValue, median, priceFloor, isVintage } from './match.mjs';
import { ebayItemToListing, EBAY_CATEGORIES } from './sources/ebay.mjs';
import { craigslistUrls, parseCraigslist } from './sources/craigslist.mjs';
import { PHOTOMARKET_FEEDS, parseFeed, postToListings, isUsSalePost } from './sources/reddit.mjs';

const HOUR = 3600_000;
const RECALIBRATE_HOURS = 72;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function createPasses({ config, http, ebay, store, log }) {
  const { state } = store;

  async function fetchText(url) {
    const res = await http(url);
    return { res, body: await res.text() };
  }

  // save: also keep pages that parsed fine (the check command uses this).
  async function craigslist({ save = false } = {}) {
    const listings = [];
    for (const site of config.craigslist.sites) {
      for (const search of craigslistUrls(site)) {
        const where = `Craigslist ${site} ${search.label}`;
        const debugName = `craigslist-${site}-${search.key}`;
        try {
          const { res, body } = await fetchText(search.url);
          const found = res.ok ? parseCraigslist(body, site) : [];
          if (!res.ok) {
            log(`${where}: HTTP ${res.status}${res.status === 403 ? ' (blocked; see README)' : ''}, saved ${store.saveDebug(debugName, search.url, res, body)}`);
          } else if (!found.length) {
            log(`${where}: page loaded but no listings found in it, saved ${store.saveDebug(debugName, search.url, res, body)}`);
          } else if (save) {
            store.saveDebug(debugName, search.url, res, body);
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
  async function reddit({ save = false } = {}) {
    const problems = [];
    for (const feed of PHOTOMARKET_FEEDS) {
      try {
        const { res, body } = await fetchText(feed.url);
        const posts = res.ok ? parseFeed(body) : [];
        if (save || !posts.length) {
          const saved = store.saveDebug(`reddit-${feed.key}`, feed.url, res, body);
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

  // Newest listings in each camera category; the watchlist match happens afterwards.
  async function ebayNew() {
    const listings = [];
    for (const c of EBAY_CATEGORIES) {
      try {
        const items = await ebay.search({ categoryId: c.id, sort: 'newlyListed', limit: 200, minPrice: 15 });
        listings.push(...items.map(ebayItemToListing));
      } catch (err) {
        log(`eBay ${c.name}: ${err.message}`);
        if (err.fatal) throw err;
      }
    }
    return listings;
  }

  function thresholds(e) {
    const value = effectiveValue(e, state.calibration);
    return {
      maxBuy: maxBuyFor(value, e.size, config.profit),
      floor: Math.round(priceFloor(value, isVintage(e.cat))),
    };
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
        if (!cal || Date.now() - cal.at > RECALIBRATE_HOURS * HOUR) await calibrate(e);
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
        if (err.fatal) throw err;
      }
      if (++done % 40 === 0) log(`  eBay sweep: ${done}/${WATCHLIST.length} models`);
      await sleep(config.ebay.delayMs);
    }
    state.lastSweepAt = Date.now();
    store.save();
    return listings;
  }

  // Auctions for the hot models; the deal check keeps only those ending within a few hours.
  async function ebayAuctions() {
    const listings = [];
    for (const e of WATCHLIST.filter((x) => x.hot)) {
      const { maxBuy, floor } = thresholds(e);
      if (maxBuy <= floor) continue; // a high minimum profit can leave no room on cheap models
      try {
        const items = await ebay.search({ q: e.q, categoryId: e.ebayCat ?? undefined, buyingOptions: ['AUCTION'], sort: 'endingSoonest', limit: 50, maxPrice: maxBuy });
        listings.push(...items.map(ebayItemToListing));
      } catch (err) {
        log(`eBay auctions ${e.name}: ${err.message}`);
        if (err.fatal) throw err;
      }
      await sleep(config.ebay.delayMs);
    }
    return listings;
  }

  return { craigslist, reddit, ebayNew, ebaySweep, ebayAuctions };
}

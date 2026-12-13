// eBay's official Browse API. Needs free developer keys (README: "Get eBay API keys").
// Default quota is 5,000 calls/day; this tool stays under config.ebay.dailyCallLimit.

const API = 'https://api.ebay.com';

export const EBAY_CATEGORIES = [
  { id: '31388', name: 'Digital Cameras' },
  { id: '15230', name: 'Film Cameras' },
  { id: '3323', name: 'Lenses' },
  { id: '179697', name: 'Camera Drones' },
];

// ZIP prefixes you could plausibly pick up from: NYC, Long Island, Westchester/Rockland, northern NJ, SW Connecticut.
const PICKUP_ZIP3 = /^(?:06[689]|07\d|1[01]\d)/;

export function createEbay(cfg, http, state) {
  let token = null;
  let tokenExpires = 0;
  const enabled = Boolean(cfg.clientId && cfg.clientSecret);

  function budgetLeft() {
    const today = new Date().toISOString().slice(0, 10);
    if (state.ebayCalls?.day !== today) state.ebayCalls = { day: today, count: 0 };
    return cfg.dailyCallLimit - state.ebayCalls.count;
  }

  async function getToken() {
    if (token && Date.now() < tokenExpires - 60_000) return token;
    const auth = Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString('base64');
    const res = await http(`${API}/identity/v1/oauth2/token`, {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `grant_type=client_credentials&scope=${encodeURIComponent('https://api.ebay.com/oauth/api_scope')}`,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      // Rejected credentials are fatal (every later call would fail the same way); a brief outage is not.
      const fatal = res.status === 400 || res.status === 401;
      throw Object.assign(new Error(`eBay login failed (${res.status}): ${data.error_description ?? data.error ?? 'check clientId/clientSecret'}`), { fatal });
    }
    token = data.access_token;
    tokenExpires = Date.now() + data.expires_in * 1000;
    return token;
  }

  // Returns eBay item summaries (possibly empty). Throws on auth/config errors.
  async function search({ q, categoryId, minPrice, maxPrice, buyingOptions = ['FIXED_PRICE', 'BEST_OFFER'], sort, limit = 50 }) {
    if (budgetLeft() <= 0) return [];
    const filters = ['itemLocationCountry:US', 'deliveryCountry:US', `buyingOptions:{${buyingOptions.join('|')}}`];
    if (minPrice != null || maxPrice != null) {
      filters.push(`price:[${minPrice ?? ''}..${maxPrice ?? ''}]`, 'priceCurrency:USD');
    }
    const params = new URLSearchParams({ limit: String(limit), filter: filters.join(',') });
    if (q) params.set('q', q);
    if (categoryId) params.set('category_ids', categoryId);
    if (sort) params.set('sort', sort);

    state.ebayCalls.count++;
    const res = await http(`${API}/buy/browse/v1/item_summary/search?${params}`, {
      headers: {
        Authorization: `Bearer ${await getToken()}`,
        'X-EBAY-C-MARKETPLACE-ID': 'EBAY_US',
        // Makes eBay quote shipping costs to your ZIP.
        'X-EBAY-C-ENDUSERCTX': `contextualLocation=${encodeURIComponent(`country=US,zip=${cfg.zip}`)}`,
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data.errors?.[0]?.message ?? res.statusText;
      throw new Error(`eBay search failed (${res.status}): ${msg}`);
    }
    return data.itemSummaries ?? [];
  }

  return { enabled, search, budgetLeft };
}

export function ebayItemToListing(it) {
  // An auction that also offers Buy It Now is priced at its Buy It Now price: that's what you can pay today.
  const options = it.buyingOptions ?? [];
  const auction = options.includes('AUCTION') && !options.includes('FIXED_PRICE');
  const priceObj = auction ? (it.currentBidPrice ?? it.price) : it.price;
  const ship = it.shippingOptions?.[0]?.shippingCost?.value;
  const zip = it.itemLocation?.postalCode ?? '';
  const flags = [];
  if (it.seller?.feedbackScore != null) {
    const score = Number(it.seller.feedbackScore);
    const pct = Number(it.seller.feedbackPercentage ?? 100);
    if (score < 10) flags.push(`new seller (${score} feedback)`);
    else if (pct < 97) flags.push(`seller feedback ${pct}%`);
  }
  const pickup = PICKUP_ZIP3.test(zip.slice(0, 3));
  return {
    source: 'ebay',
    id: `ebay:${it.itemId}`,
    title: it.title ?? '',
    price: Number(priceObj?.value ?? 0),
    shipping: ship != null ? Number(ship) : null,
    url: it.itemWebUrl,
    negotiable: options.includes('BEST_OFFER'),
    auction: auction ? { endsAt: it.itemEndDate, bids: it.bidCount ?? 0 } : null,
    location: [it.itemLocation?.city, it.itemLocation?.stateOrProvince, zip].filter(Boolean).join(' ') + (pickup ? ' (pickup possible)' : ''),
    condition: it.condition ?? '',
    forParts: it.conditionId === '7000' || /for parts/i.test(it.condition ?? ''),
    flags,
  };
}

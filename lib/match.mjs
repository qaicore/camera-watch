// Turns a listing title into watchlist matches, then decides whether the price is a deal.
//
// Flow: normalize(title) -> matchTitle() finds which watchlist entries the title is about
// (dropping accessories, "for parts", wanted ads, lens-only listings) -> evaluate() adds up
// the resale value of what's being sold and compares the all-in cost against the max buy price.

const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6 };
const NAMED_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export function decodeEntities(s) {
  return String(s ?? '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code) => {
    const c = code.toLowerCase();
    if (c.startsWith('#x')) return String.fromCodePoint(parseInt(c.slice(2), 16));
    if (c.startsWith('#')) return String.fromCodePoint(parseInt(c.slice(1), 10));
    return NAMED_ENTITIES[c] ?? m;
  });
}

// Lowercase, unify the many ways sellers write the same thing:
// "Mark III" / "MkIII" / "mk 3" -> "mk3", "f/2.8" / "1:2.8" / "F 2.8" -> "f2.8", "α7" -> "a7", "μ-II" -> "mju-ii".
export function normalize(text) {
  return decodeEntities(text)
    .toLowerCase()
    .replace(/[\u03b1\u0251]/g, 'a') // α ɑ
    .replace(/[\u00b5\u03bc]/g, ' mju ') // µ μ
    .replace(/\u00d7/g, 'x') // ×
    .replace(/&/g, ' and ')
    .replace(/[\u2010-\u2015\u2212]/g, '-') // hyphens, dashes, minus
    .replace(/['`"\u2018\u2019\u201c\u201d]/g, '') // straight and curly quotes
    .replace(/\b1\s*:\s*(\d(?:\.\d)?)/g, 'f$1')
    .replace(/\bf\s*\/\s*(?=\d)/g, 'f')
    .replace(/\bf\s+(?=\d)/g, 'f')
    .replace(/\b(?:mark|mk|mrk)\.?\s*-?\s*(vi|iv|v|iii|ii|i|[1-6])\b/g, (_, n) => ` mk${ROMAN[n] ?? n} `)
    .replace(/(\d)\s*-\s*(?=\d)/g, '$1-')
    .replace(/[^a-z0-9$.,/+\-\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Listings we never want: broken gear, empty boxes, wanted ads, rentals, fakes.
const HARD_EXCLUDE = new RegExp(
  [
    String.raw`\bfor\s+parts\b`, String.raw`\bparts\s+only\b`, String.raw`\bparts\s*(?:or|/|&)\s*repair\b`,
    String.raw`\bnot\s+working\b`, String.raw`\bnon[\s-]?working\b`, String.raw`\bnon[\s-]?functional\b`,
    String.raw`\bbroken\b`, String.raw`\bdefective\b`, String.raw`\bfaulty\b`, String.raw`\bno\s+power\b`,
    String.raw`\bdoes\s?n\s?t\s+(?:work|power|turn)`, String.raw`\bneeds?\s+(?:repair|work|fixing)\b`,
    String.raw`\brepairs?\b`, String.raw`\bcracked\b`, String.raw`\blens\s+error\b`,
    String.raw`\bbox\s+only\b`, String.raw`\bempty\s+box\b`, String.raw`\bjust\s+(?:the\s+)?box\b`,
    String.raw`\bwtb\b`, String.raw`\bwtt\b`, String.raw`\bwanted\b`, String.raw`\bwant\s+to\s+buy\b`,
    String.raw`\blooking\s+for\b`, String.raw`\bin\s+search\s+of\b`, String.raw`\biso\b(?!\s?\d)`,
    String.raw`\bwe\s+buy\b`, String.raw`\bwill\s+buy\b`, String.raw`\bbuying\b`, String.raw`\bcash\s+for\b`,
    String.raw`\bsell\s+your\b`, String.raw`\bfor\s+rent\b`, String.raw`\brental\b`, String.raw`\bper\s+day\b`,
    String.raw`/\s?day\b`, String.raw`\breplica\b`, String.raw`\bdummy\b`, String.raw`\bfake\b`,
    String.raw`\bdisplay\s+model\b`, String.raw`\bprop\b`, String.raw`\btoy\b`, String.raw`\bkeychain\b`,
    String.raw`\b3d\s?print`,
  ].join('|'),
);

const UNTESTED = /\buntested\b|\bnot\s+tested\b|\bas[\s-]is\b|\bunknown\s+condition\b|\bcan\s?t\s+test\b|\bcannot\s+test\b/;

// An accessory word only means "accessory listing" if it comes before any bundle separator:
// "X100V with case" is a camera; "X100V lens hood and filter adapter" is accessories.
const SEPARATOR = /,|\band\b|\bwith\b|\bw\/|\+|\bplus\b|\bincl(?:udes|uding|uded)?\b|\bkit\b|\blot\b|\bset\b/;
const STRONG_BUNDLE = /\b(?:bundle|combo|boxed|comes\s+with|new\s+batter(?:y|ies)|fresh\s+batter(?:y|ies))\b/;
const BUNDLE_KIT = /\b(?:with|kit|bundle|combo)\b|\bw\/|\+/;
const CAMERA_WORDS = /\b(?:camera|body|bodies|rangefinder|slr|dslr|mirrorless|point\s+(?:and|&|n)\s+shoot|compact|tlr|drone)\b/;
const LENS_WORD = /\blens(?:es)?\b/;
const FOCAL = /\b\d{2,3}\s?mm\b/;

// Words that mean the listing is an accessory rather than the camera itself (unless bundled).
const ACCESSORY = /\b(?:half\s+case|case|bag|strap|grip|battery|batteries|charger|hood|caps?|protector|skin|decal|sticker|cage|cover|filter|adapter|adaptor|converter|teleconverter|remote|cable|eyecup|soft\s+release|release\s+button|tripod|manual(?!\s+focus)|instructions?|brochure|prism|waist\s?level|viewfinder\s+only|finder\s+only|winder|motor\s+drive|bellows|speedlite|external\s+flash|sd\s+card|memory\s+card|light\s+seals?|seal\s+kit|film\s+(?:roll|rolls|stock|pack|packs|holder|holders)|expired\s+film)\b/;
const LENS_ACCESSORY = /\b(?:hood|caps?|filter|adapter|adaptor|collar|tripod\s+(?:foot|ring|mount)|pouch|case|teleconverter|extender|converter)\b/;

const BRAND_WORDS = String.raw`fuji(?:film)?|ricoh|canon|sony|nikon|nikkor|leica|olympus|pentax|dji|panasonic|lumix|contax|yashica|kyocera|hasselblad|mamiya|minolta|konica|rollei(?:flex)?|om\s?system|eos|alpha|powershot|cyber-?shot|sigma|tamron|fe|ef|rf|xf|z|e-?mount|x-?mount`;
// "case for Fujifilm X100V", "lens for Canon 5D Mark IV": the model after "for" is a compatibility note.
const FOR_BEFORE = new RegExp(
  String.raw`\b(?:for|fits|fit|compatible\s+with|compatible|works\s+with|replacement\s+for)\s+(?:the\s+|a\s+|your\s+)?(?:(?:${BRAND_WORDS})\s+){0,2}$`,
);

const LENS_CATS = new Set(['lens', 'vlens']);
const VINTAGE_CATS = new Set(['film-compact', 'film-slr', 'film-rangefinder', 'medium-format', 'instant', 'digicam', 'vlens', 'part']);
export const isVintage = (cat) => VINTAGE_CATS.has(cat);

function isAccessoryListing(t, re) {
  if (!re.test(t) || STRONG_BUNDLE.test(t)) return false;
  const [first, ...rest] = t.split(SEPARATOR);
  return rest.length === 0 || re.test(first);
}

// Keep the most specific match when two entries claim the same words ("T4 Super D" is a T5, not a T4).
function dropOverlaps(hits) {
  const sorted = [...hits].sort(
    (a, b) => b.end - b.start - (a.end - a.start) || b.e.all.length - a.e.all.length || a.e.value - b.e.value,
  );
  const kept = [];
  for (const h of sorted) {
    if (!kept.some((k) => h.start < k.end && k.start < h.end)) kept.push(h);
  }
  return kept.sort((a, b) => a.start - b.start);
}

export function matchTitle(title, entries) {
  const t = normalize(title);
  if (HARD_EXCLUDE.test(t)) return { t, hits: [], flags: [] };

  let hits = [];
  for (const e of entries) {
    const m = e.all[0].exec(t);
    if (!m) continue;
    if (!e.all.every((re) => re.test(t))) continue;
    if (e.none.some((re) => re.test(t))) continue;
    if (FOR_BEFORE.test(t.slice(Math.max(0, m.index - 40), m.index))) continue;
    hits.push({ e, start: m.index, end: m.index + m[0].length });
  }
  hits = dropOverlaps(hits);

  const noKitWords = !BUNDLE_KIT.test(t) && !CAMERA_WORDS.test(t);
  const lensOnlyTitle = LENS_WORD.test(t) && noKitWords;
  const hasLensHit = hits.some((h) => LENS_CATS.has(h.e.cat));
  hits = hits.filter((h) => {
    if (LENS_CATS.has(h.e.cat)) return !isAccessoryListing(t, LENS_ACCESSORY);
    if (h.e.cat === 'part') return true;
    // "Pentax 67 105mm f/2.4" or "Mamiya 7 80mm lens" is a lens for that mount, not the camera.
    if (h.e.mount && noKitWords && (LENS_WORD.test(t) || hasLensHit)) return false;
    return !isAccessoryListing(t, ACCESSORY);
  });

  const flags = [];
  if (lensOnlyTitle && hits.some((h) => LENS_CATS.has(h.e.cat))) {
    hits = hits.filter((h) => LENS_CATS.has(h.e.cat) || h.e.cat === 'part');
  } else if (lensOnlyTitle && FOCAL.test(t) && hits.length) {
    flags.push('title may describe a lens only');
  }
  return { t, hits, flags };
}

// ---- Deal math ---------------------------------------------------------------------------

const SHIP_BASE = { s: 12, m: 18, l: 30 }; // box + label, before insurance
const SIZE_RANK = { s: 0, m: 1, l: 2 };

const FEES = {
  local: () => 0,
  photomarket: (v) => 0.0299 * v + 0.49, // PayPal Goods & Services
  mercari: (v) => 0.1 * v,
  ebay: (v) => 0.136 * v * 1.08 + 0.4, // 13.6% charged on price + ~8% sales tax, + $0.40/order
};
export const SELL_CHANNELS = Object.keys(FEES);

// Below these fractions of resale value a listing is an accessory, an empty shell or a scam, not a deal.
const FLOOR_RATIO = { vintage: 0.08, modern: 0.2 };
const SCAM_RATIO = 0.45; // modern gear this cheap is usually fake
const ESTATE_RATIO = 0.25; // film this cheap is usually untested estate stock

export function priceFloor(value, vintage) {
  return value * (vintage ? FLOOR_RATIO.vintage : FLOOR_RATIO.modern);
}

// Insured shipping to your buyer: base box/label + roughly UPS/USPS declared-value pricing.
function shipOut(value, size) {
  return SHIP_BASE[size] + Math.max(0, value - 100) * 0.017;
}

function netSale(value, size, channel) {
  return value - FEES[channel](value) - (channel === 'local' ? 0 : shipOut(value, size));
}

// The most you can pay (including shipping to you) and still clear your minimum profit.
export function maxBuyFor(value, size, profit) {
  const minProfit = Math.max(profit.minProfit, profit.minProfitPct * value);
  return Math.floor(netSale(value, size, profit.sellVia) - minProfit);
}

// Calibration caps a value at 90% of eBay's current median asking price, so a stale estimate
// can only make alerts stricter, never looser.
export function effectiveValue(entry, calibration) {
  const c = calibration?.[entry.id];
  if (c && c.n >= 8) return Math.round(Math.min(entry.value, 0.9 * c.median));
  return entry.value;
}

export function evaluate(listing, entries, settings, calibration = {}) {
  if (!(listing.price > 0)) return null;
  const { t, hits, flags: matchFlags } = matchTitle(listing.title, entries);
  if (!hits.length) return null;

  const vintage = hits.every((h) => isVintage(h.e.cat));
  const untested = UNTESTED.test(t);
  if (untested && !vintage) return null; // untested modern digital gear is a coin flip

  const value = hits.reduce((sum, h) => sum + effectiveValue(h.e, calibration), 0);
  const size = hits.map((h) => h.e.size).sort((a, b) => SIZE_RANK[b] - SIZE_RANK[a])[0];
  const inbound = listing.shipping ?? (listing.local ? 0 : SHIP_BASE[size]);
  const cost = listing.price + inbound;
  if (cost < priceFloor(value, vintage)) return null;

  const maxBuy = maxBuyFor(value, size, settings);
  let tier = null;
  if (cost <= maxBuy) tier = 'deal';
  else if (listing.negotiable && cost <= maxBuy * (1 + settings.nearPct)) tier = 'near';
  if (!tier) return null;

  const flags = [...(listing.flags ?? []), ...matchFlags];
  const ratio = cost / value;
  if (!vintage && ratio < SCAM_RATIO) flags.push('price far below market: likely scam');
  if (vintage && ratio < ESTATE_RATIO) flags.push('estate-type price: confirm it works');
  if (untested) flags.push('untested');

  // Every channel, so sorting by your sellVia works even for ones alerts don't display (mercari).
  const profit = Object.fromEntries(SELL_CHANNELS.map((c) => [c, Math.round(netSale(value, size, c) - cost)]));
  return {
    ...listing,
    name: hits.map((h) => h.e.name).join(' + '),
    ids: hits.map((h) => h.e.id),
    value,
    cost: Math.round(cost * 100) / 100,
    maxBuy,
    tier,
    flags,
    profit,
    unverified: hits.some((h) => h.e.src === 'estimate' && !(calibration[h.e.id]?.n >= 8)),
  };
}

// First dollar amount in a line of text: "$1,150 shipped" -> 1150.
export function firstPrice(text) {
  const m = String(text).match(/\$\s?(\d{1,3}(?:,\d{3})+|\d{2,6})(?:\.\d{2})?(?!\d)/);
  return m ? Number(m[1].replace(/,/g, '')) : null;
}

export function median(nums) {
  const s = [...nums].sort((a, b) => a - b);
  if (!s.length) return null;
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

// Local HTML pages: deals.html (what the watcher found) and watchlist.html (max buy prices plus
// ready-made saved-search links for the marketplaces the watcher can't read, like Facebook).

import fs from 'node:fs';
import { effectiveValue, maxBuyFor } from './match.mjs';
import { money, safeUrl } from './format.mjs';
import { RECENT_HOURS } from './store.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const CSS = `
:root { --bg:#fbfbf9; --fg:#1d1d1b; --muted:#6b6b66; --line:#e3e2dc; --accent:#0b6b50; --warn:#9a3b12; --chip:#efeee8; }
@media (prefers-color-scheme: dark) { :root { --bg:#161615; --fg:#ecebe6; --muted:#a3a29b; --line:#34332f; --accent:#5fd0a6; --warn:#f0a070; --chip:#262522; } }
* { box-sizing: border-box; }
body { margin:0; background:var(--bg); color:var(--fg); font:15px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; }
main { max-width: 1180px; margin: 0 auto; padding: 24px 16px 64px; }
h1 { font-size: 24px; margin: 0 0 6px; } h2 { font-size: 18px; margin: 32px 0 8px; }
p.note { color: var(--muted); margin: 4px 0 12px; max-width: 80ch; }
input[type=search] { width: 100%; max-width: 420px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--bg); color: var(--fg); font: inherit; margin: 8px 0 12px; }
.table-wrap { overflow-x: auto; border: 1px solid var(--line); border-radius: 10px; }
table { border-collapse: collapse; width: 100%; font-variant-numeric: tabular-nums; }
th, td { text-align: left; padding: 7px 10px; border-bottom: 1px solid var(--line); vertical-align: top; }
th { font-size: 12px; text-transform: uppercase; letter-spacing: .04em; color: var(--muted); font-weight: 600; background: var(--chip); position: sticky; top: 0; }
td.num, th.num { text-align: right; white-space: nowrap; }
tr:last-child td { border-bottom: 0; }
a { color: var(--accent); } .links a { margin-right: 10px; white-space: nowrap; }
.chip { display: inline-block; padding: 1px 8px; border-radius: 99px; background: var(--chip); font-size: 12px; color: var(--muted); }
.deal { color: var(--accent); font-weight: 600; } .warn { color: var(--warn); font-size: 13px; }
.muted { color: var(--muted); font-size: 13px; }
td.listing { min-width: 230px; }
`;

const FILTER_JS = `
document.querySelectorAll('input[data-filter]').forEach((input) => {
  const rows = document.querySelectorAll(input.dataset.filter + ' tbody tr');
  input.addEventListener('input', () => {
    const q = input.value.toLowerCase();
    rows.forEach((r) => { r.style.display = r.textContent.toLowerCase().includes(q) ? '' : 'none'; });
  });
});`;

function page(title, body) {
  return `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><style>${CSS}</style></head><body><main>${body}</main><script>${FILTER_JS}</script></body></html>\n`;
}

function searchLinks(entry, maxBuy) {
  const q = encodeURIComponent(entry.q);
  return {
    Facebook: `https://www.facebook.com/marketplace/nyc/search?query=${q}&maxPrice=${maxBuy}&sortBy=creation_time_descend&exact=false`,
    Craigslist: `https://newyork.craigslist.org/search/sss?query=${q}&max_price=${maxBuy}&sort=date`,
    eBay: `https://www.ebay.com/sch/i.html?_nkw=${q}&_udhi=${maxBuy}&_sop=10`,
    Mercari: `https://www.mercari.com/search/?keyword=${q}`,
    OfferUp: `https://offerup.com/search?q=${q}`,
    ShopGoodwill: `https://shopgoodwill.com/categories/listing?st=${q}`,
  };
}

const CATEGORY_TITLES = {
  compact: 'Premium digital compacts', digicam: 'Y2K digicams and CCD cameras', mirrorless: 'Mirrorless bodies',
  dslr: 'DSLR bodies', lens: 'Lenses', vlens: 'Film-era and medium format lenses', part: 'Parts',
  'film-compact': 'Film point-and-shoots', 'film-slr': 'Film SLRs', 'film-rangefinder': 'Film rangefinders',
  'medium-format': 'Medium format', instant: 'Instant', drone: 'DJI',
};

export function writeWatchlistPage(filePath, watchlist, config, calibration) {
  const rows = watchlist.map((e) => {
    const value = effectiveValue(e, calibration);
    return {
      e, value,
      maxBuy: maxBuyFor(value, e.size, config.profit),
      maxLocal: maxBuyFor(value, e.size, { ...config.profit, sellVia: 'local' }),
      cal: calibration?.[e.id],
    };
  });
  const linkCell = (r, which) => {
    const links = searchLinks(r.e, r.maxBuy);
    return which.map((k) => `<a href="${esc(links[k])}" target="_blank" rel="noopener">${k}</a>`).join('');
  };
  const valueNote = (r) => {
    if (r.cal?.n >= 8) return `<span class="chip">eBay-checked</span> <span class="muted">median ask ${money(r.cal.median)} (${r.cal.n})</span>`;
    return r.e.src === 'research' ? '<span class="chip">research</span>' : '<span class="chip">estimate</span>';
  };

  const hot = rows.filter((r) => r.e.hot);
  const hotTable = `<div class="table-wrap"><table id="hot"><thead><tr><th>Model</th><th class="num">Resale</th><th class="num">Max buy</th><th>Saved searches (open, then save/alert)</th></tr></thead><tbody>
${hot.map((r) => `<tr><td>${esc(r.e.name)}</td><td class="num">${money(r.value)}</td><td class="num deal">${money(r.maxBuy)}</td><td class="links">${linkCell(r, ['Facebook', 'Craigslist', 'Mercari', 'OfferUp', 'eBay', 'ShopGoodwill'])}</td></tr>`).join('\n')}
</tbody></table></div>`;

  const groups = Object.keys(CATEGORY_TITLES).map((cat) => {
    const list = rows.filter((r) => r.e.cat === cat);
    if (!list.length) return '';
    return `<tr><th colspan="6">${esc(CATEGORY_TITLES[cat])}</th></tr>\n${list.map((r) => `<tr><td>${esc(r.e.name)}</td><td class="num">${money(r.value)}</td><td class="num deal">${money(r.maxBuy)}</td><td class="num">${money(r.maxLocal)}</td><td>${valueNote(r)}</td><td class="links">${linkCell(r, ['Facebook', 'Craigslist', 'eBay'])}</td></tr>`).join('\n')}`;
  }).join('\n');

  const p = config.profit;
  const body = `<h1>Camera watchlist</h1>
<p class="note">${watchlist.length} models. <b>Max buy</b> is the most to pay <i>including shipping to you</i> and still clear ${money(p.minProfit)} or ${Math.round(p.minProfitPct * 100)}% profit (whichever is more) after selling via <b>${esc(p.sellVia)}</b> fees and insured shipping. <b>Max buy (local sale)</b> assumes you resell in person with no fees. Values marked <i>estimate</i> are unverified until the watcher checks them against live eBay prices; check eBay <i>sold</i> listings before a big purchase.</p>
<h2>Hot list: set up saved searches for these</h2>
<p class="note">The watcher can't read Facebook Marketplace, Mercari or OfferUp. Open these links, then tap "Save search" (or turn on alerts) in each app. Facebook links are NYC, newest first, capped at your max buy.</p>
${hotTable}
<h2>Full watchlist</h2>
<input type="search" placeholder="Filter models…" data-filter="#all">
<div class="table-wrap"><table id="all"><thead><tr><th>Model</th><th class="num">Resale</th><th class="num">Max buy</th><th class="num">Max buy (local sale)</th><th>Value</th><th>Search</th></tr></thead><tbody>
${groups}
</tbody></table></div>
<p class="note">Generated ${esc(new Date().toLocaleString())}. Edit values in lib/watchlist.mjs; thresholds in config.json.</p>`;
  fs.writeFileSync(filePath, page('Camera watchlist', body));
}

export function writeDealsPage(filePath, recent) {
  const cutoff = Date.now() - RECENT_HOURS * 3600_000;
  const seen = new Set();
  const deals = recent.filter((d) => d.at >= cutoff && !seen.has(d.id) && seen.add(d.id));
  const rows = deals.map((d) => `<tr>
<td class="muted">${esc(new Date(d.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}</td>
<td>${d.auction ? '<span class="chip">auction</span>' : d.tier === 'deal' ? '<span class="deal">deal</span>' : '<span class="chip">near</span>'}</td>
<td class="listing"><a href="${esc(safeUrl(d.url) || '#')}" target="_blank" rel="noopener">${esc(d.name)}</a><div class="muted">${esc(d.title.slice(0, 160))}</div>${d.flags?.length ? `<div class="warn">⚠ ${esc(d.flags.join(' · '))}</div>` : ''}</td>
<td class="num">${money(d.cost)}</td><td class="num">${money(d.value)}</td><td class="num">${money(d.maxBuy)}</td>
<td class="num">${money(d.profit.local)}</td><td class="num">${money(d.profit.photomarket)}</td><td class="num">${money(d.profit.ebay)}</td>
<td>${esc(d.source)}<div class="muted">${esc(d.location ?? '')}</div></td></tr>`).join('\n');
  const body = `<h1>Camera deals</h1>
<p class="note">${deals.length} listings from the last ${RECENT_HOURS} hours at or near your max buy price. Cost includes shipping to you. Profit columns are after fees and insured shipping for each way of reselling. Listings may already be gone.</p>
<input type="search" placeholder="Filter…" data-filter="#deals">
<div class="table-wrap"><table id="deals"><thead><tr><th>Found</th><th></th><th>Listing</th><th class="num">Cost</th><th class="num">Resale</th><th class="num">Max buy</th><th class="num">Profit local</th><th class="num">r/photomarket</th><th class="num">eBay</th><th>Source</th></tr></thead><tbody>
${rows || '<tr><td colspan="10" class="muted">Nothing yet. The watcher adds deals here as it finds them.</td></tr>'}
</tbody></table></div>
<p class="note">Updated ${esc(new Date().toLocaleString())}.</p>`;
  fs.writeFileSync(filePath, page('Camera deals', body));
}

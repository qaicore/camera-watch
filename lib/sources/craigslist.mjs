// Craigslist has no API or RSS. This reads the plain-HTML search results page (what a browser without
// JavaScript gets): two requests per site every 10 minutes by default. Automated access is against
// Craigslist's terms of use, so the realistic risk is being blocked. If you'd rather not, set
// craigslist.enabled to false in config.json and use Craigslist's own saved-search email alerts.

import { decodeEntities } from '../match.mjs';

// Photo/video section (newest first), plus "camera" across every for-sale section, because camera
// posts filed under "electronics" or "general" are exactly the ones photo buyers miss.
export function craigslistUrls(site) {
  return [
    { key: 'photo', label: 'photo/video', url: `https://${site}.craigslist.org/search/pha?sort=date` },
    { key: 'all', label: 'all for-sale "camera"', url: `https://${site}.craigslist.org/search/sss?query=camera&sort=date` },
  ];
}

const strip = (s) => decodeEntities(String(s ?? '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

// Matches an element whose class list contains `name`, tolerating extra classes.
const withClass = (tags, name) => new RegExp(String.raw`<(?:${tags})[^>]*class="[^"]*\b${name}\b[^"]*"[^>]*>([\s\S]*?)</(?:${tags})>`);
const RESULT_BLOCK = /<li[^>]*class="[^"]*\bcl-static-search-result\b[^"]*"[^>]*>[\s\S]*?<\/li>/g;
const TITLE = withClass('div|span|a', 'title');
const PRICE = withClass('div|span', 'price');
const LOCATION = withClass('div|span', 'location');
// Any link to a posting (absolute or relative): .../d/some-title/7881234567.html
const POSTING_LINK = /<a[^>]+href="((?:https?:\/\/[a-z]+\.craigslist\.org)?\/[^"]*?\/\d{8,12}\.html)"[^>]*>([\s\S]*?)<\/a>/g;

function parsePrice(s) {
  const m = String(s ?? '').match(/\$\s?([\d,]+)/);
  return m ? Number(m[1].replace(/,/g, '')) : null;
}

export function parseCraigslist(html, site) {
  const base = `https://${site}.craigslist.org`;
  const out = [];
  const seen = new Set();
  const add = ({ href, title, price, location }) => {
    if (!href || !title) return;
    let parsed;
    try {
      parsed = new URL(decodeEntities(href), base);
    } catch {
      return;
    }
    // Only real Craigslist postings, never a javascript: link or another site.
    if (!/^https?:$/.test(parsed.protocol) || !parsed.hostname.endsWith('.craigslist.org')) return;
    const url = parsed.href;
    const id = url.match(/\/(\d{8,12})\.html/)?.[1];
    if (!id || seen.has(id)) return;
    seen.add(id);
    out.push({
      source: 'craigslist',
      id: `cl:${id}`,
      title,
      price,
      url,
      location: [location, site].filter(Boolean).join(', '),
      local: true, // local pickup: no inbound shipping
      negotiable: true,
      flags: [],
    });
  };

  // Server-rendered results: <li class="cl-static-search-result" title="..."><a href="..."> <div class="price">
  for (const [block] of String(html).matchAll(RESULT_BLOCK)) {
    add({
      href: block.match(/href="([^"]+)"/)?.[1],
      title: strip(block.match(/^<li[^>]*\btitle="([^"]*)"/)?.[1] || block.match(TITLE)?.[1]),
      price: parsePrice(block.match(PRICE)?.[1]),
      location: strip(block.match(LOCATION)?.[1]),
    });
  }

  // Fallback if Craigslist changes that markup: any link to a posting, with a price inside the link.
  if (out.length === 0) {
    for (const m of String(html).matchAll(POSTING_LINK)) {
      const text = strip(m[2]);
      add({ href: m[1], title: text.replace(/\$\s?[\d,]+/g, '').trim(), price: parsePrice(text), location: '' });
    }
  }
  return out;
}

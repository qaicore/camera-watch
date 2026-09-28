// Craigslist has no API or RSS. This reads the plain-HTML search results page (what a browser without
// JavaScript gets): two requests per site every 10 minutes by default. Automated access is against
// Craigslist's terms of use, so the realistic risk is being blocked. If you'd rather not, set
// craigslist.enabled to false in config.json and use Craigslist's own saved-search email alerts.

import { decodeEntities } from '../match.mjs';

const BRANDS = [
  'fujifilm', 'fuji', 'ricoh', 'leica', 'contax', 'yashica', 'kyocera', 'hasselblad', 'mamiya', 'olympus',
  'pentax', 'nikon', 'canon', 'sony', 'dji', 'sigma', 'tamron', 'konica', 'minolta', 'rollei', 'rolleiflex',
  'bronica', 'polaroid', 'voigtlander', 'zeiss', 'panasonic', 'lumix',
];

// Photo/video section (newest first), plus a brand search across all for-sale sections, because camera
// posts filed under "electronics" or "general" are exactly the ones photo buyers miss.
export function craigslistUrls(site) {
  return [
    `https://${site}.craigslist.org/search/pha?sort=date`,
    `https://${site}.craigslist.org/search/sss?sort=date&query=${encodeURIComponent(`(${BRANDS.join(' | ')})`)}`,
  ];
}

const strip = (s) => decodeEntities(String(s ?? '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

function parsePrice(s) {
  const m = String(s ?? '').match(/\$\s?([\d,]+)/);
  return m ? Number(m[1].replace(/,/g, '')) : null;
}

export function parseCraigslist(html, site) {
  const out = [];
  const seen = new Set();
  const add = ({ url, title, price, location }) => {
    const id = url?.match(/\/(\d{8,12})\.html/)?.[1];
    if (!id || seen.has(id) || !title) return;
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
  for (const m of html.matchAll(/<li[^>]*class="cl-static-search-result"[^>]*>([\s\S]*?)<\/li>/g)) {
    const block = m[0];
    add({
      url: block.match(/href="([^"]+)"/)?.[1],
      title: strip(block.match(/<div class="title">([\s\S]*?)<\/div>/)?.[1] ?? block.match(/title="([^"]*)"/)?.[1]),
      price: parsePrice(block.match(/<div class="price">([\s\S]*?)<\/div>/)?.[1]),
      location: strip(block.match(/<div class="location">([\s\S]*?)<\/div>/)?.[1]),
    });
  }

  // Fallback if Craigslist changes that markup: any link to a posting, with a price inside the link.
  if (out.length === 0) {
    for (const m of html.matchAll(/<a[^>]+href="(https?:\/\/[a-z]+\.craigslist\.org\/[^"]+\/\d{8,12}\.html)"[^>]*>([\s\S]*?)<\/a>/g)) {
      const text = strip(m[2]);
      add({ url: m[1], title: text.replace(/\$\s?[\d,]+/g, '').trim(), price: parsePrice(text), location: '' });
    }
  }
  return out;
}

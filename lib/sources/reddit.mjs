// r/photomarket via Reddit's public RSS feed (no account needed). Posts list several items with prices
// in the body, so each line of the post is matched separately.

import { decodeEntities, firstPrice } from '../match.mjs';

export const PHOTOMARKET_RSS = 'https://www.reddit.com/r/photomarket/new/.rss?limit=100';

export function htmlToText(html) {
  return decodeEntities(
    String(html ?? '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(?:p|li|div|h\d|tr|pre)>/gi, '\n')
      .replace(/<li[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

export function parseAtom(xml) {
  const posts = [];
  for (const m of String(xml).matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const e = m[1];
    const id = e.match(/<id>([^<]+)<\/id>/)?.[1];
    const url = e.match(/<link[^>]*href="([^"]+)"/)?.[1];
    if (!id || !url) continue;
    posts.push({
      id,
      title: decodeEntities(e.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '').trim(),
      url: decodeEntities(url),
      published: e.match(/<published>([^<]+)<\/published>/)?.[1] ?? e.match(/<updated>([^<]+)<\/updated>/)?.[1] ?? '',
      text: htmlToText(decodeEntities(e.match(/<content[^>]*>([\s\S]*?)<\/content>/)?.[1] ?? '')),
    });
  }
  return posts;
}

const SHIPPED = /\bshipped\b|\bfree\s+shipping\b|\bshipping\s+(?:incl|included)\b|\bship(?:ping)?\s+incl/i;

// Only US "want to sell" posts. Each priced line becomes a listing; the post title is the fallback.
export function postToListings(post) {
  const title = post.title;
  if (!/\bwts\b/i.test(title) || /\bwtb\b|\[\s*sold\s*\]/i.test(title)) return [];
  if (!/\busa?\b/i.test(title)) return [];
  const nearby = /\b(?:usa?-)?(?:ny|nyc|nj|ct)\b/i.test(title);
  const where = nearby ? 'r/photomarket (NY/NJ/CT seller)' : 'r/photomarket (US)';

  const base = { source: 'reddit', url: post.url, location: where, local: false, negotiable: true, flags: ['price read from post text: double-check'] };
  const listings = [];
  post.text.split('\n').forEach((line, i) => {
    const price = firstPrice(line);
    if (!price || line.length > 300 || /\bsold\b|\bpending\b/i.test(line)) return;
    listings.push({ ...base, id: `rd:${post.id}:${i}`, title: line, price, shipping: SHIPPED.test(line) ? 0 : null });
  });
  if (listings.length === 0) {
    const price = firstPrice(title);
    if (price) listings.push({ ...base, id: `rd:${post.id}:t`, title, price, shipping: SHIPPED.test(title) ? 0 : null });
  }
  return listings;
}

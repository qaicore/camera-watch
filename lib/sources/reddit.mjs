// r/photomarket via Reddit's public feeds (no account needed). Tries the RSS feed first, then
// old.reddit's RSS, then the JSON listing. Posts list several items with prices in the body, so each
// line of a post is matched separately.

import crypto from 'node:crypto';
import { decodeEntities, firstPrice } from '../match.mjs';

export const PHOTOMARKET_FEEDS = [
  { key: 'rss', label: 'RSS', url: 'https://www.reddit.com/r/photomarket/new/.rss?limit=100' },
  { key: 'old-rss', label: 'old.reddit RSS', url: 'https://old.reddit.com/r/photomarket/new/.rss?limit=100' },
  { key: 'json', label: 'JSON', url: 'https://www.reddit.com/r/photomarket/new.json?limit=100&raw_json=1' },
];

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
  for (const m of String(xml).matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/g)) {
    const e = m[1];
    const id = e.match(/<id>([^<]+)<\/id>/)?.[1];
    const url = e.match(/<link[^>]*href="([^"]+)"/)?.[1];
    if (!id || !url) continue;
    posts.push({
      id,
      title: decodeEntities(e.match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1] ?? '').trim(),
      url: decodeEntities(url),
      published: e.match(/<published>([^<]+)<\/published>/)?.[1] ?? e.match(/<updated>([^<]+)<\/updated>/)?.[1] ?? '',
      text: htmlToText(decodeEntities(e.match(/<content[^>]*>([\s\S]*?)<\/content>/)?.[1] ?? '')),
    });
  }
  return posts;
}

function parseJson(text) {
  try {
    const children = JSON.parse(text)?.data?.children ?? [];
    return children
      .map((c) => c?.data)
      .filter((p) => p?.title && (p.permalink || p.url))
      .map((p) => ({
        id: p.name ?? `t3_${p.id}`,
        title: String(p.title).trim(),
        url: p.permalink ? `https://www.reddit.com${p.permalink}` : p.url,
        published: p.created_utc ? new Date(p.created_utc * 1000).toISOString() : '',
        text: String(p.selftext ?? ''),
      }));
  } catch {
    return [];
  }
}

// Feeds come back as Atom XML or JSON depending on the endpoint.
export function parseFeed(body) {
  return String(body).trimStart().startsWith('{') ? parseJson(body) : parseAtom(body);
}

const SHIPPED = /\bshipped\b|\bfree\s+shipping\b|\bshipping\s+(?:incl|included)\b|\bship(?:ping)?\s+incl/i;
const SALE = /\b(?:wts|fs|for\s+sale|selling)\b/i;
const NOT_SALE = /\bwtb\b|\[\s*(?:sold|closed)\s*\]/i;
const US_TAG = /\busa?\b|\bconus\b/i;
const NON_US_TAG = /\b(?:can|canada|uk|gb|eu|europe|aus|au|nz|de|fr|it|es|nl|jp|japan|intl|international|hk|sg|mx|br)\b/i;
const NEARBY_TAG = /\b(?:ny|nyc|nj|ct)\b/i;

const bracketTags = (title) => (String(title).match(/\[[^\]]*\]/g) ?? []).join(' ');

// Identifies a line by its text minus prices, so a seller editing the post (adding lines, dropping a
// price) neither re-alerts every item nor hides a price drop from the re-alert check.
const lineId = (postId, line) => {
  const key = line.toLowerCase().replace(/\$\s?[\d,.]+/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  return `rd:${postId}:${crypto.createHash('sha1').update(key).digest('hex').slice(0, 12)}`;
};

// "[WTS][USA-NY] ..." -> true. Posts without a location tag count as US; posts tagged elsewhere don't.
export function isUsSalePost(title) {
  if (!SALE.test(title) || NOT_SALE.test(title)) return false;
  const tags = bracketTags(title);
  return US_TAG.test(tags) || !NON_US_TAG.test(tags);
}

// Each priced line of a US for-sale post becomes a listing; the post title is the fallback.
export function postToListings(post) {
  const title = post.title;
  if (!isUsSalePost(title)) return [];
  const where = NEARBY_TAG.test(bracketTags(title)) ? 'r/photomarket (NY/NJ/CT seller)' : 'r/photomarket (US)';

  const base = { source: 'reddit', url: post.url, location: where, local: false, negotiable: true, flags: ['price read from post text: double-check'] };
  const listings = [];
  post.text.split('\n').forEach((line) => {
    const price = firstPrice(line);
    if (!price || line.length > 300 || /\bsold\b|\bpending\b/i.test(line)) return;
    listings.push({ ...base, id: lineId(post.id, line), title: line, price, shipping: SHIPPED.test(line) ? 0 : null });
  });
  if (listings.length === 0) {
    const price = firstPrice(title);
    if (price) listings.push({ ...base, id: lineId(post.id, title), title, price, shipping: SHIPPED.test(title) ? 0 : null });
  }
  return listings;
}

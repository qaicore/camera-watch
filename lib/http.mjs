// fetch() with a timeout and an honest User-Agent. Reads (GET) are retried on rate limits, server
// errors and network failures; POSTs (phone alerts, eBay login) are not, because the first attempt
// may already have gone through and a retry would send the same alert twice.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const RETRIES = 2;

export function createHttp(userAgent) {
  return async function http(url, opts = {}) {
    const headers = { 'User-Agent': userAgent, ...opts.headers };
    const retries = ['GET', 'HEAD'].includes((opts.method ?? 'GET').toUpperCase()) ? RETRIES : 0;
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await fetch(url, { ...opts, headers, signal: AbortSignal.timeout(opts.timeoutMs ?? 20_000) });
        if ((res.status === 429 || res.status >= 500) && attempt < retries) {
          await sleep(3_000 * 2 ** attempt);
          continue;
        }
        return res;
      } catch (err) {
        if (attempt < retries) {
          await sleep(3_000 * 2 ** attempt);
          continue;
        }
        throw err;
      }
    }
  };
}

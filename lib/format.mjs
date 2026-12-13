// Small formatting helpers shared by alerts and pages.

export const money = (n) => `${n < 0 ? '-' : ''}$${Math.abs(Math.round(n)).toLocaleString('en-US')}`;

// Only web links reach alerts and pages, so a scraped listing can't smuggle in a javascript: URL.
export const safeUrl = (url) => (/^https?:\/\//i.test(String(url ?? '')) ? String(url) : '');

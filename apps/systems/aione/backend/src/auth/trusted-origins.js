export const FORMAL_ORIGIN = 'https://aione.miwa-happyhouse.com';

// Deployment configuration only: never derive trust from Host or forwarded headers.
export function employeeAuthOrigins(value = '') {
  const origins = new Set([FORMAL_ORIGIN]);
  for (const entry of String(value).split(',').map(item => item.trim()).filter(Boolean)) {
    let url;
    try { url = new URL(entry); } catch { throw Error('Invalid AIONE_AUTH_ORIGINS'); }
    if (url.protocol !== 'https:' || url.origin !== entry || url.username || url.password || entry.includes('*')) {
      throw Error('AIONE_AUTH_ORIGINS requires exact HTTPS origins');
    }
    origins.add(entry);
  }
  return [...origins];
}

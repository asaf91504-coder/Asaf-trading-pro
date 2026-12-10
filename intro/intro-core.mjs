export const APP_URL = 'https://asafpro.com/';
const ATTRIBUTION_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'oppref', 'olref'];

// Keep attribution on the same, fixed destination; query text never chooses a host.
export function appDestination(search = '') {
  const destination = new URL(APP_URL);
  const incoming = new URLSearchParams(search);
  for (const key of ATTRIBUTION_KEYS) {
    if (incoming.has(key)) destination.searchParams.set(key, incoming.get(key));
  }
  return destination.href;
}

export function mediaSource(value, pageUrl) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const base = new URL(pageUrl);
    const candidate = new URL(value, base);
    if (candidate.username || candidate.password) return null;
    if (candidate.protocol === 'https:' || (candidate.protocol === 'http:' && candidate.origin === base.origin)) return candidate.href;
  } catch {}
  return null;
}

export function playbackTime(value) {
  const seconds = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  const minutes = Math.floor(seconds / 60);
  const remainder = String(seconds % 60).padStart(2, '0');
  return minutes < 60 ? `${minutes}:${remainder}` : `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${remainder}`;
}

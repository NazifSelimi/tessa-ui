/**
 * A random id kept in this browser and sent with every API call (X-Visitor-Id),
 * so Admin -> Activity can show what someone did as a guest together with the
 * account they signed in to afterwards. It holds no personal data.
 */
const KEY = 'tessa_visitor_id';
let cached: string | null = null;

function randomId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function visitorId(): string {
  if (cached) return cached;
  try {
    const saved = localStorage.getItem(KEY);
    if (saved && /^[A-Za-z0-9-]{8,64}$/.test(saved)) return (cached = saved);
    cached = randomId();
    localStorage.setItem(KEY, cached);
  } catch {
    cached = cached ?? randomId(); // private mode: one id for this page load
  }
  return cached;
}

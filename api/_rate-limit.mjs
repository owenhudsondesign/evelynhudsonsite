// Counts are kept in memory, so each running copy of the function has its own.
export function createLimiter({ limit, windowMs, maxKeys = 10000 }) {
  const visits = new Map();

  return function allow(key, now = Date.now()) {
    const recent = (visits.get(key) || []).filter((time) => now - time < windowMs);
    if (recent.length >= limit) return false;

    if (!visits.has(key) && visits.size >= maxKeys) visits.delete(visits.keys().next().value);
    visits.set(key, [...recent, now]);
    return true;
  };
}

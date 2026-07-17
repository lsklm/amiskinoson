export function normalizeAgeRating(value) {
  if (!value) return "";

  const normalized = value.replace(/\s+/g, "").toLocaleUpperCase("et-EE");

  if (normalized === "PERE" || normalized === "L") {
    return normalized;
  }

  const match = normalized.match(/^(MS|K)-?(\d+)$/);

  if (match) {
    return `${match[1]}-${match[2]}`;
  }

  return normalized;
}

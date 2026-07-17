const languageMap = new Map([
  ["en", "inglise"],
  ["eng", "inglise"],
  ["inglise", "inglise"],
  ["inglise keeles", "inglise"],
  ["ru", "vene"],
  ["rus", "vene"],
  ["vene", "vene"],
  ["vene keeles", "vene"],
  ["ee", "eesti"],
  ["ees", "eesti"],
  ["et", "eesti"],
  ["est", "eesti"],
  ["eesti", "eesti"],
  ["eesti keeles", "eesti"],
  ["lv", "läti"],
  ["lvs", "läti"],
  ["läti", "läti"],
  ["läti keeles", "läti"],
]);

export function normalizeLanguage(value) {
  if (!value) return null;

  const normalized = value
    .replace(/^\(|\)$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("et-EE");

  if (
    !normalized ||
    normalized === "no subt." ||
    normalized === "ilma subt." ||
    normalized === "puuduvad"
  ) {
    return null;
  }

  return languageMap.get(normalized) ?? normalized.replace(/\s+keeles$/i, "");
}

export function normalizeLanguageList(values) {
  return values
    .map(normalizeLanguage)
    .filter(Boolean);
}

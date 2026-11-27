export function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function ticketLink(value: unknown): string {
  try {
    const url = new URL(String(value));
    return ["https:", "http:"].includes(url.protocol)
      ? ` <a href="${escapeHtml(url.href)}" rel="nofollow">Piletid</a>` : "";
  } catch {
    return "";
  }
}

// Render the same current-day, city and cinema selection as the interactive view.
export function renderSeoShowings(showings: any[], options: {
  city: string; cinema: string; dateKey: string; minimumDateTime: string;
}): string {
  const selected = showings.filter((showing) => {
    const startsAt = String(showing.startsAt ?? "");
    return startsAt.startsWith(`${options.dateKey}T`)
      && startsAt.slice(0, 19) >= options.minimumDateTime
      && (options.city === "all" || showing.city === options.city
        || (options.city === "Tallinn" && showing.city === "Viimsi"))
      && (options.cinema === "all" || showing.cinema === options.cinema);
  }).sort((left, right) => String(left.startsAt).localeCompare(String(right.startsAt)));

  if (!selected.length) return "<p>Valitud päeval pole praegu kavas ühtegi tulevast seanssi.</p>";

  return `<ul>${selected.map((showing) => {
    const languages = [showing.language ? `Keel: ${showing.language}` : "",
      showing.subtitles?.length ? `Subtiitrid: ${showing.subtitles.join(", ")}` : ""].filter(Boolean).join(". ");
    return `<li><time datetime="${escapeHtml(showing.startsAt)}">${escapeHtml(String(showing.startsAt).slice(11, 16))}</time> `
      + `<strong>${escapeHtml(showing.title)}</strong> — ${escapeHtml(showing.cinema)}`
      + `${languages ? `. ${escapeHtml(languages)}` : ""}${ticketLink(showing.bookingUrl || showing.eventUrl)}</li>`;
  }).join("")}</ul>`;
}

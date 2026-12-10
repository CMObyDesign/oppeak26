// Shortening prose for the case workspace (story, steps, warnings) without cutting a word in half.
// Found on a real file (Dec 10): a long headline ended "...three years of u". The model is told a length to aim
// for; this is the backstop when it runs over.

const SENTENCE_END = /[.!?](?=\s)/g;

/**
 * `v` trimmed to at most `n` characters. Longer text ends at its last full sentence when that keeps most of
 * it, otherwise at the last whole word, followed by "…". Never mid-word. Not a string: "".
 */
export function clip(v, n) {
  if (typeof v !== "string") return "";
  const t = v.trim().replace(/\s+/g, " ");
  if (t.length <= n) return t;
  const room = t.slice(0, n - 1); // one character kept for the ellipsis
  // A full sentence that keeps at least 60% of the room reads best.
  let cut = -1;
  for (const m of room.matchAll(SENTENCE_END)) cut = m.index + 1;
  if (room.length > 0 && /[.!?]$/.test(room) && t[n - 1] === " ") cut = room.length;
  if (cut >= Math.floor(n * 0.6)) return room.slice(0, cut);
  // Otherwise the last whole word, without a dangling comma or dash.
  const space = room.lastIndexOf(" ");
  const words = (space > 0 ? room.slice(0, space) : room).replace(/[\s,;:–—-]+$/, "");
  return `${words}…`;
}

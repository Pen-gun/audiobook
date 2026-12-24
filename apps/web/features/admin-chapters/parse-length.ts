/** The longest chapter the API takes: 24 hours. */
export const MAX_SECONDS = 86_400;

/** "45:00" → 2700, "1:05:00" → 3900. Null for anything else, or outside 1 second to 24 hours. */
export function parseLength(text: string): number | null {
  const match = /^(?:(\d{1,2}):(?=\d{1,2}:))?(\d{1,4}):([0-5]\d)$/.exec(text.trim());
  if (!match) return null;
  const [hours, minutes, seconds] = [Number(match[1] ?? 0), Number(match[2]), Number(match[3])];
  if (match[1] !== undefined && minutes > 59) return null;
  const total = hours * 3600 + minutes * 60 + seconds;
  return total >= 1 && total <= MAX_SECONDS ? total : null;
}

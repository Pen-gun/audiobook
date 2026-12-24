const DASH = "—";

function valid(sec: number): boolean {
  return Number.isFinite(sec) && sec > 0;
}

/** "45 min", "1 h", "21 h 2 min". Under 1 h rounds up to whole minutes; otherwise floors. */
export function formatDuration(sec: number): string {
  if (!valid(sec)) return DASH;
  if (sec < 3600) {
    const rounded = Math.ceil(sec / 60);
    return rounded < 60 ? `${rounded} min` : "1 h";
  }
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** Playback clock: "0:00", "12:04", "1:02:45". */
export function formatClock(sec: number): string {
  const total = Number.isFinite(sec) && sec > 0 ? Math.floor(sec) : 0;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

const countFormat = new Intl.NumberFormat("en-US");

export function formatCount(n: number): string {
  return countFormat.format(n);
}

export function formatRating(avg: number): string {
  return Number.isFinite(avg) ? avg.toFixed(1) : DASH;
}

function unit(n: number, name: string): string {
  return `${n} ${name}${n === 1 ? "" : "s"}`;
}

function spoken(sec: number): string {
  const total = Number.isFinite(sec) && sec > 0 ? Math.floor(sec) : 0;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const parts: string[] = [];
  if (h > 0) parts.push(unit(h, "hour"));
  if (m > 0) parts.push(unit(m, "minute"));
  if (s > 0) parts.push(unit(s, "second"));
  return parts.length > 0 ? parts.join(" ") : unit(0, "second");
}

/** Screen-reader value text for a progress slider, e.g. "12 minutes 4 seconds of 45 minutes". */
export function durationValueText(posSec: number, totalSec: number): string {
  return `${spoken(posSec)} of ${spoken(totalSec)}`;
}

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** "2026-03-12T…" → "12 Mar 2026" (the calendar date in UTC, so it reads the same everywhere). */
export function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? DASH : dateFormat.format(d);
}

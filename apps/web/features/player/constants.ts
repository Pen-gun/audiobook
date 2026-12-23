export const SKIP_BACK = 15;
export const SKIP_FWD = 30;
export const RATES = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;
export const SLEEP_OPTIONS = ["off", 15, 30, 45, 60, "chapterEnd"] as const;
/** Progress sync interval while playing. */
export const SYNC_MS = 15000;
/** Refresh a stream URL when it expires within this margin. */
export const EXPIRY_MARGIN_MS = 60000;

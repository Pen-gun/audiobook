export class ImportMapError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImportMapError";
  }
}

export interface ImportedChapter {
  title: string;
  order: number;
  durationSec: number;
  sourceUrl: string;
}

export interface ImportedBook {
  title: string;
  authorName: string;
  description: string;
  language: string;
  publishedYear: number | null;
  coverSourceUrl: string | null;
  chapters: ImportedChapter[];
}

const LANGUAGES: Record<string, string> = {
  english: "en",
  german: "de",
  french: "fr",
  spanish: "es",
  italian: "it",
  dutch: "nl",
  portuguese: "pt",
  russian: "ru",
  latin: "la",
  chinese: "zh",
  japanese: "ja",
  polish: "pl",
  swedish: "sv",
  finnish: "fi",
  danish: "da",
  greek: "el",
};

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");

function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Pure mapping of a LibriVox `audiobooks` feed entry to our import shape. */
export function mapLibrivoxBook(raw: unknown): ImportedBook {
  if (!raw || typeof raw !== "object") throw new ImportMapError("Invalid LibriVox book payload");
  const r = raw as Record<string, unknown>;

  const title = str(r.title);
  if (!title) throw new ImportMapError("LibriVox book has no title");
  if (!Array.isArray(r.sections) || r.sections.length === 0) {
    throw new ImportMapError("LibriVox book has no sections");
  }

  const sections = (r.sections as Record<string, unknown>[])
    .map((s, i) => ({ s, n: Number.parseInt(str(s?.section_number), 10), i }))
    .sort((a, b) => (Number.isNaN(a.n) ? a.i : a.n) - (Number.isNaN(b.n) ? b.i : b.n));

  const chapters = sections.map(({ s }, idx) => {
    const sourceUrl = str(s.listen_url);
    if (!/^https?:\/\//i.test(sourceUrl)) throw new ImportMapError(`Section ${idx + 1} has no valid http(s) audio URL`);
    const dur = Number.parseInt(str(s.playtime), 10);
    return {
      title: str(s.title) || `Section ${idx + 1}`,
      order: idx + 1,
      durationSec: Number.isFinite(dur) && dur > 0 ? dur : 0,
      sourceUrl,
    };
  });

  const authors = Array.isArray(r.authors) ? (r.authors as Record<string, unknown>[]) : [];
  const authorName =
    authors
      .map((a) => `${str(a?.first_name)} ${str(a?.last_name)}`.trim())
      .filter(Boolean)
      .join(", ") || "Unknown";

  const year = Number.parseInt(str(r.copyright_year), 10);
  const lang = str(r.language).toLowerCase();
  const cover = str(r.coverart_jpg) || str(r.coverart_thumbnail);

  return {
    title,
    authorName,
    description: stripHtml(str(r.description)),
    language: LANGUAGES[lang] ?? (/^[a-z]{2}$/.test(lang) ? lang : "en"),
    publishedYear: Number.isFinite(year) && year > 0 ? year : null,
    coverSourceUrl: /^https?:\/\//.test(cover) ? cover : null,
    chapters,
  };
}

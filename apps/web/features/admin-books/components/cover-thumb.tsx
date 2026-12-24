import Image from "next/image";

/** The 40px list cover. Without one it shows the title's first letter. The title is always next to it, so it is decorative. */
export function CoverThumb({ title, coverUrl }: { title: string; coverUrl: string | null }) {
  return (
    <span aria-hidden className="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-placeholder">
      {coverUrl ? (
        <Image src={coverUrl} alt="" fill sizes="40px" className="object-cover" />
      ) : (
        <span className="text-h3 font-serif">{[...title.trim()][0]?.toUpperCase()}</span>
      )}
    </span>
  );
}

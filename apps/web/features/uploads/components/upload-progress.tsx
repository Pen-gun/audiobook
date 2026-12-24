/** The bar and the text "Uploading… 62%". */
export function UploadProgress({ value }: { value: number }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <div
        role="progressbar"
        aria-label="Upload"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        className="h-1 min-w-16 flex-1 overflow-hidden rounded-full bg-input"
      >
        <div className="h-full bg-primary" style={{ width: `${value}%` }} />
      </div>
      <span className="text-small whitespace-nowrap tabular-nums">Uploading… {value}%</span>
    </div>
  );
}

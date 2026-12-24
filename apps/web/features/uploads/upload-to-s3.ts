export const UPLOAD_FAILED = "The upload didn't finish. Try again.";

const aborted = () => new DOMException("The upload was aborted.", "AbortError");

/**
 * PUTs a file to a presigned URL. XMLHttpRequest, because fetch reports no upload progress. The URL itself is the
 * authorisation: no cookies are sent. Rejects on anything but a 2xx, and with an AbortError when `signal` aborts.
 */
export function uploadToS3(
  url: string,
  file: File,
  onProgress: (pct: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(aborted());
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    const settle = (finish: () => void) => () => {
      signal?.removeEventListener("abort", abort);
      finish();
    };
    xhr.open("PUT", url);
    xhr.withCredentials = false;
    xhr.setRequestHeader("Content-Type", file.type);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = settle(() =>
      xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(UPLOAD_FAILED)),
    );
    xhr.onerror = settle(() => reject(new Error(UPLOAD_FAILED)));
    xhr.onabort = settle(() => reject(aborted()));
    signal?.addEventListener("abort", abort);
    xhr.send(file);
  });
}

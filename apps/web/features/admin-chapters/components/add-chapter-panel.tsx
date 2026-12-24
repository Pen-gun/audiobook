"use client";

import type { AdminChapter } from "@audiobook/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Check, CircleAlert } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { useIsMounted } from "usehooks-ts";
import { z } from "zod";
import { FormField } from "@/components/form/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { refreshAfterError } from "@/features/admin-books/api/book-cache";
import { UnsavedGuard } from "@/features/admin-books/components/unsaved-guard";
import { FormAlert } from "@/features/auth/components/form-alert";
import { useFileUpload } from "@/features/uploads/api/use-file-upload";
import { AUDIO_TYPES, checkAudio } from "@/features/uploads/check-audio";
import { UploadProgress } from "@/features/uploads/components/upload-progress";
import { ApiError } from "@/lib/api-error";
import { formatClock } from "@/lib/format";
import { useAddChapter } from "../api/use-add-chapter";
import { parseLength } from "../parse-length";
import { readDuration } from "../read-duration";
import { TITLE_MAX } from "./chapter-row";

function isWebLink(text: string): boolean {
  return /^https?:\/\//i.test(text.trim()) && URL.canParse(text.trim());
}

const schema = z
  .object({
    title: z.string().trim().min(1, "Enter a title.").max(TITLE_MAX, "Use 200 characters or fewer."),
    source: z.enum(["file", "link"]),
    url: z.string().trim(),
    length: z.string().refine((v) => parseLength(v) !== null, "Enter a length like 45:00 or 1:05:00."),
  })
  .refine((v) => v.source === "file" || isWebLink(v.url), {
    path: ["url"],
    message: "Enter a link that starts with http:// or https://.",
    when: () => true, // also while another field is wrong, so every error shows at once
  });
type Values = z.infer<typeof schema>;

type Source = Values["source"];
/** `audio` names the audio the length belongs to: a file or a link. `typed` lengths are not filled in over. */
type LengthSlot = { audio: string | null; text: string; typed: boolean; unreadable: boolean };
const NO_LENGTH: LengthSlot = { audio: null, text: "", typed: false, unreadable: false };

const megabytes = (bytes: number) => `${Math.max(bytes / 1_048_576, 0.1).toFixed(1)} MB`;

/** Adds one chapter, from an uploaded file or a link. The file uploads as soon as it is picked. */
export function AddChapterPanel({
  bookId,
  defaultTitle,
  onAdded,
  onClose,
}: {
  bookId: string;
  defaultTitle: string;
  onAdded: (chapter: AdminChapter) => void;
  onClose: () => void;
}) {
  const id = useId();
  const qc = useQueryClient();
  const add = useAddChapter(bookId);
  const { upload, cancel, progress } = useFileUpload("audio", bookId);
  const [file, setFile] = useState<File | null>(null);
  /** The key of a finished upload of `file`. Nothing else may be saved. */
  const [audioKey, setAudioKey] = useState<string | null>(null);
  const [fileError, setFileError] = useState<{ message: string; retry: boolean } | null>(null);
  const [unreadable, setUnreadable] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const choose = useRef<HTMLButtonElement>(null);
  const isMounted = useIsMounted();
  /** One per source, so a file's length is never sent with a link. The field shows the chosen source's. */
  const lengths = useRef<Record<Source, LengthSlot>>({ file: { ...NO_LENGTH }, link: { ...NO_LENGTH } });

  const { register, control, handleSubmit, setValue, clearErrors, getValues, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { title: defaultTitle, source: "file", url: "", length: "" },
  });
  const { errors } = formState;
  const { title = "", source = "file", url = "" } = useWatch({ control });
  const uploading = progress !== null;

  function showLength(slot: LengthSlot) {
    setValue("length", slot.text);
    setUnreadable(slot.unreadable);
    clearErrors("length");
  }

  /**
   * Reads the length of the audio a source now has. The same audio again (a retry) keeps what is there. A length
   * typed before there was any audio is kept too, but one that belongs to other audio never is.
   */
  async function readLength(of: Source, audio: string, from: string | File) {
    const slot = lengths.current[of];
    if (slot.audio === audio) return;
    if (slot.audio === null && slot.typed) {
      slot.audio = audio;
      return;
    }
    const next: LengthSlot = { ...NO_LENGTH, audio };
    lengths.current[of] = next;
    if (getValues("source") === of) showLength(next);
    const seconds = await readDuration(from);
    // Replaced by other audio, or typed meanwhile.
    if (!isMounted() || lengths.current[of] !== next || next.typed) return;
    if (seconds === null) next.unreadable = true;
    else next.text = formatClock(seconds);
    if (getValues("source") === of) showLength(next);
  }

  function forgetLength(of: Source) {
    lengths.current[of] = { ...NO_LENGTH };
    if (getValues("source") === of) showLength(lengths.current[of]);
  }

  function dropFile() {
    cancel();
    setFile(null);
    setAudioKey(null);
    setFileError(null);
  }

  function cancelUpload() {
    dropFile();
    forgetLength("file");
  }

  async function pick(next: File) {
    const wrong = checkAudio(next);
    // What was picked before stays as it is, a finished upload included.
    if (wrong) return setFileError((was) => ({ message: wrong, retry: was?.retry ?? false }));
    dropFile();
    setFile(next);
    void readLength("file", `${next.name}|${next.size}|${next.lastModified}`, next);
    try {
      const key = await upload(next);
      if (key !== null) setAudioKey(key); // null when it was cancelled or replaced
    } catch (err) {
      refreshAfterError(qc, err);
      setFileError({ message: (err as Error).message, retry: true });
    }
  }

  async function submit(values: Values) {
    const useFile = values.source === "file";
    const durationSec = parseLength(values.length);
    if (busy.current || uploading || durationSec === null || (useFile && !audioKey)) return;
    busy.current = true;
    setPending(true);
    setMessage(null); // so the same failure twice is announced twice
    try {
      const chapter = await add.mutateAsync({
        title: values.title,
        durationSec,
        ...(useFile ? { audioKey: audioKey! } : { externalAudioUrl: values.url }),
      });
      toast("Chapter added.");
      onAdded(chapter);
    } catch (err) {
      if (err instanceof ApiError && (err.code === "INVALID_KEY" || err.code === "AUDIO_KEY_IN_USE")) {
        dropFile(); // its length stays: they will most likely pick the same file again
        setFileError({ message: "The upload didn't finish. Upload the file again.", retry: false });
      } else {
        setMessage(err instanceof Error && err.message ? err.message : "Something went wrong. Try again.");
      }
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <form
      noValidate
      aria-label="Add chapter"
      onSubmit={(e) => void handleSubmit(submit)(e)}
      className="mt-4 flex flex-col gap-4 border-t pt-4"
    >
      <UnsavedGuard when={uploading || pending || file !== null || url !== "" || title !== defaultTitle} />
      <FormAlert message={message} />
      <FormField id={`${id}-title`} label="Title" error={errors.title?.message}>
        {(c) => <Input autoFocus required readOnly={pending} {...c} {...register("title")} />}
      </FormField>

      <div className="flex flex-col gap-3">
        <span id={`${id}-audio`} className="text-small font-medium">
          Audio
        </span>
        <RadioGroup
          aria-labelledby={`${id}-audio`}
          value={source}
          disabled={pending}
          onValueChange={(next) => {
            if (uploading) cancelUpload();
            const to: Source = next === "link" ? "link" : "file";
            setValue("source", to);
            showLength(lengths.current[to]);
          }}
          className="flex flex-wrap gap-x-6 gap-y-3"
        >
          <div className="flex items-center gap-2">
            <RadioGroupItem id={`${id}-file`} value="file" />
            <Label htmlFor={`${id}-file`} className="font-normal">
              Upload a file
            </Label>
          </div>
          <div className="flex items-center gap-2">
            <RadioGroupItem id={`${id}-link`} value="link" />
            <Label htmlFor={`${id}-link`} className="font-normal">
              Link to a file
            </Label>
          </div>
        </RadioGroup>

        {source === "file" ? (
          <div className="flex flex-col gap-2">
            <input
              ref={input}
              type="file"
              accept={AUDIO_TYPES.join(",")}
              aria-label="Audio file"
              className="hidden"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                e.target.value = ""; // so picking the same file again is a change
                if (picked) void pick(picked);
              }}
            />
            <div className="flex flex-wrap items-center gap-3">
              <Button
                ref={choose}
                type="button"
                variant="secondary"
                size="sm"
                disabled={pending}
                aria-describedby={`${id}-file-helper`}
                onClick={() => input.current?.click()}
              >
                Choose audio file
              </Button>
              <span id={`${id}-file-helper`} className="text-caption text-muted-foreground">
                MP3, M4A, AAC or OGG, up to 500 MB.
              </span>
            </div>
            {file ? (
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-small max-w-full truncate">{`${file.name} · ${megabytes(file.size)}`}</span>
                {uploading ? (
                  <>
                    <UploadProgress value={progress} />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label="Cancel upload"
                      onClick={() => {
                        cancelUpload();
                        choose.current?.focus(); // this button goes away
                      }}
                    >
                      Cancel
                    </Button>
                  </>
                ) : null}
                <span role="status" className="text-small flex items-center gap-1">
                  {audioKey ? (
                    <>
                      <Check aria-hidden className="size-4 text-primary" />
                      Uploaded
                    </>
                  ) : null}
                </span>
              </div>
            ) : null}
            {fileError ? (
              <div className="flex flex-wrap items-center gap-3">
                <p role="alert" className="text-small flex items-start gap-1 text-destructive">
                  <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                  {fileError.message}
                </p>
                {fileError.retry && file ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      void pick(file);
                      choose.current?.focus(); // this button goes away
                    }}
                  >
                    Try again
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : (
          <FormField id={`${id}-url`} label="Audio URL" error={errors.url?.message}>
            {(c) => (
              <Input
                type="url"
                required
                readOnly={pending}
                {...c}
                {...register("url", {
                  onChange: () => {
                    const { audio } = lengths.current.link;
                    if (audio !== null && audio !== getValues("url").trim()) forgetLength("link");
                  },
                  onBlur: () => {
                    const link = getValues("url").trim();
                    if (isWebLink(link)) void readLength("link", link, link);
                  },
                })}
              />
            )}
          </FormField>
        )}
      </div>

      <FormField
        id={`${id}-length`}
        label="Length"
        helper={
          unreadable
            ? "We couldn't read the length. Enter it yourself."
            : "Filled in from the file. Use h:mm:ss or mm:ss."
        }
        error={errors.length?.message}
      >
        {(c) => (
          <Input
            required
            readOnly={pending}
            className="max-w-32"
            {...c}
            {...register("length", {
              onChange: () => {
                const slot = lengths.current[getValues("source")];
                slot.typed = true;
                slot.text = getValues("length");
              },
            })}
          />
        )}
      </FormField>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={pending} disabled={uploading || (source === "file" && !audioKey)}>
          Add chapter
        </Button>
        <Button type="button" variant="ghost" disabled={pending} onClick={onClose}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

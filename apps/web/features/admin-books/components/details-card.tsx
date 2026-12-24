"use client";

import type { AdminBook } from "@audiobook/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { useIsMounted } from "usehooks-ts";
import { FormField } from "@/components/form/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FormAlert } from "@/features/auth/components/form-alert";
import { LANGUAGES } from "@/lib/languages";
import { useCreateBook } from "../api/use-create-book";
import { useUpdateBook } from "../api/use-update-book";
import {
  bookFormSchema,
  DESCRIPTION_MAX,
  dirtyFields,
  EMPTY_FORM,
  toCreateBody,
  toFormValues,
  toPatch,
  type DirtyFields,
  type FormValues,
} from "../to-patch";
import { EditorCard } from "./editor-card";
import { GenrePicker } from "./genre-picker";
import { UnsavedGuard } from "./unsaved-guard";

/** The book's text fields. Without a `book` it creates one, and `canOpen` says whether its editor may open next. */
export function DetailsCard({
  book,
  canEdit,
  canOpen = true,
}: {
  book?: AdminBook;
  canEdit: boolean;
  canOpen?: boolean;
}) {
  return (
    <EditorCard title="Details">
      {book ? <EditDetails book={book} canEdit={canEdit} /> : <NewDetails canOpen={canOpen} />}
    </EditorCard>
  );
}

function NewDetails({ canOpen }: { canOpen: boolean }) {
  const router = useRouter();
  const create = useCreateBook();
  const isMounted = useIsMounted();
  return (
    <DetailsForm
      saved={EMPTY_FORM}
      submitLabel="Create book"
      note={
        canOpen
          ? "You can add a cover and chapters after you create the book."
          : "You can create books, but not open them. An editor will add the cover and chapters."
      }
      onSubmit={async (values) => {
        const book = await create.mutateAsync(toCreateBody(values));
        if (!canOpen) {
          toast("Book created. An editor will continue with it.");
          return EMPTY_FORM;
        }
        toast("Book created. Add chapters next.");
        if (isMounted()) router.replace(`/admin/books/${book.id}`); // not away from a page opened meanwhile
        return null;
      }}
    />
  );
}

function EditDetails({ book, canEdit }: { book: AdminBook; canEdit: boolean }) {
  const update = useUpdateBook(book.id);
  const saved = useMemo(() => toFormValues(book), [book]);
  return (
    <DetailsForm
      saved={saved}
      known={book.genres}
      readOnly={!canEdit}
      submitLabel="Save changes"
      note={canEdit ? undefined : "You can review and publish this book, but not edit it."}
      onSubmit={async (values, dirty) => {
        const next = await update.mutateAsync(toPatch(dirty, values));
        toast("Changes saved.");
        return toFormValues(next);
      }}
    />
  );
}

function DetailsForm({
  saved,
  known,
  readOnly = false,
  submitLabel,
  note,
  onSubmit,
}: {
  /** What the server holds. A field that differs from it is an unsaved change. */
  saved: FormValues;
  known?: { id: string; name: string }[];
  readOnly?: boolean;
  submitLabel: string;
  note?: string;
  /** Resolves with the values as saved, or null when the page is about to be left. Rejects with the message to show. */
  onSubmit: (values: FormValues, dirty: DirtyFields) => Promise<FormValues | null>;
}) {
  const id = useId();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const busy = useRef(false);
  const creating = saved === EMPTY_FORM;
  const form = useForm<FormValues>({
    // Only what will be sent. An imported or older book may break a rule in a field nobody touched.
    resolver: async (entered, context, options) => {
      const keys = Object.keys(creating ? entered : dirtyFields(entered, saved)) as (keyof FormValues)[];
      const schema = bookFormSchema.pick(Object.fromEntries(keys.map((key) => [key, true])) as Record<keyof FormValues, true>);
      const result = await zodResolver(schema)(entered, context, options as never);
      return Object.keys(result.errors).length > 0
        ? { values: {}, errors: result.errors }
        : { values: { ...entered, ...result.values }, errors: {} };
    },
    defaultValues: saved,
  });
  const { register, control, handleSubmit, getValues, reset, setFocus } = form;
  const { errors } = form.formState;
  const values = { ...saved, ...useWatch({ control }) } as FormValues;
  const dirty = dirtyFields(values, saved);
  const isDirty = Object.keys(dirty).length > 0;

  // The server's copy changed (a save, or a refetch after someone else's): take it, but keep what is being edited.
  const applied = useRef(saved);
  useEffect(() => {
    const before = applied.current;
    applied.current = saved;
    if (Object.keys(dirtyFields(saved, before)).length === 0) return;
    const current = getValues();
    const edited = dirtyFields(current, before);
    const keep = Object.fromEntries(Object.entries(current).filter(([key]) => edited[key as keyof FormValues]));
    reset({ ...saved, ...keep }, { keepErrors: true });
  }, [saved, getValues, reset]);

  async function submit(valid: FormValues) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setMessage(null); // so the same failure twice is announced twice
    try {
      const next = await onSubmit(valid, dirtyFields(getValues(), saved));
      if (next === null) return setLeaving(true); // stays busy until the navigation lands
      if (creating) setFocus("title"); // the form starts over. Before the reset, which forgets the inputs
      reset(next);
    } catch (err) {
      setMessage(err instanceof Error && err.message ? err.message : "Something went wrong. Try again.");
    }
    busy.current = false;
    setPending(false);
  }

  const language = values.language;

  return (
    <form noValidate onSubmit={(e) => void handleSubmit(submit)(e)}>
      <UnsavedGuard when={!readOnly && isDirty && !leaving} />
      {note ? <p className="text-small mb-4 text-muted-foreground">{note}</p> : null}
      <fieldset disabled={readOnly} className="flex min-w-0 flex-col gap-4">
        <FormAlert message={message} />
        <FormField id={`${id}-title`} label="Title" error={errors.title?.message}>
          {(c) => <Input required readOnly={pending} {...c} {...register("title")} />}
        </FormField>
        <FormField id={`${id}-author`} label="Author" error={errors.authorName?.message}>
          {(c) => <Input required readOnly={pending} {...c} {...register("authorName")} />}
        </FormField>
        <FormField id={`${id}-narrator`} label="Narrator (optional)" error={errors.narrator?.message}>
          {(c) => <Input readOnly={pending} {...c} {...register("narrator")} />}
        </FormField>
        <FormField
          id={`${id}-description`}
          label="Description (optional)"
          helper={`${values.description.length} / ${DESCRIPTION_MAX}`}
          error={errors.description?.message}
        >
          {(c) => <Textarea readOnly={pending} className="min-h-32" {...c} {...register("description")} />}
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id={`${id}-language`} label="Language" error={errors.language?.message}>
            {(c) => (
              <Controller
                name="language"
                control={control}
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange} disabled={pending || readOnly}>
                    <SelectTrigger ref={field.ref} onBlur={field.onBlur} className="w-full" {...c}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      {LANGUAGES.some((l) => l.code === language) ? null : (
                        <SelectItem value={language}>{language}</SelectItem>
                      )}
                      {LANGUAGES.map((l) => (
                        <SelectItem key={l.code} value={l.code}>
                          {l.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            )}
          </FormField>
          <FormField
            id={`${id}-year`}
            label="Year first published (optional)"
            error={errors.publishedYear?.message}
          >
            {(c) => <Input inputMode="numeric" readOnly={pending} {...c} {...register("publishedYear")} />}
          </FormField>
        </div>
        <Controller
          name="genreIds"
          control={control}
          render={({ field }) => (
            <GenrePicker value={field.value} onChange={field.onChange} known={known} disabled={pending || readOnly} />
          )}
        />
        <Controller
          name="accessLevel"
          control={control}
          render={({ field }) => (
            <div className="flex flex-col gap-2">
              <span id={`${id}-access`} className="text-small font-medium">
                Access
              </span>
              <RadioGroup
                aria-labelledby={`${id}-access`}
                value={field.value}
                onValueChange={field.onChange}
                disabled={pending || readOnly}
              >
                <div className="flex items-center gap-2">
                  <RadioGroupItem id={`${id}-free`} value="FREE" />
                  <Label htmlFor={`${id}-free`} className="font-normal">
                    Free
                  </Label>
                </div>
                <div className="flex items-center gap-2">
                  <RadioGroupItem id={`${id}-premium`} value="PREMIUM" aria-describedby={`${id}-premium-helper`} />
                  <Label htmlFor={`${id}-premium`} className="font-normal">
                    Premium
                  </Label>
                </div>
              </RadioGroup>
              <p id={`${id}-premium-helper`} className="text-caption text-muted-foreground">
                Premium books can&apos;t be streamed until subscriptions launch.
              </p>
            </div>
          )}
        />
      </fieldset>
      {readOnly ? null : (
        <div className="mt-6 flex md:justify-end">
          <Button type="submit" loading={pending} disabled={!isDirty && !creating} className="w-full md:w-auto">
            {submitLabel}
          </Button>
        </div>
      )}
    </form>
  );
}

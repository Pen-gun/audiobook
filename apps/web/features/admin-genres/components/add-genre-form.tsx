"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react";
import { useId } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { nameError } from "../api/genre-cache";
import { CREATE_GENRE_KEY, useCreateGenre } from "../api/use-create-genre";

const schema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(60, "Use 60 characters or fewer."),
});

/** One line, so its label is for screen readers only and FormField does not fit. */
export function AddGenreForm() {
  const qc = useQueryClient();
  const create = useCreateGenre();
  const errorId = useId();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { name: "" } });

  async function onValid({ name }: { name: string }) {
    // Read from the cache: a second submit can come before the next render.
    if (qc.isMutating({ mutationKey: CREATE_GENRE_KEY }) > 0) return;
    try {
      await create.mutateAsync(name);
      reset();
    } catch (error) {
      const message = nameError(error);
      if (message) setError("name", { message }, { shouldFocus: true });
    }
  }

  return (
    <form noValidate className="flex flex-col gap-2" onSubmit={(event) => void handleSubmit(onValid)(event)}>
      <div className="flex flex-col gap-2 md:flex-row">
        <Input
          aria-label="New genre name"
          placeholder="New genre name"
          autoComplete="off"
          aria-invalid={!!errors.name}
          aria-describedby={errors.name ? errorId : undefined}
          readOnly={create.isPending}
          className="md:max-w-sm"
          {...register("name")}
        />
        <Button type="submit" loading={create.isPending}>
          Add genre
        </Button>
      </div>
      {errors.name ? (
        <p id={errorId} className="text-small flex items-start gap-1 text-destructive">
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>{errors.name.message}</span>
        </p>
      ) : null}
    </form>
  );
}

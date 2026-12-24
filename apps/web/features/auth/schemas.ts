import { z } from "zod";

export const signInSchema = z.object({
  email: z.string().trim().min(1, "Enter your email.").email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

export type SignInValues = z.infer<typeof signInSchema>;

export const PASSWORD_TOO_SHORT = "Use at least 8 characters.";
export const PASSWORD_TOO_LONG = "Use 128 characters or fewer.";

/** The field message for a server-side length rejection, or undefined for any other code. */
export function passwordLengthError(code: string | undefined): string | undefined {
  if (code === "PASSWORD_TOO_SHORT") return PASSWORD_TOO_SHORT;
  if (code === "PASSWORD_TOO_LONG") return PASSWORD_TOO_LONG;
  return undefined;
}

export const passwordRule = z.string().min(8, PASSWORD_TOO_SHORT).max(128, PASSWORD_TOO_LONG);

export const signUpSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(100, "Use 100 characters or fewer."),
  email: signInSchema.shape.email,
  password: passwordRule,
});

export type SignUpValues = z.infer<typeof signUpSchema>;

export const resetPasswordSchema = z
  .object({ password: passwordRule, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "The passwords don't match." });

export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;

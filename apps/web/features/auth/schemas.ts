import { z } from "zod";

export const signInSchema = z.object({
  email: z.string().trim().min(1, "Enter your email.").email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

export type SignInValues = z.infer<typeof signInSchema>;

export const passwordRule = z.string().min(8, "Use at least 8 characters.").max(128, "Use 128 characters or fewer.");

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

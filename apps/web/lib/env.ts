// Reference process.env.NEXT_PUBLIC_* literally so Next inlines them into the client bundle.
export const API_URL: string = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";
export const GOOGLE_AUTH_ENABLED: boolean = process.env.NEXT_PUBLIC_GOOGLE_AUTH === "1";

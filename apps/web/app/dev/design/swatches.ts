// Display values for the swatch labels only. Backgrounds render through var(--token).
export const swatches = [
  { token: "background", light: "#FAF8F5", dark: "#121110" },
  { token: "card", light: "#FFFFFF", dark: "#1C1B19" },
  { token: "muted", light: "#F2EFEA", dark: "#0E0D0C" },
  { token: "border", light: "#E4DFD7", dark: "#2B2926" },
  { token: "input", light: "#8F887D", dark: "#6B665F" },
  { token: "foreground", light: "#1C1A17", dark: "#F2EFEA" },
  { token: "muted-foreground", light: "#5F5A52", dark: "#A8A29A" },
  { token: "subtle-foreground", light: "#736D64", dark: "#8C867D" },
  { token: "primary", light: "#1F6F5C", dark: "#6CC3A8" },
  { token: "primary-hover", light: "#185A4A", dark: "#86D2BA" },
  { token: "accent", light: "#E3EFEA", dark: "#183129" },
  { token: "accent-foreground", light: "#185A4A", dark: "#A9E0CF" },
  { token: "destructive", light: "#B42318", dark: "#F2877E" },
  { token: "warning", light: "#8A5A00", dark: "#E0B04F" },
  { token: "ring", light: "#1F6F5C", dark: "#6CC3A8" },
] as const;

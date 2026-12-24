import { Separator } from "@/components/ui/separator";
import { GOOGLE_AUTH_ENABLED } from "@/lib/env";

/** Only separates the form from the Google button, so it is hidden with it. */
export function OrDivider() {
  if (!GOOGLE_AUTH_ENABLED) return null;
  return (
    <div className="flex items-center gap-3 text-small text-muted-foreground">
      <Separator className="flex-1" />
      <span>or</span>
      <Separator className="flex-1" />
    </div>
  );
}

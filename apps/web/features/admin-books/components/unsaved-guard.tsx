"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useReturnFocus } from "@/lib/use-return-focus";

/** Where a click would take this tab inside the app, or null when it leaves the page alone. */
function destination(event: MouseEvent): string | null {
  if (event.defaultPrevented || event.button !== 0) return null;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
  if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return null;
  const url = new URL(link.href);
  // Another site unloads the page, which `beforeunload` covers.
  if (url.origin !== window.location.origin) return null;
  if (url.pathname === window.location.pathname && url.search === window.location.search) return null;
  return url.pathname + url.search + url.hash;
}

/** A link to follow, or the history entry that Back or Forward was going to. */
type Target = { href: string } | { entry: string };

/** Set while a Back the user confirmed is on its way, so no guard stops it again. */
let leaving = false;

function goToEntry(key: string) {
  leaving = true;
  const done = () => {
    leaving = false;
  };
  const { committed, finished } = window.navigation.traverseTo(key);
  committed?.catch(() => undefined);
  if (finished) finished.then(done, done);
  else done();
}

/**
 * While `when` is true, closing or reloading the tab asks first, and so does following a link in the app, or going
 * Back or Forward to another page. Several can be mounted: only one of them asks. A navigation in code
 * (`router.push`) is not stopped. Back needs the Navigation API: a browser without it goes back without asking.
 */
export function UnsavedGuard({ when, subject = "this book" }: { when: boolean; subject?: string }) {
  const router = useRouter();
  const [target, setTarget] = useState<Target | null>(null);
  const returnFocus = useReturnFocus(target !== null);

  useEffect(() => {
    if (!when) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    // On window and in the capture phase, so it runs before React's handlers and next/link never sees the click.
    const onClick = (event: MouseEvent) => {
      const to = destination(event);
      if (to === null) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setTarget({ href: to });
    };
    const navigation = "navigation" in window ? window.navigation : null;
    const onNavigate = (event: NavigateEvent) => {
      // Not cancelable: another site or a full load (`beforeunload` asks), or a second Back in a row.
      if (event.navigationType !== "traverse" || !event.cancelable || leaving) return;
      if (new URL(event.destination.url).pathname === window.location.pathname) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setTarget({ entry: event.destination.key });
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    navigation?.addEventListener("navigate", onNavigate);
    window.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      navigation?.removeEventListener("navigate", onNavigate);
      window.removeEventListener("click", onClick, true);
    };
  }, [when]);

  return (
    <Dialog open={target !== null} onOpenChange={(open) => (open ? undefined : setTarget(null))}>
      <DialogContent showCloseButton={false} onCloseAutoFocus={returnFocus}>
        <DialogHeader>
          <DialogTitle>Leave without saving?</DialogTitle>
          <DialogDescription>Your changes to {subject} will be lost.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="secondary" onClick={() => setTarget(null)}>
            Stay
          </Button>
          <Button
            onClick={() => {
              if (target && "href" in target) router.push(target.href);
              else if (target) goToEntry(target.entry);
              setTarget(null);
            }}
          >
            Leave
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

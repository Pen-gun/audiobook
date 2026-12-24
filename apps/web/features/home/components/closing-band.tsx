import Link from "next/link";
import { Container } from "@/components/container";
import { Button } from "@/components/ui/button";
import { SIGN_UP_HREF } from "./landing-hero";

export function ClosingBand() {
  return (
    <section aria-labelledby="closing-band" className="bg-muted py-12 lg:py-16">
      <Container>
        <h2 id="closing-band" className="text-h2">
          Ready when you are.
        </h2>
        <p className="text-body mt-3 max-w-prose text-muted-foreground">
          Create a free account to start listening and keep your place in every book.
        </p>
        <Button asChild size="lg" className="mt-6 w-full sm:w-auto">
          <Link href={SIGN_UP_HREF}>Create free account</Link>
        </Button>
      </Container>
    </section>
  );
}

import { Container } from "@/components/container";
import { firstName } from "../greeting";

export function HomeGreeting({ name }: { name: string }) {
  const first = firstName(name);
  return (
    <Container className="pt-12">
      <h1 className="text-h1">{first ? `Welcome back, ${first}` : "Welcome back"}</h1>
    </Container>
  );
}

import { Body, Button, Container, Head, Heading, Html, Img, Link, Preview, Section, Text, render } from "react-email";
import type { ReactNode } from "react";

// The web app's light theme (apps/web/app/globals.css). Email clients need literal values in inline styles.
const color = {
  background: "#faf8f5",
  card: "#ffffff",
  foreground: "#1c1a17",
  muted: "#5f5a52",
  primary: "#1f6f5c",
  onPrimary: "#ffffff",
  wave: "#8fd8c0",
  border: "#e4dfd7",
};
const sans = "-apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const serif = "Georgia, 'Times New Roman', serif";

const WAVE = [10, 18, 30, 22, 40, 28, 14, 24, 36, 20, 12, 26, 16, 8];

/** A sound wave made of table cells: many clients block images and none of them needs one for this. */
function Wave() {
  return (
    <table role="presentation" aria-hidden="true" cellPadding={0} cellSpacing={0} border={0}>
      <tbody>
        <tr>
          {WAVE.map((height, i) => (
            <td key={i} style={{ height: 40, verticalAlign: "bottom", paddingRight: 5 }}>
              <div
                style={{
                  width: 5,
                  height,
                  lineHeight: `${height}px`,
                  fontSize: 0,
                  borderRadius: 3,
                  backgroundColor: color.wave,
                }}
              />
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}

type AuthEmail = {
  webUrl: string;
  /** The line an inbox shows after the subject. */
  preview: string;
  heading: string;
  body: ReactNode;
  cta: string;
  link: string;
  /** For someone who did not expect this email. */
  notYou: string;
};

function AuthEmailLayout({ webUrl, preview, heading, body, cta, link, notYou }: AuthEmail) {
  const small = { margin: 0, fontFamily: sans, fontSize: 13, lineHeight: "20px", color: color.muted };
  return (
    <Html lang="en">
      <Head>
        <meta name="color-scheme" content="light" />
        <meta name="supported-color-schemes" content="light" />
      </Head>
      <Preview>{preview}</Preview>
      <Body style={{ margin: 0, backgroundColor: color.background }}>
        <Container style={{ maxWidth: 520, margin: "0 auto", padding: "32px 16px" }}>
          <Section style={{ paddingBottom: 20 }}>
            <Link href={webUrl} style={{ color: color.foreground, textDecoration: "none" }}>
              <Img
                src={`${webUrl}/apple-icon.png`}
                width="32"
                height="32"
                alt=""
                style={{ display: "inline-block", verticalAlign: "middle", borderRadius: 6, marginRight: 10 }}
              />
              <span style={{ fontFamily: serif, fontSize: 22, verticalAlign: "middle" }}>Eartone</span>
            </Link>
          </Section>

          <Section style={{ backgroundColor: color.primary, borderRadius: "14px 14px 0 0", padding: "32px 32px 28px" }}>
            <Wave />
            <Heading
              as="h1"
              style={{
                margin: "24px 0 0",
                fontFamily: serif,
                fontSize: 32,
                fontWeight: 500,
                lineHeight: "38px",
                letterSpacing: "-0.01em",
                color: color.onPrimary,
              }}
            >
              {heading}
            </Heading>
          </Section>

          <Section
            style={{
              backgroundColor: color.card,
              border: `1px solid ${color.border}`,
              borderTop: "none",
              borderRadius: "0 0 14px 14px",
              padding: "28px 32px 32px",
            }}
          >
            <Text style={{ margin: "0 0 24px", fontFamily: sans, fontSize: 16, lineHeight: "26px", color: color.foreground }}>
              {body}
            </Text>
            <Button
              href={link}
              style={{
                backgroundColor: color.primary,
                borderRadius: 10,
                color: color.onPrimary,
                fontFamily: sans,
                fontSize: 16,
                fontWeight: 600,
                padding: "14px 28px",
                textDecoration: "none",
              }}
            >
              {cta}
            </Button>
            <Text style={{ ...small, marginTop: 28 }}>Button not working? Paste this link into your browser:</Text>
            <Link href={link} style={{ ...small, color: color.primary, textDecoration: "underline", wordBreak: "break-all" }}>
              {link}
            </Link>
          </Section>

          <Text style={{ ...small, padding: "20px 4px 0" }}>{notYou}</Text>
        </Container>
      </Body>
    </Html>
  );
}

async function build(subject: string, email: AuthEmail) {
  const layout = <AuthEmailLayout {...email} />;
  return { subject, html: await render(layout), text: await render(layout, { plainText: true }) };
}

// "one hour" below is Better Auth's default life for both kinds of link.

export const verifyEmail = (webUrl: string, link: string) =>
  build("Verify your email address", {
    webUrl,
    link,
    preview: "Confirm your email to start listening on Eartone.",
    heading: "Your next listen is waiting",
    body: "Confirm your email to start listening on Eartone. The link works for one hour.",
    cta: "Verify email",
    notYou: "Didn't sign up for Eartone? You can ignore this email.",
  });

export const resetPasswordEmail = (webUrl: string, link: string) =>
  build("Reset your password", {
    webUrl,
    link,
    preview: "Choose a new password for your Eartone account.",
    heading: "Let's get you back in",
    body: "Choose a new password for your Eartone account. The link works once, for one hour. After you change it, you'll be signed out on all your devices.",
    cta: "Reset password",
    notYou: "Didn't ask for this? Ignore this email and your password stays the same.",
  });

export const existingAccountEmail = (webUrl: string) =>
  build("Someone tried to sign up with your email", {
    webUrl,
    link: `${webUrl}/sign-in`,
    preview: "You already have an Eartone account.",
    heading: "You already have an account",
    body: (
      <>
        {"Someone just tried to sign up for Eartone with this email. If it was you, sign in instead. Forgotten your password? "}
        <Link href={`${webUrl}/forgot-password`} style={{ color: color.primary, textDecoration: "underline" }}>
          Reset it here
        </Link>
        .
      </>
    ),
    cta: "Sign in",
    notYou: "Wasn't you? You don't need to do anything. No new account was made, and yours hasn't changed.",
  });

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GENDERS = new Set(["", "vrouw", "man", "zeg ik liever niet"]);
const ORIGIN_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "fbclid",
  "gclid",
] as const;

const SEND_ERROR =
  "Het versturen lukte niet. Probeer het opnieuw, of stuur een WhatsApp-bericht.";
const INVALID_ERROR = "Controleer je naam, e-mailadres en akkoord.";

export type AanmeldingMail = {
  from: string;
  to: string;
  replyTo: string;
  subject: string;
  text: string;
};

export type AanmeldingMailer = {
  from: string;
  to: string;
  send: (mail: AanmeldingMail) => Promise<void>;
};

export type SubmitResult = {
  status: number;
  body: { ok: true } | { error: string };
  reason: "sent" | "honeypot" | "invalid" | "missing_config" | "resend_rejected";
};

export type AanmeldingConfig = {
  apiKey: string;
  from: string;
  to: string;
};

function clean(value: string | undefined, maxLength: number): string {
  return (value ?? "").replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, maxLength);
}

export function aanmeldingConfig(
  env: Record<string, string | undefined>,
): AanmeldingConfig | null {
  const apiKey = env.RESEND_API_KEY?.trim() ?? "";
  const from = env.AANMELD_FROM?.trim() ?? "";
  const to = env.AANMELD_TO?.trim() || "hrm@nesammim.com";

  if (!apiKey || !from || !to) return null;
  return { apiKey, from, to };
}

export function assertResendAccepted(response: { error: { name: string } | null }): void {
  if (response.error) {
    throw new Error(`Resend-weigeringscode: ${response.error.name}`);
  }
}

export async function submitAanmelding(
  fields: Record<string, string | undefined>,
  deps: { mailer: AanmeldingMailer | null },
): Promise<SubmitResult> {
  if (clean(fields.website, 500)) {
    return { status: 200, body: { ok: true }, reason: "honeypot" };
  }

  const naam = clean(fields.naam, 200);
  const email = clean(fields.email, 320).toLowerCase();
  const geslacht = clean(fields.geslacht, 40);
  const akkoord = clean(fields.akkoord, 10);
  const bron = clean(fields.bron, 80);

  if (!naam || !EMAIL_PATTERN.test(email) || akkoord !== "ja" || !GENDERS.has(geslacht)) {
    return { status: 422, body: { error: INVALID_ERROR }, reason: "invalid" };
  }

  if (!deps.mailer) {
    return { status: 503, body: { error: SEND_ERROR }, reason: "missing_config" };
  }

  const herkomst = ORIGIN_KEYS.map((key) => {
    const value = clean(fields[key], 200);
    return `${key}: ${value || "niet meegegeven"}`;
  }).join("\n");

  const mail: AanmeldingMail = {
    from: deps.mailer.from,
    to: deps.mailer.to,
    replyTo: email,
    subject: `Nieuwe vrijwilligersaanmelding: ${naam}`,
    text: [
      "Nieuwe aanmelding als vrijwilliger bij Nes Ammim",
      "",
      `Naam: ${naam}`,
      `E-mail: ${email}`,
      `Geslacht: ${geslacht || "niet ingevuld"}`,
      "Akkoord privacyverklaring: ja",
      `Bron: ${bron || "niet meegegeven"}`,
      "",
      "Herkomst:",
      herkomst,
      "",
      `Bestemd voor ${deps.mailer.to}. Er is niets opgeslagen.`,
    ].join("\n"),
  };

  try {
    await deps.mailer.send(mail);
  } catch {
    return { status: 502, body: { error: SEND_ERROR }, reason: "resend_rejected" };
  }

  return { status: 200, body: { ok: true }, reason: "sent" };
}

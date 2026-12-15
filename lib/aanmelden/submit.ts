const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GENDERS = new Set(["vrouw", "man", "zeg ik liever niet"]);

const STORE_ERROR =
  "Het opslaan lukte niet. Probeer het opnieuw, of stuur een WhatsApp-bericht.";
const INVALID_ERROR = "Controleer je naam, e-mailadres en akkoord.";

export type AanmeldingRow = {
  naam: string;
  email: string;
  geslacht: string | null;
  akkoord: "ja";
  bron: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  utm_term: string | null;
  fbclid: string | null;
  gclid: string | null;
};

export type AanmeldingStore = {
  insert: (row: AanmeldingRow) => Promise<{ id: string }>;
};

export type SubmitResult = {
  status: number;
  body: { ok: true } | { error: string };
  reason: "stored" | "honeypot" | "invalid" | "store_failed";
};

function clean(value: string | undefined, maxLength: number): string {
  return (value ?? "").replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, maxLength);
}

function optional(value: string | undefined, maxLength: number): string | null {
  const cleaned = clean(value, maxLength);
  return cleaned || null;
}

export async function submitAanmelding(
  fields: Record<string, string | undefined>,
  deps: { store: AanmeldingStore },
): Promise<SubmitResult> {
  if (clean(fields.website, 500)) {
    return { status: 200, body: { ok: true }, reason: "honeypot" };
  }

  const naam = clean(fields.naam, 200);
  const email = clean(fields.email, 320).toLowerCase();
  const geslacht = optional(fields.geslacht, 40);
  const akkoord = clean(fields.akkoord, 10);
  const bron = optional(fields.bron, 80);

  if (!naam || !EMAIL_PATTERN.test(email) || akkoord !== "ja" || (geslacht !== null && !GENDERS.has(geslacht))) {
    return { status: 422, body: { error: INVALID_ERROR }, reason: "invalid" };
  }

  const row: AanmeldingRow = {
    naam,
    email,
    geslacht,
    akkoord: "ja",
    bron,
    utm_source: optional(fields.utm_source, 200),
    utm_medium: optional(fields.utm_medium, 200),
    utm_campaign: optional(fields.utm_campaign, 200),
    utm_content: optional(fields.utm_content, 200),
    utm_term: optional(fields.utm_term, 200),
    fbclid: optional(fields.fbclid, 200),
    gclid: optional(fields.gclid, 200),
  };

  try {
    await deps.store.insert(row);
  } catch {
    return { status: 503, body: { error: STORE_ERROR }, reason: "store_failed" };
  }

  return { status: 200, body: { ok: true }, reason: "stored" };
}

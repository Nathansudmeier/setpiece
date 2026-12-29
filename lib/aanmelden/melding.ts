export type OpenAanmelding = {
  id: string;
  created_at: string;
  naam: string;
  email: string;
  geslacht: string | null;
  utm_source: string | null;
  utm_campaign: string | null;
};

export type MeldingDeps = {
  listOpen: () => Promise<OpenAanmelding[]>;
  send: (aanmelding: OpenAanmelding) => Promise<void>;
  markReported: (id: string) => Promise<void>;
};

export type MeldingResult = { sent: number; failed: { id: string; reason: string }[] };

export function createMeldingText(aanmelding: OpenAanmelding): string {
  const datum = new Intl.DateTimeFormat("nl-NL", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Europe/Amsterdam",
  }).format(new Date(aanmelding.created_at));
  const herkomst = [aanmelding.utm_source, aanmelding.utm_campaign].filter(Boolean).join(" / ");

  return [
    "Nieuwe aanmelding als vrijwilliger via kom.nesammim.nl",
    "",
    `Naam: ${aanmelding.naam}`,
    `E-mail: ${aanmelding.email}`,
    `Geslacht: ${aanmelding.geslacht ?? "Niet ingevuld"}`,
    `Aangemeld op: ${datum}`,
    `Via: ${herkomst || "Onbekend"}`,
    "",
    "Op de pagina staat dat HR binnen een dag een bevestiging stuurt, met het",
    "volledige aanmeldformulier. Dat gebeurt niet automatisch.",
    "Als je deze mail beantwoordt, gaat je antwoord naar de aanmelder.",
  ].join("\n");
}

// Meldt alle aanmeldingen die nog openstaan, dus ook eerdere waarvan de mail
// mislukte. Een rij krijgt pas reported_at nadat de mail is geaccepteerd.
export async function meldOpenAanmeldingen(deps: MeldingDeps): Promise<MeldingResult> {
  const result: MeldingResult = { sent: 0, failed: [] };

  for (const aanmelding of await deps.listOpen()) {
    try {
      await deps.send(aanmelding);
      await deps.markReported(aanmelding.id);
      result.sent += 1;
    } catch (error) {
      result.failed.push({
        id: aanmelding.id,
        reason: error instanceof Error ? error.message : "unknown_error",
      });
    }
  }

  return result;
}

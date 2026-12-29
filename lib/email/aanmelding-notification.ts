import "server-only";

import { Resend } from "resend";

import { createMeldingText, type OpenAanmelding } from "@/lib/aanmelden/melding";

export async function sendAanmeldingNotification(aanmelding: OpenAanmelding): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.NESAMMIM_NOTIFICATION_FROM;
  const to = process.env.NESAMMIM_NOTIFICATION_TO;

  if (!apiKey || !from || !to) throw new Error("notification_config_missing");

  const { error } = await new Resend(apiKey).emails.send(
    {
      from,
      to,
      replyTo: aanmelding.email,
      subject: "Nieuwe aanmelding als vrijwilliger",
      text: createMeldingText(aanmelding),
    },
    // Voorkomt een dubbele mail als twee verzoeken dezelfde open rij oppakken.
    { idempotencyKey: `nesammim-aanmelding/${aanmelding.id}` },
  );

  if (error) throw new Error(`resend_${error.name}`);
}

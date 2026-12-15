import "server-only";

import { Resend } from "resend";

import {
  aanmeldingConfig,
  assertResendAccepted,
  type AanmeldingMailer,
} from "@/lib/aanmelden/submit";

let resendClient: Resend | null = null;

export function createAanmeldingMailer(): AanmeldingMailer | null {
  const config = aanmeldingConfig(process.env);
  if (!config) return null;

  return {
    from: config.from,
    to: config.to,
    async send(mail) {
      if (!resendClient) resendClient = new Resend(config.apiKey);

      const response = await resendClient.emails.send({
        from: mail.from,
        to: mail.to,
        replyTo: mail.replyTo,
        subject: mail.subject,
        text: mail.text,
      });

      assertResendAccepted(response);
    },
  };
}

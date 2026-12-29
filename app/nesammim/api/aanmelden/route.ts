import { after, NextResponse, type NextRequest } from "next/server";

import { meldOpenAanmeldingen } from "@/lib/aanmelden/melding";
import {
  insertNesammimAanmelding,
  listOpenAanmeldingen,
  markAanmeldingReported,
} from "@/lib/aanmelden/store";
import { submitAanmelding } from "@/lib/aanmelden/submit";
import { sendAanmeldingNotification } from "@/lib/email/aanmelding-notification";
import { consumeRateLimit } from "@/lib/security/rate-limit";
import { getClientIp, hasValidOrigin, requestIsTooLarge } from "@/lib/security/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fieldsFromFormData(form: FormData): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const [key, value] of form.entries()) {
    if (typeof value === "string" && !(key in fields)) fields[key] = value;
  }
  return fields;
}

function logAanmelding(
  status: "accepted" | "rejected" | "failed",
  startedAt: number,
  reason: string,
) {
  console.info(
    JSON.stringify({
      event: "aanmelding",
      status,
      reason,
      durationMs: Date.now() - startedAt,
    }),
  );
}

async function meldAanHr() {
  try {
    const { sent, failed } = await meldOpenAanmeldingen({
      listOpen: listOpenAanmeldingen,
      send: sendAanmeldingNotification,
      markReported: markAanmeldingReported,
    });
    console.info(JSON.stringify({ event: "aanmelding_melding", status: "done", sent }));
    for (const { id, reason } of failed) {
      console.error(JSON.stringify({ event: "aanmelding_melding", status: "failed", id, reason }));
    }
  } catch (error) {
    const reason = error instanceof Error ? error.message : "unknown_error";
    console.error(JSON.stringify({ event: "aanmelding_melding", status: "failed", reason }));
  }
}

export async function POST(request: NextRequest) {
  const startedAt = Date.now();

  if (!hasValidOrigin(request) || requestIsTooLarge(request)) {
    logAanmelding("rejected", startedAt, "invalid_request");
    return NextResponse.json({ error: "Ongeldige aanvraag." }, { status: 400 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    logAanmelding("rejected", startedAt, "invalid_body");
    return NextResponse.json({ error: "Ongeldige aanvraag." }, { status: 400 });
  }

  try {
    const allowed = await consumeRateLimit({
      identifier: `nesammim-aanmelden:${getClientIp(request)}`,
      action: "nesammim_aanmelden",
      limit: 10,
      windowSeconds: 30 * 60,
    });
    if (!allowed) {
      logAanmelding("rejected", startedAt, "rate_limited");
      return NextResponse.json(
        { error: "Er zijn net veel aanmeldingen verstuurd. Probeer het later opnieuw." },
        { status: 429 },
      );
    }
  } catch {
    logAanmelding("failed", startedAt, "rate_limit_unavailable");
    return NextResponse.json(
      { error: "Het versturen lukte niet. Probeer het opnieuw, of stuur een WhatsApp-bericht." },
      { status: 503 },
    );
  }

  const result = await submitAanmelding(fieldsFromFormData(form), {
    store: { insert: insertNesammimAanmelding },
  });

  const loggedStatus =
    result.reason === "stored" ? "accepted" : result.status >= 500 ? "failed" : "rejected";
  logAanmelding(loggedStatus, startedAt, result.reason);

  if (result.reason === "stored") after(meldAanHr);

  return NextResponse.json(result.body, { status: result.status });
}

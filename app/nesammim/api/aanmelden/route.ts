import { NextResponse, type NextRequest } from "next/server";

import { insertNesammimAanmelding } from "@/lib/aanmelden/store";
import { submitAanmelding } from "@/lib/aanmelden/submit";
import { hasValidOrigin, requestIsTooLarge } from "@/lib/security/request";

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

  const result = await submitAanmelding(fieldsFromFormData(form), {
    store: { insert: insertNesammimAanmelding },
  });

  const loggedStatus =
    result.reason === "stored" ? "accepted" : result.status >= 500 ? "failed" : "rejected";
  logAanmelding(loggedStatus, startedAt, result.reason);

  return NextResponse.json(result.body, { status: result.status });
}

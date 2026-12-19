import { NextResponse } from "next/server";

import { readNesammimTrackingIds } from "@/lib/nesammim/tracking";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(readNesammimTrackingIds(), {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

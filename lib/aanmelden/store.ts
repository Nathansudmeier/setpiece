import "server-only";

import type { AanmeldingRow } from "@/lib/aanmelden/submit";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export async function insertNesammimAanmelding(row: AanmeldingRow): Promise<{ id: string }> {
  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from("nesammim_aanmeldingen")
    .insert(row)
    .select("id")
    .single();

  if (error || !data?.id) {
    throw new Error("aanmelding_insert_failed");
  }

  return { id: data.id };
}

import "server-only";

import type { OpenAanmelding } from "@/lib/aanmelden/melding";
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

export async function listOpenAanmeldingen(): Promise<OpenAanmelding[]> {
  const { data, error } = await getSupabaseAdminClient()
    .from("nesammim_aanmeldingen")
    .select("id, created_at, naam, email, geslacht, utm_source, utm_campaign")
    .is("reported_at", null)
    .order("created_at")
    .limit(20);

  if (error) throw new Error("aanmelding_list_failed");
  return data;
}

export async function markAanmeldingReported(id: string): Promise<void> {
  const { error } = await getSupabaseAdminClient()
    .from("nesammim_aanmeldingen")
    .update({ reported_at: new Date().toISOString() })
    .eq("id", id);

  if (error) throw new Error("aanmelding_mark_failed");
}

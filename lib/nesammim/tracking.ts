const PLACEHOLDERS = new Set(["GA4_ID", "META_PIXEL_ID", "YOUR_GA4_ID", "YOUR_META_PIXEL_ID"]);

function envValue(...names: string[]): string {
  for (const name of names) {
    const value = process.env[name];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

export function isGa4MeasurementId(value: string | null | undefined): value is string {
  if (!value) return false;
  const id = value.trim();
  if (!id || PLACEHOLDERS.has(id.toUpperCase())) return false;
  return /^G-[A-Z0-9]+$/i.test(id);
}

export function isMetaPixelId(value: string | null | undefined): value is string {
  if (!value) return false;
  const id = value.trim();
  if (!id || PLACEHOLDERS.has(id.toUpperCase())) return false;
  return /^\d{5,20}$/.test(id);
}

export function readNesammimTrackingIds(): { ga4Id: string | null; metaPixelId: string | null } {
  const ga4Id = envValue("NEXT_PUBLIC_GA4_ID", "GA4_ID");
  const metaPixelId = envValue("NEXT_PUBLIC_META_PIXEL_ID", "META_PIXEL_ID");

  return {
    ga4Id: isGa4MeasurementId(ga4Id) ? ga4Id : null,
    metaPixelId: isMetaPixelId(metaPixelId) ? metaPixelId : null,
  };
}

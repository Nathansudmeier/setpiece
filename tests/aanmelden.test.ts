import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

import {
  createMeldingText,
  meldOpenAanmeldingen,
  type OpenAanmelding,
} from "../lib/aanmelden/melding";
import { submitAanmelding, type AanmeldingRow } from "../lib/aanmelden/submit";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const validFields = {
  naam: "  Ada Lovelace ",
  email: "Ada@Example.com",
  geslacht: "vrouw",
  akkoord: "ja",
  bron: "kom.nesammim.nl",
  utm_source: "meta",
  utm_medium: "cpc",
  utm_campaign: "tussenjaar",
  utm_content: "video-1",
  utm_term: "",
  fbclid: "",
  gclid: "klik-123",
  website: "",
};

function store(insert: (row: AanmeldingRow) => Promise<{ id: string }>) {
  return { insert };
}

test("een geldige aanmelding wordt opgeslagen en zegt pas daarna dat het gelukt is", async () => {
  let resolveInsert: ((value: { id: string }) => void) | undefined;
  const rows: AanmeldingRow[] = [];
  const pending = submitAanmelding(validFields, {
    store: store(
      (row) =>
        new Promise((resolve) => {
          rows.push(row);
          resolveInsert = resolve;
        }),
    ),
  });

  await new Promise((resolve) => setTimeout(resolve, 30));
  let settled = false;
  pending.then(() => {
    settled = true;
  });
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(settled, false, "succes mag niet terugkomen voordat de rij is opgeslagen");

  assert.equal(rows.length, 1);
  resolveInsert?.({ id: "rij-1" });
  const result = await pending;

  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { ok: true });
  assert.equal(result.reason, "stored");
  assert.deepEqual(rows[0], {
    naam: "Ada Lovelace",
    email: "ada@example.com",
    geslacht: "vrouw",
    akkoord: "ja",
    bron: "kom.nesammim.nl",
    utm_source: "meta",
    utm_medium: "cpc",
    utm_campaign: "tussenjaar",
    utm_content: "video-1",
    utm_term: null,
    fbclid: null,
    gclid: "klik-123",
  });
  assert.equal("website" in (rows[0] ?? {}), false);
});

test("een mislukte opslag krijgt geen bedankje", async () => {
  const result = await submitAanmelding(validFields, {
    store: store(async () => {
      throw new Error("insert failed");
    }),
  });

  assert.equal(result.status, 503);
  assert.equal("ok" in result.body, false);
  assert.match("error" in result.body ? result.body.error : "", /opslaan/);
  assert.equal(result.reason, "store_failed");
});

test("een ingevulde honeypot slaat niets op en laat de bot denken dat het lukte", async () => {
  let calls = 0;
  const result = await submitAanmelding(
    { ...validFields, website: "https://spam.example" },
    {
      store: store(async () => {
        calls += 1;
        return { id: "nooit" };
      }),
    },
  );

  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { ok: true });
  assert.equal(result.reason, "honeypot");
  assert.equal(calls, 0);
});

test("ongeldige aanmeldingen worden geweigerd en niet opgeslagen", async () => {
  const cases = [
    { ...validFields, naam: "   " },
    { ...validFields, email: "geen-adres" },
    { ...validFields, akkoord: "" },
    { ...validFields, geslacht: "anders" },
  ];

  for (const fields of cases) {
    let calls = 0;
    const result = await submitAanmelding(fields, {
      store: store(async () => {
        calls += 1;
        return { id: "nooit" };
      }),
    });
    assert.equal(result.status, 422, JSON.stringify(fields));
    assert.equal("ok" in result.body, false);
    assert.equal(calls, 0);
    assert.equal(result.reason, "invalid");
  }
});

test("de vaste geslachtskeuze met spaties is geldig", async () => {
  const rows: AanmeldingRow[] = [];
  const result = await submitAanmelding(
    { ...validFields, geslacht: "zeg ik liever niet" },
    {
      store: store(async (row) => {
        rows.push(row);
        return { id: "rij-2" };
      }),
    },
  );
  assert.equal(result.status, 200);
  assert.equal(rows[0]?.geslacht, "zeg ik liever niet");
});

test("leeg geslacht en stuurtekens komen schoon in de rij", async () => {
  const rows: AanmeldingRow[] = [];
  const result = await submitAanmelding(
    {
      ...validFields,
      naam: "Ada\u0000 Love\nlace",
      geslacht: "",
      email: "ada@example.com",
    },
    {
      store: store(async (row) => {
        rows.push(row);
        return { id: "rij-3" };
      }),
    },
  );

  assert.equal(result.status, 200);
  assert.equal(rows[0]?.naam, "Ada Lovelace");
  assert.equal(rows[0]?.geslacht, null);
  assert.doesNotMatch(rows[0]?.naam ?? "", /\u0000/);
});

test("te lange velden worden afgekapt", async () => {
  const rows: AanmeldingRow[] = [];
  await submitAanmelding(
    { ...validFields, naam: "A".repeat(500), utm_source: "u".repeat(500) },
    {
      store: store(async (row) => {
        rows.push(row);
        return { id: "rij-4" };
      }),
    },
  );

  assert.equal(rows[0]?.naam, "A".repeat(200));
  assert.equal(rows[0]?.utm_source, "u".repeat(200));
});

test("het formulier post nog en de demomodus blijft uit", () => {
  const js = read("public/nesammim/_next/static/chunks/0qj3t_q4ypgpk.js");
  const html = read("public/nesammim/index.html");

  assert.match(js, /demo:!1/);
  assert.doesNotMatch(js, /demo:!0/);
  assert.match(js, /formEndpoint:.{0,80}\/nesammim\/api\/aanmelden/);
  assert.match(js, /Er ging iets mis bij het versturen/);
  assert.match(html, /0qj3t_q4ypgpk\.js\?v=20261219/);
  assert.doesNotMatch(html, /noindex, nofollow/);
  assert.match(js, /\/nesammim\/api\/tracking/);
  assert.match(js, /geldigGa4/);
  assert.match(js, /geldigPixel/);
  assert.doesNotMatch(js, /\|\|"GA4_ID"/);
  assert.doesNotMatch(js, /\|\|"META_PIXEL_ID"/);
});

test("de route slaat op in de eigen tabel en meldt daarna aan HR", () => {
  const route = read("app/nesammim/api/aanmelden/route.ts");
  const submitSource = read("lib/aanmelden/submit.ts");
  const storeSource = read("lib/aanmelden/store.ts");
  const example = read(".env.example");
  const readme = read("README.md");
  const signupSources = route + submitSource + storeSource;

  assert.match(route, /submitAanmelding/);
  assert.match(route, /formData/);
  assert.match(storeSource, /nesammim_aanmeldingen/);
  assert.match(storeSource, /\.insert\(/);
  assert.match(storeSource, /getSupabaseAdminClient/);
  assert.match(readme, /nesammim_aanmeldingen/);
  assert.match(route, /result\.reason === "stored"\) after\(meldAanHr\)/);
  assert.match(route, /consumeRateLimit/);
  assert.match(example, /^NESAMMIM_NOTIFICATION_FROM=$/m);
  assert.match(example, /^NESAMMIM_NOTIFICATION_TO=$/m);
  assert.match(readme, /NESAMMIM_NOTIFICATION_TO/);
  assert.doesNotMatch(signupSources, /contact_submissions/);
});

test("de migratie maakt een afgeschermde tabel met een markering voor de dagelijkse verzameling", () => {
  const name = readdirSync(new URL("../supabase/migrations", import.meta.url)).find((file) =>
    file.endsWith("_nesammim_aanmeldingen.sql"),
  );
  assert.ok(name, "migratiebestand ontbreekt");
  const migration = read(`supabase/migrations/${name}`);

  assert.match(migration, /create table public\.nesammim_aanmeldingen/);
  assert.match(migration, /created_at timestamptz not null default now\(\)/);
  assert.match(migration, /reported_at timestamptz/);
  assert.match(migration, /naam text not null/);
  assert.match(migration, /email text not null/);
  assert.match(migration, /geslacht text/);
  assert.match(migration, /akkoord text not null/);
  assert.match(migration, /enable row level security/);
  assert.match(migration, /revoke all on table public\.nesammim_aanmeldingen from public, anon, authenticated/);
  assert.match(migration, /grant select, insert, update on table public\.nesammim_aanmeldingen to service_role/);
  assert.match(migration, /where reported_at is null/);
  assert.doesNotMatch(migration, /create policy/i);
  assert.doesNotMatch(migration, /to anon|to authenticated/);
});

test("de privacytekst zegt dat de aanmelding wordt opgeslagen en dat HR ze ontvangt", () => {
  const page = [
    read("public/nesammim/privacy/index.html"),
    read("public/nesammim/privacy/index.txt"),
    read("public/nesammim/privacy/__next._full.txt"),
    read("public/nesammim/privacy/__next.privacy.__PAGE__.txt"),
  ].join("\n");

  assert.match(page, /Je aanmelding wordt opgeslagen/);
  assert.match(page, /HR van Nes Ammim ontvangt de aanmeldingen/);
  assert.equal(page.match(/Resend verstuurt je aanmelding als e-mail naar HR/g)?.length, 5);
  assert.doesNotMatch(page, /komt binnen bij/);
  assert.match(page, /mailto:hrm@nesammim\.com/);
  assert.match(page, /Autoriteit Persoonsgegevens/);
});

const openAanmelding = (id: string): OpenAanmelding => ({
  id,
  created_at: "2026-12-29T11:30:00Z",
  naam: "Ada Lovelace",
  email: "ada@example.com",
  geslacht: null,
  utm_source: "meta",
  utm_campaign: "tussenjaar",
});

test("een aanmelding wordt pas als gemeld gemarkeerd nadat de mail is geaccepteerd", async () => {
  const steps: string[] = [];
  const result = await meldOpenAanmeldingen({
    listOpen: async () => [openAanmelding("a")],
    send: async ({ id }) => void steps.push(`mail ${id}`),
    markReported: async (id) => void steps.push(`gemeld ${id}`),
  });

  assert.deepEqual(steps, ["mail a", "gemeld a"]);
  assert.deepEqual(result, { sent: 1, failed: [] });
});

test("een mislukte mail blijft open en houdt de volgende niet tegen", async () => {
  const reported: string[] = [];
  const result = await meldOpenAanmeldingen({
    listOpen: async () => [openAanmelding("a"), openAanmelding("b")],
    send: async ({ id }) => {
      if (id === "a") throw new Error("resend_down");
    },
    markReported: async (id) => void reported.push(id),
  });

  assert.deepEqual(reported, ["b"]);
  assert.deepEqual(result, { sent: 1, failed: [{ id: "a", reason: "resend_down" }] });
});

test("de mail bevat wat HR nodig heeft, in Nederlandse tijd", () => {
  const text = createMeldingText(openAanmelding("a"));

  assert.match(text, /Naam: Ada Lovelace/);
  assert.match(text, /E-mail: ada@example\.com/);
  assert.match(text, /Geslacht: Niet ingevuld/);
  assert.match(text, /29 december 2026.*12:30/);
  assert.match(text, /Via: meta \/ tussenjaar/);
});

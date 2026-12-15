import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import {
  aanmeldingConfig,
  assertResendAccepted,
  submitAanmelding,
  type AanmeldingMail,
} from "../lib/aanmelden/submit";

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

function mailer(send: (mail: AanmeldingMail) => Promise<void>) {
  return {
    from: "Nes Ammim <aanmelden@example.com>",
    to: "hrm@nesammim.com",
    send,
  };
}

test("een geldige aanmelding mailt naar HR en zegt pas daarna dat het gelukt is", async () => {
  let resolveSend: (() => void) | undefined;
  const sent: AanmeldingMail[] = [];
  const pending = submitAanmelding(validFields, {
    mailer: mailer(
      (mail) =>
        new Promise((resolve) => {
          sent.push(mail);
          resolveSend = () => resolve();
        }),
    ),
  });

  await new Promise((resolve) => setTimeout(resolve, 30));
  let settled = false;
  pending.then(() => {
    settled = true;
  });
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(settled, false, "succes mag niet terugkomen voordat de mail verstuurd is");

  assert.equal(sent.length, 1);
  resolveSend?.();
  const result = await pending;

  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { ok: true });
  assert.equal(result.reason, "sent");
  assert.equal(sent[0]?.from, "Nes Ammim <aanmelden@example.com>");
  assert.equal(sent[0]?.to, "hrm@nesammim.com");
  assert.equal(sent[0]?.replyTo, "ada@example.com");
  assert.match(sent[0]?.subject ?? "", /Ada Lovelace/);
  assert.doesNotMatch(sent[0]?.subject ?? "", /[\r\n]/);
  assert.match(sent[0]?.text ?? "", /Ada Lovelace/);
  assert.match(sent[0]?.text ?? "", /ada@example.com/);
  assert.match(sent[0]?.text ?? "", /vrouw/);
  assert.match(sent[0]?.text ?? "", /kom\.nesammim\.nl/);
  assert.match(sent[0]?.text ?? "", /utm_source: meta/);
  assert.match(sent[0]?.text ?? "", /utm_content: video-1/);
  assert.match(sent[0]?.text ?? "", /gclid: klik-123/);
  assert.match(sent[0]?.text ?? "", /hrm@nesammim.com/);
  assert.doesNotMatch(sent[0]?.text ?? "", /html|Demo/);
});

test("een mislukte verzending krijgt geen bedankje", async () => {
  const result = await submitAanmelding(validFields, {
    mailer: mailer(async () => {
      throw new Error("Resend-weigeringscode: validation_error");
    }),
  });

  assert.equal(result.status, 502);
  assert.equal("ok" in result.body, false);
  assert.match("error" in result.body ? result.body.error : "", /versturen/);
  assert.equal(result.reason, "resend_rejected");
});

test("zonder Resend-configuratie wordt niets als gelukt gemeld", async () => {
  const result = await submitAanmelding(validFields, { mailer: null });

  assert.equal(result.status, 503);
  assert.equal("ok" in result.body, false);
  assert.equal(result.reason, "missing_config");
});

test("een ingevulde honeypot verstuurt niets en laat de bot denken dat het lukte", async () => {
  let calls = 0;
  const result = await submitAanmelding(
    { ...validFields, website: "https://spam.example" },
    {
      mailer: mailer(async () => {
        calls += 1;
      }),
    },
  );

  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { ok: true });
  assert.equal(result.reason, "honeypot");
  assert.equal(calls, 0);
});

test("ongeldige aanmeldingen worden geweigerd en niet gemaild", async () => {
  const cases = [
    { ...validFields, naam: "   " },
    { ...validFields, email: "geen-adres" },
    { ...validFields, akkoord: "" },
    { ...validFields, geslacht: "anders" },
  ];

  for (const fields of cases) {
    let calls = 0;
    const result = await submitAanmelding(fields, {
      mailer: mailer(async () => {
        calls += 1;
      }),
    });
    assert.equal(result.status, 422, JSON.stringify(fields));
    assert.equal("ok" in result.body, false);
    assert.equal(calls, 0);
    assert.equal(result.reason, "invalid");
  }
});

test("de vaste geslachtskeuze met spaties is geldig", async () => {
  const result = await submitAanmelding(
    { ...validFields, geslacht: "zeg ik liever niet" },
    { mailer: mailer(async () => {}) },
  );
  assert.equal(result.status, 200);
});

test("geslacht mag leeg blijven en stuurtekens komen niet in de mail", async () => {
  const sent: AanmeldingMail[] = [];
  const result = await submitAanmelding(
    {
      ...validFields,
      naam: "Ada\u0000 Love\nlace",
      geslacht: "",
      email: "ada@example.com",
    },
    {
      mailer: mailer(async (mail) => {
        sent.push(mail);
      }),
    },
  );

  assert.equal(result.status, 200);
  assert.match(sent[0]?.text ?? "", /Ada Lovelace/);
  assert.match(sent[0]?.text ?? "", /niet ingevuld/);
  assert.doesNotMatch(sent[0]?.text ?? "", /\u0000/);
  assert.doesNotMatch(sent[0]?.subject ?? "", /\n/);
});

test("te lange velden worden afgekapt", async () => {
  const sent: AanmeldingMail[] = [];
  await submitAanmelding(
    { ...validFields, naam: "A".repeat(500), utm_source: "u".repeat(500) },
    {
      mailer: mailer(async (mail) => {
        sent.push(mail);
      }),
    },
  );

  assert.match(sent[0]?.text ?? "", /^Naam: A{200}$/m);
  assert.doesNotMatch(sent[0]?.text ?? "", /A{201}/);
  assert.match(sent[0]?.text ?? "", /^utm_source: u{200}$/m);
  assert.doesNotMatch(sent[0]?.text ?? "", /u{201}/);
});

test("configuratie eist een sleutel en afzender, en mailt standaard naar HR", () => {
  assert.equal(aanmeldingConfig({}), null);
  assert.equal(aanmeldingConfig({ RESEND_API_KEY: "test-sleutel" }), null);
  assert.deepEqual(
    aanmeldingConfig({
      RESEND_API_KEY: "test-sleutel",
      AANMELD_FROM: "Nes Ammim <aanmelden@example.com>",
    }),
    {
      apiKey: "test-sleutel",
      from: "Nes Ammim <aanmelden@example.com>",
      to: "hrm@nesammim.com",
    },
  );
  assert.equal(
    aanmeldingConfig({
      RESEND_API_KEY: "test-sleutel",
      AANMELD_FROM: "Nes Ammim <aanmelden@example.com>",
      AANMELD_TO: "hr@example.com",
    })?.to,
    "hr@example.com",
  );
});

test("een Resend-fout wordt een weigering zonder de inhoud van de mail", () => {
  assert.throws(
    () => assertResendAccepted({ error: { name: "validation_error" } }),
    /Resend-weigeringscode: validation_error/,
  );
  assert.doesNotThrow(() => assertResendAccepted({ error: null }));
});

test("het formulier op de pagina post echt en toont de demomelding niet meer als succes", () => {
  const js = read("public/nesammim/_next/static/chunks/0qj3t_q4ypgpk.js");
  const html = read("public/nesammim/index.html");

  assert.match(js, /demo:!1/);
  assert.doesNotMatch(js, /demo:!0/);
  assert.match(js, /formEndpoint:.{0,80}\/nesammim\/api\/aanmelden/);
  assert.match(js, /fetch\(l\.B\.formEndpoint/);
  assert.match(js, /Er ging iets mis bij het versturen/);
  assert.match(html, /0qj3t_q4ypgpk\.js\?v=20261215/);
});

test("de route mailt via Resend en slaat de aanmelding nergens op", () => {
  const route = read("app/nesammim/api/aanmelden/route.ts");
  const mailerSource = read("lib/email/aanmelding-notification.ts");
  const submitSource = read("lib/aanmelden/submit.ts");
  const example = read(".env.example");
  const combined = route + mailerSource + submitSource;

  assert.match(route, /submitAanmelding/);
  assert.match(route, /formData/);
  assert.match(route, /createAanmeldingMailer/);
  assert.match(mailerSource, /replyTo: mail\.replyTo/);
  assert.match(mailerSource, /assertResendAccepted/);
  assert.doesNotMatch(mailerSource, /html:/);
  assert.doesNotMatch(combined, /supabase|contact_submissions|\.insert\(/);
  assert.match(example, /AANMELD_FROM=/);
  assert.match(example, /AANMELD_TO=/);
});

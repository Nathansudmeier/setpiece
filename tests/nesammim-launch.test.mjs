import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import {
  isGa4MeasurementId,
  isMetaPixelId,
  readNesammimTrackingIds,
} from "../lib/nesammim/tracking.ts";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("Nes Ammim-pagina's zijn indexeerbaar en houden interne noindex intact", () => {
  const home = read("public/nesammim/index.html");
  const privacy = read("public/nesammim/privacy/index.html");
  const nextConfig = read("next.config.ts");
  const beheer = read("app/beheer/layout.tsx");

  assert.doesNotMatch(home, /noindex,\s*nofollow/);
  assert.doesNotMatch(privacy, /noindex,\s*nofollow/);
  assert.doesNotMatch(read("public/nesammim/index.txt"), /noindex,\s*nofollow/);
  assert.doesNotMatch(read("public/nesammim/privacy/index.txt"), /noindex,\s*nofollow/);
  assert.doesNotMatch(nextConfig, /X-Robots-Tag/);
  assert.match(beheer, /robots:\s*\{\s*index:\s*false,\s*follow:\s*false\s*\}/);
});

test("CSP laat Meta Pixel en GA4 toe zonder de rest van de policy te openen", () => {
  const nextConfig = read("next.config.ts");

  assert.match(nextConfig, /script-src[\s\S]*https:\/\/connect\.facebook\.net/);
  assert.match(nextConfig, /script-src[\s\S]*https:\/\/www\.googletagmanager\.com/);
  assert.match(nextConfig, /connect-src[\s\S]*https:\/\/www\.facebook\.com/);
  assert.match(nextConfig, /connect-src[\s\S]*https:\/\/\*\.google-analytics\.com/);
  assert.match(nextConfig, /connect-src[\s\S]*https:\/\/\*\.analytics\.google\.com/);
  assert.match(nextConfig, /img-src[\s\S]*https:\/\/www\.facebook\.com/);
  assert.match(nextConfig, /img-src[\s\S]*https:\/\/\*\.google-analytics\.com/);
  assert.match(nextConfig, /img-src[\s\S]*https:\/\/\*\.analytics\.google\.com/);
  assert.match(nextConfig, /default-src 'self'/);
  assert.match(nextConfig, /object-src 'none'/);
  assert.doesNotMatch(nextConfig, /script-src[^;\n]*\*/);
});

test("privacy op kom.nesammim.nl gaat naar de Nes Ammim-verklaring", () => {
  const nextConfig = read("next.config.ts");

  assert.match(
    nextConfig,
    /source:\s*"\/privacy"[\s\S]*kom\\\\\.nesammim\\\\\.nl[\s\S]*destination:\s*"\/nesammim\/privacy"/,
  );
  assert.match(read("app/privacy/page.tsx"), /Privacyverklaring/);
  assert.match(read("public/nesammim/privacy/index.html"), /Stichting Nes Ammim Nederland/);
});

test("placeholder- of lege tracking-IDs worden geweigerd", () => {
  assert.equal(isGa4MeasurementId(""), false);
  assert.equal(isGa4MeasurementId("GA4_ID"), false);
  assert.equal(isGa4MeasurementId("G-ABC123"), true);
  assert.equal(isMetaPixelId(""), false);
  assert.equal(isMetaPixelId("META_PIXEL_ID"), false);
  assert.equal(isMetaPixelId("1234567890"), true);

  const previousGa4 = process.env.NEXT_PUBLIC_GA4_ID;
  const previousPixel = process.env.NEXT_PUBLIC_META_PIXEL_ID;
  process.env.NEXT_PUBLIC_GA4_ID = "GA4_ID";
  process.env.NEXT_PUBLIC_META_PIXEL_ID = "META_PIXEL_ID";
  assert.deepEqual(readNesammimTrackingIds(), { ga4Id: null, metaPixelId: null });

  process.env.NEXT_PUBLIC_GA4_ID = "G-TEST123";
  process.env.NEXT_PUBLIC_META_PIXEL_ID = "9988776655";
  assert.deepEqual(readNesammimTrackingIds(), {
    ga4Id: "G-TEST123",
    metaPixelId: "9988776655",
  });

  if (previousGa4 === undefined) delete process.env.NEXT_PUBLIC_GA4_ID;
  else process.env.NEXT_PUBLIC_GA4_ID = previousGa4;
  if (previousPixel === undefined) delete process.env.NEXT_PUBLIC_META_PIXEL_ID;
  else process.env.NEXT_PUBLIC_META_PIXEL_ID = previousPixel;
});

-- Aanmeldingen van de Nes Ammim-wervingspagina. Alleen de server (service_role)
-- schrijft en leest. anon en authenticated hebben geen grants en geen beleid.
--
-- Een dagelijkse verzameling pakt de rijen die nog niet zijn meegenomen en
-- zet daarna reported_at, met de service_role:
--   select id, created_at, naam, email, geslacht, akkoord, bron,
--          utm_source, utm_medium, utm_campaign, utm_content, utm_term,
--          fbclid, gclid
--     from public.nesammim_aanmeldingen
--    where reported_at is null
--    order by created_at;
--   update public.nesammim_aanmeldingen
--      set reported_at = now()
--    where id in (...);

create table public.nesammim_aanmeldingen (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  reported_at timestamptz,
  naam text not null,
  email text not null,
  geslacht text,
  akkoord text not null,
  bron text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  utm_term text,
  fbclid text,
  gclid text,
  constraint nesammim_aanmeldingen_naam_len check (char_length(naam) between 1 and 200),
  constraint nesammim_aanmeldingen_email_len check (char_length(email) between 3 and 320),
  constraint nesammim_aanmeldingen_email_shape check (position('@' in email) > 1),
  constraint nesammim_aanmeldingen_geslacht_keuze check (
    geslacht is null or geslacht in ('vrouw', 'man', 'zeg ik liever niet')
  ),
  constraint nesammim_aanmeldingen_akkoord check (akkoord = 'ja'),
  constraint nesammim_aanmeldingen_bron_len check (bron is null or char_length(bron) <= 80),
  constraint nesammim_aanmeldingen_utm_source_len check (utm_source is null or char_length(utm_source) <= 200),
  constraint nesammim_aanmeldingen_utm_medium_len check (utm_medium is null or char_length(utm_medium) <= 200),
  constraint nesammim_aanmeldingen_utm_campaign_len check (utm_campaign is null or char_length(utm_campaign) <= 200),
  constraint nesammim_aanmeldingen_utm_content_len check (utm_content is null or char_length(utm_content) <= 200),
  constraint nesammim_aanmeldingen_utm_term_len check (utm_term is null or char_length(utm_term) <= 200),
  constraint nesammim_aanmeldingen_fbclid_len check (fbclid is null or char_length(fbclid) <= 200),
  constraint nesammim_aanmeldingen_gclid_len check (gclid is null or char_length(gclid) <= 200)
);

comment on table public.nesammim_aanmeldingen is
  'Aanmeldingen als vrijwilliger via kom.nesammim.nl. Opgeslagen voor HR van Nes Ammim. Geen publieke lezing.';

comment on column public.nesammim_aanmeldingen.reported_at is
  'Leeg zolang een dagelijkse verzameling deze rij nog niet heeft meegenomen.';

alter table public.nesammim_aanmeldingen enable row level security;

revoke all on table public.nesammim_aanmeldingen from public, anon, authenticated;

grant select, insert, update on table public.nesammim_aanmeldingen to service_role;

create index nesammim_aanmeldingen_open_idx
  on public.nesammim_aanmeldingen (created_at)
  where reported_at is null;

-- DRAFT ONLY: do not apply without Sven approval (CAI-NEWSPOLL-TRUST-01 gate).
create table if not exists public.news_hub_items (
  id bigint generated always as identity primary key,
  dedupe_key text not null unique, -- sha256(normalized external_url)
  external_url text not null,
  title text not null,
  source text not null,
  category text not null check (category in ('Agenten','Modelle','Tools & Produkte','Markt & Geld','Regulierung')),
  summary_de text not null,
  opportunity_de text not null,
  published_at date, -- null = Datum unbekannt, never invent
  fetched_at timestamptz not null,
  status text not null default 'published' check (status in ('draft','published','hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.news_hub_polls (
  id text primary key, question text not null, options jsonb not null, active boolean not null default true
);
create table if not exists public.news_hub_poll_votes (
  id bigint generated always as identity primary key,
  poll_id text not null references public.news_hub_polls(id),
  option_id text not null, voter_hash text not null, created_at timestamptz not null default now(),
  unique (poll_id, voter_hash)
);
alter table public.news_hub_items enable row level security;
alter table public.news_hub_polls enable row level security;
alter table public.news_hub_poll_votes enable row level security;
-- Public read only for published items/active polls; writes via service role in server API only.
create policy news_hub_items_public_read on public.news_hub_items for select using (status='published');
create policy news_hub_polls_public_read on public.news_hub_polls for select using (active);

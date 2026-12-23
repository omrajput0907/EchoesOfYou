-- EchoesOfYou Supabase Schema
-- Run this once in the Supabase SQL Editor (or let the agent apply it once Supabase is connected).

-- 1. Shares table (stores short-link payloads & optional private Storage path)
create table if not exists public.shares (
  id text primary key,
  phrase text not null,
  source_lang text not null default 'en',
  translations jsonb not null default '{}'::jsonb,
  enabled_languages jsonb not null default '[]'::jsonb,
  to_name text not null default '',
  from_name text not null default '',
  note text not null default '',
  allow_download boolean not null default false,
  settings jsonb not null default '{}'::jsonb,
  grid jsonb not null,
  image_path text,
  created_at timestamptz not null default now()
);

create index if not exists shares_created_at_idx on public.shares (created_at desc);

-- Lock down table with RLS: only Vercel serverless functions using SUPABASE_SERVICE_ROLE_KEY can access it.
alter table public.shares enable row level security;

-- 2. Private Storage bucket for optional uploaded/cropped photos (visible only in Supabase Dashboard).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'share-images',
  'share-images',
  false,
  3145728, -- 3 MB
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

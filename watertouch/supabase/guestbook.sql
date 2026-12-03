-- Supabase SQL Editor에서 전체 실행하세요. 재실행해도 기존 글을 삭제하지 않습니다.
begin;
create table if not exists public.guestbook_entries (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 20),
  message text not null check (char_length(btrim(message)) between 1 and 500),
  created_at timestamptz not null default now()
);
alter table public.guestbook_entries add column if not exists drawing jsonb;
alter table public.guestbook_entries drop constraint if exists guestbook_drawing_size;
alter table public.guestbook_entries add constraint guestbook_drawing_size
  check (drawing is null or (jsonb_typeof(drawing) = 'object' and octet_length(drawing::text) <= 150000));
create index if not exists guestbook_entries_latest_idx
  on public.guestbook_entries (created_at desc, id desc);

alter table public.guestbook_entries enable row level security;
revoke all on public.guestbook_entries from anon, authenticated;
grant usage on schema public to anon, authenticated;
grant select on public.guestbook_entries to anon, authenticated;
-- Visitors cannot forge the server timestamp, edit a note, or delete a note.
grant insert (id, name, message, drawing) on public.guestbook_entries to anon, authenticated;

drop policy if exists "guestbook_public_read" on public.guestbook_entries;
create policy "guestbook_public_read" on public.guestbook_entries
  for select to anon, authenticated using (true);
drop policy if exists "guestbook_public_insert" on public.guestbook_entries;
create policy "guestbook_public_insert" on public.guestbook_entries
  for insert to anon, authenticated with check (true);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'guestbook_entries'
  ) then
    alter publication supabase_realtime add table public.guestbook_entries;
  end if;
end $$;
commit;

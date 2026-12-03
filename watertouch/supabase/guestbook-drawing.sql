-- Supabase SQL Editor에서 한 번 실행하세요. 기존 방명록은 유지됩니다.
begin;
alter table public.guestbook_entries
  add column if not exists drawing jsonb;
alter table public.guestbook_entries
  drop constraint if exists guestbook_drawing_size;
alter table public.guestbook_entries
  add constraint guestbook_drawing_size check (
    drawing is null or (
      jsonb_typeof(drawing) = 'object' and octet_length(drawing::text) <= 150000
    )
  );
grant insert (drawing) on public.guestbook_entries to anon, authenticated;
notify pgrst, 'reload schema';
commit;

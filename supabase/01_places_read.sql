-- 기존 동일 이름 정책만 교체한다. 다른 사용자 정의 정책은 유지한다.
begin;
alter table public.places enable row level security;
revoke insert, update, delete, truncate, references, trigger on public.places from public, anon, authenticated;
grant select on public.places to anon;
drop policy if exists "Allow public read access to places" on public.places;
create policy "Allow public read access to places"
  on public.places for select to anon using (true);
commit;

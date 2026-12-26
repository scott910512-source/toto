-- 또또 006 앨범 · 15/24 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

do $pqg$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.push_quiet from anon';
    execute 'revoke execute on function public.push_is_quiet(uuid, uuid, timestamptz) from anon';
    execute 'revoke execute on function public.push_quiet_info() from anon';
    execute 'revoke execute on function public.push_quiet_set(boolean, int, int) from anon';
    execute 'revoke execute on function public.push_quiet_person(uuid, boolean) from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on public.push_quiet from authenticated';
    execute 'revoke execute on function public.push_is_quiet(uuid, uuid, timestamptz) from authenticated';
    execute 'grant execute on function public.push_quiet_info() to authenticated';
    execute 'grant execute on function public.push_quiet_set(boolean, int, int) to authenticated';
    execute 'grant execute on function public.push_quiet_person(uuid, boolean) to authenticated';
  end if;
end $pqg$;

-- 또또 006 앨범 · 8/8 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

create or replace function public.toto_reply_take()
returns int
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_n   int;
begin
  if v_uid is null then return -1; end if;
  perform pg_advisory_xact_lock(hashtext('toto_reply:' || v_uid::text));
  select count(*) into v_n from public.toto_reply_log
   where user_id = v_uid
     and at >= (date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul');
  if v_n >= 5 then return -1; end if;
  insert into public.toto_reply_log (user_id) values (v_uid);
  delete from public.toto_reply_log where user_id = v_uid and at < now() - interval '31 days';
  return 4 - v_n;
end;
$$;

revoke execute on function public.toto_reply_left() from public;

revoke execute on function public.toto_reply_take() from public;

do $trg$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant execute on function public.toto_reply_left() to authenticated';
    execute 'grant execute on function public.toto_reply_take() to authenticated';
  end if;
end $trg$;

create or replace function public.album_features()
returns jsonb
language sql immutable set search_path = public as $$
  select '{"version": 7}'::jsonb;
$$;

do $grants$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'grant execute on function public.album_features() to anon';
    execute 'grant execute on function public.invite_code_exists(text) to anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant execute on function public.album_features() to authenticated';
    execute 'grant execute on function public.family_role_info() to authenticated';
    execute 'grant execute on function public.pending_info() to authenticated';
    execute 'grant execute on function public.invite_info() to authenticated';
    execute 'grant execute on function public.revoke_invite() to authenticated';
    execute 'grant execute on function public.reset_invite_code(int) to authenticated';
  end if;
end $grants$;

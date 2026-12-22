-- 또또 006 앨범 · 13/13 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

create or replace function public.push_self()
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
    from public.push_subs s where s.user_id = auth.uid() and public.can_view();
$$;

create or replace function public.push_gone(p_endpoint text)
returns void
language sql volatile security definer set search_path = public as $$
  delete from public.push_subs where endpoint = p_endpoint and family_id = public.my_family_id() and public.can_view();
$$;

revoke execute on function public.push_subscribe(text, text, text, jsonb) from public;

revoke execute on function public.push_unsubscribe(text) from public;

revoke execute on function public.push_mine(text) from public;

revoke execute on function public.push_can_see(uuid, uuid, text, uuid) from public;

revoke execute on function public.push_claim(text, uuid, int) from public;

revoke execute on function public.push_self() from public;

revoke execute on function public.push_gone(text) from public;

do $psg$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke execute on function public.push_subscribe(text, text, text, jsonb) from anon';
    execute 'revoke execute on function public.push_unsubscribe(text) from anon';
    execute 'revoke execute on function public.push_mine(text) from anon';
    execute 'revoke execute on function public.push_can_see(uuid, uuid, text, uuid) from anon';
    execute 'revoke execute on function public.push_claim(text, uuid, int) from anon';
    execute 'revoke execute on function public.push_self() from anon';
    execute 'revoke execute on function public.push_gone(text) from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke execute on function public.push_can_see(uuid, uuid, text, uuid) from authenticated';
    execute 'grant execute on function public.push_subscribe(text, text, text, jsonb) to authenticated';
    execute 'grant execute on function public.push_unsubscribe(text) to authenticated';
    execute 'grant execute on function public.push_mine(text) to authenticated';
    execute 'grant execute on function public.push_claim(text, uuid, int) to authenticated';
    execute 'grant execute on function public.push_self() to authenticated';
    execute 'grant execute on function public.push_gone(text) to authenticated';
  end if;
end $psg$;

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

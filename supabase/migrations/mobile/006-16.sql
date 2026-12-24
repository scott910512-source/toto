-- 또또 006 앨범 · 16/22 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

drop function if exists public.push_can_see(uuid, uuid, text, uuid);   -- 🎁 가 없던 때의 판
create or replace function public.push_self()
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
    from public.push_subs s where s.user_id = auth.uid() and public.can_view();
$$;

create or replace function public.push_gone(p_endpoint text)
returns void
language sql volatile security definer set search_path = public as $$
  delete from public.push_subs s where s.endpoint = p_endpoint and public.push_from_server() and public.can_view()
     and exists (select 1 from public.family_members m where m.user_id = s.user_id and m.family_id = public.my_family_id());
$$;

revoke execute on function public.push_subscribe(text, text, text, jsonb) from public;

revoke execute on function public.push_unsubscribe(text) from public;

revoke execute on function public.push_mine(text) from public;

revoke execute on function public.push_can_see(uuid, uuid, text, uuid, uuid[]) from public;

revoke execute on function public.push_claim(text, uuid, int) from public;

revoke execute on function public.push_self() from public;

revoke execute on function public.push_gone(text) from public;

do $psg$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke execute on function public.push_subscribe(text, text, text, jsonb) from anon';
    execute 'revoke execute on function public.push_unsubscribe(text) from anon';
    execute 'revoke execute on function public.push_mine(text) from anon';
    execute 'revoke execute on function public.push_can_see(uuid, uuid, text, uuid, uuid[]) from anon';
    execute 'revoke execute on function public.push_claim(text, uuid, int) from anon';
    execute 'revoke execute on function public.push_self() from anon';
    execute 'revoke execute on function public.push_gone(text) from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke execute on function public.push_can_see(uuid, uuid, text, uuid, uuid[]) from authenticated';
    execute 'grant execute on function public.push_subscribe(text, text, text, jsonb) to authenticated';
    execute 'grant execute on function public.push_unsubscribe(text) to authenticated';
    execute 'grant execute on function public.push_mine(text) to authenticated';
    execute 'grant execute on function public.push_claim(text, uuid, int) to authenticated';
    execute 'grant execute on function public.push_self() to authenticated';
    execute 'grant execute on function public.push_gone(text) to authenticated';
  end if;
end $psg$;

alter table public.media add column if not exists flag_by   uuid;

alter table public.media add column if not exists flag_name text;

alter table public.media add column if not exists flag_note text;

alter table public.media add column if not exists flag_prev text;

alter table public.media add column if not exists flag_at   timestamptz;

create or replace function public.gift_clean(p_fam uuid, p_to uuid[])
returns uuid[]
language plpgsql stable security definer set search_path = public as $$
declare v uuid[];
begin
  select array_agg(m.user_id order by m.user_id) into v from public.family_members m
   where m.family_id = p_fam and m.approved and not m.disabled and m.user_id = any(coalesce(p_to, '{}'));
  if v is null then raise exception '사진을 받을 사람을 골라 주세요.' using errcode = 'check_violation'; end if;
  return v;
end;
$$;

revoke execute on function public.gift_clean(uuid, uuid[]) from public;

create or replace function public.gift_people()
returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not public.can_upload() then null
         else coalesce((
           select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', coalesce(nullif(p.display_name, ''), '이름없음')) order by p.display_name, m.user_id)
             from public.family_members m join public.profiles p on p.id = m.user_id
            where m.family_id = public.my_family_id() and m.approved and not m.disabled and m.role not in ('admin', 'parent')), '[]'::jsonb) end;
$$;

revoke execute on function public.gift_people() from public;

do $gpg$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke execute on function public.gift_people() from anon';
    execute 'revoke execute on function public.gift_clean(uuid, uuid[]) from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant execute on function public.gift_people() to authenticated';
    execute 'revoke execute on function public.gift_clean(uuid, uuid[]) from authenticated';
  end if;
end $gpg$;

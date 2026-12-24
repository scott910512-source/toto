-- 또또 006 앨범 · 15/20 조각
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
  delete from public.push_subs s where s.endpoint = p_endpoint and public.push_from_server() and public.can_view()
     and exists (select 1 from public.family_members m where m.user_id = s.user_id and m.family_id = public.my_family_id());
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

alter table public.media add column if not exists flag_by   uuid;

alter table public.media add column if not exists flag_name text;

alter table public.media add column if not exists flag_note text;

alter table public.media add column if not exists flag_prev text;

alter table public.media add column if not exists flag_at   timestamptz;

create or replace function public.media_pending_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;                 -- 대시보드·백업 복원
  end if;
  if tg_op = 'INSERT' then
    if not public.can_upload() then
      new.vis := 'pending';     -- 관람자 사진은 앱이 뭘 보내든 승인 대기
      new.album_id := null;     -- 앨범은 부모가 정한다
    elsif new.vis = 'pending' then
      raise exception '승인 대기는 관람자가 올린 사진에만 씁니다.' using errcode = 'insufficient_privilege';
    end if;
    new.flag_by := null; new.flag_name := null; new.flag_note := null; new.flag_prev := null; new.flag_at := null;
    return new;
  end if;
  if (new.flag_by, new.flag_at, new.flag_note, new.flag_prev, new.flag_name)
     is distinct from (old.flag_by, old.flag_at, old.flag_note, old.flag_prev, old.flag_name)
     and coalesce(current_setting('toto.flagging', true), '') <> 'on'
     and not (public.is_admin() and new.flag_at is null) then
    raise exception '가리기 요청 기록은 직접 바꿀 수 없습니다.' using errcode = 'insufficient_privilege';
  end if;
  if new.vis is distinct from old.vis then
    if old.vis = 'pending' and not public.is_admin() then
      raise exception '관람자 사진 승인은 관리자만 할 수 있습니다.' using errcode = 'insufficient_privilege';
    end if;
    if new.vis = 'pending' and coalesce(current_setting('toto.flagging', true), '') <> 'on' then
      raise exception '승인 대기로 되돌릴 수 없습니다.' using errcode = 'insufficient_privilege';
    end if;
  end if;
  return new;
end;
$$;

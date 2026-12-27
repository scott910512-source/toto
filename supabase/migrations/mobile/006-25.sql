-- 또또 006 앨범 · 25/25 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

create or replace function public.sticker_pack_guard()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    delete from public.media_stickers s
     where s.family_id = old.family_id and s.sticker = 'fam:' || old.key;
    return old;
  end if;
  if auth.uid() is null then return new; end if;    -- 대시보드·복원
  new.family_id  := public.my_family_id();
  new.created_by := auth.uid();
  new.created_at := now();
  if (select count(*) from public.sticker_pack p where p.family_id = new.family_id) >= 60 then
    raise exception 'sticker_pack_full: 가족 스티커는 60개까지 담을 수 있어요.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke all on function public.sticker_pack_guard() from public;

drop trigger if exists sticker_pack_guard on public.sticker_pack;

create trigger sticker_pack_guard before insert or delete on public.sticker_pack
  for each row execute function public.sticker_pack_guard();

drop policy if exists sticker_pack_select on public.sticker_pack;

drop policy if exists sticker_pack_insert on public.sticker_pack;

drop policy if exists sticker_pack_delete on public.sticker_pack;

create policy sticker_pack_select on public.sticker_pack
  for select using (family_id = public.my_family_id() and public.can_view());

create policy sticker_pack_insert on public.sticker_pack
  for insert with check (family_id = public.my_family_id() and public.is_admin());

create policy sticker_pack_delete on public.sticker_pack
  for delete using (family_id = public.my_family_id() and public.is_admin());

revoke all on public.media_stickers from public;

revoke all on public.sticker_pack from public;

do $stk$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.media_stickers from anon';
    execute 'revoke all on public.sticker_pack from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant select, insert, update, delete on public.media_stickers to authenticated';
    execute 'grant select, insert, delete on public.sticker_pack to authenticated';
  end if;
end $stk$;

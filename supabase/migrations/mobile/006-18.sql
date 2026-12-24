-- 또또 006 앨범 · 18/23 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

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
      new.gift_to := null;      -- 받을 사람도 부모만 정한다
    elsif new.vis = 'pending' then
      raise exception '승인 대기는 관람자가 올린 사진에만 씁니다.' using errcode = 'insufficient_privilege';
    end if;
    new.flag_by := null; new.flag_name := null; new.flag_note := null; new.flag_prev := null; new.flag_at := null;
    if new.vis = 'gift' then
      new.gift_to := public.gift_clean(new.family_id, new.gift_to);
    else
      new.gift_to := null;
    end if;
    return new;
  end if;
  if old.vis = 'gift' and coalesce(new.vis, 'public') = 'public' and new.gift_to is not distinct from old.gift_to then
    new.vis := 'gift';
  end if;
  if new.vis = 'gift' then
    if new.gift_to is distinct from old.gift_to or old.vis not in ('gift', 'pending') or new.gift_to is null then
      new.gift_to := public.gift_clean(new.family_id, new.gift_to);
    end if;
  elsif new.vis = 'pending' then
    new.gift_to := old.gift_to;                 -- 🚩 가리기 요청 → 다시 보이기 때 그대로 돌아온다
  else
    new.gift_to := null;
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

create or replace function public.media_flag(p_media uuid, p_note text default null)
returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_fam uuid := public.my_family_id();
  v_n int;
begin
  if v_uid is null or v_fam is null or not public.can_view() then return false; end if;
  select count(*) into v_n from public.media
   where flag_by = v_uid and flag_at > now() - interval '1 day';
  if v_n >= 30 then
    raise exception '가리기 요청은 하루 30장까지예요.' using errcode = 'check_violation';
  end if;
  perform set_config('toto.flagging', 'on', true);
  update public.media m
     set flag_prev = m.vis, vis = 'pending', flag_by = v_uid, flag_at = now(),
         flag_name = (select coalesce(nullif(display_name, ''), '가족') from public.profiles where id = v_uid),
         flag_note = nullif(left(btrim(coalesce(p_note, '')), 200), '')
   where m.id = p_media and m.family_id = v_fam
     and m.vis in ('public', 'parents', 'gift')
     and public.can_see_media_vis(m.vis, m.uploaded_by, m.gift_to);
  get diagnostics v_n = row_count;
  perform set_config('toto.flagging', 'off', true);
  return v_n = 1;
end;
$$;

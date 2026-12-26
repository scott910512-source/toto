-- 또또 006 앨범 · 11/24 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

create or replace function public.media_comment_guard()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;    -- 대시보드·복원
  if tg_op = 'INSERT' then
    new.user_id     := auth.uid();
    new.family_id   := public.my_family_id();
    new.author_name := coalesce((select display_name from public.profiles where id = auth.uid()), '가족');
    new.created_at  := now();
    new.updated_at  := null;
    if new.reply_to is not null and not exists (
         select 1 from public.media_comments c
          where c.id = new.reply_to and c.media_id = new.media_id and c.family_id = new.family_id
            and public.can_see_comment(c.media_id, c.user_id, c.family_id, c.reply_to)) then
      raise exception '답글을 달 댓글을 찾을 수 없습니다.' using errcode = 'insufficient_privilege';
    end if;
  else
    new.id := old.id; new.media_id := old.media_id; new.family_id := old.family_id;
    new.user_id := old.user_id; new.author_name := old.author_name; new.created_at := old.created_at;
    new.reply_to := old.reply_to;
    new.updated_at := now();
  end if;
  new.body := btrim(new.body);
  return new;
end;
$$;

drop trigger if exists media_comment_guard on public.media_comments;

create trigger media_comment_guard before insert or update on public.media_comments
  for each row execute function public.media_comment_guard();

create or replace function public.can_see_media(p_media uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.can_view() and exists (
    select 1 from public.media m
     where m.id = p_media
       and m.family_id = public.my_family_id()
       and public.can_see_media_vis(m.vis, m.uploaded_by, m.gift_to));
$$;

create or replace function public.can_see_comment(p_media uuid, p_author uuid, p_fam uuid, p_reply_to uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
    p_author = auth.uid()
    or public.can_upload()
    or case when p_reply_to is not null then
         exists (select 1 from public.media_comments c where c.id = p_reply_to and c.user_id = auth.uid())
       else
         exists (select 1 from public.family_members a
                  where a.user_id = p_author and a.family_id = p_fam and a.approved and not a.disabled and a.role in ('admin', 'parent'))
         or exists (select 1 from public.media m where m.id = p_media and m.uploaded_by = auth.uid())
       end, false);
$$;

drop policy if exists media_comments_select on public.media_comments;

drop policy if exists media_comments_insert on public.media_comments;

drop policy if exists media_comments_update on public.media_comments;

drop policy if exists media_comments_delete on public.media_comments;

create policy media_comments_select on public.media_comments
  for select using (public.can_see_media(media_id) and public.can_see_comment(media_id, user_id, family_id, reply_to));

drop function if exists public.can_see_comment(uuid, uuid, uuid);   -- 답글이 없던 때의 판
create policy media_comments_insert on public.media_comments
  for insert with check (public.can_see_media(media_id));

create policy media_comments_update on public.media_comments
  for update using (user_id = auth.uid() and public.can_see_media(media_id))
  with check (user_id = auth.uid());

create policy media_comments_delete on public.media_comments
  for delete using (
    public.can_see_media(media_id)
    and (user_id = auth.uid() or public.is_admin()));

create or replace function public.media_like_names(p_media uuid)
returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not public.is_admin() or not public.can_see_media(p_media) then null
         else coalesce((
           select jsonb_agg(coalesce(nullif(p.display_name, ''), '이름없음') order by l.ord)
             from public.media m
             cross join lateral unnest(coalesce(m.liked_by, '{}')) with ordinality l(uid, ord)
             left join public.profiles p on p.id = l.uid
            where m.id = p_media), '[]'::jsonb) end;
$$;

revoke all on public.media_comments from public;

revoke execute on function public.media_like_names(uuid) from public;

revoke execute on function public.can_see_media(uuid) from public;

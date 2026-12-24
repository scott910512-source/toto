-- 또또 006 앨범 · 16/23 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

/* 글을 올린 사람이 부른다 → {title, body, url, tag, targets:[{endpoint,p256dh,auth}]}
   알리지 않을 때는 {skip: 이유}. 같은 글은 한 번만 (부르는 순간 기록된다). */
create or replace function public.push_claim(p_kind text, p_ref uuid, p_n int default 1)
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_fam uuid := public.my_family_id();
  v_name text;
  v_vis text; v_owner uuid; v_title text; v_body text; v_url text; v_tag text;
  v_n int := greatest(1, least(coalesce(p_n, 1), 500));
  v_ok boolean;
  v_targets jsonb;
  v_key uuid := p_ref;           -- push_log 열쇠 (좋아요·답장은 따로 만든다)
  v_only uuid;                   -- 이 사람에게만 (답장 = 편지 쓴 사람)
  v_reply_to uuid;               -- 답글이면 원래 댓글을 쓴 사람
  v_is_reply boolean := false;
  v_gift uuid[];                 -- 🎁 지정한 사람들
  v_owner_only boolean := false; -- 관리자 + 올린 사람에게만 (댓글·좋아요)
begin
  if not public.push_from_server() then
    raise exception '알림 함수만 부를 수 있습니다.' using errcode = 'insufficient_privilege';
  end if;
  if p_kind = 'signup' then
    select p.family_id, coalesce(nullif(p.display_name, ''), '새 가족') into v_fam, v_name
      from public.profiles p
     where p.id = v_uid and p_ref = v_uid and not coalesce(p.approved, false) and not coalesce(p.disabled, false);
    if v_uid is null or v_fam is null then return jsonb_build_object('skip', 'auth'); end if;
    if (select count(*) from public.push_log l join public.family_members m on m.user_id = l.user_id and m.family_id = v_fam
         where l.kind = 'signup' and l.at > now() - interval '1 hour') >= 5 then
      return jsonb_build_object('skip', 'busy');
    end if;
    v_name := left(regexp_replace(v_name, '[[:cntrl:]]+', ' ', 'g'), 20);
    insert into public.push_log (kind, ref, user_id) values ('signup', md5('signup:' || v_uid::text || ':' || v_fam::text)::uuid, v_uid) on conflict do nothing;
    if not found then return jsonb_build_object('skip', 'dup'); end if;
    select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
      into v_targets
      from public.push_subs s join public.family_members a on a.user_id = s.user_id and a.family_id = v_fam
     where a.role = 'admin' and a.approved and not a.disabled
       and coalesce(s.prefs ->> 'signup', 'true') <> 'false';
    return jsonb_build_object('title', '🙋 가입 승인 요청', 'body', v_name || '님이 가족으로 들어오고 싶어해요. 승인해 주세요',
                              'url', '#/more/family', 'tag', 'signup', 'targets', v_targets);
  end if;
  if v_uid is null or v_fam is null or not public.can_view() then return jsonb_build_object('skip', 'auth'); end if;
  select coalesce(nullif(display_name, ''), '가족') into v_name from public.profiles where id = v_uid;
  if p_kind = 'media' then
    select m.vis, m.uploaded_by, (m.type = 'video'), m.gift_to into v_vis, v_owner, v_ok, v_gift
      from public.media m
     where m.id = p_ref and m.family_id = v_fam and m.uploaded_by = v_uid
       and m.uploaded_at > now() - interval '30 minutes';
    if v_owner is null then return jsonb_build_object('skip', 'not_found'); end if;
    if exists (select 1 from public.push_log l where l.kind = 'media' and l.ref = p_ref) then
      return jsonb_build_object('skip', 'dup');
    end if;
    if v_vis <> 'gift' and exists (select 1 from public.push_log l where l.user_id = v_uid and l.kind = 'media' and l.at > now() - interval '2 minutes') then
      return jsonb_build_object('skip', 'cooldown');
    end if;
    if v_vis = 'pending' then
      v_title := '⏳ 승인할 사진이 있어요';
      v_body := v_name || '님이 ' || case when v_n > 1 then v_n || '장을' else '사진을' end || ' 올렸어요';
    elsif v_vis = 'gift' then
      v_title := '🎁 나에게 온 ' || case when v_ok then '영상' else '사진' end;
      v_body := v_name || '님이 골라서 보냈어요. 열어 보세요 🎀';
    else
      v_title := case when v_ok then '🎬 새 영상' else '📸 새 사진' end;
      v_body := v_name || '님이 ' || case when v_ok then '영상' else '사진' end
                || case when v_n > 1 then ' ' || v_n || '개를' else '을' end || ' 올렸어요';
      if not v_ok and v_n > 1 then v_body := v_name || '님이 사진 ' || v_n || '장을 올렸어요'; end if;
    end if;
    v_url := '#/gallery/p-' || p_ref::text; v_tag := 'media';
  elsif p_kind = 'comment' then
    select m.vis, m.uploaded_by, left(c.body, 80), m.id::text, c.reply_to is not null, o.user_id, m.gift_to
      into v_vis, v_owner, v_body, v_url, v_is_reply, v_reply_to, v_gift
      from public.media_comments c join public.media m on m.id = c.media_id
      left join public.media_comments o on o.id = c.reply_to
     where c.id = p_ref and c.family_id = v_fam and c.user_id = v_uid
       and c.created_at > now() - interval '30 minutes';
    if v_body is null then return jsonb_build_object('skip', 'not_found'); end if;
    v_title := case when v_is_reply then '↩️ ' || v_name || '님의 답글' else '💬 ' || v_name || '님의 댓글' end;
    v_url := '#/gallery/p-' || v_url; v_tag := 'comment';     -- 누르면 그 사진이 열린다
    v_owner_only := true;
  elsif p_kind = 'like' then
    select m.vis, m.uploaded_by, m.gift_to into v_vis, v_owner, v_gift
      from public.media m
     where m.id = p_ref and m.family_id = v_fam and v_uid = any(coalesce(m.liked_by, '{}'))
       and public.can_see_media_vis(m.vis, m.uploaded_by, m.gift_to);
    if v_owner is null then return jsonb_build_object('skip', 'not_found'); end if;
    v_key := md5('like:' || p_ref::text || ':' || v_uid::text)::uuid;
    v_title := '❤️ 좋아요';
    v_body := v_name || '님이 사진에 좋아요를 눌렀어요';
    v_url := '#/gallery/p-' || p_ref::text; v_tag := 'like';
    v_owner_only := true;
  elsif p_kind = 'flag' then
    select m.uploaded_by, coalesce(m.flag_note, ''),
           md5('flag:' || m.id::text || ':' || m.flag_at::text)::uuid
      into v_owner, v_body, v_key
      from public.media m
     where m.id = p_ref and m.family_id = v_fam and m.flag_by = v_uid
       and m.flag_at > now() - interval '30 minutes';
    if v_key is null then return jsonb_build_object('skip', 'not_found'); end if;
    v_title := '🚩 가리기 요청';
    v_body := v_name || '님이 사진을 가려 달라고 했어요' || case when v_body <> '' then ' · ' || left(v_body, 60) else '' end;
    v_vis := 'pending'; v_owner := null;      -- pending + 주인 없음 → 관리자만 볼 수 있음
    v_url := '#/gallery/p-' || p_ref::text; v_tag := 'flag';
  elsif p_kind = 'reply' then
    select r.created_by, left(r.data ->> 'reply', 80),
           md5('reply:' || r.id::text || ':' || coalesce(r.data ->> 'replyAt', ''))::uuid
      into v_only, v_body, v_key
      from public.records r
     where r.id = p_ref and r.family_id = v_fam and r.type = 'letter'
       and nullif(r.data ->> 'reply', '') is not null
       and (r.created_by = v_uid or public.is_admin())
       and r.created_at > now() - interval '30 days';
    if v_only is null then return jsonb_build_object('skip', 'not_found'); end if;
    v_title := '🍼 또또가 답장했어요';
    v_vis := 'public'; v_owner := v_only;
    v_url := '#/letters'; v_tag := 'reply';
  elsif p_kind = 'letter' then
    select coalesce(r.data ->> 'vis', 'public'), r.created_by into v_vis, v_owner
      from public.records r
     where r.id = p_ref and r.family_id = v_fam and r.type = 'letter' and r.created_by = v_uid
       and r.created_at > now() - interval '30 minutes';
    if v_owner is null then return jsonb_build_object('skip', 'not_found'); end if;
    v_title := '💌 새 편지';
    v_body := v_name || '님이 아기에게 편지를 썼어요';
    v_url := '#/letters'; v_tag := 'letter';
  else
    return jsonb_build_object('skip', 'kind');
  end if;
  insert into public.push_log (kind, ref, user_id) values (p_kind, v_key, v_uid) on conflict do nothing;
  if not found then return jsonb_build_object('skip', 'dup'); end if;
  delete from public.push_log where at < now() - interval '7 days';
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
    into v_targets
    from public.push_subs s
   where exists (select 1 from public.family_members fm where fm.user_id = s.user_id and fm.family_id = v_fam)
     and coalesce(s.prefs ->> p_kind, 'true') <> 'false'
     and public.push_can_see(s.user_id, v_fam, v_vis, v_owner, v_gift)
     and (p_kind = 'flag' or not public.push_is_quiet(v_fam, s.user_id))     -- 🌙 밤에는 쉰다
     and case
           when v_only is not null then s.user_id = v_only            -- 답장: 편지 쓴 사람만 (본인이어도)
           when p_kind = 'media' and v_vis = 'gift' then s.user_id <> v_uid and s.user_id = any(v_gift)   -- 🎁 받는 사람만
           when v_owner_only then s.user_id <> v_uid                  -- 댓글·좋아요: 관리자와 사진 올린 사람
             and (exists (select 1 from public.family_members p where p.user_id = s.user_id and p.family_id = v_fam and p.role = 'admin')
                  or (v_is_reply and s.user_id = v_reply_to)          -- 답글: 원래 댓글 쓴 사람
                  or (s.user_id = v_owner and (not v_is_reply or exists (
                        select 1 from public.family_members p where p.user_id = s.user_id and p.family_id = v_fam and p.role = 'parent'))))
           else s.user_id <> v_uid end;
  return jsonb_build_object('title', v_title, 'body', v_body, 'url', v_url, 'tag', v_tag, 'targets', v_targets);
end;
$$;

-- 또또 006 앨범 · 12/13 조각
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
begin
  if v_uid is null or v_fam is null or not public.can_view() then return jsonb_build_object('skip', 'auth'); end if;
  select coalesce(nullif(display_name, ''), '가족') into v_name from public.profiles where id = v_uid;
  if p_kind = 'media' then
    select m.vis, m.uploaded_by, (m.type = 'video') into v_vis, v_owner, v_ok
      from public.media m
     where m.id = p_ref and m.family_id = v_fam and m.uploaded_by = v_uid
       and m.uploaded_at > now() - interval '30 minutes';
    if v_owner is null then return jsonb_build_object('skip', 'not_found'); end if;
    if exists (select 1 from public.push_log l where l.kind = 'media' and l.ref = p_ref) then
      return jsonb_build_object('skip', 'dup');
    end if;
    if exists (select 1 from public.push_log l where l.user_id = v_uid and l.kind = 'media' and l.at > now() - interval '2 minutes') then
      return jsonb_build_object('skip', 'cooldown');
    end if;
    if v_vis = 'pending' then
      v_title := '⏳ 승인할 사진이 있어요';
      v_body := v_name || '님이 ' || case when v_n > 1 then v_n || '장을' else '사진을' end || ' 올렸어요';
    else
      v_title := case when v_ok then '🎬 새 영상' else '📸 새 사진' end;
      v_body := v_name || '님이 ' || case when v_ok then '영상' else '사진' end
                || case when v_n > 1 then ' ' || v_n || '개를' else '을' end || ' 올렸어요';
      if not v_ok and v_n > 1 then v_body := v_name || '님이 사진 ' || v_n || '장을 올렸어요'; end if;
    end if;
    v_url := '#/gallery'; v_tag := 'media';
  elsif p_kind = 'comment' then
    select m.vis, m.uploaded_by, left(c.body, 80) into v_vis, v_owner, v_body
      from public.media_comments c join public.media m on m.id = c.media_id
     where c.id = p_ref and c.family_id = v_fam and c.user_id = v_uid
       and c.created_at > now() - interval '30 minutes';
    if v_body is null then return jsonb_build_object('skip', 'not_found'); end if;
    v_title := '💬 ' || v_name || '님의 댓글';
    v_url := '#/gallery'; v_tag := 'comment';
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
  insert into public.push_log (kind, ref, user_id) values (p_kind, p_ref, v_uid) on conflict do nothing;
  if not found then return jsonb_build_object('skip', 'dup'); end if;
  delete from public.push_log where at < now() - interval '7 days';
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
    into v_targets
    from public.push_subs s
   where s.family_id = v_fam and s.user_id <> v_uid
     and coalesce(s.prefs ->> p_kind, 'true') <> 'false'
     and public.push_can_see(s.user_id, v_fam, v_vis, v_owner);
  return jsonb_build_object('title', v_title, 'body', v_body, 'url', v_url, 'tag', v_tag, 'targets', v_targets);
end;
$$;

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

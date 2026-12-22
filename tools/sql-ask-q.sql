-- "이 사람이 이 질의를 하면 무엇이 나오나?" 를 글자 하나로 답한다.
-- psql -v uid="'<uuid>'" -v q="<질의>" -v r=authenticated -v end=rollback 로 부른다.
--   · r   : authenticated(로그인) 또는 anon(가입 전)
--   · end : rollback(기본, 아무것도 남기지 않음) 또는 commit(바꾼 것을 남김)
-- 실패하면 ERR:<SQLSTATE> (public.t_try 가 잡는다). 질의는 RLS 를 실제로 통과한다.
select set_config('request.jwt.claim.sub', :uid, false) \g /dev/null
select set_config('request.headers', json_build_object('x-toto-push', :'hk')::text, false) \g /dev/null
set role :r;
begin;
select public.t_try(:'q');
:end;

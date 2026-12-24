-- 관리자만 쓰는 수정·삭제를 공개 권한에서 제거합니다.
-- 적용 전 조건: Netlify Function admin-ops 배포와 동작 확인 (먼저 적용하면 Admin 화면의 수정·삭제가 멈춤)
-- Cloud 모드가 쓰는 권한은 유지: matches 삭제, players·session_players 수정(upsert), 모든 추가·조회

drop policy if exists "Allow public delete access" on public.players;
drop policy if exists "Allow public delete access" on public.sessions;
drop policy if exists "Allow public update access" on public.sessions;
drop policy if exists "Allow public delete access" on public.session_players;

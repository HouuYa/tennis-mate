-- 저장한 경기 삭제와 선수 이름 변경을 관리자 화면에서만 하게 합니다.
-- 순서: 새 버전을 배포한 뒤 적용합니다. 먼저 적용하면 이전 버전에서 경기 지우기와 이름 바꾸기가 멈춥니다.
-- 로그인 없이 계속 되는 것: 모든 조회, 경기 저장과 점수 고치기, 선수·모임 추가, 모임 참가와 나가기

drop policy if exists "Allow public delete access" on public.matches;
drop policy if exists "Allow public update access" on public.players;

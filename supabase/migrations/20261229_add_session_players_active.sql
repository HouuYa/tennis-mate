-- 모임 도중 먼저 간 사람을 표시합니다. 지금까지의 기록은 모두 참가 중(true)으로 둡니다.
-- 순서: 새 버전을 배포하기 전에 적용합니다. 이전 버전은 이 칸을 읽지 않으므로 먼저 적용해도 됩니다.

alter table public.session_players add column if not exists active boolean not null default true;

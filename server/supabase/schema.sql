-- Chạy toàn bộ script này trong Supabase -> SQL Editor -> New Query
-- Nếu bạn đang nâng cấp từ phiên bản UUID cũ lên Username Key mới,
-- hãy chạy 1 lần lệnh xóa bảng cũ dưới đây trước (bỏ dấu -- ở đầu dòng khi cần reset):
-- drop table if exists public.match_players, public.matches, public.users cascade;

create extension if not exists "pgcrypto";

-- 1. Bảng người chơi (khóa chính id chính là tên người dùng duy nhất, phân biệt hoa/thường)
create table if not exists public.users (
  id text primary key check (id ~ '^[A-Za-z0-9_]{3,24}$'),
  password_hash text not null,
  display_name text not null check (char_length(trim(display_name)) between 3 and 24),
  avatar_key text not null default 'avatar-1',
  rank_points integer not null default 1000,
  games_played integer not null default 0,
  games_won integer not null default 0,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index if not exists idx_users_rank_points on public.users (rank_points desc);

-- 2. Bảng lịch sử trận đấu
create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  room_name text not null,
  host_user_id text references public.users(id) on delete set null,
  host_mode text not null check (host_mode in ('AUTO_PLAY', 'MANUAL_MODERATOR')),
  player_count integer not null,
  winning_faction text not null check (winning_faction in ('VILLAGER', 'WEREWOLF', 'LOVERS', 'SOLO', 'NONE')),
  started_at timestamptz not null,
  ended_at timestamptz not null default now()
);

create index if not exists idx_matches_ended_at on public.matches (ended_at desc);

-- 3. Bảng chi tiết người chơi trong từng trận (lưu role, thắng/thua, biến động điểm rank)
create table if not exists public.match_players (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  user_id text not null references public.users(id) on delete cascade,
  role_id text not null,
  final_faction text not null,
  is_alive_at_end boolean not null default false,
  is_winner boolean not null default false,
  rank_delta integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_match_players_user_id on public.match_players (user_id, created_at desc);
create index if not exists idx_match_players_match_id on public.match_players (match_id);

-- Gợi ý: Nếu dùng Service Role Key từ Backend Node.js, RLS sẽ được bypass an toàn ở server.
-- Vẫn bật RLS để chặn truy cập trực tiếp không kiểm soát từ client ngoài.
alter table public.users enable row level security;
alter table public.matches enable row level security;
alter table public.match_players enable row level security;

-- BẮT BUỘC: Cấp quyền bảng cho role service_role / postgres (tránh lỗi "permission denied for table matches")
grant usage on schema public to postgres, anon, authenticated, service_role;
grant all on table public.users, public.matches, public.match_players to postgres, service_role;
grant all on all sequences in schema public to postgres, service_role;

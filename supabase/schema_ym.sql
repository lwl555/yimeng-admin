-- ============================================================
-- 伊梦分身 · 管理后台 — Supabase 数据库初始化脚本
-- 在【你已有的 Supabase 项目】里执行：
--   Dashboard -> SQL Editor -> New query -> 粘贴本文件 -> Run
-- 不要新建项目。脚本可重复执行（幂等）。
-- ============================================================

-- ---------- 1. 用户资料 ----------
create table if not exists public.ym_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nickname text,
  avatar_url text,
  vip_level text default 'none',
  vip_expire_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 新用户注册时自动创建 profile
create or replace function public.handle_new_user_ym()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.ym_profiles (id, nickname)
  values (new.id, coalesce(new.raw_user_meta_data->>'nickname', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_ym on auth.users;
create trigger on_auth_user_created_ym
  after insert on auth.users
  for each row execute function public.handle_new_user_ym();

-- ---------- 2. 对话 ----------
create table if not exists public.ym_chat_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text default '新对话',
  msg_count int default 0,
  created_at timestamptz default now()
);

create table if not exists public.ym_chat_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.ym_chat_sessions(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  role text not null check (role in ('user','assistant','system')),
  content text not null,
  created_at timestamptz default now()
);
create index if not exists idx_chat_messages_session on public.ym_chat_messages(session_id, created_at);

-- ---------- 3. 任务 ----------
create table if not exists public.ym_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text,
  target text default 'wechat',
  reply_mode text default 'auto',
  schedule text,
  status text default 'idle' check (status in ('idle','running','paused','stopped')),
  enabled boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- ---------- 4. 知识库 ----------
create table if not exists public.ym_knowledge_files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  path text not null,
  size bigint,
  mime text,
  created_at timestamptz default now()
);

-- ---------- 5. 积分 ----------
create table if not exists public.ym_points_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('consume','recharge','gift','refund')),
  amount numeric not null,
  remark text,
  created_at timestamptz default now()
);
create index if not exists idx_points_user on public.ym_points_records(user_id, created_at desc);

-- ---------- 6. 订单与套餐 ----------
create table if not exists public.ym_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  order_no text unique not null,
  product_type text not null check (product_type in ('vip','points')),
  product_id text,
  product_name text,
  amount numeric not null,
  status text default 'pending' check (status in ('pending','paid','failed','refunded')),
  paid_at timestamptz,
  created_at timestamptz default now()
);
create index if not exists idx_orders_user on public.ym_orders(user_id, created_at desc);

create table if not exists public.ym_plans (
  id text primary key,
  name text not null,
  price numeric not null,
  days int default 30,
  points int default 0,
  features jsonb default '[]'::jsonb,
  recommended boolean default false,
  active boolean default true,
  sort int default 0
);

insert into public.ym_plans (id, name, price, days, points, features, recommended, sort) values
  ('basic','基础版',29,30,3000,'["3 个自动回复任务","微信 / 企微支持","标准视觉识别","7×12 小时支持"]',false,1),
  ('pro','专业版',99,30,12000,'["10 个自动回复任务","全平台支持（含 WhatsApp）","优先视觉识别队列","知识库与工作流","专属客服"]',true,2),
  ('enterprise','企业版',399,30,60000,'["不限任务数量","私有部署选项","专属模型通道","企业微信深度集成","1 对 1 技术支持"]',false,3)
on conflict (id) do update set
  name=excluded.name, price=excluded.price, days=excluded.days,
  points=excluded.points, features=excluded.features,
  recommended=excluded.recommended, sort=excluded.sort;

-- ---------- 7. 设置 ----------
create table if not exists public.ym_agent_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  vision_model text default 'doubao-seed-2-0-lite-260428',
  vision_api_base text,
  text_model text default 'doubao-seed-1-6-251015',
  text_api_key text,
  temperature int default 7,
  max_tokens int default 800,
  typing_speed int default 60,
  auto_send boolean default false,
  system_prompt text,
  proactive jsonb default '{}'::jsonb,
  updated_at timestamptz default now()
);

create table if not exists public.ym_user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  api_base text,
  response_timeout int default 30,
  screenshot_retention int default 7,
  log_level text default 'info',
  debug_log boolean default false,
  remote_trace boolean default true,
  prefs jsonb default '{}'::jsonb,
  updated_at timestamptz default now()
);

-- ---------- 8. 账号绑定 ----------
create table if not exists public.ym_account_bindings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  channel text not null,
  account_name text,
  bound_at timestamptz default now(),
  unique(user_id, channel)
);

-- ---------- 9. 轨迹与报告 ----------
create table if not exists public.ym_work_traces (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid references public.ym_tasks(id) on delete set null,
  task_name text,
  action text,
  detail text,
  reason text,
  screenshot_url text,
  created_at timestamptz default now()
);
create index if not exists idx_traces_user on public.ym_work_traces(user_id, created_at desc);

create table if not exists public.ym_run_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid references public.ym_tasks(id) on delete set null,
  task_name text,
  status text default 'success',
  duration_ms int,
  summary text,
  created_at timestamptz default now()
);

-- ---------- 10. 开放平台 / 工作流 / 联系人 ----------
create table if not exists public.ym_api_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  token text unique not null,
  last_used_at timestamptz,
  created_at timestamptz default now()
);

create table if not exists public.ym_coze_workflows (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  platform text default 'Coze',
  workflow_id text,
  trigger text default 'message',
  created_at timestamptz default now()
);

create table if not exists public.ym_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  title text,
  relation text,
  tags jsonb default '[]'::jsonb,
  note text,
  created_at timestamptz default now()
);

-- ============================================================
-- 行级安全（RLS）：每个用户只能读写自己的数据
-- ============================================================
do $$
declare
  t text;
begin
  foreach t in array array[
    'chat_sessions','chat_messages','tasks','knowledge_files',
    'points_records','orders','agent_settings','user_settings',
    'account_bindings','work_traces','run_reports','api_keys',
    'coze_workflows','contacts'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "ym_select_%s" on public.%I', t, t);
    execute format('drop policy if exists "ym_insert_%s" on public.%I', t, t);
    execute format('drop policy if exists "ym_update_%s" on public.%I', t, t);
    execute format('drop policy if exists "ym_delete_%s" on public.%I', t, t);
    execute format('create policy "ym_select_%s" on public.%I for select using (auth.uid() = user_id)', t, t);
    execute format('create policy "ym_insert_%s" on public.%I for insert with check (auth.uid() = user_id)', t, t);
    execute format('create policy "ym_update_%s" on public.%I for update using (auth.uid() = user_id)', t, t);
    execute format('create policy "ym_delete_%s" on public.%I for delete using (auth.uid() = user_id)', t, t);
  end loop;
end $$;

-- profiles 用 id 作为用户标识
alter table public.ym_profiles enable row level security;
drop policy if exists "ym_profile_select" on public.ym_profiles;
drop policy if exists "ym_profile_insert" on public.ym_profiles;
drop policy if exists "ym_profile_update" on public.ym_profiles;
create policy "ym_profile_select" on public.ym_profiles for select using (auth.uid() = id);
create policy "ym_profile_insert" on public.ym_profiles for insert with check (auth.uid() = id);
create policy "ym_profile_update" on public.ym_profiles for update using (auth.uid() = id);

-- plans 允许所有登录用户读取
alter table public.ym_plans enable row level security;
drop policy if exists "ym_plans_read" on public.ym_plans;
create policy "ym_plans_read" on public.ym_plans for select using (true);

-- ============================================================
-- 存储桶：知识库文件
-- ============================================================
insert into storage.buckets (id, name, public)
values ('ym_knowledge','ym_knowledge', false)
on conflict (id) do nothing;

drop policy if exists "ym_knowledge_select" on storage.objects;
drop policy if exists "ym_knowledge_insert" on storage.objects;
drop policy if exists "ym_knowledge_delete" on storage.objects;

create policy "ym_knowledge_select" on storage.objects
  for select using (bucket_id = 'ym_knowledge' and auth.uid()::text = (storage.foldername(name))[1]);
create policy "ym_knowledge_insert" on storage.objects
  for insert with check (bucket_id = 'ym_knowledge' and auth.uid()::text = (storage.foldername(name))[1]);
create policy "ym_knowledge_delete" on storage.objects
  for delete using (bucket_id = 'ym_knowledge' and auth.uid()::text = (storage.foldername(name))[1]);

-- ============================================================
-- 完成。接下来：
-- 1) 把 Project URL / anon key 写入 .env
-- 2) npm run build
-- 3) 部署到 GitHub Pages 或 Cloudflare Pages
-- ============================================================

-- 2026-12-06 新增：今日总消耗算力统计函数
-- 用途：后台「作者管理 / 普通管理员」页面显示今天消耗了多少算力。
-- 说明：security definer 绕过 RLS，避免普通管理员读不到别人的 ym_compute_logs。
-- 时区：按北京时间（Asia/Shanghai）自然日切分。
-- 在 Supabase Dashboard → SQL Editor 执行一次即可，可重复执行。

create or replace function public.admin_today_compute()
returns table(total numeric, calls bigint)
language sql
security definer
set search_path = public
as $$
  select
    coalesce(sum(abs(delta)) filter (where delta < 0), 0)::numeric as total,
    count(*) filter (where delta < 0) as calls
  from ym_compute_logs
  where created_at >= (
    date_trunc('day', now() at time zone 'Asia/Shanghai') at time zone 'Asia/Shanghai'
  );
$$;

revoke all on function public.admin_today_compute() from public;
grant execute on function public.admin_today_compute() to authenticated;

-- 自检（执行完可以跑这句看结果）：
-- select * from public.admin_today_compute();

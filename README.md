# 伊梦分身 · 管理后台（Web 复刻版）

基于原版「伊梦分身」客户端界面复刻的 **Web 管理后台**，前端静态托管（GitHub Pages / Cloudflare Pages），后端使用 **Supabase**（复用你已有的项目，不新建）。

## 技术栈

- React 18 + Vite 6
- Ant Design 5（主色 `#527199`，深色侧栏 `#001529`，与原版一致）
- React Router 6（HashRouter，静态托管无需额外路由配置）
- Supabase JS（认证 / 数据库 / 存储）

## 一、配置 Supabase（两件事）

### 1. 在已有项目里执行建表脚本

打开 Supabase Dashboard → 选择你**已有的那个项目** → SQL Editor → 新建查询 → 粘贴 `supabase/schema.sql` 全文 → Run。

脚本是幂等的，可以重复执行。它会创建 16 张表、RLS 策略（每个用户只能读写自己的数据）、注册自动建档触发器、`knowledge` 存储桶。

### 2. 获取 API 凭证

Dashboard → Project Settings → API，复制：

- `Project URL`（形如 `https://xxxx.supabase.co`）
- `anon public` key

写入项目根目录的 `.env`（可复制 `.env.example`）：

```env
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
```

> 没有 `.env` 时应用会停在「首次配置」引导页，不会白屏。

## 二、本地运行

```bash
npm install
npm run dev      # 开发预览 http://localhost:5173
npm run build    # 生产构建，产物在 dist/
npm run preview  # 预览构建产物
```

## 三、部署

### 方案 A：GitHub Pages（已配好自动化）

1. 新建仓库并推送代码：

```bash
git init
git add .
git commit -m "init: 伊梦分身管理后台"
git branch -M main
git remote add origin https://github.com/<你的用户名>/<仓库名>.git
git push -u origin main
```

2. 仓库 Settings → Secrets and variables → Actions，添加两个 Secret：
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`

3. 仓库 Settings → Pages → Source 选择 **GitHub Actions**。

4. 推送后 `.github/workflows/deploy.yml` 会自动构建并发布，地址为
   `https://<你的用户名>.github.io/<仓库名>/`。

### 方案 B：Cloudflare Pages

**方式一（推荐，连仓库）**：Cloudflare Dashboard → Workers & Pages → Create → Pages → 连接 Git 仓库，然后填：

| 配置项 | 值 |
|---|---|
| Framework preset | Vite |
| Build command | `npm run build` |
| Build output directory | `dist` |
| 环境变量 | `VITE_SUPABASE_URL`、`VITE_SUPABASE_ANON_KEY` |

**方式二（命令行直传）**：

```bash
npm run build
npx wrangler pages deploy dist --project-name yimeng-admin
```

首次会要求登录 Cloudflare 账号授权。

## 四、功能模块（对照原版路由还原）

| 模块 | 路由 | 说明 |
|---|---|---|
| 智能对话 | `/chat` | 会话列表、消息收发、模型标识 |
| 对话历史 | `/chat-history` | 历史会话查看与详情 |
| 任务管理 | `/tasks` | 新建/编辑/启停/删除自动回复任务 |
| 智能体设置 | `/agentic-settings` | 视觉模型、回复模型、温度、提示词 |
| 知识库 | `/knowledge` | 文件上传到 Supabase Storage |
| 工作流 | `/coze-workflow` | Coze/Dify 工作流对接配置 |
| 主动智能 | `/proactive` | 检查间隔、触发方式 |
| 工作流回放 | `/replay` | 执行轨迹时间线 |
| 运行报告 | `/reports` | 统计卡片 + 近 7 天趋势图 |
| 用户画像 | `/user-profiles` | 联系人信息维护与导出 |
| 个人中心 | `/profile` | 账号信息、会员状态、积分 |
| 积分明细 | `/profile/points` | 余额统计与流水 |
| 套餐与充值 | `/pricing` | 会员套餐、积分包、下单二维码 |
| 账号绑定 | `/account` | 微信/企微/WhatsApp 绑定 |
| 开放平台 | `/open-platform` | API 密钥管理 |
| 系统设置 | `/settings` | 接口地址、超时、日志 |
| 偏好设置 | `/preferences` | 主题、通知、启动行为 |

## 五、与原版的差异（务必了解）

| 项 | 原版（Electron 桌面端） | 本复刻（Web 管理后台） |
|---|---|---|
| 运行形态 | 本地桌面程序 | 浏览器网页 |
| 屏幕识别 / 鼠标键盘自动化 | 客户端本地执行 | **Web 无法实现**，需另做桌面客户端 |
| AI 模型 | 豆包 Seed 2.0 Lite + Seed 1.6（服务端） | 可在「智能体设置」里配置任意模型 |
| 账号体系 | 识流官方账号 | 你自己的 Supabase 账号 |
| 支付 | 识流商户号 | 需接入你自己的微信/支付宝商户号 |
| 数据 | 识流服务器 | 你自己的 Supabase 项目 |

**关于支付**：`/pricing` 页面的下单、订单落库、二维码展示已完整实现，并提供了「模拟支付成功」按钮用于验证积分/会员是否正确更新。真实收款需要你在服务端接入支付网关，并在支付回调里执行与模拟函数相同的逻辑（更新 `orders.status`、写 `points_records`、更新 `profiles.vip_level`）。

## 六、安全说明

- 前端只使用 `anon` key（公开信息，受 RLS 保护），**绝不要**把 `service_role` key 放进前端。
- 所有业务表都启用了 RLS，策略为 `auth.uid() = user_id`。
- `.env` 已在 `.gitignore` 中忽略，不会误提交。
- 建议在 Supabase Dashboard 的 Authentication → Providers 里按需开启邮箱/手机登录。

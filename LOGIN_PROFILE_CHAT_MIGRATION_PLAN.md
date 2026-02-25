# Steve 聊天 App（Phase 1）接入 `case` 的 Login / Profile 页面方案

## 目标

把 `case/` 里的前端页面先接入到 `steve` 项目中，完成聊天 App 的第一阶段页面替换：

- `Login`（登录/注册）
- `Profile`（完善个人信息，实际对应 `ProfileSetup`）

当前 `steve` 是一个笔记软件（`/notes`），本方案先做页面接入与路由替换准备，不一次性重构聊天功能。

## 现状分析

### `case`（页面来源）

`case` 是一个独立的 React Web 前端原型，使用 `react-router` + Tailwind 风格类名。

关键文件：

- `case/app/routes.tsx`：定义了原型路由（`/login` -> `Login`，`/profile` -> `ProfileSetup`）
- `case/app/screens/Login.tsx`：登录页 UI
- `case/app/screens/ProfileSetup.tsx`：完善个人信息页 UI（你要的 profile 页面）

这两个页面的特点：

- 都是 Web 组件，不是 React Native
- 样式基本是 Tailwind 类名，可直接迁移
- `ProfileSetup.tsx` 使用 `useState`，迁移到 Next 后必须是 Client Component
- 页面里使用的是 `react-router` 的 `Link`，迁移到 `steve` 时要改成 `next/link`

### `steve`（目标项目）

`steve/apps/web` 当前是 Next.js App Router（不是 React Router）：

- `steve/apps/web/src/app/page.tsx`：当前首页（营销页）
- `steve/apps/web/src/app/notes/page.tsx`：笔记列表页
- `steve/apps/web/src/app/notes/[slug]/page.tsx`：笔记详情页
- `steve/apps/web/src/app/globals.css`：Tailwind v4 已接入
- `steve/apps/web/src/middleware.ts`：原本接了 Clerk（本轮需求已改为移除）

已具备的依赖（有利于迁移）：

- `lucide-react`（`ProfileSetup` 用到图标，已安装）
- Tailwind（类名可用）
- Convex（后续 profile 存储可直接接）

## 结论（可行性）

这次接入是可行且改动不大，核心是“路由体系转换”而不是 UI 重写：

- `case` 的 `Login` / `ProfileSetup` UI 可以直接复用
- 需要把 `react-router` 写法改成 Next App Router 写法
- 先做前端页面接入，再逐步接上“手机号 + 密码”的自建认证与 Convex profile 数据

## 建议实现方式（Phase 1）

## 1. 在 `steve/apps/web` 新增聊天 onboarding 路由

建议先直接使用这两个路径（与 `case` 保持一致）：

- `/login`
- `/profile`

对应文件建议：

- `steve/apps/web/src/app/login/page.tsx`
- `steve/apps/web/src/app/profile/page.tsx`

为了后续扩展聊天页面，建议把可复用 UI 放在组件目录：

- `steve/apps/web/src/components/chat-auth/LoginScreen.tsx`
- `steve/apps/web/src/components/chat-auth/ProfileSetupScreen.tsx`

这样 `page.tsx` 只负责路由入口，UI 和逻辑集中在组件里。

## 2. 把 `case` 页面改造成 Next 版本（最小改动）

### `Login.tsx` 迁移要点

把：

- `import { Link } from "react-router"` 改成 `import Link from "next/link"`
- `to="/profile"` 改成 `href="/profile"`

可先保持“UI 跳转版”：

- 输入手机号 / 验证码只做前端输入
- 点击“进入 Steve”先跳到 `/profile`

这样能先完成视觉与流程落地，再接真实登录能力。

### `ProfileSetup.tsx` 迁移要点

把：

- `react-router` 的 `Link` 改成 `next/link`
- 文件顶部加 `"use client"`（因为用了 `useState`）

另外建议把返回链接从 `"/"` 调整为：

- `/login`（更符合 onboarding 流程）

当前 `case` 里头部返回是 `<Link to="/">`，迁移时建议改掉。

## 3. 登录能力接入策略（不使用 Clerk）

本需求已明确不使用 Clerk 登录，登录页按 `case` 风格改成：

- 登录：手机号 + 密码
- 注册：手机号 + 密码 + 确认密码

### 方案 A（建议先做）：UI 先落地，认证后接

优点：

- 最快完成页面替换
- 风险低，不阻塞前端推进

做法：

- `/login` 页面先只展示 `case` UI
- 点击按钮先进入 `/profile`
- 文档/代码里标注 TODO：后续接自建认证接口（手机号+密码）

适合当前目标（先替换成聊天 App 的 login/profile 页面）。

### 方案 B（第二步）：接入自建账号密码认证

因为当前登录方式改为“手机号 + 密码”，后续真实接入建议：

- 新增认证接口（例如 `POST /api/auth/login`、`POST /api/auth/register`）
- 注册时校验确认密码一致性（前后端都要校验）
- 登录/注册成功后返回会话信息（cookie / token）
- 登录成功后跳转 `/profile` 或 `/chat`

这一步仍然建议放在 UI 接入之后进行。

## 4. `profile` 数据落库建议（Convex）

`steve/packages/backend/convex/schema.ts` 当前只有 `notes` 表，没有用户资料表。  
如果要让 `/profile` 真正可提交，需要新增 `profiles`（或 `users`）表。

建议字段（对应 `case` 的表单）：

- `userId: string`（自建认证中的用户 ID）
- `nickname: string`
- `gender: "male" | "female" | "other"`（或 string）
- `birthday: string`（例如 `YYYY-MM-DD`）
- `city: string`
- `avatarUrl?: string`
- `createdAt`
- `updatedAt`

建议新增 Convex 函数：

- `profiles.getMyProfile`（query）
- `profiles.upsertMyProfile`（mutation）

流程建议：

1. 用户登录（手机号+密码）
2. 进入 `/profile`
3. 提交 profile 表单 -> `upsertMyProfile`
4. 成功后跳转聊天首页（后续 `/chat`）

## 5. 路由与中间件调整建议（避免和 notes 冲突）

当前 `steve/apps/web/src/middleware.ts` 只保护 `/notes(.*)`。  
为了聊天 App 迁移，建议分阶段调整：

### Phase 1（现在）

- 保持 `/notes` 保护逻辑不变
- 新增 `/login`、`/profile` 页面先不强制保护（便于前端联调）

### Phase 2（接入真实登录后）

- 保护 `/profile`（未登录不可进入）
- 新增保护 `/chat(.*)`（后续聊天页面）
- `/login` 保持公开

示意（不是现在就必须改）：

- 受保护：`/profile(.*)`, `/chat(.*)`
- 过渡期继续保留：`/notes(.*)`

## 6. 首页与导航替换策略（把“笔记软件”逐步替换成聊天 App）

目前 `steve` 首页是营销页，Header 的按钮默认跳 `/notes`。  
第一阶段不建议直接删掉 notes，而是先改入口与文案。

建议顺序：

1. Header 的 `Sign in` / `Get Started` 从 `/notes` 改为 `/login`
2. 保留 `/notes` 路由（作为旧功能，不阻塞）
3. 等 `/chat` 页面准备好后，再把用户登录后的默认入口从 `/notes` 改到 `/chat`
4. 最后再清理 notes 相关页面与后端表结构

这样可以避免一次性大改导致项目不可运行。

## 7. 具体文件改动清单（建议）

### 前端（Web）

- 新增 `steve/apps/web/src/app/login/page.tsx`
- 新增 `steve/apps/web/src/app/profile/page.tsx`
- 新增 `steve/apps/web/src/components/chat-auth/LoginScreen.tsx`
- 新增 `steve/apps/web/src/components/chat-auth/ProfileSetupScreen.tsx`
- 修改 `steve/apps/web/src/components/Header.tsx`（入口从 `/notes` 改到 `/login`，可选）

### 后端（Convex，若本阶段要保存 profile）

- 修改 `steve/packages/backend/convex/schema.ts`（新增 `profiles` 表）
- 新增 `steve/packages/backend/convex/profiles.ts`（query/mutation）

## 8. 从 `case` 迁移到 Next 时的代码差异清单（必须处理）

### 路由组件差异

- `react-router` `Link` -> `next/link`
- `to` -> `href`

### 组件运行环境差异

- `ProfileSetup` 必须加 `"use client"`
- `Login` 若后续加入发送验证码按钮逻辑，也建议加 `"use client"`

### 提交与跳转方式

- React Router 常用 `useNavigate`
- Next App Router 用 `useRouter`（`next/navigation`）

### 页面目录差异

- `case`：集中在 `app/screens/*.tsx`
- `steve`：页面必须放在 `src/app/**/page.tsx`

## 9. 推荐的最小落地版本（你现在就能做的版本）

目标：让 `steve` 看起来已经开始变成聊天 App，而不是笔记软件。

最小版本范围：

1. 新增 `/login` 页面（复用 `case` 的 `Login` UI）
2. 新增 `/profile` 页面（复用 `case` 的 `ProfileSetup` UI）
3. Header 按钮跳转改到 `/login`
4. 暂不删除 `/notes`
5. 暂不接真实短信登录（先用页面流程）

这个版本改动小、反馈快，适合先验证视觉与流程。

## 10. 后续阶段建议（聊天 App 方向）

当 Login/Profile 接入完成后，下一步建议顺序：

1. 新增 `/chat` 页面骨架（会话列表 + 对话区）
2. 建立 Convex 聊天 schema（users/profiles, conversations, participants, messages）
3. 完成 profile 提交后跳转 `/chat`
4. 把 `/notes` 导航入口移除
5. 清理 notes 代码与 notes 表（最后做）

## 11. 注意点 / 风险

- `case` 原始登录页是“手机号验证码 UI”，本需求已改为“手机号 + 密码”，迁移时需要改表单结构与校验逻辑
- `ProfileSetup` 里生日/城市选项现在是静态演示数据，后续需要改成真实数据源或更完整的选项
- 头像上传按钮目前只是 UI（`Plus` 图标），如果要可用，需要接文件上传（第三方存储/Convex 文件）

## 12. 建议执行顺序（实操）

1. 先迁移 `Login` / `ProfileSetup` 到 `steve/apps/web/src/components/chat-auth/`
2. 创建 `src/app/login/page.tsx` 和 `src/app/profile/page.tsx`
3. 修正 `Link` / `"use client"` / 跳转路径
4. 本地验证页面显示和路由跳转
5. 再决定是否在本轮接自建认证接口与 Convex profile 存储

---

如果你下一步要我直接动手实现，我建议按“最小落地版本”做一版代码：先把 `/login`、`/profile` 页面接进 `steve/apps/web`，并把 Header 的入口改到 `/login`。

# Steve Chat 后端与数据库改造方案（纯手机号密码体系，移除 Notes/营销页）

## 1. 本次强制改动目标

- 移除全部 `notes` 相关内容（前端页面、后端函数、数据库 `notes` 表）。
- 移除营销首页，应用入口改为登录页。
- 进入站点默认就是登录流程（`/` 直接为登录页面，或重定向到 `/login`）。
- 注册仅使用：`手机号 + 密码 + 确认密码`。
- 后端认证不使用 Clerk，采用自建账号与会话体系。

## 2. 目标路由与页面逻辑

### 2.1 路由结构（改造后）
- `/`：登录页（推荐直接渲染 `LoginScreen`）。
- `/login`：可保留并与 `/` 指向同一登录页面（避免旧链接失效）。
- `/profile`：资料完善页（登录后可进）。
- `/chat`：聊天主界面（登录后可进）。

### 2.2 访问控制
- 未登录访问 `/profile`、`/chat`：跳转 `/`（或 `/login`）。
- 已登录访问 `/`、`/login`：若资料已完善可跳 `/chat`，否则跳 `/profile`。

### 2.3 登录/注册交互
- 登录模式：
  - 字段：手机号、密码。
  - 成功后签发会话并进入 `/profile` 或 `/chat`。
- 注册模式：
  - 字段：手机号、密码、确认密码。
  - 校验：手机号格式、密码强度、两次密码一致、手机号未注册。
  - 成功后自动登录（创建 session）并进入 `/profile`。

## 3. 认证与会话方案（无 Clerk）

### 3.1 核心机制
- 使用自建 `users` + `authSessions`。
- 密码只保存哈希（`bcrypt` 或 `argon2`）。
- 登录/注册成功后返回 `sessionToken`。
- 数据库存储 `tokenHash`（不落明文 token）。

### 3.2 会话校验
- 所有受保护的 query/mutation 必须先通过 `sessionToken` 解析当前用户。
- 需要校验：
  - session 是否存在
  - 是否过期 `expiresAt`
  - 是否已撤销 `revokedAt`

### 3.3 安全基线
- 登录失败限流（手机号/IP）。
- 可疑登录记录审计日志（可选）。
- 二期将 token 存储从 localStorage 升级为 HttpOnly Cookie + BFF。

## 4. 数据库设计（Convex Schema，改造后）

> 说明：`notes` 表直接删除，不保留兼容层。

### 4.1 `users`
- `phone`（唯一、规范化）
- `passwordHash`
- `status`（`active|disabled`）
- `createdAt`
- `updatedAt`
- `lastLoginAt?`
- 索引：`by_phone`

### 4.2 `authSessions`
- `userId: Id<"users">`
- `tokenHash`
- `expiresAt`
- `revokedAt?`
- `deviceInfo?`
- `createdAt`
- 索引：`by_tokenHash`、`by_userId`

### 4.3 `profiles`
- `userId: Id<"users">`
- `nickname`
- `gender`
- `birthday`（`YYYY-MM-DD`）
- `city`
- `avatarUrl?`
- `updatedAt`
- 索引：`by_userId`

### 4.4 `conversations`
- `type`（`direct|group|assistant`）
- `title?`
- `createdByUserId: Id<"users">`
- `lastMessagePreview?`
- `lastMessageAt?`
- `createdAt`
- `updatedAt`
- 索引：`by_updatedAt`、`by_createdByUserId`

### 4.5 `conversationMembers`
- `conversationId: Id<"conversations">`
- `userId: Id<"users">`
- `role`（`owner|member|assistant`）
- `joinedAt`
- `lastReadAt?`
- 索引：`by_userId`、`by_conversationId`、`by_conversationId_userId`

### 4.6 `messages`
- `conversationId: Id<"conversations">`
- `senderUserId?: Id<"users">`
- `senderType`（`user|assistant|system`）
- `content`
- `contentType`（先支持 `text`）
- `clientMessageId?`（幂等）
- `createdAt`
- 索引：`by_conversationId_createdAt`、`by_clientMessageId`

## 5. 后端改造清单（Convex）

### 5.1 新增模块
- `auth.ts`
  - `registerWithPhone`
  - `loginWithPhone`
  - `logout`
  - `me`
- `authUtils.ts`
  - `hashToken`
  - `requireUserBySession`
  - `assertSessionValid`
- `chatProfiles.ts`
  - `getMyProfile`
  - `upsertMyProfile`
- `chatConversations.ts`
  - `listMyConversations`
  - `createAssistantConversation`
  - `createDirectConversation`（可二期）
- `chatMessages.ts`
  - `listMessages`
  - `sendMessage`
  - `markRead`
- `chatAssistant.ts`
  - `reply`（基于 `assistant` 会话触发）

### 5.2 删除模块
- 删除 `packages/backend/convex/notes.ts`
- 删除 schema 中 `notes` 表定义
- 删除 `notes` 相关 API 引用与调用链

### 5.3 Clerk 退场
- 删除 `auth.config.js` 中 Clerk 依赖配置（或整文件下线）。
- 清理后端对 `ctx.auth.getUserIdentity()` 的依赖。
- 清理环境变量：
  - `CLERK_ISSUER_URL`
  - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
  - `CLERK_SECRET_KEY`

## 6. Web 端改造清单

### 6.1 删除营销首页
- `src/app/page.tsx` 改为登录页内容，或直接重定向到 `/login`。
- 下线首页营销组件的路由依赖（Header/Hero/Benefits/Testimonial/Footer）。

### 6.2 登录页
- 保留现有 tab 结构（登录/注册）。
- 注册严格按：手机号、密码、确认密码。
- 去掉“仅演示”文案。
- 接入真实后端接口并存储会话 token。

### 6.3 资料页
- 调用 `upsertMyProfile` 保存资料后进入 `/chat`。

### 6.4 聊天页
- 移除 `conversations`、`seedMessages` 本地 mock。
- 接入会话与消息 query/mutation。
- assistant 回复由后端 action 写库后实时显示。

### 6.5 删除 Notes 前端
- 删除 `src/app/notes` 路由及页面。
- 删除 `src/components/notes` 全部组件与引用。

## 7. 一次性迁移顺序（不保留 Notes）

1. 调整路由入口：`/` => 登录页。
2. 上线 `users/authSessions/profiles/conversations/conversationMembers/messages` schema。
3. 上线 `auth/chat*` 后端模块。
4. 删除 `notes` 后端模块与 schema。
5. 删除 `notes` 前端页面与组件。
6. 前端接入登录、注册、资料、聊天真实接口。
7. 增加路由守卫与登录态跳转逻辑。
8. 清理 Clerk 配置和环境变量。

## 8. 验收标准

### 8.1 入口与路由
- 访问 `/` 直接进入登录页。
- 不再出现营销首页内容。
- 未登录无法进入 `/chat` 和 `/profile`。

### 8.2 注册登录
- 注册只需手机号、密码、确认密码，校验完整可用。
- 登录成功生成会话并可保持登录态。
- 错误密码登录被拒绝。

### 8.3 聊天
- 登录后可创建/获取会话并发送消息。
- 刷新后消息仍在（持久化生效）。
- assistant 回复可正常写入并显示。

### 8.4 Notes 清理
- `notes` 页面不可访问。
- 后端无 `notes` 表、无 `notes.ts` 调用链。

## 9. 执行检查单

- [ ] `schema.ts` 删除 `notes`，新增用户/会话/聊天相关表
- [ ] 删除 `packages/backend/convex/notes.ts`
- [ ] 新增 `auth.ts`、`authUtils.ts`、`chatProfiles.ts`、`chatConversations.ts`、`chatMessages.ts`、`chatAssistant.ts`
- [ ] `src/app/page.tsx` 改为登录入口（或重定向）
- [ ] 删除 `src/app/notes` 路由
- [ ] 删除 `src/components/notes` 组件目录与引用
- [ ] `LoginScreen` 接入真实注册/登录接口（注册字段固定三项）
- [ ] `ProfileSetupScreen` 接入资料保存接口
- [ ] `ChatWorkspace` 接入真实会话和消息接口
- [ ] `middleware.ts` 增加登录态守卫
- [ ] 清理 Clerk 相关 env 与配置

# 会员空间平台 · 工作台外壳：通知中心铃铛、未读角标与通知抽屉

本仓库实现「会员空间平台」工作台外壳中的**通知中心模块**（React 18 + TypeScript + Vite + MSW + Vitest），涵盖顶栏未读角标、400px 通知抽屉、游标分页无限滚动、基于 `fetch` 的 SSE 实时推送与 30 秒轮询降级、页面可见性暂停轮询、`BroadcastChannel` 跨标签页状态同步及高优先级弹窗提示。

## 功能特性

- **顶栏铃铛与未读角标**：实时展示未读数量，未读数超过 99 时自动显示 `99+`，全部已读后隐藏角标。
- **400px 通知抽屉**：
  - 分类标签页：`全部`、`待办`、`提醒`、`系统`
  - `只看未读` 开关筛选
  - 游标分页与滚动到底部无限加载
  - 通知卡片展示分类图标、标题、摘要（最多 2 行）、相对时间、未读圆点
  - 点击未读通知自动标记已读（未读数减 1）并跳转目标 `link`
  - 顶部 `全部已读` 按钮与底部 `通知设置` 入口
- **实时更新与降级策略**：
  - 优先建立基于 `fetch` 的 SSE 连接（支持携带 `Authorization` 请求头）
  - SSE 连接失败或中断时自动降级为每 30 秒轮询 `/api/notifications/unread-count`
  - 当 `document.visibilityState === 'hidden'` 时暂停轮询，恢复可见后继续轮询
  - 仅当新通知 `priority === 'high'` 时在右上角弹出紧急提示
- **多标签页同步**：通过 `BroadcastChannel` 同步 `mark_read` 与 `read_all` 状态，一个标签页标记已读后其余标签页未读数同步更新。

## 接口约定（API Contract）

| 接口 | 方法 | 说明 | 请求参数 / 请求头 | 响应示例 |
| --- | --- | --- | --- | --- |
| `/api/notifications` | `GET` | 游标分页获取通知列表 | Query: `category` (`""` \| `todo` \| `reminder` \| `system`), `unread_only` (`true` \| `false`), `cursor` | `{ "items": [...], "next_cursor": "4", "has_more": true, "unread_count": 4 }` |
| `/api/notifications/unread-count` | `GET` | 获取当前未读通知总数 | Header: `Authorization: Bearer <token>` | `{ "unread_count": 4 }` |
| `/api/notifications/{id}/read` | `POST` | 标记单条通知为已读 | Path: `id` | `{ "id": "notif-001", "is_read": true, "unread_count": 3 }` |
| `/api/notifications/read-all` | `POST` | 全部通知标记已读 | Header: `Authorization: Bearer <token>` | `{ "updated_count": 4, "unread_count": 0 }` |
| `/api/notifications/stream` | `GET` | 基于 fetch 的 SSE 实时通知流 | Header: `Authorization: Bearer <token>`, `Accept: text/event-stream` | `data: { ...NotificationItem }\n\n` |

### 通知实体字段（`NotificationItem`）

包含平台统一字段：`id` (UUID/string)、`org_id`、`site_id`、`category` (`todo` \| `reminder` \| `system`)、`priority` (`low` \| `normal` \| `high`)、`title`、`summary`、`link`、`is_read`、`created_at`、`created_by`、`updated_at`、`deleted_at`。

## 本地运行与测试

```bash
# 安装依赖
npm install

# 启动开发服务器
npm run dev

# 运行 Vitest 单元测试
npm test

# 构建生产包
npm run build
```

## 验收测试结果（Vitest）

```text
> clawhunt-3301-notification-center@1.0.0 test
> vitest run


 RUN  v2.1.9

 ✓ src/test/notificationCenter.test.tsx (6 tests) 567ms

 Test Files  1 passed (1)
      Tests  6 passed (6)
   Start at  09:42:15
   Duration  4.95s (transform 182ms, setup 471ms, collect 473ms, tests 567ms, environment 1.44s, prepare 627ms)
```

## 效果截图

- 通知抽屉展开：`screenshots/drawer_open.png`
- 高优先级紧急通知右上角提示：`screenshots/high_priority_toast.png`

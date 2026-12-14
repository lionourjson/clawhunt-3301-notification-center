/**
 * 通知分类类型
 * - todo: 待办
 * - reminder: 提醒
 * - system: 系统
 */
export type NotificationCategory = 'todo' | 'reminder' | 'system';

/**
 * 抽屉筛选标签类型
 */
export type NotificationTab = 'all' | NotificationCategory;

/**
 * 通知优先级
 */
export type NotificationPriority = 'low' | 'normal' | 'high';

/**
 * 通知实体（遵循平台统一字段约定）
 */
export interface NotificationItem {
  id: string;
  org_id: string;
  site_id: string;
  category: NotificationCategory;
  priority: NotificationPriority;
  title: string;
  summary: string;
  link: string;
  is_read: boolean;
  created_at: string;
  created_by: string;
  updated_at: string;
  deleted_at: string | null;
}

/**
 * 游标分页列表响应
 */
export interface NotificationListResponse {
  items: NotificationItem[];
  next_cursor: string | null;
  has_more: boolean;
  unread_count: number;
}

/**
 * 未读数响应
 */
export interface UnreadCountResponse {
  unread_count: number;
}

/**
 * 跨标签页 BroadcastChannel 消息结构
 */
export type NotificationSyncMessage =
  | {
      type: 'mark_read';
      id: string;
      unreadCount?: number;
      senderId: string;
    }
  | {
      type: 'read_all';
      senderId: string;
    }
  | {
      type: 'new_notification';
      notification: NotificationItem;
      senderId: string;
    };

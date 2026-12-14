import type {
  NotificationListResponse,
  NotificationTab,
  UnreadCountResponse,
} from '../types/notification';

export interface FetchNotificationsParams {
  category?: NotificationTab;
  unreadOnly?: boolean;
  cursor?: string | null;
  token?: string;
}

function buildAuthHeaders(token?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

/**
 * 获取游标分页通知列表
 * GET /api/notifications?category=&unread_only=&cursor=
 */
export async function fetchNotifications(
  params: FetchNotificationsParams = {},
): Promise<NotificationListResponse> {
  const search = new URLSearchParams();
  const category = params.category && params.category !== 'all' ? params.category : '';
  search.set('category', category);
  search.set('unread_only', String(Boolean(params.unreadOnly)));
  search.set('cursor', params.cursor ?? '');

  const response = await fetch(`/api/notifications?${search.toString()}`, {
    method: 'GET',
    headers: buildAuthHeaders(params.token),
  });

  if (!response.ok) {
    throw new Error(`获取通知列表失败 (${response.status})`);
  }

  return (await response.json()) as NotificationListResponse;
}

/**
 * 获取当前未读通知数
 * GET /api/notifications/unread-count
 */
export async function fetchUnreadCount(token?: string): Promise<UnreadCountResponse> {
  const response = await fetch('/api/notifications/unread-count', {
    method: 'GET',
    headers: buildAuthHeaders(token),
  });

  if (!response.ok) {
    throw new Error(`获取未读数失败 (${response.status})`);
  }

  return (await response.json()) as UnreadCountResponse;
}

/**
 * 标记单条通知为已读
 * POST /api/notifications/{id}/read
 */
export async function markNotificationRead(
  id: string,
  token?: string,
): Promise<{ id: string; is_read: boolean; unread_count?: number }> {
  const response = await fetch(`/api/notifications/${encodeURIComponent(id)}/read`, {
    method: 'POST',
    headers: buildAuthHeaders(token),
  });

  if (!response.ok) {
    throw new Error(`标记已读失败 (${response.status})`);
  }

  return (await response.json()) as { id: string; is_read: boolean; unread_count?: number };
}

/**
 * 全部通知标记已读
 * POST /api/notifications/read-all
 */
export async function markAllNotificationsRead(
  token?: string,
): Promise<{ updated_count: number; unread_count: number }> {
  const response = await fetch('/api/notifications/read-all', {
    method: 'POST',
    headers: buildAuthHeaders(token),
  });

  if (!response.ok) {
    throw new Error(`全部已读失败 (${response.status})`);
  }

  return (await response.json()) as { updated_count: number; unread_count: number };
}

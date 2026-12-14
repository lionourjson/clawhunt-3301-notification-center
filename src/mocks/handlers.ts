import { http, HttpResponse } from 'msw';
import type { NotificationItem } from '../types/notification';
import { createMockNotifications } from './data';

export interface MockNotificationDb {
  items: NotificationItem[];
  unreadCountOverride: number | null;
}

export function createMockDb(
  initialItems: NotificationItem[] = createMockNotifications(),
  unreadCountOverride: number | null = null,
): MockNotificationDb {
  return {
    items: initialItems.map((item) => ({ ...item })),
    unreadCountOverride,
  };
}

function computeUnreadCount(db: MockNotificationDb): number {
  if (db.unreadCountOverride !== null) {
    return db.unreadCountOverride;
  }
  return db.items.filter((item) => !item.is_read && item.deleted_at === null).length;
}

export function createNotificationHandlers(db: MockNotificationDb = createMockDb()) {
  const PAGE_SIZE = 4;

  return [
    // GET /api/notifications?category=&unread_only=&cursor=
    http.get('/api/notifications', ({ request }) => {
      const url = new URL(request.url);
      const category = url.searchParams.get('category') || '';
      const unreadOnly = url.searchParams.get('unread_only') === 'true';
      const cursor = url.searchParams.get('cursor') || '';

      let filtered = db.items.filter((item) => item.deleted_at === null);
      if (category && category !== 'all') {
        filtered = filtered.filter((item) => item.category === category);
      }
      if (unreadOnly) {
        filtered = filtered.filter((item) => !item.is_read);
      }

      const startIndex = cursor ? Number.parseInt(cursor, 10) || 0 : 0;
      const pageItems = filtered.slice(startIndex, startIndex + PAGE_SIZE);
      const nextIndex = startIndex + pageItems.length;
      const hasMore = nextIndex < filtered.length;

      return HttpResponse.json({
        items: pageItems,
        next_cursor: hasMore ? String(nextIndex) : null,
        has_more: hasMore,
        unread_count: computeUnreadCount(db),
      });
    }),

    // GET /api/notifications/unread-count
    http.get('/api/notifications/unread-count', () => {
      return HttpResponse.json({
        unread_count: computeUnreadCount(db),
      });
    }),

    // POST /api/notifications/:id/read
    http.post('/api/notifications/:id/read', ({ params }) => {
      const id = String(params.id);
      const target = db.items.find((item) => item.id === id);

      if (target && !target.is_read) {
        target.is_read = true;
        target.updated_at = new Date().toISOString();
        if (db.unreadCountOverride !== null) {
          db.unreadCountOverride = Math.max(0, db.unreadCountOverride - 1);
        }
      }

      return HttpResponse.json({
        id,
        is_read: true,
        unread_count: computeUnreadCount(db),
      });
    }),

    // POST /api/notifications/read-all
    http.post('/api/notifications/read-all', () => {
      let updatedCount = 0;
      const nowIso = new Date().toISOString();
      for (const item of db.items) {
        if (!item.is_read) {
          item.is_read = true;
          item.updated_at = nowIso;
          updatedCount += 1;
        }
      }
      if (db.unreadCountOverride !== null) {
        db.unreadCountOverride = 0;
      }

      return HttpResponse.json({
        updated_count: updatedCount,
        unread_count: 0,
      });
    }),

    // GET /api/notifications/stream (默认返回一个可关闭的 SSE 流)
    http.get('/api/notifications/stream', () => {
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(': connected\n\n'));
        },
      });

      return new HttpResponse(stream, {
        status: 200,
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
        },
      });
    }),
  ];
}

export const handlers = createNotificationHandlers();

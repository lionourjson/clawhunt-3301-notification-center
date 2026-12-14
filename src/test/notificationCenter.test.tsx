import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { NotificationCenter } from '../components/NotificationCenter';
import { createMockNotifications } from '../mocks/data';
import { createMockDb, createNotificationHandlers } from '../mocks/handlers';
import { NotificationStore } from '../store/notificationStore';
import type { NotificationItem } from '../types/notification';

const db = createMockDb();
const server = setupServer(...createNotificationHandlers(db));

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
});

afterEach(() => {
  server.resetHandlers();
  const fresh = createMockDb();
  db.items = fresh.items;
  db.unreadCountOverride = null;
  vi.useRealTimers();
});

afterAll(() => {
  server.close();
});

/**
 * 内存级 BroadcastChannel 模拟实现，用于跨标签页同步测试
 */
class MockBroadcastChannel {
  private static channels = new Map<string, Set<MockBroadcastChannel>>();
  public readonly name: string;
  public onmessage: ((event: MessageEvent) => void) | null = null;
  private closed = false;

  constructor(name: string) {
    this.name = name;
    const set = MockBroadcastChannel.channels.get(name) ?? new Set();
    set.add(this);
    MockBroadcastChannel.channels.set(name, set);
  }

  postMessage(data: unknown): void {
    if (this.closed) return;
    const peers = MockBroadcastChannel.channels.get(this.name);
    if (!peers) return;
    for (const peer of peers) {
      if (peer !== this && !peer.closed && peer.onmessage) {
        peer.onmessage({ data } as MessageEvent);
      }
    }
  }

  close(): void {
    this.closed = true;
    MockBroadcastChannel.channels.get(this.name)?.delete(this);
  }

  static reset(): void {
    MockBroadcastChannel.channels.clear();
  }
}

describe('通知中心铃铛、未读角标与通知抽屉', () => {
  it('1. 未读数为 120 时角标显示 99+', async () => {
    db.unreadCountOverride = 120;
    const store = new NotificationStore({ token: 'test-token' });

    render(<NotificationCenter store={store} autoStartRealtime={false} />);
    await act(async () => {
      await store.refreshUnreadCount();
    });

    const badge = screen.getByTestId('notification-badge');
    expect(badge).toHaveTextContent('99+');
    store.destroy();
  });

  it('2. 点击未读通知后该条变为已读且未读数减 1', async () => {
    const store = new NotificationStore({ token: 'test-token' });
    const onNavigate = vi.fn();

    render(
      <NotificationCenter
        store={store}
        onNavigate={onNavigate}
        autoStartRealtime={false}
      />,
    );

    await act(async () => {
      await store.refreshUnreadCount();
    });
    expect(screen.getByTestId('notification-badge')).toHaveTextContent('4');

    fireEvent.click(screen.getByTestId('notification-bell'));

    const firstUnread = await screen.findByTestId('notification-item-notif-001');
    expect(firstUnread).toHaveAttribute('data-read', 'false');
    expect(screen.getByTestId('unread-dot-notif-001')).toBeInTheDocument();

    fireEvent.click(firstUnread);

    await waitFor(() => {
      expect(screen.getByTestId('notification-badge')).toHaveTextContent('3');
    });
    expect(onNavigate).toHaveBeenCalledWith('/workspace/approvals/notif-001');

    // 重新打开抽屉确认该条已标记为已读
    fireEvent.click(screen.getByTestId('notification-bell'));
    const updatedItem = await screen.findByTestId('notification-item-notif-001');
    expect(updatedItem).toHaveAttribute('data-read', 'true');
    expect(screen.queryByTestId('unread-dot-notif-001')).not.toBeInTheDocument();

    store.destroy();
  });

  it('3. SSE 连接失败后改为每 30 秒轮询（使用假定时器，且页面隐藏时暂停轮询）', async () => {
    vi.useFakeTimers();

    let pollCount = 0;
    server.use(
      http.get('/api/notifications/stream', () => {
        return new HttpResponse(null, { status: 503 });
      }),
      http.get('/api/notifications/unread-count', () => {
        pollCount += 1;
        return HttpResponse.json({ unread_count: 7 });
      }),
    );

    const store = new NotificationStore({
      token: 'jwt-abc',
      pollingIntervalMs: 30_000,
    });

    store.startRealtime();

    // 等待 fetch SSE 返回 503 并切换为轮询模式
    await vi.waitFor(() => {
      expect(store.getSnapshot().connectionMode).toBe('polling');
    });

    expect(pollCount).toBe(0);

    // 推进 30 秒触发第 1 次轮询
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(pollCount).toBe(1);
    expect(store.getSnapshot().unreadCount).toBe(7);

    // 再推进 30 秒触发第 2 次轮询
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(pollCount).toBe(2);

    // 模拟页面不可见时暂停轮询
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    });
    document.dispatchEvent(new Event('visibilitychange'));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(pollCount).toBe(2);

    // 恢复可见后继续 30 秒轮询
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
    document.dispatchEvent(new Event('visibilitychange'));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(pollCount).toBe(3);

    store.destroy();
  });

  it('4. 一个标签页标记已读后另一个标签页的未读数同步更新（模拟 BroadcastChannel）', async () => {
    MockBroadcastChannel.reset();
    const originalBC = globalThis.BroadcastChannel;
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);

    try {
      const tab1Store = new NotificationStore({
        token: 'tab1',
        initialUnreadCount: 4,
      });
      const tab2Store = new NotificationStore({
        token: 'tab2',
        initialUnreadCount: 4,
      });

      await tab1Store.loadInitial();
      await tab2Store.loadInitial();

      expect(tab1Store.getSnapshot().unreadCount).toBe(4);
      expect(tab2Store.getSnapshot().unreadCount).toBe(4);

      await tab1Store.markAsRead('notif-001');

      expect(tab1Store.getSnapshot().unreadCount).toBe(3);
      expect(tab2Store.getSnapshot().unreadCount).toBe(3);
      expect(
        tab2Store.getSnapshot().items.find((i) => i.id === 'notif-001')?.is_read,
      ).toBe(true);

      tab1Store.destroy();
      tab2Store.destroy();
    } finally {
      vi.stubGlobal('BroadcastChannel', originalBC);
      MockBroadcastChannel.reset();
    }
  });

  it('5. 只有 priority=high 的新通知会弹出提示', async () => {
    const normalItem: NotificationItem = {
      ...createMockNotifications()[1],
      id: 'sse-normal-1',
      priority: 'normal',
      title: '普通优先级通知',
    };
    const highItem: NotificationItem = {
      ...createMockNotifications()[0],
      id: 'sse-high-1',
      priority: 'high',
      title: '高优先级紧急通知',
    };

    let capturedAuth: string | null = null;
    server.use(
      http.get('/api/notifications/stream', ({ request }) => {
        capturedAuth = request.headers.get('Authorization');
        const encoder = new TextEncoder();
        const stream = new ReadableStream({
          start(controller) {
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify(normalItem)}\n\n`),
            );
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify(highItem)}\n\n`),
            );
            controller.close();
          },
        });
        return new HttpResponse(stream, {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream' },
        });
      }),
    );

    const store = new NotificationStore({ token: 'secret-jwt' });
    render(<NotificationCenter store={store} autoStartRealtime={true} />);

    await waitFor(() => {
      expect(screen.getByTestId('high-priority-toast-sse-high-1')).toBeInTheDocument();
    });

    expect(capturedAuth).toBe('Bearer secret-jwt');
    expect(screen.queryByTestId('high-priority-toast-sse-normal-1')).not.toBeInTheDocument();
    expect(store.getSnapshot().toasts).toHaveLength(1);
    expect(store.getSnapshot().unreadCount).toBe(2);

    store.destroy();
  });

  it('支持分类标签切换、只看未读筛选、全部已读与通知设置跳转', async () => {
    const store = new NotificationStore({ token: 'test-token' });
    const onNavigate = vi.fn();

    render(
      <NotificationCenter
        store={store}
        onNavigate={onNavigate}
        autoStartRealtime={false}
      />,
    );

    fireEvent.click(screen.getByTestId('notification-bell'));
    await screen.findByTestId('notification-item-notif-001');

    // 切换到「系统」标签页
    fireEvent.click(screen.getByTestId('tab-system'));
    await screen.findByTestId('notification-item-notif-003');
    expect(screen.queryByTestId('notification-item-notif-001')).not.toBeInTheDocument();

    // 开启「只看未读」
    fireEvent.click(screen.getByTestId('unread-only-toggle'));
    await waitFor(() => {
      expect(screen.queryByTestId('notification-item-notif-006')).not.toBeInTheDocument();
    });

    // 点击「通知设置」
    fireEvent.click(screen.getByTestId('notification-settings-link'));
    expect(onNavigate).toHaveBeenCalledWith('/settings/notifications');

    // 重新打开并点击「全部已读」
    fireEvent.click(screen.getByTestId('notification-bell'));
    fireEvent.click(screen.getByTestId('mark-all-read-btn'));
    await waitFor(() => {
      expect(screen.queryByTestId('notification-badge')).not.toBeInTheDocument();
    });

    store.destroy();
  });
});

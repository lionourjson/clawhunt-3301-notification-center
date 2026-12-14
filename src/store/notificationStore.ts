import { useSyncExternalStore } from 'react';
import {
  fetchNotifications,
  fetchUnreadCount,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/notificationApi';
import { connectNotificationStream } from '../services/sseClient';
import type {
  NotificationItem,
  NotificationSyncMessage,
  NotificationTab,
} from '../types/notification';

export const NOTIFICATION_CHANNEL_NAME = 'clawhunt_notifications_sync';
export const POLLING_INTERVAL_MS = 30_000;

export interface NotificationState {
  items: NotificationItem[];
  unreadCount: number;
  activeTab: NotificationTab;
  unreadOnly: boolean;
  nextCursor: string | null;
  hasMore: boolean;
  isLoading: boolean;
  isLoadingMore: boolean;
  isDrawerOpen: boolean;
  connectionMode: 'idle' | 'sse' | 'polling';
  toasts: NotificationItem[];
  error: string | null;
}

export interface NotificationStoreOptions {
  token?: string;
  initialUnreadCount?: number;
  pollingIntervalMs?: number;
  channelName?: string;
}

type Listener = () => void;

function createSenderId(): string {
  return `tab_${Math.random().toString(36).slice(2, 10)}_${Date.now()}`;
}

export class NotificationStore {
  private state: NotificationState;
  private listeners = new Set<Listener>();
  private readonly token?: string;
  private readonly pollingIntervalMs: number;
  private readonly channelName: string;
  private readonly senderId = createSenderId();

  private channel: BroadcastChannel | null = null;
  private sseAbortController: AbortController | null = null;
  private pollingTimer: ReturnType<typeof setInterval> | null = null;
  private isPollingActive = false;
  private visibilityHandler: (() => void) | null = null;
  private destroyed = false;

  constructor(options: NotificationStoreOptions = {}) {
    this.token = options.token;
    this.pollingIntervalMs = options.pollingIntervalMs ?? POLLING_INTERVAL_MS;
    this.channelName = options.channelName ?? NOTIFICATION_CHANNEL_NAME;

    this.state = {
      items: [],
      unreadCount: options.initialUnreadCount ?? 0,
      activeTab: 'all',
      unreadOnly: false,
      nextCursor: null,
      hasMore: false,
      isLoading: false,
      isLoadingMore: false,
      isDrawerOpen: false,
      connectionMode: 'idle',
      toasts: [],
      error: null,
    };

    this.initBroadcastChannel();
  }

  public getSnapshot = (): NotificationState => this.state;

  public subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private setState(partial: Partial<NotificationState>): void {
    this.state = { ...this.state, ...partial };
    for (const listener of this.listeners) {
      listener();
    }
  }

  private initBroadcastChannel(): void {
    if (typeof BroadcastChannel === 'undefined') {
      return;
    }

    try {
      this.channel = new BroadcastChannel(this.channelName);
      this.channel.onmessage = (event: MessageEvent<NotificationSyncMessage>) => {
        const msg = event.data;
        if (!msg || msg.senderId === this.senderId) {
          return;
        }

        if (msg.type === 'mark_read') {
          let wasUnreadInLocal = false;
          const nextItems = this.state.items.map((item) => {
            if (item.id === msg.id) {
              if (!item.is_read) {
                wasUnreadInLocal = true;
              }
              return { ...item, is_read: true };
            }
            return item;
          });

          const nextUnread =
            typeof msg.unreadCount === 'number'
              ? msg.unreadCount
              : wasUnreadInLocal
                ? Math.max(0, this.state.unreadCount - 1)
                : Math.max(0, this.state.unreadCount - 1);

          this.setState({
            items: nextItems,
            unreadCount: nextUnread,
          });
        } else if (msg.type === 'read_all') {
          this.setState({
            items: this.state.items.map((item) => ({ ...item, is_read: true })),
            unreadCount: 0,
          });
        } else if (msg.type === 'new_notification') {
          this.handleIncomingNotification(msg.notification, false);
        }
      };
    } catch {
      this.channel = null;
    }
  }

  private postSyncMessage(message: NotificationSyncMessage): void {
    try {
      this.channel?.postMessage(message);
    } catch {
      // 忽略通道已关闭等异常
    }
  }

  public openDrawer(): void {
    this.setState({ isDrawerOpen: true });
    if (this.state.items.length === 0 && !this.state.isLoading) {
      void this.loadInitial();
    }
  }

  public closeDrawer(): void {
    this.setState({ isDrawerOpen: false });
  }

  public toggleDrawer(): void {
    if (this.state.isDrawerOpen) {
      this.closeDrawer();
    } else {
      this.openDrawer();
    }
  }

  public setTab(tab: NotificationTab): void {
    if (this.state.activeTab === tab) {
      return;
    }
    this.setState({ activeTab: tab, items: [], nextCursor: null, hasMore: false });
    void this.loadInitial();
  }

  public setUnreadOnly(unreadOnly: boolean): void {
    if (this.state.unreadOnly === unreadOnly) {
      return;
    }
    this.setState({ unreadOnly, items: [], nextCursor: null, hasMore: false });
    void this.loadInitial();
  }

  public async loadInitial(): Promise<void> {
    this.setState({ isLoading: true, error: null });
    try {
      const data = await fetchNotifications({
        category: this.state.activeTab,
        unreadOnly: this.state.unreadOnly,
        cursor: null,
        token: this.token,
      });

      this.setState({
        items: data.items,
        nextCursor: data.next_cursor,
        hasMore: data.has_more,
        unreadCount: data.unread_count,
        isLoading: false,
      });
    } catch (err) {
      this.setState({
        isLoading: false,
        error: err instanceof Error ? err.message : '加载通知失败',
      });
    }
  }

  public async loadMore(): Promise<void> {
    if (!this.state.hasMore || this.state.isLoadingMore || !this.state.nextCursor) {
      return;
    }

    this.setState({ isLoadingMore: true });
    try {
      const data = await fetchNotifications({
        category: this.state.activeTab,
        unreadOnly: this.state.unreadOnly,
        cursor: this.state.nextCursor,
        token: this.token,
      });

      const existingIds = new Set(this.state.items.map((item) => item.id));
      const merged = [
        ...this.state.items,
        ...data.items.filter((item) => !existingIds.has(item.id)),
      ];

      this.setState({
        items: merged,
        nextCursor: data.next_cursor,
        hasMore: data.has_more,
        unreadCount: data.unread_count,
        isLoadingMore: false,
      });
    } catch (err) {
      this.setState({
        isLoadingMore: false,
        error: err instanceof Error ? err.message : '加载更多通知失败',
      });
    }
  }

  public async refreshUnreadCount(): Promise<void> {
    try {
      const data = await fetchUnreadCount(this.token);
      this.setState({ unreadCount: data.unread_count });
    } catch {
      // 轮询失败时保持当前未读数，等待下次轮询
    }
  }

  public async markAsRead(id: string): Promise<void> {
    const target = this.state.items.find((item) => item.id === id);
    const wasUnread = target ? !target.is_read : true;
    const optimisticUnread = wasUnread
      ? Math.max(0, this.state.unreadCount - 1)
      : this.state.unreadCount;

    const updatedItems = this.state.items
      .map((item) => (item.id === id ? { ...item, is_read: true } : item))
      .filter((item) => !(this.state.unreadOnly && item.id === id));

    this.setState({
      items: updatedItems,
      unreadCount: optimisticUnread,
    });

    this.postSyncMessage({
      type: 'mark_read',
      id,
      unreadCount: optimisticUnread,
      senderId: this.senderId,
    });

    try {
      const res = await markNotificationRead(id, this.token);
      if (typeof res.unread_count === 'number') {
        this.setState({ unreadCount: res.unread_count });
      }
    } catch (err) {
      this.setState({
        error: err instanceof Error ? err.message : '标记已读失败',
      });
    }
  }

  public async markAllAsRead(): Promise<void> {
    const updatedItems = this.state.unreadOnly
      ? []
      : this.state.items.map((item) => ({ ...item, is_read: true }));

    this.setState({
      items: updatedItems,
      unreadCount: 0,
    });

    this.postSyncMessage({
      type: 'read_all',
      senderId: this.senderId,
    });

    try {
      await markAllNotificationsRead(this.token);
    } catch (err) {
      this.setState({
        error: err instanceof Error ? err.message : '全部已读失败',
      });
    }
  }

  public handleIncomingNotification(
    notification: NotificationItem,
    broadcast = false,
    suppressToast = false,
  ): void {
    const exists = this.state.items.some((item) => item.id === notification.id);
    if (exists) {
      return;
    }

    const matchesCategory =
      this.state.activeTab === 'all' || notification.category === this.state.activeTab;
    const matchesUnread = !this.state.unreadOnly || !notification.is_read;

    const nextItems =
      matchesCategory && matchesUnread
        ? [notification, ...this.state.items]
        : this.state.items;

    const nextUnread = notification.is_read
      ? this.state.unreadCount
      : this.state.unreadCount + 1;

    // 仅 priority === 'high' 的新通知会弹出右上角提示
    const nextToasts =
      !suppressToast && notification.priority === 'high'
        ? [notification, ...this.state.toasts].slice(0, 3)
        : this.state.toasts;

    this.setState({
      items: nextItems,
      unreadCount: nextUnread,
      toasts: nextToasts,
    });

    if (broadcast) {
      this.postSyncMessage({
        type: 'new_notification',
        notification,
        senderId: this.senderId,
      });
    }
  }

  public dismissToast(id: string): void {
    this.setState({
      toasts: this.state.toasts.filter((toast) => toast.id !== id),
    });
  }

  public startRealtime(): void {
    if (this.destroyed) {
      return;
    }

    this.stopPolling();
    this.sseAbortController?.abort();
    const controller = new AbortController();
    this.sseAbortController = controller;

    this.setState({ connectionMode: 'sse' });

    void connectNotificationStream({
      token: this.token,
      signal: controller.signal,
      onMessage: (notification) => {
        this.handleIncomingNotification(notification, true);
      },
      onError: () => {
        if (!this.destroyed && !controller.signal.aborted) {
          this.fallbackToPolling();
        }
      },
    });
  }

  private fallbackToPolling(): void {
    if (this.destroyed) {
      return;
    }

    this.setState({ connectionMode: 'polling' });
    this.isPollingActive = true;
    this.setupVisibilityListener();

    if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
      this.startPollingTimer();
    }
  }

  private startPollingTimer(): void {
    if (this.pollingTimer !== null) {
      return;
    }
    this.pollingTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      void this.refreshUnreadCount();
    }, this.pollingIntervalMs);
  }

  private clearPollingTimer(): void {
    if (this.pollingTimer !== null) {
      clearInterval(this.pollingTimer);
      this.pollingTimer = null;
    }
  }

  private stopPolling(): void {
    this.isPollingActive = false;
    this.clearPollingTimer();
    if (this.visibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
      this.visibilityHandler = null;
    }
  }

  private setupVisibilityListener(): void {
    if (this.visibilityHandler || typeof document === 'undefined') {
      return;
    }

    this.visibilityHandler = () => {
      if (!this.isPollingActive || this.destroyed) {
        return;
      }
      if (document.visibilityState === 'hidden') {
        this.clearPollingTimer();
      } else {
        this.startPollingTimer();
      }
    };

    document.addEventListener('visibilitychange', this.visibilityHandler);
  }

  public destroy(): void {
    this.destroyed = true;
    this.sseAbortController?.abort();
    this.sseAbortController = null;
    this.stopPolling();
    try {
      this.channel?.close();
    } catch {
      // 忽略关闭异常
    }
    this.channel = null;
    this.listeners.clear();
  }
}

export function useNotificationStore(store: NotificationStore): NotificationState {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}

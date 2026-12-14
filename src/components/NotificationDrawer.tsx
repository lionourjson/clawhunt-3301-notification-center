import React, { useCallback, useRef } from 'react';
import type { NotificationItem, NotificationTab } from '../types/notification';
import { formatRelativeTime } from '../utils/time';
import { CategoryIcon } from './CategoryIcon';

export interface NotificationDrawerProps {
  isOpen: boolean;
  items: NotificationItem[];
  unreadCount: number;
  activeTab: NotificationTab;
  unreadOnly: boolean;
  hasMore: boolean;
  isLoading: boolean;
  isLoadingMore: boolean;
  onClose: () => void;
  onTabChange: (tab: NotificationTab) => void;
  onToggleUnreadOnly: (unreadOnly: boolean) => void;
  onMarkAllRead: () => void;
  onItemClick: (item: NotificationItem) => void;
  onLoadMore: () => void;
  onNavigateSettings: () => void;
}

const TABS: Array<{ key: NotificationTab; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'todo', label: '待办' },
  { key: 'reminder', label: '提醒' },
  { key: 'system', label: '系统' },
];

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({
  isOpen,
  items,
  unreadCount,
  activeTab,
  unreadOnly,
  hasMore,
  isLoading,
  isLoadingMore,
  onClose,
  onTabChange,
  onToggleUnreadOnly,
  onMarkAllRead,
  onItemClick,
  onLoadMore,
  onNavigateSettings,
}) => {
  const listRef = useRef<HTMLDivElement | null>(null);

  const handleScroll = useCallback(() => {
    const el = listRef.current;
    if (!el || !hasMore || isLoadingMore) {
      return;
    }
    const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceToBottom < 60) {
      onLoadMore();
    }
  }, [hasMore, isLoadingMore, onLoadMore]);

  if (!isOpen) {
    return null;
  }

  return (
    <div className="nc-drawer-backdrop" onClick={onClose} data-testid="notification-drawer-backdrop">
      <aside
        className="nc-drawer"
        role="dialog"
        aria-label="通知中心"
        data-testid="notification-drawer"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="nc-drawer-header">
          <div className="nc-drawer-title-row">
            <h2 className="nc-drawer-title">通知中心</h2>
            {unreadCount > 0 && (
              <span className="nc-drawer-unread-pill">{unreadCount} 条未读</span>
            )}
          </div>
          <div className="nc-drawer-actions">
            <button
              type="button"
              className="nc-text-btn"
              onClick={onMarkAllRead}
              disabled={unreadCount === 0}
              data-testid="mark-all-read-btn"
            >
              全部已读
            </button>
            <button
              type="button"
              className="nc-close-btn"
              onClick={onClose}
              aria-label="关闭通知抽屉"
            >
              ✕
            </button>
          </div>
        </header>

        <div className="nc-drawer-toolbar">
          <div className="nc-tabs" role="tablist" aria-label="通知分类">
            {TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.key}
                className={`nc-tab ${activeTab === tab.key ? 'nc-tab--active' : ''}`}
                onClick={() => onTabChange(tab.key)}
                data-testid={`tab-${tab.key}`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <label className="nc-unread-toggle">
            <input
              type="checkbox"
              checked={unreadOnly}
              onChange={(e) => onToggleUnreadOnly(e.target.checked)}
              data-testid="unread-only-toggle"
            />
            <span>只看未读</span>
          </label>
        </div>

        <div
          ref={listRef}
          className="nc-list"
          onScroll={handleScroll}
          data-testid="notification-list"
        >
          {isLoading ? (
            <div className="nc-empty">正在加载通知...</div>
          ) : items.length === 0 ? (
            <div className="nc-empty">暂无通知</div>
          ) : (
            <>
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`nc-item ${item.is_read ? 'nc-item--read' : 'nc-item--unread'}`}
                  onClick={() => onItemClick(item)}
                  data-testid={`notification-item-${item.id}`}
                  data-read={String(item.is_read)}
                >
                  <div className="nc-item-icon">
                    <CategoryIcon category={item.category} />
                  </div>
                  <div className="nc-item-body">
                    <div className="nc-item-top">
                      <span className="nc-item-title">{item.title}</span>
                      <span className="nc-item-time">{formatRelativeTime(item.created_at)}</span>
                    </div>
                    <p className="nc-item-summary">{item.summary}</p>
                  </div>
                  {!item.is_read && (
                    <span
                      className="nc-unread-dot"
                      aria-label="未读"
                      data-testid={`unread-dot-${item.id}`}
                    />
                  )}
                </button>
              ))}

              {hasMore && (
                <div className="nc-load-more">
                  <button
                    type="button"
                    className="nc-load-more-btn"
                    onClick={onLoadMore}
                    disabled={isLoadingMore}
                  >
                    {isLoadingMore ? '加载中...' : '加载更多'}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        <footer className="nc-drawer-footer">
          <a
            href="#/settings/notifications"
            className="nc-settings-link"
            data-testid="notification-settings-link"
            onClick={(e) => {
              e.preventDefault();
              onNavigateSettings();
            }}
          >
            通知设置
          </a>
        </footer>
      </aside>
    </div>
  );
};

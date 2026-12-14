import React, { useEffect } from 'react';
import { NotificationStore, useNotificationStore } from '../store/notificationStore';
import type { NotificationItem } from '../types/notification';
import { HighPriorityToast } from './HighPriorityToast';
import { NotificationBell } from './NotificationBell';
import { NotificationDrawer } from './NotificationDrawer';

export interface NotificationCenterProps {
  store: NotificationStore;
  onNavigate?: (link: string) => void;
  autoStartRealtime?: boolean;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  store,
  onNavigate,
  autoStartRealtime = true,
}) => {
  const state = useNotificationStore(store);

  useEffect(() => {
    if (autoStartRealtime) {
      store.startRealtime();
    }
  }, [store, autoStartRealtime]);

  const handleItemClick = (item: NotificationItem) => {
    if (!item.is_read) {
      void store.markAsRead(item.id);
    }
    store.closeDrawer();
    onNavigate?.(item.link);
  };

  const handleToastClick = (item: NotificationItem) => {
    if (!item.is_read) {
      void store.markAsRead(item.id);
    }
    store.dismissToast(item.id);
    onNavigate?.(item.link);
  };

  const handleNavigateSettings = () => {
    store.closeDrawer();
    onNavigate?.('/settings/notifications');
  };

  return (
    <>
      <NotificationBell
        unreadCount={state.unreadCount}
        isOpen={state.isDrawerOpen}
        onClick={() => store.toggleDrawer()}
      />

      <NotificationDrawer
        isOpen={state.isDrawerOpen}
        items={state.items}
        unreadCount={state.unreadCount}
        activeTab={state.activeTab}
        unreadOnly={state.unreadOnly}
        hasMore={state.hasMore}
        isLoading={state.isLoading}
        isLoadingMore={state.isLoadingMore}
        onClose={() => store.closeDrawer()}
        onTabChange={(tab) => store.setTab(tab)}
        onToggleUnreadOnly={(val) => store.setUnreadOnly(val)}
        onMarkAllRead={() => void store.markAllAsRead()}
        onItemClick={handleItemClick}
        onLoadMore={() => void store.loadMore()}
        onNavigateSettings={handleNavigateSettings}
      />

      <HighPriorityToast
        toasts={state.toasts}
        onDismiss={(id) => store.dismissToast(id)}
        onClickToast={handleToastClick}
      />
    </>
  );
};

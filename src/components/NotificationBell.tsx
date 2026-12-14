import React from 'react';
import { formatUnreadBadge } from '../utils/time';
import { BellSvg } from './CategoryIcon';

export interface NotificationBellProps {
  unreadCount: number;
  isOpen: boolean;
  onClick: () => void;
}

export const NotificationBell: React.FC<NotificationBellProps> = ({
  unreadCount,
  isOpen,
  onClick,
}) => {
  const badgeText = formatUnreadBadge(unreadCount);

  return (
    <button
      type="button"
      className={`nc-bell-btn ${isOpen ? 'nc-bell-btn--active' : ''}`}
      onClick={onClick}
      aria-label="打开通知中心"
      aria-expanded={isOpen}
      data-testid="notification-bell"
    >
      <BellSvg />
      {badgeText && (
        <span
          className="nc-bell-badge"
          data-testid="notification-badge"
          aria-label={`未读通知 ${badgeText}`}
        >
          {badgeText}
        </span>
      )}
    </button>
  );
};

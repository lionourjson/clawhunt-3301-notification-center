/**
 * 将 ISO 时间字符串格式化为中文相对时间
 */
export function formatRelativeTime(isoString: string, now = Date.now()): string {
  const timestamp = new Date(isoString).getTime();
  if (Number.isNaN(timestamp)) {
    return '';
  }

  const diffSeconds = Math.max(0, Math.floor((now - timestamp) / 1000));

  if (diffSeconds < 60) {
    return '刚刚';
  }

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) {
    return `${diffMinutes} 分钟前`;
  }

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours} 小时前`;
  }

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) {
    return `${diffDays} 天前`;
  }

  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths < 12) {
    return `${diffMonths} 个月前`;
  }

  const diffYears = Math.floor(diffMonths / 12);
  return `${diffYears} 年前`;
}

/**
 * 格式化角标未读数：超过 99 显示 99+
 */
export function formatUnreadBadge(count: number): string {
  if (count <= 0) {
    return '';
  }
  if (count > 99) {
    return '99+';
  }
  return String(count);
}

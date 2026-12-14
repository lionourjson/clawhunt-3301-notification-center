import type { NotificationItem } from '../types/notification';

export interface SseClientOptions {
  url?: string;
  token?: string;
  onMessage: (notification: NotificationItem) => void;
  onOpen?: () => void;
  onError: (error: Error) => void;
  signal?: AbortSignal;
}

/**
 * 解析单段 SSE 事件文本，提取 data 字段中的 JSON 通知对象
 */
export function parseSseEventBlock(block: string): NotificationItem | null {
  const lines = block.split(/\r?\n/);
  const dataLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trimStart());
    }
  }

  if (dataLines.length === 0) {
    return null;
  }

  const raw = dataLines.join('\n').trim();
  if (!raw || raw === '[DONE]') {
    return null;
  }

  try {
    return JSON.parse(raw) as NotificationItem;
  } catch {
    return null;
  }
}

/**
 * 基于 fetch 的 SSE 客户端（支持携带 Authorization 请求头）
 */
export async function connectNotificationStream(options: SseClientOptions): Promise<void> {
  const url = options.url ?? '/api/notifications/stream';
  const headers: Record<string, string> = {
    Accept: 'text/event-stream',
  };

  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers,
      signal: options.signal,
    });

    if (!response.ok || !response.body) {
      throw new Error(`SSE 连接失败 (${response.status})`);
    }

    options.onOpen?.();

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        break;
      }

      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? '';

      for (const block of blocks) {
        const parsed = parseSseEventBlock(block);
        if (parsed) {
          options.onMessage(parsed);
        }
      }
    }

    // 处理流结束时残留的缓冲数据
    if (buffer.trim().length > 0) {
      const parsed = parseSseEventBlock(buffer);
      if (parsed) {
        options.onMessage(parsed);
      }
    }
  } catch (err) {
    if (options.signal?.aborted) {
      return;
    }
    const error = err instanceof Error ? err : new Error(String(err));
    options.onError(error);
  }
}

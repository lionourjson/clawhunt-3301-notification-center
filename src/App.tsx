import React, { useEffect, useMemo, useState } from 'react';
import { NotificationCenter } from './components/NotificationCenter';
import { createMockNotifications } from './mocks/data';
import { NotificationStore, useNotificationStore } from './store/notificationStore';
import type { NotificationItem } from './types/notification';

function createDemoNotification(priority: 'high' | 'normal'): NotificationItem {
  const nowIso = new Date().toISOString();
  const id = `demo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  if (priority === 'high') {
    return {
      id,
      org_id: 'org-demo-001',
      site_id: 'site-demo-001',
      category: 'todo',
      priority: 'high',
      title: '紧急待办：会员企业重点商机审批超时预警',
      summary: '「华东区精密制造供应链对接」项目已进入最后 30 分钟确认窗口，请立即前往工作台审批处理。',
      link: '/workspace/approvals/urgent',
      is_read: false,
      created_at: nowIso,
      created_by: 'sla-monitor',
      updated_at: nowIso,
      deleted_at: null,
    };
  }
  return {
    id,
    org_id: 'org-demo-001',
    site_id: 'site-demo-001',
    category: 'reminder',
    priority: 'normal',
    title: '普通提醒：周度运营简报已生成',
    summary: '本周会员空间入驻率与商机转化统计报告已归档，可随时在驾驶舱查看。',
    link: '/dashboard/weekly',
    is_read: false,
    created_at: nowIso,
    created_by: 'report-bot',
    updated_at: nowIso,
    deleted_at: null,
  };
}

export const App: React.FC = () => {
  const [currentRoute, setCurrentRoute] = useState<string>('/workspace/home');

  const demoParam = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('demo') ?? '';
  }, []);

  const store = useMemo(() => {
    return new NotificationStore({
      token: 'demo-workbench-token',
      initialUnreadCount: 4,
    });
  }, []);

  const state = useNotificationStore(store);

  useEffect(() => {
    // 预置演示数据，确保无后端时工作台预览可交互
    const mockItems = createMockNotifications();
    // 通过内部批量注入演示数据（仅用于本地工作台展示，不触发实时弹窗）
    for (const item of [...mockItems].reverse()) {
      store.handleIncomingNotification(item, false, true);
    }

    if (demoParam === 'drawer') {
      store.openDrawer();
    } else if (demoParam === 'toast') {
      store.handleIncomingNotification(createDemoNotification('high'), false);
    }

    return () => {
      store.destroy();
    };
  }, [store, demoParam]);

  return (
    <div className="wb-shell">
      <header className="wb-header">
        <div className="wb-brand">
          <span className="wb-brand-logo">空</span>
          <span>会员空间平台 · 运营工作台</span>
        </div>

        <div className="wb-header-right">
          <span className="wb-user-chip">当前路由：{currentRoute}</span>
          <NotificationCenter
            store={store}
            onNavigate={(link) => setCurrentRoute(link)}
            autoStartRealtime={false}
          />
        </div>
      </header>

      <main className="wb-main">
        <section className="wb-card">
          <h3>工作台外壳 · 通知中心模块</h3>
          <p>
            本页面展示工作台顶栏铃铛、未读角标（超过 99 显示 99+）、400px 通知抽屉（全部 / 待办 / 提醒 / 系统、只看未读、游标分页无限滚动、全部已读、通知设置入口）以及
            high 优先级实时弹窗提示。
          </p>
          <div className="wb-demo-actions">
            <button
              type="button"
              className="wb-btn wb-btn--primary"
              onClick={() => store.openDrawer()}
            >
              打开通知抽屉
            </button>
            <button
              type="button"
              className="wb-btn"
              onClick={() => store.handleIncomingNotification(createDemoNotification('high'), true)}
            >
              推送紧急通知 (high)
            </button>
            <button
              type="button"
              className="wb-btn"
              onClick={() => store.handleIncomingNotification(createDemoNotification('normal'), true)}
            >
              推送普通通知 (normal)
            </button>
            <button
              type="button"
              className="wb-btn"
              onClick={() => void store.markAllAsRead()}
            >
              全部已读（当前未读：{state.unreadCount}）
            </button>
          </div>
        </section>

        <section className="wb-card">
          <h3>当前视图：{currentRoute}</h3>
          <p>
            {currentRoute === '/settings/notifications'
              ? '通知偏好设置分区：可在此配置站内信、SSE 实时弹窗及免打扰时段。'
              : '点击通知抽屉中的任意条目可标记已读并跳转至对应业务路由，或点击抽屉底部「通知设置」进入偏好设置页。'}
          </p>
        </section>
      </main>
    </div>
  );
};

export default App;

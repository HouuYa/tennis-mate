import React, { Suspense, lazy } from 'react';
import { ErrorScreen } from './ErrorScreen';

// 첫 화면에 필요 없는 큰 화면들. 앱이 뜬 뒤 미리 받아 두어 코트에서 연결이 끊겨도 열린다
const load = {
  admin: () => import('./AdminPage').then(m => ({ default: m.AdminPage })),
  analytics: () => import('./AnalyticsView').then(m => ({ default: m.AnalyticsView })),
  notes: () => import('./NotesView').then(m => ({ default: m.NotesView })),
  records: () => import('./RecordsView').then(m => ({ default: m.RecordsView })),
  statsAnalysis: () => import('./StatsAnalysisModal').then(m => ({ default: m.StatsAnalysisModal })),
  rulesChat: () => import('./TennisRulesChatModal').then(m => ({ default: m.TennisRulesChatModal })),
};

export const prefetchScreens = () => Object.values(load).forEach(get => get().catch(() => {}));

const later = <P extends object>(get: () => Promise<{ default: React.ComponentType<P> }>) => {
  const Screen = lazy(get) as unknown as React.ComponentType<P>;
  return (props: P) => (
    <ErrorScreen onClose={(props as { onClose?: () => void }).onClose}>
      <Suspense fallback={<p role="status" className="fixed inset-0 !mt-0 z-50 flex items-center justify-center bg-paper text-ink-soft">불러오는 중입니다</p>}>
        <Screen {...props} />
      </Suspense>
    </ErrorScreen>
  );
};

export const AdminPage = later(load.admin);
export const AnalyticsView = later(load.analytics);
export const NotesView = later(load.notes);
export const RecordsView = later(load.records);
export const StatsAnalysisModal = later(load.statsAnalysis);
export const TennisRulesChatModal = later(load.rulesChat);

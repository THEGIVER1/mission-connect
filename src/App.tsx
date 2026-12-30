import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAppStore } from './store/useAppStore';

const TeamSelect  = lazy(() => import('./components/TeamSelect'));
const Dashboard   = lazy(() => import('./components/dashboard/Dashboard'));
const MapScreen   = lazy(() => import('./components/map/MapScreen'));
const ARScreen    = lazy(() => import('./components/ar/ARScreen'));
const Leaderboard = lazy(() => import('./components/leaderboard/Leaderboard'));
const AdminScreen = lazy(() => import('./components/admin/AdminScreen'));
const PeopleQuestScreen = lazy(() => import('./components/peopleQuest/PeopleQuestScreen'));
const DiscoveryQuizScreen = lazy(() => import('./components/discoveryQuiz/DiscoveryQuizScreen'));
const LearningHubScreen = lazy(() => import('./components/learning/LearningHubScreen'));

import GlobalNoticeBanner from './components/common/GlobalNoticeBanner';
import { useEventConfig } from './hooks/useEventConfig';

const LoadingSpinner: React.FC = () => (
  <div className="max-w-[430px] mx-auto bg-gradient-to-b from-[#E2EFFB] via-[#EEF6FD] to-[#F7FAF8] min-h-screen flex items-center justify-center">
    <div className="flex flex-col items-center gap-3.5">
      <div className="w-11 h-11 border-[3px] border-[#005EB8] border-t-transparent rounded-full animate-spin" />
      <span className="font-bebas text-lg tracking-widest text-[#005EB8]">DOOSAN LOADING</span>
    </div>
  </div>
);

// 팀 미선택 시 TeamSelect로 리다이렉트
const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const myTeam = useAppStore((s) => s.myTeam);
  if (!myTeam) return <Navigate to="/team-select" replace />;
  return <>{children}</>;
};

const routerBasename =
  typeof window !== 'undefined' &&
  (window.location.pathname === '/pilot' || window.location.pathname.startsWith('/pilot/'))
    ? '/pilot'
    : '/';

const App: React.FC = () => {
  useEventConfig();

  return (
    <BrowserRouter basename={routerBasename}>
      {/* 실시간 관리자 긴급 공지 글로벌 팝업 배너 */}
      <GlobalNoticeBanner />
      <Suspense fallback={<LoadingSpinner />}>
        <Routes>
          {/* 팀 선택 화면 */}
          <Route path="/team-select" element={<TeamSelect />} />

          {/* 팀 선택 후 접근 가능한 화면들 */}
          <Route path="/" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
          <Route path="/people-quest" element={<ProtectedRoute><PeopleQuestScreen /></ProtectedRoute>} />
          <Route path="/discovery-quiz" element={<ProtectedRoute><DiscoveryQuizScreen /></ProtectedRoute>} />
          <Route path="/map" element={<ProtectedRoute><MapScreen /></ProtectedRoute>} />
          <Route path="/ar"  element={<ProtectedRoute><ARScreen /></ProtectedRoute>} />
          <Route path="/leaderboard" element={<ProtectedRoute><Leaderboard /></ProtectedRoute>} />
          <Route path="/learning" element={<ProtectedRoute><LearningHubScreen /></ProtectedRoute>} />

          {/* 어드민은 팀 선택 불필요 */}
          <Route path="/admin" element={<AdminScreen />} />

          {/* 그 외 → 팀 선택으로 */}
          <Route path="*" element={<Navigate to="/team-select" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
};

export default App;

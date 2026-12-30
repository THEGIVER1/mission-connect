import React from 'react';
import { useNavigate } from 'react-router-dom';
import doosanEcoIslandImg from '../../assets/doosan-eco-island.jpg';
import { getTeamMascot } from '../../config/teamMascots';
import { MascotCharacter } from '../shared/MascotCharacter';
import { useEventConfig } from '../../hooks/useEventConfig';
import {
  FINAL_GATHERING_LABEL,
  IS_PILOT_MODE,
  STEP4_OPEN_LABEL,
  WORKSHOP_TEAMS,
} from '../../config/workshopConfig';

interface Props {
  teamId: string;
  hasTutorialDone: boolean;
  hasGroundRulesDone: boolean;
  themeGardenDone: boolean;
  pqSubmitted: boolean;
  stepMissionDone: boolean;
  isAllCompleted: boolean;
  uploadedPhotosCount: number;
  myTeamVotesUsed: number;
  myWrapupQuizPoints: number;
  myWrapupQuizDone: boolean;
  isStep3Completed: boolean;
  isStep4Open: boolean;
  remainingTimeLeft: string;
  onOpenTutorialModal: () => void;
  onOpenThemeGardenModal: () => void;
  onOpenStepMissionModal: () => void;
  onOpenPhotoVoteModal: () => void;
  onOpenWrapupQuizModal: () => void;
  onOpenCertificate: () => void;
}

/**
 * 🗺️ 두산연강원 2.5D 에코-캠퍼스 어드벤처 퀘스트 맵
 * - 두산 공식 CI 컬러 인데버 블루(#005EB8) + 스카이(#00A3E0) + 그린(#00A859) 적용
 * - 태양광 연수원·풍력 발전기·숲과 연못 위의 STEP 1→2→3→4 인터랙티브 발판
 */
export const DoosanEcoQuestMap: React.FC<Props> = ({
  teamId,
  hasTutorialDone,
  hasGroundRulesDone,
  themeGardenDone,
  pqSubmitted,
  stepMissionDone,
  isAllCompleted,
  uploadedPhotosCount,
  myTeamVotesUsed,
  myWrapupQuizPoints,
  myWrapupQuizDone,
  isStep3Completed,
  isStep4Open,
  remainingTimeLeft,
  onOpenTutorialModal,
  onOpenThemeGardenModal,
  onOpenStepMissionModal,
  onOpenPhotoVoteModal,
  onOpenWrapupQuizModal,
  onOpenCertificate,
}) => {
  const navigate = useNavigate();
  const eventConfig = useEventConfig();
  const mascot = getTeamMascot(teamId);

  const isIndoorOnly = eventConfig.step2Mode === 'indoor';
  const showOutdoorMissions = !isIndoorOnly;
  const useStepTalkForMission1 = isIndoorOnly || eventConfig.enableStepMission;

  const isStep1Done = hasGroundRulesDone && hasTutorialDone;
  const mission1Done = useStepTalkForMission1 ? stepMissionDone || pqSubmitted : pqSubmitted;
  const mission1Points = useStepTalkForMission1 ? Number(eventConfig.stepMissionPoints) || 100 : 100;
  const isStep2Done = mission1Done && (!showOutdoorMissions || themeGardenDone);
  const isQ1Done = myTeamVotesUsed >= 2;
  const isQ2Open = isStep4Open && isQ1Done;
  const isStep4Done = isQ1Done && myWrapupQuizDone;

  const activeStep: 1 | 2 | 3 | 4 = !isStep1Done
    ? 1
    : !isStep2Done
    ? 2
    : !isStep4Open
    ? 3
    : 4;

  const photoSpotLabel = (eventConfig.photoLocationName || '포토스팟').replace(/\s*단체사진\s*/g, ' ').trim();

  const handleStep4Click = () => {
    if (!isStep4Open) {
      alert(`STEP 4 사진투표 & 퀴즈는 ${STEP4_OPEN_LABEL}에 열립니다.\n(현재 남은 시간: ${remainingTimeLeft})`);
      return;
    }
    if (!isQ1Done) {
      onOpenPhotoVoteModal();
    } else {
      onOpenWrapupQuizModal();
    }
  };

  const MascotPin = ({ speech }: { speech: string }) => (
    <div className="flex flex-col items-center pointer-events-none select-none -mb-1">
      <div className="bg-white text-[#005EB8] text-[11px] font-black px-2.5 py-1 rounded-full shadow-md border border-[#005EB8]/25 whitespace-nowrap mb-0.5 relative">
        {speech}
        <span className="absolute left-1/2 -bottom-1 -translate-x-1/2 w-2 h-2 bg-white border-r border-b border-[#005EB8]/25 rotate-45" />
      </div>
      <div className="animate-mascot-bounce">
        <MascotCharacter teamId={teamId} size={66} />
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      {/* 전 코스 완주 축하 배너 */}
      {isAllCompleted && (
        <div className="mx-3.5 bg-gradient-to-r from-[#005EB8] via-[#00A3E0] to-[#00A859] rounded-3xl p-3.5 flex items-center justify-between shadow-lg shadow-[#005EB8]/25">
          <div className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-2xl bg-white/95 flex items-center justify-center text-2xl shadow-sm">
              🏆
            </span>
            <div>
              <h3 className="text-[15px] font-black text-white">우리 조 모든 퀘스트 완료!</h3>
              <p className="text-[12px] font-bold text-white/85">두산연강원 완주 증서가 발급되었어요</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenCertificate}
            className="px-3.5 py-2 bg-white text-[#005EB8] font-black text-[12.5px] rounded-2xl shadow active:scale-95 transition-all whitespace-nowrap"
          >
            증서 보기
          </button>
        </div>
      )}

      {/* ─── 2.5D 두산 에코-캠퍼스 어드벤처 섬 ─── */}
      <div className="relative mx-2 rounded-[32px] overflow-hidden shadow-[0_14px_40px_rgba(0,94,184,0.14)] border border-white/85 bg-[#E6F1FC]">
        <img
          src={doosanEcoIslandImg}
          alt="두산연강원 에코 캠퍼스 어드벤처 섬"
          className="w-full aspect-[3/4] object-cover block select-none pointer-events-none"
        />

        {/* ── STEP 4: 우상단 트로피 정상 (x=67%, y=23%) ── */}
        <div
          style={{ left: '67%', top: '21%' }}
          className="absolute -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center"
        >
          {activeStep === 4 && <MascotPin speech={isStep4Done ? '완료! 🏆' : '최종 결승!'} />}
          <button
            type="button"
            onClick={handleStep4Click}
            className="group flex flex-col items-center active:scale-95 transition-transform"
          >
            <div className={`px-3 py-1 rounded-full shadow-lg border text-[11px] font-black whitespace-nowrap flex items-center gap-1 ${
              isStep4Done
                ? 'bg-[#00A859] text-white border-emerald-300'
                : isStep4Open
                ? 'bg-gradient-to-r from-[#005EB8] to-[#00A3E0] text-white border-sky-300 animate-pulse-ring'
                : 'bg-white/95 text-slate-700 border-slate-200'
            }`}>
              <span>{isStep4Done ? '✓' : isStep4Open ? '🏆' : '🔒'}</span>
              <span>사진투표 & 퀴즈</span>
            </div>
            <span className="mt-1 px-2.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-black shadow">
              STEP 4
            </span>
          </button>
        </div>

        {/* ── STEP 3: 중우측 블루 깃발 발판 (x=76%, y=43%) ── */}
        <div
          style={{ left: '76%', top: '43%' }}
          className="absolute -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center"
        >
          {activeStep === 3 && <MascotPin speech={`${FINAL_GATHERING_LABEL} 집결!`} />}
          <div className="bg-white/95 backdrop-blur-sm border border-[#005EB8]/25 px-2.5 py-1 rounded-full shadow-md text-[10.5px] font-black text-slate-800 whitespace-nowrap">
            🚩 {eventConfig.venueName || '연강원'} 집결
          </div>
          <span className="mt-1 px-2.5 py-0.5 rounded-full bg-[#00A859] text-white text-[10px] font-black shadow">
            STEP 3 · {isStep3Completed ? '도달' : FINAL_GATHERING_LABEL}
          </span>
        </div>

        {/* ── STEP 2: 중앙 인데버 블루 발광 발판 (x=50%, y=51%) ── */}
        <div
          style={{ left: '50%', top: '50%' }}
          className="absolute -translate-x-1/2 -translate-y-1/2 z-30 flex flex-col items-center"
        >
          {activeStep === 2 && <MascotPin speech={mascot.cheerText} />}
          <button
            type="button"
            onClick={() => (useStepTalkForMission1 ? onOpenStepMissionModal() : navigate('/people-quest'))}
            className={`mt-1 px-3 py-1 rounded-full text-[11px] font-black shadow-lg border transition-transform active:scale-95 ${
              isStep2Done
                ? 'bg-[#00A859] text-white border-emerald-300'
                : 'bg-[#005EB8] text-white border-sky-300 animate-pulse-ring'
            }`}
          >
            STEP 2 {isStep2Done ? '✓ 완료' : '· 메인 퀘스트'}
          </button>
        </div>

        {/* STEP 2 우측 하단 플로팅 퀵 미션 칩 2개 */}
        <div
          style={{ right: '3%', bottom: '7%' }}
          className="absolute z-30 flex flex-col gap-1.5 items-end"
        >
          <button
            type="button"
            onClick={() => (useStepTalkForMission1 ? onOpenStepMissionModal() : navigate('/people-quest'))}
            className={`px-2.5 py-1.5 rounded-2xl shadow-lg border text-[11.5px] font-extrabold flex items-center gap-1.5 active:scale-95 transition-all whitespace-nowrap ${
              mission1Done
                ? 'bg-[#00A859] text-white border-emerald-300'
                : 'bg-white/95 text-slate-800 border-[#005EB8]/25 hover:border-[#005EB8]'
            }`}
          >
            <span>{mission1Done ? '✅' : useStepTalkForMission1 ? '👟' : '💬'}</span>
            <span>{useStepTalkForMission1 ? '스텝&토크 동료추천' : '동료 스토리 추천'}</span>
          </button>

          {showOutdoorMissions && (
            <button
              type="button"
              onClick={onOpenThemeGardenModal}
              className={`px-2.5 py-1.5 rounded-2xl shadow-lg border text-[11.5px] font-extrabold flex items-center gap-1.5 active:scale-95 transition-all whitespace-nowrap ${
                themeGardenDone
                  ? 'bg-[#00A859] text-white border-emerald-300'
                  : 'bg-white/95 text-slate-800 border-sky-200 hover:border-[#005EB8]'
              }`}
            >
              <span>{themeGardenDone ? '✅' : '📸'}</span>
              <span>{photoSpotLabel} 단체사진</span>
            </button>
          )}
        </div>

        {/* ── STEP 1: 좌하단 연못 옆 원형 발판 (x=33%, y=66%) ── */}
        <div
          style={{ left: '33%', top: '66%' }}
          className="absolute -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center"
        >
          {activeStep === 1 && <MascotPin speech="여기서 시작!" />}
          <button
            type="button"
            onClick={onOpenTutorialModal}
            className="flex flex-col items-center active:scale-95 transition-transform"
          >
            <div className={`px-2.5 py-1 rounded-full shadow-md border text-[11px] font-black whitespace-nowrap flex items-center gap-1 ${
              isStep1Done
                ? 'bg-[#00A859] text-white border-emerald-300'
                : 'bg-white/95 text-slate-800 border-[#005EB8]/30'
            }`}>
              <span>{isStep1Done ? '✓ 완료' : '🏕️ 그라운드룰·퀴즈'}</span>
            </div>
            <span className="mt-1 px-2.5 py-0.5 rounded-full bg-[#005EB8] text-white text-[10px] font-black shadow">
              STEP 1
            </span>
          </button>
        </div>
      </div>

      {/* ─── 하단 퀵 퀘스트 바로가기 리스트 ─── */}
      <div className="mx-3.5 bg-white/95 backdrop-blur-md border border-[#005EB8]/15 rounded-3xl p-3.5 shadow-[0_8px_24px_rgba(0,94,184,0.08)] space-y-2">
        <div className="flex items-center justify-between px-1 pb-0.5">
          <span className="text-[13px] font-black text-slate-800">✨ 빠른 퀘스트 바로가기</span>
          <span className="text-[11px] font-bold text-slate-400">조 대표 1명 제출 · 각 +100pt</span>
        </div>

        <button
          type="button"
          onClick={onOpenTutorialModal}
          className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl border transition-all active:scale-[0.98] ${
            isStep1Done
              ? 'bg-emerald-50/70 border-emerald-200/80'
              : activeStep === 1
              ? 'bg-[#E6F1FC] border-[#005EB8]/35 shadow-sm'
              : 'bg-slate-50 border-slate-200/70'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-white shadow-sm flex items-center justify-center text-lg shrink-0">🏕️</span>
            <p className="text-[13.5px] font-extrabold text-slate-800 truncate">STEP 1 · 그라운드룰 & 연습 퀴즈</p>
          </div>
          <span className={`text-[11px] font-black px-2.5 py-1 rounded-full shrink-0 ${
            isStep1Done ? 'bg-[#00A859] text-white' : 'bg-[#005EB8] text-white'
          }`}>
            {isStep1Done ? '✓ 완료' : '시작 →'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => (useStepTalkForMission1 ? onOpenStepMissionModal() : navigate('/people-quest'))}
          className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl border transition-all active:scale-[0.98] ${
            mission1Done
              ? 'bg-emerald-50/70 border-emerald-200/80'
              : activeStep === 2
              ? 'bg-[#E6F1FC] border-[#005EB8]/35 shadow-sm'
              : 'bg-slate-50 border-slate-200/70'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-white shadow-sm flex items-center justify-center text-lg shrink-0">
              {useStepTalkForMission1 ? '👟' : '💬'}
            </span>
            <p className="text-[13.5px] font-extrabold text-slate-800 truncate">
              STEP 2-1 · {useStepTalkForMission1 ? '스텝&토크 · 최고의 스토리 추천' : '최고의 스토리 동료 추천'}
            </p>
          </div>
          <span className={`text-[11px] font-black px-2.5 py-1 rounded-full shrink-0 ${
            mission1Done ? 'bg-[#00A859] text-white' : 'bg-[#005EB8] text-white'
          }`}>
            {mission1Done ? `✓ +${mission1Points}pt` : '도전 →'}
          </span>
        </button>

        {showOutdoorMissions && (
          <button
            type="button"
            onClick={onOpenThemeGardenModal}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl border transition-all active:scale-[0.98] ${
              themeGardenDone
                ? 'bg-emerald-50/70 border-emerald-200/80'
                : activeStep === 2
                ? 'bg-sky-50 border-sky-200 shadow-sm'
                : 'bg-slate-50 border-slate-200/70'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-white shadow-sm flex items-center justify-center text-lg shrink-0">📸</span>
              <p className="text-[13.5px] font-extrabold text-slate-800 truncate">
                STEP 2-2 · {IS_PILOT_MODE ? `${photoSpotLabel} 단체사진` : '테마가든 단체사진'}
              </p>
            </div>
            <span className={`text-[11px] font-black px-2.5 py-1 rounded-full shrink-0 ${
              themeGardenDone ? 'bg-[#00A859] text-white' : 'bg-[#00A3E0] text-white'
            }`}>
              {themeGardenDone ? '✓ +100pt' : '등록 →'}
            </span>
          </button>
        )}

        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => {
              if (!isStep4Open) {
                alert(`STEP 4 사진투표는 ${STEP4_OPEN_LABEL}에 열립니다.\n(남은 시간: ${remainingTimeLeft})`);
                return;
              }
              onOpenPhotoVoteModal();
            }}
            className={`p-2.5 rounded-2xl border text-left transition-all active:scale-[0.98] ${
              !isStep4Open
                ? 'bg-slate-50 border-slate-200/70 opacity-75'
                : isQ1Done
                ? 'bg-emerald-50/70 border-emerald-200'
                : 'bg-[#E6F1FC] border-[#005EB8]/30 shadow-sm'
            }`}
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-base">{isStep4Open ? '🗳️' : '🔒'}</span>
              <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                !isStep4Open
                  ? 'bg-slate-200 text-slate-600'
                  : isQ1Done
                  ? 'bg-[#00A859] text-white'
                  : 'bg-[#005EB8] text-white'
              }`}>
                {!isStep4Open ? `${STEP4_OPEN_LABEL} 오픈` : isQ1Done ? `${myTeamVotesUsed}/2표 ✓` : '투표 →'}
              </span>
            </div>
            <p className="text-[12.5px] font-extrabold text-slate-800 truncate">Q1. 단체사진 투표</p>
            <p className="text-[10.5px] font-medium text-slate-500 truncate">사진 {uploadedPhotosCount}/{WORKSHOP_TEAMS.length}조 · +200pt</p>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!isStep4Open) {
                alert(`Q2 퀴즈는 ${STEP4_OPEN_LABEL} 오픈 후 Q1 투표를 마치면 열립니다.`);
                return;
              }
              if (!isQ1Done) {
                alert(`Q2 퀴즈는 Q1 사진 투표(2표) 완료 후 열립니다. (현재 ${myTeamVotesUsed}/2표)`);
                return;
              }
              onOpenWrapupQuizModal();
            }}
            className={`p-2.5 rounded-2xl border text-left transition-all active:scale-[0.98] ${
              !isQ2Open
                ? 'bg-slate-50 border-slate-200/70 opacity-75'
                : myWrapupQuizDone
                ? 'bg-emerald-50/70 border-emerald-200'
                : 'bg-sky-50 border-sky-200 shadow-sm'
            }`}
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-base">{isQ2Open ? '🏆' : '🔒'}</span>
              <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                !isQ2Open
                  ? 'bg-slate-200 text-slate-600'
                  : myWrapupQuizDone
                  ? 'bg-[#00A859] text-white'
                  : 'bg-[#00A3E0] text-white'
              }`}>
                {!isQ2Open ? 'Q1 후 오픈' : myWrapupQuizDone ? `+${myWrapupQuizPoints}pt ✓` : '풀기 →'}
              </span>
            </div>
            <p className="text-[12.5px] font-extrabold text-slate-800 truncate">Q2. Wrap-up 퀴즈</p>
            <p className="text-[10.5px] font-medium text-slate-500 truncate">최종 보너스 미션</p>
          </button>
        </div>
      </div>
    </div>
  );
};

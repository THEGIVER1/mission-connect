import React, { useMemo, useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../../store/useAppStore';
import { LiveBadge, Card, ScoreBar, AnimatedScoreCounter } from '../shared';
import { CompletionCertificateModal } from '../common/CompletionCertificateModal';
import { TutorialGroundRulesModal } from '../tutorial/TutorialGroundRulesModal';
import { ThemeGardenMissionModal } from '../themeGarden/ThemeGardenMissionModal';
import { PhotoVoteModal } from '../photoVote/PhotoVoteModal';
import { YeonkangWrapupQuizModal } from '../photoVote/YeonkangWrapupQuizModal';
import { StepEnergyMissionModal } from '../missions/StepEnergyMissionModal';
import { WebArTreasureModal } from '../missions/WebArTreasureModal';
import { CredoQuizModal } from '../missions/CredoQuizModal';
import { OlympicScoreModal } from '../missions/OlympicScoreModal';
import { ShortformAwardsModal } from '../missions/ShortformAwardsModal';
import { YEONKANG_GPS_TREASURES, type ProgramDay } from '../../config/fiveDayConfig';
import { onValue, ref, update } from 'firebase/database';
import { rtdb, FIREBASE_DB_URL } from '../../lib/firebase';
import {
  WORKSHOP_TEAMS,
  PEOPLE_QUEST_POINTS_PER_MEMBER,
  THEME_GARDEN_MISSION,
  getCourseTotalMaxPoints,
  MY_INFO_QUESTIONS,
  IS_PILOT_MODE,
  WRAPUP_QUIZ_TITLE,
  PHOTO_VOTE_POINTS_PER_VOTE,
  getFinalGatheringInfo,
  FINAL_GATHERING_LABEL,
  STEP4_OPEN_LABEL,
} from '../../config/workshopConfig';
import {
  calculateLeaderboardData,
  calculateFiveDayScores,
  normalizeTeamId,
  isPqSubmittedForTeam,
  isThemeGardenDoneForTeam,
  isStepMissionDoneForTeam,
  isArMissionDoneForTeam,
  getPqForTeam,
  createParticipantId,
  getVotedTeamIdsFromVoteRecord,
  getWrapupQuizScoreForTeam,
} from '../../utils/scoreCalculator';
import { useEventConfig } from '../../hooks/useEventConfig';
import {
  parseSubjectData,
  isCanvasSubmitted,
  canvasProgress,
  countStampsForTeam,
} from '../../config/learningConfig';
import doosanLogo from '../../assets/Doosan_Logo.jpg';
import { CharacterRaceTrack } from '../shared/CharacterRaceTrack';
import { MascotCharacter } from '../shared/MascotCharacter';
import { DoosanEcoQuestMap } from './DoosanEcoQuestMap';

// ─── 상단 헤더 (두산 공식 CI 인데버 블루 #005EB8 플로팅 화이트 필 카드) ──
const Header: React.FC<{
  onOpenProfile: () => void;
  forceOpenStep4?: boolean;
  hideTimer?: boolean;
  teamScore: number;
  teamRank: number;
}> = ({ onOpenProfile, forceOpenStep4, hideTimer, teamScore, teamRank }) => {
  const { myTeam, participantName } = useAppStore();
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const { formattedTimeLeft, isStep3Completed } = useMemo(() => {
    return getFinalGatheringInfo(now, !!forceOpenStep4);
  }, [now, forceOpenStep4]);

  const teamConfig = WORKSHOP_TEAMS.find(t => t.id === myTeam?.id);

  return (
    <header className="px-3.5 pt-3.5 pb-1.5">
      <div className="bg-white/95 backdrop-blur-md border border-[#005EB8]/15 rounded-3xl px-3.5 py-2.5 shadow-[0_8px_24px_rgba(0,94,184,0.09)] space-y-2">
        {/* 1행: 두산 공식 로고 + 연강원 배지 + 내 정보 버튼 */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <img
              src={doosanLogo}
              alt="DOOSAN"
              className="h-5 object-contain select-none mix-blend-multiply shrink-0"
            />
            <span className="text-[11px] font-black text-[#005EB8] bg-[#E6F1FC] border border-[#005EB8]/20 px-2 py-0.5 rounded-full whitespace-nowrap shrink-0">
              연강원
            </span>
            {participantName && (
              <span className="text-[11.5px] font-bold text-slate-500 truncate">
                · {participantName}님
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onOpenProfile}
            className="text-[11.5px] bg-[#E6F1FC] hover:bg-sky-100 text-[#005EB8] border border-[#005EB8]/20 px-2.5 py-1 rounded-full font-extrabold active:scale-95 transition-all whitespace-nowrap shrink-0"
          >
            내 정보 4문항
          </button>
        </div>

        {/* 2행: 팀·점수·순위 필 + 집결 카운트다운 필 */}
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 bg-[#E6F1FC]/90 border border-[#005EB8]/20 rounded-full px-2.5 py-0.5 min-w-0">
            <MascotCharacter teamId={myTeam?.id} size={22} className="shrink-0" />
            <span className="text-[12px] font-black text-[#005EB8] whitespace-nowrap">
              {myTeam?.name ?? '1조'}
            </span>
            <span className="text-slate-300">·</span>
            <span className="text-[12px] font-black text-slate-800 whitespace-nowrap">
              <AnimatedScoreCounter value={teamScore} className="text-slate-800" showGainBurst={false} />pt
            </span>
            <span className="text-slate-300">·</span>
            <span className="text-[11.5px] font-black text-[#00A859] whitespace-nowrap">
              현재 {teamRank}위
            </span>
          </div>

          {hideTimer ? (
            <div className="flex items-center gap-1 bg-[#E3F8EE] border border-[#00A859]/25 rounded-full px-2.5 py-1 shrink-0">
              <span className="text-[11.5px] font-black text-[#007A40]">📚 LEARNING</span>
            </div>
          ) : (
            <div className="flex items-center gap-1 bg-amber-50 border border-amber-200/90 rounded-full px-2.5 py-1 shrink-0">
              <span className="text-[12px]">⏱️</span>
              <span className="text-[11.5px] font-black text-amber-800 font-mono tracking-tight">
                {isStep3Completed ? '집결 완료' : formattedTimeLeft}
              </span>
            </div>
          )}
        </div>

        {/* 3행: 코스/집결 미니 바 */}
        <div className="flex items-center justify-between text-[11px] text-slate-500 px-1 pt-0.5 border-t border-slate-100">
          <span className="truncate font-semibold">
            🌲 {teamConfig?.courseName || '두산연강원 에코 캠퍼스'}
          </span>
          <span className="shrink-0 font-bold text-[#005EB8]">
            🚩 {FINAL_GATHERING_LABEL} 집결
          </span>
        </div>
      </div>
    </header>
  );
};

// ─── 조별 점수 & 순위 카드 (개인 기여도 삭제, 조별 기준) ──────────────────
const ScoreCard: React.FC<{
  teamScore: number;
  teamRank: number;
  maxScore: number;
}> = ({ teamScore, teamRank, maxScore }) => {
  const { myTeam } = useAppStore();
  const teamConfig = WORKSHOP_TEAMS.find(t => t.id === myTeam?.id);

  const prevRankRef = useRef<number>(teamRank);
  const [rankChangeText, setRankChangeText] = useState<string | null>(null);

  useEffect(() => {
    const prev = prevRankRef.current;
    if (prev && prev !== teamRank) {
      if (teamRank < prev) {
        setRankChangeText(`▲ ${prev - teamRank}계단 상승`);
      } else {
        setRankChangeText(`▼ ${teamRank - prev}계단`);
      }
      const timer = setTimeout(() => setRankChangeText(null), 3500);
      prevRankRef.current = teamRank;
      return () => clearTimeout(timer);
    }
    prevRankRef.current = teamRank;
  }, [teamRank]);

  return (
    <Card className="mx-4 mt-3 p-3.5 shadow-xl">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-[13.5px] text-slate-300 font-bold whitespace-nowrap">
          {myTeam?.name ?? '우리 조'} 점수
        </span>
        <div className="font-['Bebas_Neue'] text-4xl text-white leading-none flex items-baseline flex-1 justify-center">
          <AnimatedScoreCounter value={teamScore} className="text-white" />
          <span className="text-red-500 text-2xl ml-1">pt</span>
        </div>
        <div className="flex items-center gap-1.5">
          {rankChangeText && (
            <span className={`text-[12px] font-extrabold px-2 py-0.5 rounded-full ${
              rankChangeText.includes('▲') ? 'bg-emerald-500 text-slate-950' : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
            }`}>
              {rankChangeText}
            </span>
          )}
          <span className={`text-[13px] font-bold px-2.5 py-0.5 rounded-full border ${
            teamRank === 1
              ? 'text-amber-300 bg-amber-500/20 border-amber-400/40'
              : 'text-amber-400 bg-amber-400/10 border-amber-400/20'
          }`}>
            {teamRank === 1 ? '현재 1위' : `현재 ${teamRank}위`}
          </span>
        </div>
      </div>

      <ScoreBar value={teamScore} max={maxScore} color={teamConfig?.color || '#E31837'} />
    </Card>
  );
};

// ─── 워크샵 타임라인 & 단계별 미션 섹션 (STEP 1, 2, 3, 4 글자 확대 & 문구 간소화) ────────
const ActivitySection: React.FC<{
  hasTutorialDone: boolean;
  hasGroundRulesDone: boolean;
  themeGardenDone: boolean;
  pqSubmitted: boolean;
  stepMissionDone: boolean;
  arMissionDone: boolean;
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
  onOpenArMissionModal: () => void;
  onOpenPhotoVoteModal: () => void;
  onOpenWrapupQuizModal: () => void;
  onOpenCertificate: () => void;
}> = ({
  hasTutorialDone,
  hasGroundRulesDone,
  themeGardenDone,
  pqSubmitted,
  stepMissionDone,
  arMissionDone,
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
  onOpenArMissionModal,
  onOpenPhotoVoteModal,
  onOpenWrapupQuizModal,
  onOpenCertificate,
}) => {
  const navigate = useNavigate();
  const eventConfig = useEventConfig();
  const isStep1Done = hasGroundRulesDone && hasTutorialDone;
  const activeStep: 1 | 2 | 4 = !isStep1Done ? 1 : isStep4Open ? 4 : 2;

  return (
    <div className="mx-4 mt-3 space-y-3">
      {/* 전 코스 완주 배너 */}
      {isAllCompleted && (
        <div className="bg-gradient-to-r from-amber-500/20 to-yellow-500/15 border border-amber-400/60 rounded-2xl px-3.5 py-2.5 flex items-center justify-between shadow-lg">
          <div>
            <h3 className="text-[16px] font-extrabold text-white">
              우리 조 모든 미션 완료!
            </h3>
            <p className="text-[13px] text-slate-300">
              완주 증서가 발급되었습니다.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenCertificate}
            className="px-3.5 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-[13.5px] rounded-xl shadow active:scale-95 transition-all"
          >
            완주 증서 보기
          </button>
        </div>
      )}

      {/* ─── STEP 1 ─── */}
      <div className={`space-y-1.5 transition-opacity ${isStep1Done ? 'opacity-75' : ''}`}>
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <span className="text-[20px] font-black text-amber-400 tracking-tight leading-none">
              STEP 1
            </span>
            <span className="text-[13.5px] font-bold text-slate-200">
              {IS_PILOT_MODE ? '1:00~1:30 오프닝' : '1:30~2:00 빵명장'}
            </span>
            {activeStep === 1 && (
              <span className="text-[10.5px] font-black px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 animate-pulse">
                지금 진행
              </span>
            )}
          </div>
          <span className="text-[11.5px] text-slate-400">조 대표 1명 입력</span>
        </div>

        <button
          type="button"
          onClick={onOpenTutorialModal}
          className={`w-full text-left bg-[#171F32] rounded-2xl px-3.5 py-2.5 shadow-md active:scale-98 transition-all border ${
            activeStep === 1
              ? 'border-amber-400 ring-1 ring-amber-400/40'
              : 'border-amber-500/30 hover:border-amber-400'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[15.5px] font-bold text-white">
              조별 그라운드룰 & 연습 Quiz
            </h3>
            <span className={`text-[12px] font-bold px-2.5 py-0.5 rounded-full border ${
              isStep1Done
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
            }`}>
              {isStep1Done ? '✓ 완료' : '입력하기 →'}
            </span>
          </div>
        </button>
      </div>

      {/* ─── STEP 2 ─── */}
      {(() => {
        const isIndoorOnly = eventConfig.step2Mode === 'indoor';
        const showOutdoorMissions = !isIndoorOnly;
        const useStepTalkForMission1 = isIndoorOnly || eventConfig.enableStepMission;
        const showArBlock = isIndoorOnly || eventConfig.enableArMission;
        const mission1Done = useStepTalkForMission1 ? stepMissionDone || pqSubmitted : pqSubmitted;
        const mission1Points = useStepTalkForMission1
          ? Number(eventConfig.stepMissionPoints) || 100
          : 100;

        return (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <span className="text-[20px] font-black text-sky-400 tracking-tight leading-none">
                  STEP 2
                </span>
                <span className="text-[13.5px] font-bold text-slate-200">
                  {isIndoorOnly
                    ? '실내 팀 시너지 미션'
                    : IS_PILOT_MODE
                    ? '1:30~2:20 트레킹 미션'
                    : '2:00~4:30 트레킹 미션'}
                </span>
                {activeStep === 2 && (
                  <span className="text-[10.5px] font-black px-2 py-0.5 rounded-full bg-sky-400 text-slate-950 animate-pulse">
                    지금 진행
                  </span>
                )}
              </div>
              <span className="text-[11.5px] text-slate-400">조 대표 1명 제출 · 각 +100pt</span>
            </div>

            {/* 미션 1 (통합): 스텝 & 토크 릴레이 ON 시 3단계 게이트+동료추천 통합 / OFF 시 기본 동료추천 */}
            <button
              type="button"
              onClick={() => (useStepTalkForMission1 ? onOpenStepMissionModal() : navigate('/people-quest'))}
              className={`w-full text-left rounded-2xl px-3.5 py-2.5 shadow-md active:scale-98 transition-all border ${
                useStepTalkForMission1
                  ? activeStep === 2 && !mission1Done
                    ? 'bg-[#132235] border-cyan-400 ring-1 ring-cyan-400/30'
                    : 'bg-[#132235] border-cyan-500/45 hover:border-cyan-400'
                  : activeStep === 2 && !mission1Done
                  ? 'bg-[#171F32] border-red-400/70 ring-1 ring-red-400/25'
                  : 'bg-[#171F32] border-red-500/35 hover:border-red-400'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className={`text-[14px] font-bold whitespace-nowrap truncate ${useStepTalkForMission1 ? 'text-cyan-200' : 'text-white'}`}>
                  {useStepTalkForMission1
                    ? '1. 👟 스텝 & 토크 · 최고의 스토리 동료 추천'
                    : '1. 최고의 스토리 동료 추천'}
                </h3>
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
                  mission1Done
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : useStepTalkForMission1
                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                    : 'bg-red-500/20 text-red-300 border-red-500/40'
                }`}>
                  {mission1Done ? `✓ 완료 (+${mission1Points}pt)` : useStepTalkForMission1 ? '미션 열기 →' : '작성하기 →'}
                </span>
              </div>
            </button>

            {/* 미션 2: 조별 단체사진 업로드 */}
            {showOutdoorMissions && (
              <button
                type="button"
                onClick={onOpenThemeGardenModal}
                className={`w-full text-left bg-[#171F32] rounded-2xl px-3.5 py-2.5 shadow-md active:scale-98 transition-all border ${
                  activeStep === 2 && !themeGardenDone
                    ? 'border-pink-400/70 ring-1 ring-pink-400/25'
                    : 'border-pink-500/35 hover:border-pink-400'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[14px] font-bold text-white whitespace-nowrap truncate">
                    {IS_PILOT_MODE ? '2. 두산 저수지 단체사진 업로드' : '2. 테마가든 단체사진 업로드'}
                  </h3>
                  <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
                    themeGardenDone
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-pink-500/20 text-pink-300 border-pink-500/40'
                  }`}>
                    {themeGardenDone ? '✓ 완료 (+100pt)' : '사진 등록 →'}
                  </span>
                </div>
              </button>
            )}

            {/* 실내 미션 2: 웹 AR 360° 가치 캡처 & 홀로그램 스냅샷 */}
            {showArBlock && (
              <button
                type="button"
                onClick={onOpenArMissionModal}
                className="w-full text-left bg-[#1B1734] border border-purple-500/45 hover:border-purple-400 rounded-2xl px-3.5 py-2.5 shadow-md active:scale-98 transition-all"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[14px] font-bold text-purple-200 whitespace-nowrap truncate">
                    🔮 {isIndoorOnly ? '2. ' : ''}{eventConfig.arMissionTitle || '웹 AR 360° 가치 캡처 & 홀로그램 스냅샷'}
                  </h3>
                  <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
                    arMissionDone
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                  }`}>
                    {arMissionDone ? `✓ 완료 (+${eventConfig.arMissionPoints || 100}pt)` : 'AR 캡처 →'}
                  </span>
                </div>
              </button>
            )}
          </div>
        );
      })()}

      {/* ─── STEP 3: 컴팩트 집결 체크포인트 배너 (중복 타이머 제거) ─── */}
      <div className="flex items-center justify-between gap-2 bg-[#111A28] border border-emerald-500/25 rounded-xl px-3.5 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[13px] font-black text-emerald-400 whitespace-nowrap">STEP 3</span>
          <span className="text-[13.5px] font-bold text-slate-200 truncate">
            🏫 {IS_PILOT_MODE ? `${eventConfig.venueName || '연강원'} 강의장 최종 집결` : '세븐일레븐 앞 공터 최종 집결'}
          </span>
        </div>
        <span className="text-[11.5px] bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full font-bold whitespace-nowrap shrink-0">
          {isStep3Completed ? '집결 완료' : `${FINAL_GATHERING_LABEL}까지`}
        </span>
      </div>

      {/* ─── STEP 4: 실시간 단체사진 투표 (및 연강원 Q2 퀴즈) ─── */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <span className="text-[20px] font-black text-purple-400 tracking-tight leading-none">
              STEP 4
            </span>
            <span className="text-[13.5px] font-bold text-slate-200">
              사진투표 & Quiz
            </span>
            {activeStep === 4 && (
              <span className="text-[10.5px] font-black px-2 py-0.5 rounded-full bg-purple-400 text-slate-950 animate-pulse">
                지금 진행
              </span>
            )}
          </div>
          <span className="text-[11.5px] text-purple-300 font-bold">
            조 대표 1명 참여 · 사진 {uploadedPhotosCount}/{WORKSHOP_TEAMS.length}조
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!isStep4Open) {
              alert(`STEP 4 단체사진 투표는 ${STEP4_OPEN_LABEL}에 열립니다.\n(현재 남은 시간: ${remainingTimeLeft})`);
              return;
            }
            onOpenPhotoVoteModal();
          }}
          className={`w-full text-left rounded-2xl px-3.5 py-2.5 shadow-md transition-all border ${
            isStep4Open
              ? 'bg-gradient-to-br from-[#1C162E] to-[#141C2B] border-purple-500/45 hover:border-purple-400 active:scale-98'
              : 'bg-[#121723] border-white/10 opacity-75'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-0.5">
            <h3 className="text-[15px] font-bold text-white whitespace-nowrap truncate">
              {isStep4Open
                ? 'Q1. 단체사진 투표'
                : '🔒 Q1. 단체사진 투표'}
            </h3>
            <span className={`text-[11.5px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
              !isStep4Open
                ? 'bg-slate-800 text-slate-400 border-white/10'
                : myTeamVotesUsed >= 2
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : 'bg-purple-500/20 text-purple-300 border-purple-500/40'
            }`}>
              {!isStep4Open
                ? `${STEP4_OPEN_LABEL} 오픈`
                : myTeamVotesUsed > 0
                ? `${myTeamVotesUsed}/2표 완료`
                : '투표하기 →'}
            </span>
          </div>
          <p className="text-[13px] text-slate-300 whitespace-nowrap truncate">
            조당 2표 · 득표당 +200pt
          </p>
        </button>

        {(() => {
          const isQ1Done = myTeamVotesUsed >= 2;
          const isQ2Open = isStep4Open && isQ1Done;
          return (
          <button
            type="button"
            onClick={() => {
              if (!isStep4Open) {
                alert(`STEP 4 Q2 퀴즈는 ${STEP4_OPEN_LABEL} 오픈 후 Q1 사진 투표를 마치면 열립니다.\n(현재 남은 시간: ${remainingTimeLeft})`);
                return;
              }
              if (!isQ1Done) {
                alert(`Q2 퀴즈는 Q1 사진 투표(2표)를 모두 완료해야 열립니다.\n(현재 ${myTeamVotesUsed}/2표 사용)`);
                return;
              }
              onOpenWrapupQuizModal();
            }}
            className={`w-full text-left rounded-2xl px-3.5 py-2.5 shadow-md transition-all border ${
              isQ2Open
                ? 'bg-gradient-to-br from-[#1C162E] to-[#141C2B] border-purple-500/45 hover:border-purple-400 active:scale-98'
                : 'bg-[#121723] border-white/10 opacity-75'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-bold text-white whitespace-nowrap truncate">
                {isQ2Open ? 'Q2. Wrap-up 퀴즈' : '🔒 Q2. Wrap-up 퀴즈'}
              </h3>
              <span className={`text-[11.5px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
                !isQ2Open
                  ? 'bg-slate-800 text-slate-400 border-white/10'
                  : myWrapupQuizDone
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-purple-500/20 text-purple-300 border-purple-500/40'
              }`}>
                {!isQ2Open
                  ? 'Q1 완료 시 오픈'
                  : myWrapupQuizDone
                  ? `완료 (+${myWrapupQuizPoints}pt)`
                  : '퀴즈 풀기 →'}
              </span>
            </div>
          </button>
          );
        })()}
      </div>
    </div>
  );
};

// ─── 내 프로필 & 4문항 답변 조회 및 실시간 수정 모달 ─────────────
const MyProfileModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const { participantName, participantCompany, myTeam, selectTeam } = useAppStore();
  
  const [modalName, setModalName] = useState(participantName || '');
  const [modalTeamId, setModalTeamId] = useState(myTeam?.id || 'team1');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const dbUrl = FIREBASE_DB_URL;

  useEffect(() => {
    if (!isOpen) return;
    setIsLoading(true);
    setSaveSuccess(false);
    setErrorMessage('');

    const currName = participantName || modalName || '';
    if (participantName) setModalName(participantName);
    if (myTeam?.id) setModalTeamId(myTeam.id);

    let localAnswers: Record<string, string> = {};
    try {
      const saved = localStorage.getItem('my_info_answers_draft');
      if (saved) localAnswers = JSON.parse(saved);
    } catch {}

    if (currName) {
      const pId = createParticipantId(currName, participantCompany);
      fetch(`${dbUrl}/sessions/trekking2026/participants/${encodeURIComponent(pId)}.json?t=${Date.now()}`)
        .then(res => res.ok ? res.json() : null)
        .then(data => {
          if (data && data.myInfo && typeof data.myInfo === 'object') {
            setAnswers({ ...localAnswers, ...data.myInfo });
          } else {
            setAnswers(localAnswers);
          }
        })
        .catch(() => setAnswers(localAnswers))
        .finally(() => setIsLoading(false));
    } else {
      setAnswers(localAnswers);
      setIsLoading(false);
    }
  }, [isOpen, participantName, participantCompany, myTeam?.id, dbUrl]);

  const handleTextChange = (qId: string, val: string) => {
    if (val.length > 100) return;
    setAnswers(prev => ({ ...prev, [qId]: val }));
  };

  const handleSave = async () => {
    const finalName = (modalName || participantName || '').trim();
    const finalCompany = participantCompany || '';
    const finalTeam = WORKSHOP_TEAMS.find(t => t.id === modalTeamId) || myTeam || WORKSHOP_TEAMS[0];

    if (!finalName) {
      setErrorMessage('이름을 입력해주세요.');
      return;
    }

    setIsSaving(true);
    setSaveSuccess(false);
    setErrorMessage('');

    const targetPId = createParticipantId(finalName, finalCompany);

    try {
      localStorage.setItem('my_info_answers_draft', JSON.stringify(answers));
      localStorage.setItem('participant_registered_id', targetPId);
    } catch {}

    selectTeam({
      id: finalTeam.id,
      name: finalTeam.name,
      shortCode: finalTeam.shortCode,
      color: finalTeam.color,
      memberCount: 1,
      score: myTeam?.score ?? 0,
      rank: myTeam?.rank ?? 1,
      missionsCompleted: myTeam?.missionsCompleted ?? 0,
      totalMissions: 2,
      lastActivity: new Date(),
      status: 'active',
    }, finalName, finalCompany, finalTeam.assignedCourse);

    const patchPayload = {
      name: finalName,
      company: finalCompany,
      teamId: finalTeam.id,
      teamName: finalTeam.name,
      course: finalTeam.assignedCourse,
      myInfo: answers,
      truth1: answers['q1_passion'] || '',
      truth2: answers['q5_unexpectedFact'] || answers['q3_bucketList'] || '',
      lie: answers['q4_dreamJob'] || '',
      status: 'active',
      updatedAt: new Date().toISOString(),
    };

    try {
      await fetch(`${dbUrl}/sessions/trekking2026/participants/${encodeURIComponent(targetPId)}.json`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patchPayload),
      });
      const pRef = ref(rtdb, `sessions/trekking2026/participants/${targetPId}`);
      update(pRef, patchPayload).catch(() => {});
    } catch (err) {
      console.warn('프로필 저장 경고:', err);
    }

    setSaveSuccess(true);
    setIsSaving(false);
    setTimeout(() => {
      setSaveSuccess(false);
      onClose();
    }, 800);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#13192A] border border-white/15 w-full max-w-[380px] max-h-[90vh] rounded-3xl flex flex-col shadow-2xl overflow-hidden animate-fade-in">
        {/* 모달 상단 헤더 */}
        <div className="bg-[#182035] border-b border-white/10 px-5 py-3.5 flex items-center justify-between flex-shrink-0">
          <h3 className="text-[17px] font-bold text-white">
            내 정보 및 답변 수정
          </h3>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 text-slate-300 flex items-center justify-center hover:bg-white/20 active:scale-95"
          >
            ✕
          </button>
        </div>

        {/* 프로필 기본 정보 */}
        <div className="bg-[#101626] p-3.5 border-b border-white/5 space-y-2.5 flex-shrink-0">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[13px] text-slate-400 block mb-1 font-medium">이름 *</label>
              <input
                type="text"
                value={modalName}
                onChange={e => setModalName(e.target.value)}
                placeholder="이름 입력"
                className="w-full bg-[#1A2235] border border-white/10 rounded-xl px-2.5 py-1.5 text-white text-[14.5px] font-bold focus:outline-none focus:border-sky-500"
              />
            </div>
            <div>
              <label className="text-[13px] text-slate-400 block mb-1 font-medium">소속 조</label>
              <select
                value={modalTeamId}
                onChange={e => setModalTeamId(e.target.value)}
                className="w-full bg-[#1A2235] border border-white/10 rounded-xl px-2.5 py-1.5 text-white text-[14.5px] font-bold focus:outline-none focus:border-sky-500 appearance-none"
              >
                {WORKSHOP_TEAMS.map(t => (
                  <option key={t.id} value={t.id} style={{ background: '#1A2235' }}>
                    {t.name}{t.courseDistance ? ` (${t.courseDistance})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* 4개 문항 리스트 */}
        <div className="p-4 space-y-3 flex-1 overflow-y-auto">
          {isLoading ? (
            <div className="py-12 text-center text-slate-400 text-[15px]">
              불러오는 중...
            </div>
          ) : (
            MY_INFO_QUESTIONS.map((q, idx) => {
              const currentVal = answers[q.id] || '';
              return (
                <div key={q.id} className="bg-black/40 border border-white/8 rounded-2xl p-3 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <label className="text-[14px] font-bold text-slate-200 leading-snug">
                      <span className="text-sky-400 font-extrabold mr-1">Q{idx + 1}.</span>
                      {q.title}
                    </label>
                    <span className="text-[12px] text-slate-500 flex-shrink-0">
                      {currentVal.length}/100
                    </span>
                  </div>
                  <textarea
                    rows={2}
                    maxLength={100}
                    value={currentVal}
                    onChange={e => handleTextChange(q.id, e.target.value)}
                    placeholder={q.placeholder}
                    className="w-full bg-[#13192A] border border-white/10 rounded-xl p-2 text-[14px] text-white placeholder-slate-600 focus:outline-none focus:border-sky-500 resize-none"
                  />
                </div>
              );
            })
          )}
        </div>

        {/* 하단 액션 */}
        <div className="bg-[#182035] border-t border-white/10 p-4 space-y-2 flex-shrink-0">
          {errorMessage && (
            <div className="bg-red-500/20 border border-red-500/40 text-red-300 text-[14px] font-bold py-1.5 px-3 rounded-xl text-center">
              {errorMessage}
            </div>
          )}

          {saveSuccess && (
            <div className="bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[14px] font-bold py-1.5 px-3 rounded-xl text-center">
              저장되었습니다.
            </div>
          )}

          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="flex-1 py-3 bg-[#13192A] text-slate-400 font-bold text-[15px] rounded-xl border border-white/10 hover:bg-[#1A2235] active:scale-95 transition-all"
            >
              닫기
            </button>
            <button
              onClick={handleSave}
              disabled={isSaving || isLoading}
              className="flex-1 py-3 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-bold text-[15px] rounded-xl shadow active:scale-95 transition-all"
            >
              {isSaving ? '저장 중...' : '저장하기'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ─── 📚 LEARNING LAB: 과목별 학습 토의 진입 섹션 ───────────────────
const LearningLabSection: React.FC<{ learningRaw: any; teamId: string; participantPid: string }> = ({
  learningRaw,
  teamId,
  participantPid,
}) => {
  const navigate = useNavigate();
  const eventConfig = useEventConfig();
  const subject =
    eventConfig.learningSubjects.find(s => s.id === eventConfig.activeLearningSubjectId) || eventConfig.learningSubjects[0];
  const data = useMemo(() => parseSubjectData(learningRaw?.[subject?.id || ''] || {}), [learningRaw, subject?.id]);
  if (!subject) return null;

  const myCanvas = data.canvas[teamId];
  const submitted = isCanvasSubmitted(myCanvas);
  const prog = canvasProgress(myCanvas);
  const myPostCount = data.wall.filter(p => p.authorPid === participantPid).length;
  const stamps = countStampsForTeam(data.votes, teamId);
  const submittedCount = WORKSHOP_TEAMS.filter(t => isCanvasSubmitted(data.canvas[t.id])).length;
  const voted = data.votes[teamId] || {};
  const votesUsed = (voted.insight ? 1 : 0) + (voted.action ? 1 : 0);

  const rows = [
    {
      tab: 'wall',
      num: '1',
      icon: '💬',
      title: '전체 교육생 라이브 포스트잇 월',
      desc: `전체 ${data.wall.length}장 · 내 포스트잇 ${myPostCount}장`,
      badge: myPostCount > 0 ? '참여 완료' : '참여하기 →',
      done: myPostCount > 0,
      color: '#F59E0B',
    },
    {
      tab: 'canvas',
      num: '2-A',
      icon: '🧩',
      title: '우리 조 3단계 토의 캔버스',
      desc: submitted ? '제출 완료 · 쇼케이스 전시 중' : `${prog}/3단계 작성 중 · 조원 누구나 함께 작성`,
      badge: submitted ? `완료 (+${eventConfig.learningCanvasPoints}pt)` : '작성하기 →',
      done: submitted,
      color: '#38BDF8',
    },
    {
      tab: 'showcase',
      num: '2-B',
      icon: '🏆',
      title: '전 조 인사이트 쇼케이스 & 공감 투표',
      desc: submitted
        ? `받은 스탬프 💡${stamps.insight} 🚀${stamps.action} · 보낸 스탬프 ${votesUsed}/2`
        : `제출 ${submittedCount}/${WORKSHOP_TEAMS.length}조 · 캔버스 제출 후 오픈`,
      badge: !submitted ? '🔒 제출 후' : votesUsed >= 2 ? '투표 완료' : '투표하기 →',
      done: submitted && votesUsed >= 2,
      color: '#E879F9',
    },
  ];

  return (
    <div className="mx-3.5 mt-3 space-y-2">
      <div className="flex items-baseline justify-between px-1">
        <div className="flex items-baseline gap-2">
          <span className="text-[18px] font-black tracking-tight leading-none text-[#005EB8]">
            📚 LEARNING LAB
          </span>
          <span className="text-[12.5px] font-bold text-slate-600 truncate max-w-[170px]">{subject.title}</span>
        </div>
        <span className="text-[11px] font-bold text-[#00A859] bg-[#E3F8EE] px-2 py-0.5 rounded-full">과목별 토의</span>
      </div>
      <div className="rounded-3xl overflow-hidden border border-[#005EB8]/15 bg-white/95 divide-y divide-slate-100 shadow-[0_8px_24px_rgba(0,94,184,0.08)]">
        {rows.map(r => (
          <button
            key={r.tab}
            type="button"
            onClick={() => navigate(`/learning?tab=${r.tab}`)}
            className="w-full text-left px-3.5 py-3 flex items-center gap-2.5 hover:bg-[#F4F9FE] active:scale-[0.99] transition-all"
          >
            <span
              className="w-9 h-9 rounded-2xl flex items-center justify-center text-[18px] shrink-0"
              style={{ background: `${r.color}1A`, border: `1px solid ${r.color}40` }}
            >
              {r.icon}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13.5px] font-extrabold text-slate-800 truncate">
                <span className="text-[11px] font-black mr-1" style={{ color: r.color }}>
                  {r.num}
                </span>
                {r.title}
              </p>
              <p className="text-[11.5px] text-slate-500 truncate">{r.desc}</p>
            </div>
            <span
              className={`text-[11px] font-black px-2.5 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
                r.done ? 'bg-[#E3F8EE] text-[#007A40] border-[#00A859]/30' : 'bg-[#E6F1FC] text-[#005EB8] border-[#005EB8]/20'
              }`}
            >
              {r.badge}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
};

// ─── 하단 플로팅 화이트 필 네비게이션 (두산 인데버 블루 #005EB8) ──────────────
const BottomNav: React.FC<{ active: string }> = ({ active }) => {
  const navigate = useNavigate();
  const eventConfig = useEventConfig();
  const showArTab = eventConfig.enableArMission && eventConfig.learningDisplay !== 'learning-only';
  const showLearningTab = eventConfig.learningDisplay !== 'off';
  const showMapTab = eventConfig.step2Mode !== 'indoor' && eventConfig.learningDisplay !== 'learning-only';
  const NAV = [
    { key: '/',            icon: '🏠', label: '홈' },
    ...(showArTab ? [{ key: '/ar',          icon: '🎁', label: '보물찾기' }] : []),
    ...(showMapTab ? [{ key: '/map',         icon: '🗺️', label: '지도' }] : []),
    ...(showLearningTab ? [{ key: '/learning',    icon: '💬', label: '토의' }] : []),
    { key: '/leaderboard', icon: '🏆', label: '순위' },
  ];
  return (
    <div className="fixed bottom-3 left-0 right-0 max-w-[430px] mx-auto px-4 z-40 pointer-events-none">
      <nav className="pointer-events-auto bg-white/95 backdrop-blur-xl border border-[#005EB8]/15 rounded-[28px] shadow-[0_10px_30px_rgba(0,94,184,0.16)] flex justify-around items-center py-2 px-1.5">
        {NAV.map((n) => {
          const isActive = active === n.key;
          return (
            <button
              key={n.key}
              onClick={() => navigate(n.key)}
              className={`flex flex-col items-center justify-center gap-0.5 px-2.5 py-1 rounded-2xl transition-all active:scale-95 ${
                isActive ? 'bg-[#E6F1FC] text-[#005EB8]' : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              <span className={`text-[19px] leading-none transition-transform ${isActive ? 'scale-110' : 'opacity-80'}`}>
                {n.icon}
              </span>
              <span className={`text-[10.5px] whitespace-nowrap mt-0.5 ${isActive ? 'text-[#005EB8] font-black' : 'text-slate-500 font-bold'}`}>
                {n.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};

// ─── 대시보드 메인 컴포넌트 ───────────────────────────────────
const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const {
    myTeam,
    participantName,
    participantCompany,
    selectedCourse,
    isPeopleQuestSubmitted,
    answeredQuizIds,
    syncSessionData,
    lastResetAt,
    resetLocalProgress,
    setPeopleQuestSubmitted,
  } = useAppStore();

  const [rawSessionData, setRawSessionData] = useState<any>({});
  const [nowMs, setNowMs] = useState<number>(Date.now());
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isCertModalOpen, setIsCertModalOpen] = useState(false);
  const [isTutorialModalOpen, setIsTutorialModalOpen] = useState(false);
  const [isThemeGardenModalOpen, setIsThemeGardenModalOpen] = useState(false);
  const [isStepMissionModalOpen, setIsStepMissionModalOpen] = useState(false);
  const [isArMissionModalOpen, setIsArMissionModalOpen] = useState(false);
  const [isPhotoVoteModalOpen, setIsPhotoVoteModalOpen] = useState(false);
  const [isWrapupQuizModalOpen, setIsWrapupQuizModalOpen] = useState(false);
  const [credoQuizRound, setCredoQuizRound] = useState<1 | 2 | null>(null);
  const [isOlympicModalOpen, setIsOlympicModalOpen] = useState(false);
  const [isShortformModalOpen, setIsShortformModalOpen] = useState(false);
  const [raceMode, setRaceMode] = useState<'daily' | 'total'>('daily');
  const eventConfig = useEventConfig();
  const learningDisplay = eventConfig.learningDisplay || 'off';
  const currentProgramDay = (eventConfig.currentProgramDay || 1) as ProgramDay;

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const teamId = normalizeTeamId(myTeam?.id);
  const participantId = participantName
    ? createParticipantId(participantName, participantCompany)
    : 'anonymous';

  const dbUrl = FIREBASE_DB_URL;

  // 1. RTDB 데이터를 단일 진실 공급원(Single Source of Truth)으로 삼는 조별 점수 계산
  const { teams } = useMemo(() => {
    const participants = (rawSessionData?.participants && typeof rawSessionData.participants === 'object')
      ? rawSessionData.participants
      : {};
    const quests = (rawSessionData?.peopleQuest && typeof rawSessionData.peopleQuest === 'object')
      ? rawSessionData.peopleQuest
      : {};
    const themePhotos = (rawSessionData?.themeGardenPhotos && typeof rawSessionData.themeGardenPhotos === 'object')
      ? rawSessionData.themeGardenPhotos
      : {};
    const photoVotes = (rawSessionData?.photoVotes && typeof rawSessionData.photoVotes === 'object')
      ? rawSessionData.photoVotes
      : {};
    const wrapupQuizzes = (rawSessionData?.wrapupQuizzes && typeof rawSessionData.wrapupQuizzes === 'object')
      ? rawSessionData.wrapupQuizzes
      : {};
    const stepMissions = (rawSessionData?.stepMissions && typeof rawSessionData.stepMissions === 'object')
      ? rawSessionData.stepMissions
      : {};
    const arMissions = (rawSessionData?.arMissions && typeof rawSessionData.arMissions === 'object')
      ? rawSessionData.arMissions
      : {};

    return calculateLeaderboardData(
      participants,
      quests,
      {
        name: participantName,
        company: participantCompany,
        teamId,
        answeredQuizIds,
        isPeopleQuestSubmitted,
        isThemeGardenSubmitted: isThemeGardenDoneForTeam(teamId, themePhotos),
      },
      themePhotos,
      photoVotes,
      wrapupQuizzes,
      rawSessionData?.tutorials || {},
      stepMissions,
      arMissions,
      rawSessionData?.learning || {}
    );
  }, [rawSessionData, participantName, participantCompany, teamId, answeredQuizIds, isPeopleQuestSubmitted]);

  // 2. 파생 점수 및 상태 산출 (5일 일간/종합 2트랙 통합)
  const fiveDay = useMemo(() => calculateFiveDayScores(rawSessionData), [rawSessionData]);
  const displayTeams = useMemo(
    () => fiveDay.getTeamsForView(raceMode, currentProgramDay, teams),
    [fiveDay, raceMode, currentProgramDay, teams]
  );

  const myRankObj = useMemo(() => {
    return displayTeams.find(t => t.id === teamId) || displayTeams[0];
  }, [displayTeams, teamId]);

  const teamScore = myRankObj ? myRankObj.score : 0;
  const teamRank = myRankObj ? myRankObj.rank : 1;

  const gpsFoundCount = useMemo(() => {
    const rec = rawSessionData?.gpsTreasures?.[teamId] || {};
    return YEONKANG_GPS_TREASURES.filter(s => rec[s.id]?.found).length;
  }, [rawSessionData, teamId]);

  const credoR1Rec = rawSessionData?.credoQuizzes?.round1?.[teamId];
  const credoR2Rec = rawSessionData?.credoQuizzes?.round2?.[teamId];
  const olympicTotal = useMemo(() => {
    const rec = rawSessionData?.olympicScores?.[teamId] || {};
    return Object.values(rec).reduce((sum: number, v: any) => sum + (Number(v) || 0), 0);
  }, [rawSessionData, teamId]);
  const shortformSubmitted = !!rawSessionData?.shortforms?.[teamId]?.title;
  const shortformVotesUsed = getVotedTeamIdsFromVoteRecord(rawSessionData?.shortformVotes?.[teamId]).length;

  const pqSubmitted = useMemo(() => {
    const quests = (rawSessionData?.peopleQuest && typeof rawSessionData.peopleQuest === 'object')
      ? rawSessionData.peopleQuest
      : {};
    return isPqSubmittedForTeam(teamId, quests) || isPeopleQuestSubmitted || false;
  }, [rawSessionData, teamId, isPeopleQuestSubmitted]);

  const themeGardenDone = useMemo(() => {
    const themePhotos = (rawSessionData?.themeGardenPhotos && typeof rawSessionData.themeGardenPhotos === 'object')
      ? rawSessionData.themeGardenPhotos
      : {};
    return isThemeGardenDoneForTeam(teamId, themePhotos);
  }, [rawSessionData, teamId]);

  const stepMissionDone = useMemo(() => {
    const stepMissions = (rawSessionData?.stepMissions && typeof rawSessionData.stepMissions === 'object')
      ? rawSessionData.stepMissions
      : {};
    return isStepMissionDoneForTeam(teamId, stepMissions);
  }, [rawSessionData, teamId]);

  const arMissionDone = useMemo(() => {
    const arMissions = (rawSessionData?.arMissions && typeof rawSessionData.arMissions === 'object')
      ? rawSessionData.arMissions
      : {};
    return isArMissionDoneForTeam(teamId, arMissions);
  }, [rawSessionData, teamId]);

  const hasGroundRulesDone = useMemo(() => {
    return !!(rawSessionData?.groundRules?.[teamId]);
  }, [rawSessionData, teamId]);

  const hasTutorialDone = useMemo(() => {
    return !!(rawSessionData?.tutorials?.[teamId]?.completed);
  }, [rawSessionData, teamId]);

  const uploadedPhotosCount = useMemo(() => {
    const themePhotos = rawSessionData?.themeGardenPhotos || {};
    return WORKSHOP_TEAMS.filter(t => !!(themePhotos[t.id]?.photoUrl)).length;
  }, [rawSessionData]);

  const myTeamVotesUsed = useMemo(() => {
    const myVoteRec = rawSessionData?.photoVotes?.[teamId];
    return getVotedTeamIdsFromVoteRecord(myVoteRec).length;
  }, [rawSessionData, teamId]);

  const myWrapupQuizInfo = useMemo(() => {
    return getWrapupQuizScoreForTeam(teamId, rawSessionData?.wrapupQuizzes || {});
  }, [rawSessionData, teamId]);

  const forceOpenStep4 = !!(rawSessionData?.step4ForceOpen);
  const { formattedTimeLeft, isStep3Completed, isStep4Open } = useMemo(() => {
    return getFinalGatheringInfo(nowMs, forceOpenStep4);
  }, [nowMs, forceOpenStep4]);

  const maxScore = useMemo(() => {
    return Math.max(...teams.map(r => r.score), getCourseTotalMaxPoints(selectedCourse));
  }, [teams, selectedCourse]);

  // 3. RTDB 데이터 수신 및 세션 리셋 감지 처리
  const processSessionData = (data: any) => {
    if (!data || typeof data !== 'object') {
      setRawSessionData({});
      return;
    }

    if (data.lastResetAt && (!lastResetAt || data.lastResetAt > lastResetAt)) {
      resetLocalProgress(data.lastResetAt);
    }

    const pqRecord = getPqForTeam(teamId, data.peopleQuest || {});
    if (pqRecord && pqRecord.status === 'draft' && isPeopleQuestSubmitted) {
      setPeopleQuestSubmitted(false);
    }

    setRawSessionData(data);
  };

  // 4. 스토어 동기화
  useEffect(() => {
    if (myRankObj) {
      syncSessionData({
        teams,
        myTeamScore: teamScore,
        myTeamRank: teamRank,
        myTeamMissionsCompleted: myRankObj.missionsCompleted,
        isPeopleQuestSubmitted: pqSubmitted,
      });
    }
  }, [teams, teamScore, teamRank, myRankObj, pqSubmitted, teamId, syncSessionData]);

  // 5. Dual-Channel 실시간 데이터 로드
  useEffect(() => {
    const fetchSessionData = async () => {
      try {
        const res = await fetch(`${dbUrl}/sessions/trekking2026.json?t=${Date.now()}`, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          processSessionData(data);
        } else {
          processSessionData({});
        }
      } catch (err) {
        console.warn('대시보드 REST 폴링 경고:', err);
      }
    };

    fetchSessionData();
    const pollInterval = setInterval(fetchSessionData, 2500);

    let unsubscribe = () => {};
    try {
      const sessionRef = ref(rtdb, 'sessions/trekking2026');
      unsubscribe = onValue(
        sessionRef,
        (snapshot) => {
          if (!snapshot.exists()) {
            processSessionData({});
            return;
          }
          const data = snapshot.val();
          processSessionData(data);
        },
        (error) => {
          console.warn('대시보드 실시간 동기화 경고:', error);
        }
      );
    } catch (e) {
      console.warn('Firebase 리스너 등록 경고:', e);
    }

    return () => {
      clearInterval(pollInterval);
      unsubscribe();
    };
  }, [teamId, participantId, dbUrl, lastResetAt]);

  const totalMissions = (pqSubmitted ? 1 : 0) + (themeGardenDone ? 1 : 0);
  const isAllCompleted = pqSubmitted && themeGardenDone && myWrapupQuizInfo.completed;

  // 6. 참가자 프로필 자동 동기화
  useEffect(() => {
    if (!participantName || !myTeam) return;
    const pId = createParticipantId(participantName, participantCompany);

    let localAnswers: Record<string, string> = {};
    try {
      const saved = localStorage.getItem('my_info_answers_draft');
      if (saved) localAnswers = JSON.parse(saved);
    } catch {}

    const payload = {
      name: participantName.trim(),
      company: participantCompany || '',
      teamId: myTeam.id,
      teamName: myTeam.name,
      course: myTeam.assignedCourse || 'forest',
      myInfo: localAnswers,
      truth1: localAnswers['q1_passion'] || '',
      truth2: localAnswers['q5_unexpectedFact'] || localAnswers['q3_bucketList'] || '',
      lie: localAnswers['q4_dreamJob'] || '',
      status: 'active',
      updatedAt: new Date().toISOString(),
    };

    // 관리자 리셋 이후 남아있던 기기가 예전 데이터를 다시 써넣지 않도록, 서버 리셋 시각을 먼저 확인
    fetch(`${dbUrl}/sessions/trekking2026/lastResetAt.json?t=${Date.now()}`, { cache: 'no-store' })
      .then(res => (res.ok ? res.json() : null))
      .then((serverResetAt) => {
        if (serverResetAt && (!lastResetAt || serverResetAt > lastResetAt)) {
          resetLocalProgress(serverResetAt);
          return;
        }
        return fetch(`${dbUrl}/sessions/trekking2026/participants/${encodeURIComponent(pId)}.json`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      })
      .catch(err => console.warn('Dashboard 자동 프로필 동기화 경고:', err));
  }, [participantName, participantCompany, myTeam?.id, dbUrl]);

  return (
    <div className="max-w-[430px] mx-auto bg-gradient-to-b from-[#E2EFFB] via-[#EEF6FD] to-[#F7FAF8] min-h-screen pb-28 font-['Noto_Sans_KR'] text-slate-800">
      <Header
        onOpenProfile={() => setIsProfileModalOpen(true)}
        forceOpenStep4={forceOpenStep4}
        hideTimer={learningDisplay === 'learning-only'}
        teamScore={teamScore}
        teamRank={teamRank}
      />

      {/* 🏃 실시간 6개 조 두산 탐험대 캐릭터 레이스 + 일간/종합 토글 */}
      <div className="px-3.5 pt-1.5 pb-2.5 space-y-1.5">
        <div className="flex items-center justify-between px-1">
          <span className="text-[11.5px] font-black text-[#005EB8]">
            🗓️ 현재 진행: DAY {currentProgramDay}
          </span>
          <div className="inline-flex bg-white/90 border border-[#005EB8]/20 rounded-full p-0.5 shadow-sm">
            <button
              type="button"
              onClick={() => setRaceMode('daily')}
              className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-black transition-all ${
                raceMode === 'daily' ? 'bg-[#005EB8] text-white' : 'text-slate-500'
              }`}
            >
              오늘 (DAY {currentProgramDay})
            </button>
            <button
              type="button"
              onClick={() => setRaceMode('total')}
              className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-black transition-all ${
                raceMode === 'total' ? 'bg-[#005EB8] text-white' : 'text-slate-500'
              }`}
            >
              5일 종합
            </button>
          </div>
        </div>
        <CharacterRaceTrack
          teams={displayTeams}
          myTeamId={teamId}
          compact
          onClick={() => navigate('/leaderboard')}
        />
      </div>

      {/* 📚 학습 전용 모드: 과목별 토의 모듈 최상단 노출 */}
      {learningDisplay === 'learning-only' && (
        <LearningLabSection learningRaw={rawSessionData?.learning} teamId={teamId} participantPid={participantId} />
      )}
      {learningDisplay !== 'learning-only' && (
        <DoosanEcoQuestMap
          teamId={teamId}
          currentDay={currentProgramDay}
          hasTutorialDone={hasTutorialDone}
          hasGroundRulesDone={hasGroundRulesDone}
          themeGardenDone={themeGardenDone}
          pqSubmitted={pqSubmitted}
          stepMissionDone={stepMissionDone}
          gpsFoundCount={gpsFoundCount}
          credoR1Done={!!credoR1Rec?.completed}
          credoR1Score={Number(credoR1Rec?.score) || 0}
          credoR2Done={!!credoR2Rec?.completed}
          credoR2Score={Number(credoR2Rec?.score) || 0}
          olympicTotal={olympicTotal}
          shortformSubmitted={shortformSubmitted}
          shortformVotesUsed={shortformVotesUsed}
          isAllCompleted={isAllCompleted}
          uploadedPhotosCount={uploadedPhotosCount}
          myTeamVotesUsed={myTeamVotesUsed}
          myWrapupQuizPoints={myWrapupQuizInfo.points}
          myWrapupQuizDone={myWrapupQuizInfo.completed}
          onOpenTutorialModal={() => setIsTutorialModalOpen(true)}
          onOpenThemeGardenModal={() => setIsThemeGardenModalOpen(true)}
          onOpenStepMissionModal={() => setIsStepMissionModalOpen(true)}
          onOpenCredoQuiz={(r) => setCredoQuizRound(r)}
          onOpenOlympicModal={() => setIsOlympicModalOpen(true)}
          onOpenPhotoVoteModal={() => setIsPhotoVoteModalOpen(true)}
          onOpenWrapupQuizModal={() => setIsWrapupQuizModalOpen(true)}
          onOpenShortformModal={() => setIsShortformModalOpen(true)}
          onOpenCertificate={() => setIsCertModalOpen(true)}
        />
      )}
      {/* 📚 팀빌딩 + 학습 병행 모드: 어드벤처 섬 아래 LEARNING LAB 노출 */}
      {learningDisplay === 'with-teambuilding' && (
        <LearningLabSection learningRaw={rawSessionData?.learning} teamId={teamId} participantPid={participantId} />
      )}
      <BottomNav active="/" />

      {/* STEP 1: 조별 그라운드룰 & 연습 퀴즈 모달 */}
      <TutorialGroundRulesModal
        isOpen={isTutorialModalOpen}
        onClose={() => setIsTutorialModalOpen(false)}
        teamId={teamId}
        participantName={participantName}
        participantCompany={participantCompany}
      />

      {/* STEP 2: 조별 단체사진 촬영 & 업로드 모달 */}
      <ThemeGardenMissionModal
        isOpen={isThemeGardenModalOpen}
        onClose={() => setIsThemeGardenModalOpen(false)}
        teamId={teamId}
        participantName={participantName}
        participantCompany={participantCompany}
        onPhotoUploaded={() => {
          fetch(`${dbUrl}/sessions/trekking2026.json?t=${Date.now()}`)
            .then(res => res.json())
            .then(processSessionData)
            .catch(() => {});
        }}
      />

      {/* STEP 2 모듈형 블록 1: 실내 만보기 에너지 게이지 모달 */}
      <StepEnergyMissionModal
        isOpen={isStepMissionModalOpen}
        onClose={() => setIsStepMissionModalOpen(false)}
        teamId={teamId}
        participantName={participantName}
        onMissionUpdated={() => {
          fetch(`${dbUrl}/sessions/trekking2026.json?t=${Date.now()}`, { cache: 'no-store' })
            .then(res => res.json())
            .then(processSessionData)
            .catch(() => {});
        }}
      />

      {/* STEP 2 모듈형 블록 2: 웹 AR 360° 실내 보물찾기 모달 */}
      <WebArTreasureModal
        isOpen={isArMissionModalOpen}
        onClose={() => setIsArMissionModalOpen(false)}
        teamId={teamId}
        participantName={participantName}
        onMissionUpdated={() => {
          fetch(`${dbUrl}/sessions/trekking2026.json?t=${Date.now()}`, { cache: 'no-store' })
            .then(res => res.json())
            .then(processSessionData)
            .catch(() => {});
        }}
      />

      {/* 📘 DAY 2 / DAY 3: 두산 Credo 라이브 퀴즈 모달 (조 대표 제출) */}
      <CredoQuizModal
        isOpen={credoQuizRound !== null}
        round={credoQuizRound || 1}
        onClose={() => setCredoQuizRound(null)}
        teamId={teamId}
        participantName={participantName}
        onSubmitted={() => {
          fetch(`${dbUrl}/sessions/trekking2026.json?t=${Date.now()}`, { cache: 'no-store' })
            .then(res => res.json())
            .then(processSessionData)
            .catch(() => {});
        }}
      />

      {/* 🏅 DAY 3 오후: 두산 팀 올림픽 라이브 스코어보드 */}
      <OlympicScoreModal
        isOpen={isOlympicModalOpen}
        onClose={() => setIsOlympicModalOpen(false)}
        olympicScores={rawSessionData?.olympicScores || {}}
        myTeamId={teamId}
      />

      {/* 🎬 DAY 5: 두산 Credo 숏폼 어워즈 (썸네일 출품 + 실시간 투표) */}
      <ShortformAwardsModal
        isOpen={isShortformModalOpen}
        onClose={() => setIsShortformModalOpen(false)}
        teamId={teamId}
        participantName={participantName}
        shortforms={rawSessionData?.shortforms || {}}
        shortformVotes={rawSessionData?.shortformVotes || {}}
        voteOpen={eventConfig.shortformVoteOpen !== false}
        onUpdated={() => {
          fetch(`${dbUrl}/sessions/trekking2026.json?t=${Date.now()}`, { cache: 'no-store' })
            .then(res => res.json())
            .then(processSessionData)
            .catch(() => {});
        }}
      />

      {/* STEP 4: 실시간 단체사진 갤러리 & 투표 모달 */}
      <PhotoVoteModal
        isOpen={isPhotoVoteModalOpen}
        onClose={() => setIsPhotoVoteModalOpen(false)}
        teamId={teamId}
        participantName={participantName}
        onVoteSubmitted={() => {
          fetch(`${dbUrl}/sessions/trekking2026.json?t=${Date.now()}`, { cache: 'no-store' })
            .then(res => res.json())
            .then(processSessionData)
            .catch(() => {});
        }}
      />

      {/* STEP 4: Q2 퀴즈 모달 (연강원·대공원 공통) */}
      {true && (
        <YeonkangWrapupQuizModal
          isOpen={isWrapupQuizModalOpen}
          onClose={() => setIsWrapupQuizModalOpen(false)}
          teamId={teamId}
          participantName={participantName}
          onQuizSubmitted={() => {
            fetch(`${dbUrl}/sessions/trekking2026.json?t=${Date.now()}`, { cache: 'no-store' })
              .then(res => res.json())
              .then(processSessionData)
              .catch(() => {});
          }}
        />
      )}

      {/* 내 프로필 및 4문항 답변 실시간 수정 모달 */}
      <MyProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
      />

      {/* 트레킹 완주 인증서 모달 */}
      <CompletionCertificateModal
        isOpen={isCertModalOpen}
        onClose={() => setIsCertModalOpen(false)}
        teamScore={teamScore}
        totalMissions={totalMissions}
      />
    </div>
  );
};

export default Dashboard;
export { BottomNav };

import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import doosanEcoIslandImg from '../../assets/doosan-eco-island.jpg';
import { getTeamMascot } from '../../config/teamMascots';
import { MascotCharacter } from '../shared/MascotCharacter';
import { useEventConfig } from '../../hooks/useEventConfig';
import { FIVE_DAY_META, YEONKANG_GPS_TREASURES, type ProgramDay } from '../../config/fiveDayConfig';
import { WORKSHOP_TEAMS } from '../../config/workshopConfig';

interface Props {
  teamId: string;
  currentDay: ProgramDay;
  hasTutorialDone: boolean;
  hasGroundRulesDone: boolean;
  themeGardenDone: boolean;
  pqSubmitted: boolean;
  stepMissionDone: boolean;
  gpsFoundCount: number;
  credoR1Done: boolean;
  credoR1Score: number;
  credoR2Done: boolean;
  credoR2Score: number;
  olympicTotal: number;
  shortformSubmitted: boolean;
  shortformVotesUsed: number;
  uploadedPhotosCount: number;
  myTeamVotesUsed: number;
  myWrapupQuizPoints: number;
  myWrapupQuizDone: boolean;
  isAllCompleted: boolean;
  onOpenTutorialModal: () => void;
  onOpenThemeGardenModal: () => void;
  onOpenStepMissionModal: () => void;
  onOpenCredoQuiz: (round: 1 | 2) => void;
  onOpenOlympicModal: () => void;
  onOpenPhotoVoteModal: () => void;
  onOpenWrapupQuizModal: () => void;
  onOpenShortformModal: () => void;
  onOpenCertificate: () => void;
}

/**
 * 🗺️ 두산연강원 5일 과정 2.5D 에코-캠퍼스 어드벤처 로드맵 (DAY 1 ~ DAY 5)
 * - 하루에 하나의 메인 미션이 배정되며, 우리 조 3D 캐릭터가 오늘의 DAY 발판 위에 올라가 안내
 */
export const DoosanEcoQuestMap: React.FC<Props> = ({
  teamId,
  currentDay,
  hasTutorialDone,
  hasGroundRulesDone,
  themeGardenDone,
  pqSubmitted,
  stepMissionDone,
  gpsFoundCount,
  credoR1Done,
  credoR1Score,
  credoR2Done,
  credoR2Score,
  olympicTotal,
  shortformSubmitted,
  shortformVotesUsed,
  uploadedPhotosCount,
  myTeamVotesUsed,
  myWrapupQuizPoints,
  myWrapupQuizDone,
  isAllCompleted,
  onOpenTutorialModal,
  onOpenThemeGardenModal,
  onOpenStepMissionModal,
  onOpenCredoQuiz,
  onOpenOlympicModal,
  onOpenPhotoVoteModal,
  onOpenWrapupQuizModal,
  onOpenShortformModal,
  onOpenCertificate,
}) => {
  const navigate = useNavigate();
  const eventConfig = useEventConfig();
  const mascot = getTeamMascot(teamId);
  const [selectedDay, setSelectedDay] = useState<ProgramDay>(currentDay);

  useEffect(() => {
    setSelectedDay(currentDay);
  }, [currentDay]);

  const useStepTalk = eventConfig.step2Mode === 'indoor' || eventConfig.enableStepMission;
  const isDay1Done = (hasGroundRulesDone || hasTutorialDone) && (pqSubmitted || stepMissionDone);
  const isDay2Done = credoR1Done && gpsFoundCount >= 1;
  const isDay3Done = credoR2Done && olympicTotal > 0;
  const isDay4Done = themeGardenDone && myTeamVotesUsed >= 2;
  const isDay5Done = shortformSubmitted && shortformVotesUsed >= 1;

  const dayDoneMap: Record<ProgramDay, boolean> = {
    1: isDay1Done,
    2: isDay2Done,
    3: isDay3Done,
    4: isDay4Done,
    5: isDay5Done,
  };

  const activeMeta = FIVE_DAY_META.find(m => m.day === selectedDay) || FIVE_DAY_META[0];

  const MascotPin = ({ speech }: { speech: string }) => (
    <div className="flex flex-col items-center pointer-events-none select-none -mb-1">
      <div className="bg-white text-[#005EB8] text-[10.5px] font-black px-2.5 py-0.5 rounded-full shadow-md border border-[#005EB8]/25 whitespace-nowrap mb-0.5 relative">
        {speech}
        <span className="absolute left-1/2 -bottom-1 -translate-x-1/2 w-2 h-2 bg-white border-r border-b border-[#005EB8]/25 rotate-45" />
      </div>
      <div className="animate-mascot-bounce">
        <MascotCharacter teamId={teamId} size={62} />
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      {isAllCompleted && (
        <div className="mx-3.5 bg-gradient-to-r from-[#005EB8] via-[#00A3E0] to-[#00A859] rounded-3xl p-3.5 flex items-center justify-between shadow-lg shadow-[#005EB8]/25">
          <div className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-2xl bg-white/95 flex items-center justify-center text-2xl shadow-sm">
              🏆
            </span>
            <div>
              <h3 className="text-[14.5px] font-black text-white">5일 과정 완주 달성!</h3>
              <p className="text-[11.5px] font-bold text-white/85">두산연강원 완주 증서를 확인하세요</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenCertificate}
            className="px-3.5 py-2 bg-white text-[#005EB8] font-black text-[12px] rounded-2xl shadow active:scale-95 whitespace-nowrap"
          >
            증서 보기
          </button>
        </div>
      )}

      {/* ─── 2.5D 두산 에코-캠퍼스 5일 로드맵 섬 ─── */}
      <div className="relative mx-2 rounded-[32px] overflow-hidden shadow-[0_14px_40px_rgba(0,94,184,0.14)] border border-white/85 bg-[#E6F1FC]">
        <img
          src={doosanEcoIslandImg}
          alt="두산연강원 5일 어드벤처 캠퍼스"
          className="w-full aspect-[3/4] object-cover block select-none pointer-events-none"
        />

        {/* DAY 1 ~ DAY 5 인터랙티브 핀 */}
        {FIVE_DAY_META.map(meta => {
          const isToday = meta.day === currentDay;
          const isSelected = meta.day === selectedDay;
          const isDone = dayDoneMap[meta.day];
          return (
            <div
              key={meta.day}
              style={{ left: meta.pinPos.left, top: meta.pinPos.top }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center ${
                isToday ? 'z-30' : isSelected ? 'z-25' : 'z-20'
              }`}
            >
              {isToday && <MascotPin speech={`오늘 DAY ${meta.day}!`} />}
              <button
                type="button"
                onClick={() => setSelectedDay(meta.day)}
                className={`flex flex-col items-center active:scale-95 transition-transform`}
              >
                <div
                  className={`px-2.5 py-1 rounded-full shadow-lg border text-[10.5px] font-black whitespace-nowrap flex items-center gap-1 ${
                    isDone
                      ? 'bg-[#00A859] text-white border-emerald-300'
                      : isToday
                      ? 'bg-[#005EB8] text-white border-sky-300 animate-pulse-ring'
                      : isSelected
                      ? 'bg-slate-900 text-white border-slate-700'
                      : 'bg-white/95 text-slate-700 border-[#005EB8]/20'
                  }`}
                >
                  <span>{isDone ? '✓' : meta.emoji}</span>
                  <span>{meta.label}</span>
                </div>
                <span className="mt-0.5 px-2 py-[1px] rounded-full bg-white/90 text-[#005EB8] text-[9.5px] font-extrabold shadow-sm whitespace-nowrap">
                  {meta.shortTitle}
                </span>
              </button>
            </div>
          );
        })}
      </div>

      {/* ─── 5일 일차 선택 필 바 ─── */}
      <div className="px-3.5">
        <div className="grid grid-cols-5 gap-1.5 bg-white/90 p-1.5 rounded-2xl border border-[#005EB8]/15 shadow-sm">
          {FIVE_DAY_META.map(m => {
            const isSel = m.day === selectedDay;
            const isToday = m.day === currentDay;
            return (
              <button
                key={m.day}
                type="button"
                onClick={() => setSelectedDay(m.day)}
                className={`py-1.5 rounded-xl text-[11px] font-black transition-all flex flex-col items-center leading-tight ${
                  isSel
                    ? 'bg-[#005EB8] text-white shadow'
                    : isToday
                    ? 'bg-[#E6F1FC] text-[#005EB8]'
                    : 'text-slate-500 hover:bg-slate-50'
                }`}
              >
                <span>DAY {m.day}</span>
                {isToday && <span className={`text-[8.5px] ${isSel ? 'text-sky-200' : 'text-[#00A859]'}`}>오늘</span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* ─── 선택된 일차의 데일리 미션 카드 ─── */}
      <div className="mx-3.5 bg-white/95 backdrop-blur-md border border-[#005EB8]/15 rounded-3xl p-4 shadow-[0_8px_24px_rgba(0,94,184,0.08)] space-y-2.5">
        <div className="flex items-start justify-between gap-2 pb-1 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-black bg-[#005EB8] text-white px-2 py-0.5 rounded-full">
                {activeMeta.label}
              </span>
              <span className="text-[11px] font-extrabold text-[#00A859] bg-[#E3F8EE] px-2 py-0.5 rounded-full">
                🏆 {activeMeta.awardTitle}
              </span>
            </div>
            <h3 className="text-[15px] font-black text-slate-900 mt-1">{activeMeta.shortTitle}</h3>
            <p className="text-[11.5px] text-slate-500 font-medium">{activeMeta.subtitle}</p>
          </div>
        </div>

        {/* DAY 1: 팀빌딩 (1시간) */}
        {selectedDay === 1 && (
          <div className="space-y-2">
            <button
              type="button"
              onClick={onOpenTutorialModal}
              className="w-full flex items-center justify-between gap-2 px-3.5 py-3 rounded-2xl border bg-[#F4F9FE] border-[#005EB8]/20 active:scale-[0.98]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-white shadow-sm flex items-center justify-center text-lg">🏕️</span>
                <div className="text-left min-w-0">
                  <p className="text-[13.5px] font-extrabold text-slate-800 truncate">1. 우리 조 그라운드룰 & 연습 퀴즈</p>
                  <p className="text-[11px] text-slate-500">팀빌딩 시작 · 조 대표 1명 제출 (+100pt)</p>
                </div>
              </div>
              <span className={`text-[11px] font-black px-2.5 py-1 rounded-full shrink-0 ${
                hasGroundRulesDone || hasTutorialDone ? 'bg-[#00A859] text-white' : 'bg-[#005EB8] text-white'
              }`}>
                {hasGroundRulesDone || hasTutorialDone ? '✓ 완료' : '시작 →'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => (useStepTalk ? onOpenStepMissionModal() : navigate('/people-quest'))}
              className="w-full flex items-center justify-between gap-2 px-3.5 py-3 rounded-2xl border bg-[#F4F9FE] border-[#005EB8]/20 active:scale-[0.98]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-white shadow-sm flex items-center justify-center text-lg">💬</span>
                <div className="text-left min-w-0">
                  <p className="text-[13.5px] font-extrabold text-slate-800 truncate">2. 최고의 스토리 동료 추천</p>
                  <p className="text-[11px] text-slate-500">나의 정보 4문항 토크 후 추천 (+100pt)</p>
                </div>
              </div>
              <span className={`text-[11px] font-black px-2.5 py-1 rounded-full shrink-0 ${
                pqSubmitted || stepMissionDone ? 'bg-[#00A859] text-white' : 'bg-[#005EB8] text-white'
              }`}>
                {pqSubmitted || stepMissionDone ? '✓ 완료' : '도전 →'}
              </span>
            </button>
          </div>
        )}

        {/* DAY 2: 오전 Credo 퀴즈 ① + 연강원 GPS 보물찾기 */}
        {selectedDay === 2 && (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => onOpenCredoQuiz(1)}
              className="w-full flex items-center justify-between gap-2 px-3.5 py-3 rounded-2xl border bg-[#F4F9FE] border-[#005EB8]/25 active:scale-[0.98]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-white shadow-sm flex items-center justify-center text-lg">📘</span>
                <div className="text-left min-w-0">
                  <p className="text-[13.5px] font-extrabold text-slate-800 truncate">1. 두산 Credo 퀴즈 Round 1 (오전 1시간)</p>
                  <p className="text-[11px] text-slate-500">조원 상의 후 조 대표 1명 제출 · 최대 +250pt</p>
                </div>
              </div>
              <span className={`text-[11px] font-black px-2.5 py-1 rounded-full shrink-0 ${
                credoR1Done ? 'bg-[#00A859] text-white' : 'bg-[#005EB8] text-white'
              }`}>
                {credoR1Done ? `✓ +${credoR1Score}pt` : '풀기 →'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/ar')}
              className="w-full flex items-center justify-between gap-2 px-3.5 py-3 rounded-2xl border bg-[#E3F8EE]/60 border-[#00A859]/30 active:scale-[0.98]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-white shadow-sm flex items-center justify-center text-lg">📍</span>
                <div className="text-left min-w-0">
                  <p className="text-[13.5px] font-extrabold text-slate-800 truncate">2. 연강원 GPS 보물찾기 (6스팟 사진 인증)</p>
                  <p className="text-[11px] text-slate-500">두산무궁화·배나무·감나무 등 30m 근접 촬영</p>
                </div>
              </div>
              <span className="text-[11px] font-black px-2.5 py-1 rounded-full bg-[#00A859] text-white shrink-0">
                {gpsFoundCount}/{YEONKANG_GPS_TREASURES.length}곳 →
              </span>
            </button>
          </div>
        )}

        {/* DAY 3: 오전 Credo 퀴즈 ② + 오후 팀 올림픽 */}
        {selectedDay === 3 && (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => onOpenCredoQuiz(2)}
              className="w-full flex items-center justify-between gap-2 px-3.5 py-3 rounded-2xl border bg-[#F4F9FE] border-[#005EB8]/25 active:scale-[0.98]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-white shadow-sm flex items-center justify-center text-lg">📗</span>
                <div className="text-left min-w-0">
                  <p className="text-[13.5px] font-extrabold text-slate-800 truncate">1. 두산 Credo 퀴즈 Round 2 (오전 1시간)</p>
                  <p className="text-[11px] text-slate-500">조원 상의 후 조 대표 1명 제출 · 최대 +250pt</p>
                </div>
              </div>
              <span className={`text-[11px] font-black px-2.5 py-1 rounded-full shrink-0 ${
                credoR2Done ? 'bg-[#00A859] text-white' : 'bg-[#005EB8] text-white'
              }`}>
                {credoR2Done ? `✓ +${credoR2Score}pt` : '풀기 →'}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenOlympicModal}
              className="w-full flex items-center justify-between gap-2 px-3.5 py-3 rounded-2xl border bg-amber-50/80 border-amber-300/70 active:scale-[0.98]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-white shadow-sm flex items-center justify-center text-lg">🏅</span>
                <div className="text-left min-w-0">
                  <p className="text-[13.5px] font-extrabold text-slate-800 truncate">2. 두산 팀 올림픽 실시간 스코어보드</p>
                  <p className="text-[11px] text-slate-500">오후 마지막 교육시간 · 종목별 라이브 점수 확인</p>
                </div>
              </div>
              <span className="text-[11px] font-black px-2.5 py-1 rounded-full bg-amber-500 text-white shrink-0">
                {olympicTotal > 0 ? `${olympicTotal}pt` : '점수판 →'}
              </span>
            </button>
          </div>
        )}

        {/* DAY 4: 단체사진 제출 & 포토 콘테스트 투표 */}
        {selectedDay === 4 && (
          <div className="space-y-2">
            <button
              type="button"
              onClick={onOpenThemeGardenModal}
              className="w-full flex items-center justify-between gap-2 px-3.5 py-3 rounded-2xl border bg-[#F4F9FE] border-[#005EB8]/20 active:scale-[0.98]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-white shadow-sm flex items-center justify-center text-lg">📸</span>
                <div className="text-left min-w-0">
                  <p className="text-[13.5px] font-extrabold text-slate-800 truncate">1. 연강원 조별 단체사진 등록</p>
                  <p className="text-[11px] text-slate-500">현재 {uploadedPhotosCount}/{WORKSHOP_TEAMS.length}조 등록 · +100pt</p>
                </div>
              </div>
              <span className={`text-[11px] font-black px-2.5 py-1 rounded-full shrink-0 ${
                themeGardenDone ? 'bg-[#00A859] text-white' : 'bg-[#005EB8] text-white'
              }`}>
                {themeGardenDone ? '✓ 등록됨' : '등록 →'}
              </span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onOpenPhotoVoteModal}
                className="p-3 rounded-2xl border bg-[#E6F1FC] border-[#005EB8]/25 text-left active:scale-[0.98]"
              >
                <div className="flex items-center justify-between mb-1">
                  <span>🗳️</span>
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[#005EB8] text-white">
                    {myTeamVotesUsed >= 2 ? '2/2표 ✓' : '투표 →'}
                  </span>
                </div>
                <p className="text-[12.5px] font-extrabold text-slate-800">단체사진 투표</p>
                <p className="text-[10.5px] text-slate-500">1표당 +200pt 시상</p>
              </button>

              <button
                type="button"
                onClick={onOpenWrapupQuizModal}
                className="p-3 rounded-2xl border bg-sky-50 border-sky-200 text-left active:scale-[0.98]"
              >
                <div className="flex items-center justify-between mb-1">
                  <span>🏆</span>
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[#00A3E0] text-white">
                    {myWrapupQuizDone ? `+${myWrapupQuizPoints}pt ✓` : '보너스 →'}
                  </span>
                </div>
                <p className="text-[12.5px] font-extrabold text-slate-800">연강원 보너스 퀴즈</p>
                <p className="text-[10.5px] text-slate-500">캠퍼스 확인 퀴즈</p>
              </button>
            </div>
          </div>
        )}

        {/* DAY 5: 3시간 Credo 숏폼 영상 출품(썸네일) & 실시간 투표 */}
        {selectedDay === 5 && (
          <div className="space-y-2">
            <button
              type="button"
              onClick={onOpenShortformModal}
              className="w-full flex items-center justify-between gap-2 px-3.5 py-3.5 rounded-2xl border-2 bg-gradient-to-r from-[#E6F1FC] to-[#E3F8EE] border-[#005EB8]/35 active:scale-[0.98]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-10 h-10 rounded-2xl bg-white shadow-sm flex items-center justify-center text-2xl">🎬</span>
                <div className="text-left min-w-0">
                  <p className="text-[14px] font-black text-slate-900 truncate">두산 Credo 숏폼 출품 & 실시간 투표</p>
                  <p className="text-[11.5px] text-slate-600 font-medium">
                    썸네일 등록(+100pt) · 최종 영상 투표(1표당 +200pt)
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-black px-2.5 py-1 rounded-full bg-[#005EB8] text-white shrink-0">
                {shortformSubmitted ? `투표 ${shortformVotesUsed}/2` : '참여 →'}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenCertificate}
              className="w-full py-2.5 rounded-2xl bg-slate-900 text-white font-black text-[13px] active:scale-[0.98]"
            >
              📜 5일 과정 두산연강원 디지털 수료증 보기
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

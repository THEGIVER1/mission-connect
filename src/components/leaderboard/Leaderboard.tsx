import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../../store/useAppStore';
import { BottomNav } from '../dashboard/Dashboard';
import { LiveBadge, ScoreBar, AnimatedScoreCounter } from '../shared';
import { onValue, ref } from 'firebase/database';
import { rtdb, FIREBASE_DB_URL } from '../../lib/firebase';
import {
  WORKSHOP_TEAMS,
  PHOTO_VOTE_POINTS_PER_VOTE,
  getFinalGatheringInfo,
  FINAL_GATHERING_LABEL,
} from '../../config/workshopConfig';
import {
  calculateLeaderboardData,
  calculateFiveDayScores,
  normalizeTeamId,
  isPqSubmittedForTeam,
  calculatePhotoVoteCounts,
} from '../../utils/scoreCalculator';
import { useEventConfig } from '../../hooks/useEventConfig';
import type { ProgramDay } from '../../config/fiveDayConfig';
import type { Team } from '../../types';
import { getTeamMascot } from '../../config/teamMascots';
import { CharacterRaceTrack } from '../shared/CharacterRaceTrack';
import { MascotCharacter } from '../shared/MascotCharacter';

// ─────────────────────────────────────────────────────────────────
// 최종 집결 시간 (매일 2:20 기준) 타이머
// ─────────────────────────────────────────────────────────────────
function useSessionTimer() {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const { remainingMs, formattedTimeLeft } = getFinalGatheringInfo(now);
  const [h, m, s] = formattedTimeLeft.split(':');
  return { h, m, s, urgent: remainingMs > 0 && remainingMs < 15 * 60 * 1000, done: remainingMs === 0 };
}

// ─────────────────────────────────────────────────────────────────
// 통계 카드 행 (두산 인데버 블루 #005EB8 테마)
// ─────────────────────────────────────────────────────────────────
const StatsRow: React.FC<{ teams: Team[] }> = ({ teams }) => {
  const timer = useSessionTimer();
  const totalCompleted = teams.reduce((acc, t) => acc + (t.missionsCompleted || 0), 0);

  return (
    <div className="grid grid-cols-3 gap-2 px-3.5 pt-2.5 pb-1">
      {[
        { val: `${teams.length}개 조`, label: '참가 조', color: 'text-[#005EB8]' },
        { val: `${totalCompleted}건`, label: '완료 미션', color: 'text-[#00A859]' },
        {
          val: timer.done ? '집결 완료' : `${timer.h}:${timer.m}:${timer.s}`,
          label: `${FINAL_GATHERING_LABEL} 집결까지`,
          color: timer.urgent ? 'text-rose-500 animate-pulse' : 'text-amber-600 font-mono',
        },
      ].map(({ val, label, color }) => (
        <div key={label} className="bg-white/95 border border-[#005EB8]/15 rounded-2xl p-2.5 text-center shadow-sm">
          <div className={`font-bebas text-[22px] leading-none ${color}`}>{val}</div>
          <div className="text-[11px] font-bold text-slate-500 mt-1">{label}</div>
        </div>
      ))}
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────
// 시상대 TOP 3 (두산 탐험대 3D 캐릭터 포디움)
// ─────────────────────────────────────────────────────────────────
const Podium: React.FC<{ teams: Team[]; myTeamId: string }> = ({ teams, myTeamId }) => {
  const top3 = teams.slice(0, 3);
  if (top3.length < 3) return null;
  const podiumOrder = [top3[1], top3[0], top3[2]];

  return (
    <div className="flex items-end justify-center gap-2.5 pt-4 pb-2 px-2">
      {podiumOrder.map((team) => {
        if (!team) return null;
        const actualRank = team.rank;
        const isFirst = actualRank === 1;
        const isSecond = actualRank === 2;
        const isMe = team.id === myTeamId;

        const heights = isFirst ? 'h-28' : isSecond ? 'h-22' : 'h-20';
        const bgColors = isFirst
          ? 'bg-gradient-to-t from-amber-100 via-amber-50 to-white border-amber-300 shadow-lg shadow-amber-200/50'
          : isSecond
          ? 'bg-gradient-to-t from-[#E6F1FC] to-white border-[#005EB8]/30 shadow-sm'
          : 'bg-gradient-to-t from-[#E3F8EE] to-white border-[#00A859]/30 shadow-sm';

        return (
          <div key={team.id} className="flex-1 flex flex-col items-center max-w-[112px]">
            <div className={`-mb-1.5 z-10 ${isFirst ? 'animate-mascot-bounce' : ''}`}>
              <MascotCharacter teamId={team.id} size={isFirst ? 60 : 48} />
            </div>
            <div className={`w-full border-2 rounded-t-3xl rounded-b-xl flex flex-col items-center justify-between p-2 ${heights} ${bgColors} ${isMe ? 'ring-2 ring-[#005EB8] ring-offset-2 ring-offset-[#EEF6FD]' : ''}`}>
              <span className={`text-[12px] font-black px-2 py-0.5 rounded-full ${
                isFirst ? 'bg-amber-400 text-slate-900' : isSecond ? 'bg-[#E6F1FC] text-[#005EB8]' : 'bg-[#E3F8EE] text-[#007A40]'
              }`}>
                {isFirst ? '👑 1위' : `${actualRank}위`}
              </span>
              <div className="text-center w-full">
                <p className="text-[13.5px] font-black text-slate-800 truncate">{team.name}</p>
                <div className="font-bebas text-[#005EB8] text-[16px] leading-tight">
                  <AnimatedScoreCounter value={team.score} className="text-[#005EB8]" showGainBurst={false} />pt
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────
// 탭 1: 조별 순위 (두산 인데버 블루 테마 + 캐릭터 레이스)
// ─────────────────────────────────────────────────────────────────
const TeamTab: React.FC<{
  teams: Team[];
  myTeamId: string;
  photoVotes: Record<string, any>;
  adjByTeam?: Record<string, number>;
}> = ({ teams, myTeamId, photoVotes, adjByTeam = {} }) => {
  const maxScore = useMemo(() => Math.max(...teams.map(t => t.score), 200), [teams]);

  const voteCounts = useMemo(() => {
    return calculatePhotoVoteCounts(photoVotes);
  }, [photoVotes]);

  const prevRanksRef = useRef<Record<string, number>>({});
  const [rankDiffs, setRankDiffs] = useState<Record<string, number>>({});

  useEffect(() => {
    const diffs: Record<string, number> = {};
    teams.forEach(t => {
      const prev = prevRanksRef.current[t.id];
      if (prev !== undefined && prev !== t.rank) {
        diffs[t.id] = prev - t.rank;
      }
      prevRanksRef.current[t.id] = t.rank;
    });

    if (Object.keys(diffs).length > 0) {
      setRankDiffs(diffs);
      const timer = setTimeout(() => setRankDiffs({}), 3500);
      return () => clearTimeout(timer);
    }
  }, [teams]);

  return (
    <div className="px-3.5 pb-28 space-y-3 pt-2">
      <CharacterRaceTrack teams={teams} myTeamId={myTeamId} />
      <Podium teams={teams} myTeamId={myTeamId} />

      <div className="space-y-2">
        {teams.map((team) => {
          const isMe = team.id === myTeamId;
          const teamConfig = WORKSHOP_TEAMS.find(t => t.id === team.id);
          const mascot = getTeamMascot(team.id);
          const diff = rankDiffs[team.id];
          const isFullCompleted = (team.missionsCompleted || 0) >= 2;
          const votes = voteCounts[team.id] || 0;

          return (
            <div
              key={team.id}
              className={`p-3.5 rounded-3xl border-2 transition-all shadow-sm ${
                isMe
                  ? 'bg-white border-[#005EB8] shadow-md shadow-[#005EB8]/15'
                  : team.rank === 1
                  ? 'bg-gradient-to-r from-white to-amber-50/70 border-amber-300'
                  : 'bg-white/95 border-[#005EB8]/12'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex flex-col items-center justify-center w-6">
                    <span className={`font-bebas text-xl leading-none ${
                      team.rank === 1 ? 'text-amber-500 font-bold' : 'text-slate-400'
                    }`}>
                      {team.rank}
                    </span>
                    {diff !== undefined && diff !== 0 && (
                      <span className={`text-[10.5px] font-extrabold leading-none mt-0.5 ${
                        diff > 0 ? 'text-[#00A859]' : 'text-rose-500'
                      }`}>
                        {diff > 0 ? `▲${diff}` : `▼${Math.abs(diff)}`}
                      </span>
                    )}
                  </div>

                  <div
                    className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-sm shrink-0"
                    style={{ backgroundColor: mascot.softBg }}
                  >
                    <MascotCharacter teamId={team.id} size={42} />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <strong className="text-[15.5px] font-black text-slate-900">{team.name}</strong>
                      <span className="text-[11px] font-bold" style={{ color: mascot.accent }}>
                        {mascot.name}
                      </span>
                      {isMe && (
                        <span className="text-[10.5px] bg-[#005EB8] text-white px-2 py-0.5 rounded-full font-black">
                          우리 조
                        </span>
                      )}
                      {isFullCompleted && (
                        <span className="text-[10.5px] bg-[#E3F8EE] text-[#007A40] px-2 py-0.5 rounded-full font-black">
                          완주
                        </span>
                      )}
                      {votes > 0 && (
                        <span className="text-[10.5px] bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full font-black">
                          사진 {votes}표 (+{votes * PHOTO_VOTE_POINTS_PER_VOTE}pt)
                        </span>
                      )}
                      {(adjByTeam[team.id] || 0) !== 0 && (
                        <span
                          className={`text-[10.5px] px-2 py-0.5 rounded-full font-black ${
                            (adjByTeam[team.id] || 0) > 0
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {(adjByTeam[team.id] || 0) > 0
                            ? `✨ 보너스 +${adjByTeam[team.id]}pt`
                            : `⚠️ 감점 ${adjByTeam[team.id]}pt`}
                        </span>
                      )}
                    </div>
                    <span className="text-[11.5px] text-slate-500 font-medium">
                      {teamConfig?.courseName}
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <div className="font-bebas text-2xl text-slate-900 flex items-baseline justify-end">
                    <AnimatedScoreCounter value={team.score} className="text-slate-900" showGainBurst={false} />
                    <span className="text-[#005EB8] text-sm ml-0.5">pt</span>
                  </div>
                  <span className="text-[11px] text-slate-400 font-bold block">
                    미션 {team.missionsCompleted}/{team.totalMissions || 2}
                  </span>
                </div>
              </div>

              <ScoreBar value={team.score} max={maxScore} color={isMe ? '#005EB8' : mascot.accent} />
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────
// Leaderboard 메인 (조별 순위)
// ─────────────────────────────────────────────────────────────────
const Leaderboard: React.FC = () => {
  const navigate = useNavigate();
  const myTeam = useAppStore((s) => s.myTeam);
  const participantName = useAppStore((s) => s.participantName);
  const participantCompany = useAppStore((s) => s.participantCompany);
  const answeredQuizIds = useAppStore((s) => s.answeredQuizIds || []);
  const isPeopleQuestSubmitted = useAppStore((s) => s.isPeopleQuestSubmitted);
  const lastResetAt = useAppStore((s) => s.lastResetAt);
  const resetLocalProgress = useAppStore((s) => s.resetLocalProgress);
  const syncSessionData = useAppStore((s) => s.syncSessionData);
  const myTeamId = normalizeTeamId(myTeam?.id);

  const [participantsData, setParticipantsData] = useState<Record<string, any>>({});
  const [peopleQuestsData, setPeopleQuestsData] = useState<Record<string, any>>({});
  const [themeGardenPhotosData, setThemeGardenPhotosData] = useState<Record<string, any>>({});
  const [photoVotesData, setPhotoVotesData] = useState<Record<string, any>>({});
  const [wrapupQuizzesData, setWrapupQuizzesData] = useState<Record<string, any>>({});
  const [tutorialsData, setTutorialsData] = useState<Record<string, any>>({});
  const [stepMissionsData, setStepMissionsData] = useState<Record<string, any>>({});
  const [arMissionsData, setArMissionsData] = useState<Record<string, any>>({});
  const [learningData, setLearningData] = useState<Record<string, any>>({});
  const [rawSession, setRawSession] = useState<any>({});
  const eventConfig = useEventConfig();
  const currentProgramDay = (eventConfig.currentProgramDay || 1) as ProgramDay;
  const [rankViewMode, setRankViewMode] = useState<'daily' | 'total'>('daily');
  const [selectedRankDay, setSelectedRankDay] = useState<ProgramDay>(currentProgramDay);
  const dbUrl = FIREBASE_DB_URL;

  useEffect(() => {
    setSelectedRankDay(currentProgramDay);
  }, [currentProgramDay]);

  const isMyTeamPqSubmitted = useMemo(() => {
    return isPqSubmittedForTeam(myTeamId, peopleQuestsData) || isPeopleQuestSubmitted;
  }, [myTeamId, peopleQuestsData, isPeopleQuestSubmitted]);

  const { teams: computedTeams } = useMemo(() => {
    return calculateLeaderboardData(
      participantsData,
      peopleQuestsData,
      {
        name: participantName,
        company: participantCompany,
        teamId: myTeamId || null,
        answeredQuizIds,
        isPeopleQuestSubmitted: isMyTeamPqSubmitted,
      },
      themeGardenPhotosData,
      photoVotesData,
      wrapupQuizzesData,
      tutorialsData,
      stepMissionsData,
      arMissionsData,
      learningData
    );
  }, [
    participantsData,
    peopleQuestsData,
    themeGardenPhotosData,
    photoVotesData,
    wrapupQuizzesData,
    tutorialsData,
    stepMissionsData,
    arMissionsData,
    learningData,
    participantName,
    participantCompany,
    myTeamId,
    answeredQuizIds,
    isMyTeamPqSubmitted,
  ]);

  useEffect(() => {
    syncSessionData({ teams: computedTeams });
  }, [computedTeams, syncSessionData]);

  useEffect(() => {
    const fetchLeaderboard = async () => {
      try {
        const res = await fetch(`${dbUrl}/sessions/trekking2026.json?t=${Date.now()}`, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data && typeof data === 'object') {
            if (data.lastResetAt && (!lastResetAt || data.lastResetAt > lastResetAt)) {
              resetLocalProgress(data.lastResetAt);
            }
            setParticipantsData(data.participants || {});
            setPeopleQuestsData(data.peopleQuest || {});
            setThemeGardenPhotosData(data.themeGardenPhotos || {});
            setPhotoVotesData(data.photoVotes || {});
            setWrapupQuizzesData(data.wrapupQuizzes || {});
            setTutorialsData(data.tutorials || {});
            setStepMissionsData(data.stepMissions || {});
            setArMissionsData(data.arMissions || {});
            setLearningData(data.learning || {});
            setRawSession(data);
          }
        }
      } catch (err) {
        console.warn('리더보드 조회 경고:', err);
      }
    };
    fetchLeaderboard();

    const pollInterval = setInterval(fetchLeaderboard, 2500);

    let unsubscribe = () => {};
    try {
      const sessionRef = ref(rtdb, 'sessions/trekking2026');
      unsubscribe = onValue(
        sessionRef,
        (snapshot) => {
          if (!snapshot.exists()) return;
          const data = snapshot.val();
          if (data && typeof data === 'object') {
            if (data.lastResetAt && (!lastResetAt || data.lastResetAt > lastResetAt)) {
              resetLocalProgress(data.lastResetAt);
            }
            setParticipantsData(data.participants || {});
            setPeopleQuestsData(data.peopleQuest || {});
            setThemeGardenPhotosData(data.themeGardenPhotos || {});
            setPhotoVotesData(data.photoVotes || {});
            setWrapupQuizzesData(data.wrapupQuizzes || {});
            setTutorialsData(data.tutorials || {});
            setStepMissionsData(data.stepMissions || {});
            setArMissionsData(data.arMissions || {});
            setLearningData(data.learning || {});
            setRawSession(data);
          }
        }
      );
    } catch (e) {}

    return () => {
      clearInterval(pollInterval);
      unsubscribe();
    };
  }, [dbUrl, lastResetAt, resetLocalProgress]);

  return (
    <div className="max-w-[430px] mx-auto bg-gradient-to-b from-[#E2EFFB] via-[#EEF6FD] to-[#F7FAF8] min-h-screen flex flex-col text-slate-800 font-['Noto_Sans_KR']">
      {/* 상단 플로팅 헤더 */}
      <header className="px-3.5 pt-3.5 pb-1 flex-shrink-0">
        <div className="bg-white/95 backdrop-blur-md border border-[#005EB8]/15 rounded-3xl px-3.5 py-2.5 shadow-[0_8px_24px_rgba(0,94,184,0.08)] flex items-center justify-between">
          <button
            onClick={() => navigate('/')}
            className="w-9 h-9 rounded-2xl bg-[#E6F1FC] border border-[#005EB8]/20 flex items-center justify-center text-[#005EB8] font-black text-base active:scale-95"
          >
            ←
          </button>
          <span className="text-[16px] font-black text-slate-800 tracking-tight">
            🏆 두산연강원 <span className="text-[#005EB8]">실시간 순위</span>
          </span>
          <LiveBadge label="LIVE" />
        </div>
      </header>

      {/* 일간(DAY 1~5) / 5일 종합 순위 전환 바 */}
      <div className="px-3.5 pt-2 flex-shrink-0 space-y-1.5">
        <div className="grid grid-cols-2 gap-1.5 bg-white/95 p-1 rounded-2xl border border-[#005EB8]/15 shadow-sm">
          <button
            type="button"
            onClick={() => setRankViewMode('daily')}
            className={`py-1.5 rounded-xl text-[12px] font-black transition-all ${
              rankViewMode === 'daily' ? 'bg-[#005EB8] text-white shadow' : 'text-slate-500'
            }`}
          >
            🏆 일간 순위 (DAY {selectedRankDay})
          </button>
          <button
            type="button"
            onClick={() => setRankViewMode('total')}
            className={`py-1.5 rounded-xl text-[12px] font-black transition-all ${
              rankViewMode === 'total' ? 'bg-[#005EB8] text-white shadow' : 'text-slate-500'
            }`}
          >
            👑 5일 종합 순위
          </button>
        </div>
        {rankViewMode === 'daily' && (
          <div className="grid grid-cols-5 gap-1">
            {([1, 2, 3, 4, 5] as ProgramDay[]).map(d => (
              <button
                key={d}
                type="button"
                onClick={() => setSelectedRankDay(d)}
                className={`py-1 rounded-xl text-[11px] font-black border transition-all ${
                  selectedRankDay === d
                    ? 'bg-[#005EB8] text-white border-[#005EB8]'
                    : 'bg-white/90 text-slate-600 border-[#005EB8]/15'
                }`}
              >
                DAY {d}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 통계 */}
      <div className="flex-shrink-0">
        <StatsRow teams={calculateFiveDayScores(rawSession).getTeamsForView(rankViewMode, selectedRankDay, computedTeams)} />
      </div>

      {/* 조별 순위 본문 콘텐츠 */}
      <div className="flex-1 overflow-y-auto">
        {(() => {
          const calc = calculateFiveDayScores(rawSession);
          const adjMap: Record<string, number> = {};
          WORKSHOP_TEAMS.forEach(t => {
            const b = calc.byTeam[t.id];
            adjMap[t.id] = b ? (rankViewMode === 'daily' ? b.adjByDay[selectedRankDay] : b.adjTotal) : 0;
          });
          return (
            <TeamTab
              teams={calc.getTeamsForView(rankViewMode, selectedRankDay, computedTeams)}
              myTeamId={myTeamId}
              photoVotes={photoVotesData}
              adjByTeam={adjMap}
            />
          );
        })()}
      </div>

      <BottomNav active="/leaderboard" />
    </div>
  );
};

export default Leaderboard;

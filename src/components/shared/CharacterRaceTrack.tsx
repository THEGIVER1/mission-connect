import React from 'react';
import type { Team } from '../../types';
import { getTeamMascot } from '../../config/teamMascots';
import { WORKSHOP_TEAMS } from '../../config/workshopConfig';
import { MascotCharacter } from './MascotCharacter';

interface Props {
  teams: Team[];
  myTeamId?: string | null;
  compact?: boolean;
  onClick?: () => void;
}

/**
 * 🏃 두산연강원 실시간 6개 조 캐릭터 레이스 트랙 (Doosan Endeavour Blue #005EB8 테마)
 * - 6마리 두산 스카프 전신 캐릭터가 동점·출발 대기 시에도 겹치지 않고 한눈에 모두 보입니다.
 */
export const CharacterRaceTrack: React.FC<Props> = ({
  teams,
  myTeamId,
  compact = false,
  onClick,
}) => {
  const allTeams: Team[] = React.useMemo(() => {
    const byId = new Map(teams.map(t => [t.id, t]));
    const merged: Team[] = WORKSHOP_TEAMS.map((wt, idx) => {
      const existing = byId.get(wt.id);
      if (existing) return existing;
      return {
        id: wt.id,
        name: wt.name,
        shortCode: wt.shortCode,
        color: wt.color,
        memberCount: 0,
        score: 0,
        rank: idx + 1,
        missionsCompleted: 0,
        totalMissions: 2,
        lastActivity: new Date(),
        status: 'active',
      };
    });
    teams.forEach(t => {
      if (!merged.some(m => m.id === t.id)) merged.push(t);
    });
    return merged;
  }, [teams]);

  const maxScore = Math.max(...allTeams.map(t => t.score), 200);
  const leaderScore = Math.max(...allTeams.map(t => t.score), 0);

  const ordered = React.useMemo(() => {
    return [...allTeams].sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      const numA = parseInt(a.shortCode, 10) || 0;
      const numB = parseInt(b.shortCode, 10) || 0;
      return numA - numB;
    });
  }, [allTeams]);

  const positions = React.useMemo(() => {
    const n = ordered.length;
    if (n === 0) return [];
    const minX = 7.5;
    const maxX = 83;
    const minGap = n > 1 ? Math.min(13.2, (maxX - minX) / (n - 1)) : 0;

    const pos = ordered.map((t, idx) => {
      if (leaderScore === 0) {
        return minX + idx * Math.min(13.4, (75 - minX) / Math.max(1, n - 1));
      }
      const ratio = maxScore > 0 ? t.score / maxScore : 0;
      return minX + ratio * (maxX - minX);
    });

    for (let i = 1; i < n; i++) {
      if (pos[i] < pos[i - 1] + minGap) pos[i] = pos[i - 1] + minGap;
    }
    if (pos[n - 1] > maxX) {
      pos[n - 1] = maxX;
      for (let i = n - 2; i >= 0; i--) {
        if (pos[i] > pos[i + 1] - minGap) pos[i] = pos[i + 1] - minGap;
      }
    }
    if (pos[0] < minX) {
      pos[0] = minX;
      for (let i = 1; i < n; i++) {
        if (pos[i] < pos[i - 1] + minGap) pos[i] = pos[i - 1] + minGap;
      }
    }
    return pos;
  }, [ordered, leaderScore, maxScore]);

  return (
    <div
      onClick={onClick}
      className={`bg-white/95 backdrop-blur-md border border-[#005EB8]/15 rounded-3xl shadow-[0_8px_24px_rgba(0,94,184,0.09)] ${
        compact ? 'px-3.5 py-3' : 'px-4 py-4'
      } ${onClick ? 'cursor-pointer active:scale-[0.99] transition-transform' : ''}`}
    >
      <div className="flex items-center justify-between mb-1.5">
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#00A859] animate-pulse" />
          <span className="text-[13px] font-extrabold text-slate-800 tracking-tight">
            실시간 팀 레이스
          </span>
        </div>
        <span className="text-[11px] font-extrabold text-[#005EB8] bg-[#E6F1FC] border border-[#005EB8]/20 px-2.5 py-0.5 rounded-full">
          {leaderScore > 0 ? `선두 ${leaderScore.toLocaleString()}pt` : '전 조 출발 준비!'}
        </span>
      </div>

      {/* 트랙 레일 */}
      <div className={`relative ${compact ? 'h-[86px]' : 'h-[96px]'} flex items-end`}>
        <div className="absolute left-1.5 right-1.5 bottom-5 h-7 rounded-full bg-gradient-to-r from-[#EEF5FC] via-[#E6F4FE] to-[#E6F8EE] border border-[#005EB8]/15 overflow-hidden shadow-inner">
          <div
            className="w-full h-full opacity-60"
            style={{
              backgroundImage: 'repeating-linear-gradient(90deg, transparent, transparent 10px, #93C5FD 10px, #93C5FD 18px)',
              backgroundSize: '100% 2px',
              backgroundRepeat: 'no-repeat',
              backgroundPosition: 'center',
            }}
          />
        </div>

        {/* 결승 깃발 */}
        <div className="absolute right-1.5 bottom-7 flex flex-col items-center z-10 pointer-events-none">
          <span className="text-[22px] leading-none drop-shadow-sm">🏁</span>
        </div>

        {/* 6개 조 두산 스카프 전신 캐릭터들 */}
        {ordered.map((team, idx) => {
          const mascot = getTeamMascot(team.id);
          const isMine = team.id === myTeamId;
          const isFirst = team.rank === 1 && team.score > 0;
          const leftPct = positions[idx] ?? 10;
          const charSize = isFirst || isMine ? (compact ? 44 : 50) : (compact ? 38 : 42);

          return (
            <div
              key={team.id}
              style={{ left: `${leftPct}%`, zIndex: isFirst ? 30 : isMine ? 25 : 10 + idx }}
              className="absolute bottom-0.5 -translate-x-1/2 flex flex-col items-center transition-all duration-700 ease-out"
            >
              <div className="h-[15px] flex items-center justify-center mb-0.5">
                {isFirst ? (
                  <span className="text-[9px] font-black bg-amber-400 text-slate-900 px-1.5 py-[1px] rounded-full shadow-sm whitespace-nowrap leading-tight">
                    👑1위
                  </span>
                ) : isMine ? (
                  <span className="text-[9px] font-black bg-[#005EB8] text-white px-1.5 py-[1px] rounded-full shadow-sm whitespace-nowrap leading-tight">
                    우리조
                  </span>
                ) : null}
              </div>

              <div className={isFirst || isMine ? 'animate-mascot-bounce' : ''}>
                <MascotCharacter teamId={team.id} size={charSize} />
              </div>

              <span
                className={`-mt-1 text-[9.5px] font-black px-1.5 py-[0.5px] rounded-full whitespace-nowrap shadow-sm border ${
                  isMine
                    ? 'bg-[#005EB8] text-white border-[#005EB8]'
                    : isFirst
                    ? 'bg-amber-400 text-slate-900 border-amber-300'
                    : 'bg-white/95 text-slate-700 border-slate-200'
                }`}
                style={!isMine && !isFirst ? { color: mascot.accent } : undefined}
              >
                {team.name}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

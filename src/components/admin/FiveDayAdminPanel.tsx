import React, { useState } from 'react';
import { ref, remove, set } from 'firebase/database';
import { rtdb, FIREBASE_DB_URL } from '../../lib/firebase';
import { WORKSHOP_TEAMS } from '../../config/workshopConfig';
import { FIVE_DAY_META, type ProgramDay } from '../../config/fiveDayConfig';
import { calculateFiveDayScores, getDailyAdjustmentsList } from '../../utils/scoreCalculator';
import { MascotCharacter } from '../shared/MascotCharacter';
import { fireConfetti } from '../../lib/confetti';
import type { Team } from '../../types';

interface Props {
  currentDay: ProgramDay;
  olympicScores?: Record<string, Record<string, number>>;
  rawSessionData: any;
  baseTeams: Team[];
  onChangeDay: (day: ProgramDay) => Promise<void>;
  onRefresh: () => void;
}

const QUICK_DELTAS = [
  { val: 50, label: '+50pt', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40' },
  { val: 100, label: '+100pt', cls: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/50' },
  { val: 200, label: '+200pt', cls: 'bg-sky-500/25 text-sky-200 border-sky-400/50' },
  { val: -50, label: '-50pt', cls: 'bg-rose-500/20 text-rose-300 border-rose-400/40' },
  { val: -100, label: '-100pt', cls: 'bg-rose-500/30 text-rose-200 border-rose-400/50' },
];

/**
 * 🗓️ 5일 과정 운영 · 일별 점수 분포 대시보드 · 운영진 보너스/감점 · 매일 시상식 관제 패널 (/admin)
 */
export const FiveDayAdminPanel: React.FC<Props> = ({
  currentDay,
  rawSessionData,
  baseTeams,
  onChangeDay,
  onRefresh,
}) => {
  const [savingDay, setSavingDay] = useState(false);
  const [adjDay, setAdjDay] = useState<ProgramDay>(currentDay);
  const [adjTeamId, setAdjTeamId] = useState<string>(WORKSHOP_TEAMS[0]?.id || 'team1');
  const [adjDelta, setAdjDelta] = useState<number>(100);
  const [adjReason, setAdjReason] = useState<string>('');
  const [isSavingAdj, setIsSavingAdj] = useState(false);

  const [awardModal, setAwardModal] = useState<{ mode: 'daily' | 'total'; day: ProgramDay } | null>(null);
  const [revealStep, setRevealStep] = useState<number>(0);

  const { byTeam, getTeamsForView } = calculateFiveDayScores(rawSessionData);

  const handleSelectDay = async (day: ProgramDay) => {
    setSavingDay(true);
    try {
      await onChangeDay(day);
      setAdjDay(day);
      onRefresh();
    } finally {
      setSavingDay(false);
    }
  };

  const handleApplyAdjustment = async () => {
    if (!adjDelta || Number.isNaN(adjDelta)) {
      alert('보너스(+) 또는 감점(-) 점수를 입력해 주세요.');
      return;
    }
    setIsSavingAdj(true);
    try {
      const entryId = `adj_${Date.now()}`;
      const payload = {
        id: entryId,
        delta: Number(adjDelta),
        reason: adjReason.trim() || (adjDelta > 0 ? '운영진 특별 보너스' : '운영진 감점'),
        createdAt: new Date().toISOString(),
      };
      const path = `sessions/trekking2026/dailyAdjustments/day${adjDay}/${adjTeamId}/${entryId}`;
      await fetch(`${FIREBASE_DB_URL}/${path}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      try {
        await set(ref(rtdb, path), payload);
      } catch {}
      setAdjReason('');
      onRefresh();
    } finally {
      setIsSavingAdj(false);
    }
  };

  const handleDeleteAdjustment = async (day: ProgramDay, teamId: string, entryId: string) => {
    const path = `sessions/trekking2026/dailyAdjustments/day${day}/${teamId}/${entryId}`;
    await fetch(`${FIREBASE_DB_URL}/${path}.json`, { method: 'DELETE' });
    try {
      await remove(ref(rtdb, path));
    } catch {}
    onRefresh();
  };

  const openAwardCeremony = (mode: 'daily' | 'total', day: ProgramDay) => {
    setAwardModal({ mode, day });
    setRevealStep(0);
  };

  const awardTeams = awardModal ? getTeamsForView(awardModal.mode, awardModal.day, baseTeams).slice(0, 3) : [];
  const awardTitle = awardModal
    ? awardModal.mode === 'total'
      ? '🏆 두산연강원 5일 종합 그랜드 챔피언'
      : `🏆 ${FIVE_DAY_META.find(m => m.day === awardModal.day)?.awardTitle || `DAY ${awardModal.day} 우승`}`
    : '';

  // 현재 선택된 일차의 전체 보너스/감점 히스토리
  const dayAdjustments = WORKSHOP_TEAMS.flatMap(t =>
    getDailyAdjustmentsList(rawSessionData?.dailyAdjustments, adjDay, t.id).map(entry => ({
      ...entry,
      teamId: t.id,
      teamName: t.name,
    }))
  ).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  return (
    <div className="space-y-4">
      {/* 1. 현재 진행 일차 (DAY 1 ~ DAY 5) 원클릭 전환 + 매일 시상식 */}
      <div className="bg-[#141B2B] border border-sky-500/30 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-[15px] font-black text-white">🗓️ 5일 과정 진행 일차 제어 (DAY 1 ~ DAY 5)</h3>
            <p className="text-[12px] text-slate-400">일차를 바꾸면 전 참가자 홈 화면의 3D 캐릭터가 오늘의 DAY 발판으로 즉시 이동합니다.</p>
          </div>
          <span className="text-[12px] font-black bg-[#005EB8] text-white px-3 py-1 rounded-full">
            현재 DAY {currentDay}
          </span>
        </div>

        <div className="grid grid-cols-5 gap-2">
          {FIVE_DAY_META.map(m => {
            const active = m.day === currentDay;
            return (
              <button
                key={m.day}
                type="button"
                disabled={savingDay}
                onClick={() => handleSelectDay(m.day)}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  active
                    ? 'bg-[#005EB8] border-sky-300 text-white shadow-lg shadow-[#005EB8]/30'
                    : 'bg-black/30 border-white/10 text-slate-300 hover:border-sky-400/50'
                }`}
              >
                <div className="text-[12px] font-black">{m.emoji} {m.label}</div>
                <div className="text-[10.5px] opacity-85 truncate mt-0.5">{m.shortTitle}</div>
              </button>
            );
          })}
        </div>

        <div className="pt-2 border-t border-white/10 flex flex-wrap gap-2">
          {FIVE_DAY_META.map(m => (
            <button
              key={m.day}
              type="button"
              onClick={() => openAwardCeremony('daily', m.day)}
              className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-300 text-[12px] font-black"
            >
              🏆 DAY {m.day} 시상식 띄우기
            </button>
          ))}
          <button
            type="button"
            onClick={() => openAwardCeremony('total', 5)}
            className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#005EB8] to-[#00A859] text-white text-[12px] font-black shadow"
          >
            👑 5일 종합 그랜드 챔피언 시상식
          </button>
        </div>
      </div>

      {/* 2. 📊 5일 일차별 점수 분포 대시보드 (조별 전체 현황 한눈에) */}
      <div className="bg-[#141B2B] border border-emerald-500/30 rounded-2xl p-4 space-y-3">
        <div>
          <h3 className="text-[15px] font-black text-white">📊 5일 일차별 점수 분포 대시보드</h3>
          <p className="text-[12px] text-slate-400">
            각 일차 미션 점수 + 운영진 특별 보너스/감점이 실시간 자동 합산됩니다.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[12px] text-center border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-slate-400">
                <th className="py-2 text-left pl-2">조</th>
                <th className="py-2">DAY 1<br /><span className="text-[10px] font-normal">팀빌딩</span></th>
                <th className="py-2">DAY 2<br /><span className="text-[10px] font-normal">퀴즈①·GPS</span></th>
                <th className="py-2">DAY 3<br /><span className="text-[10px] font-normal">퀴즈②·추천</span></th>
                <th className="py-2">DAY 4<br /><span className="text-[10px] font-normal">사진·투표</span></th>
                <th className="py-2">DAY 5<br /><span className="text-[10px] font-normal">숏폼어워즈</span></th>
                <th className="py-2 text-emerald-300">보너스/감점</th>
                <th className="py-2 text-sky-300">학습</th>
                <th className="py-2 text-amber-300 font-black">5일 종합</th>
              </tr>
            </thead>
            <tbody>
              {WORKSHOP_TEAMS.map(t => {
                const b = byTeam[t.id];
                if (!b) return null;
                return (
                  <tr key={t.id} className="border-b border-white/5 hover:bg-white/5">
                    <td className="py-2.5 text-left pl-2 font-black text-white">{t.name}</td>
                    {([1, 2, 3, 4, 5] as ProgramDay[]).map(d => {
                      const val = b[`day${d}` as 'day1' | 'day2' | 'day3' | 'day4' | 'day5'];
                      const adj = b.adjByDay[d];
                      return (
                        <td key={d} className={`py-2 ${d === currentDay ? 'bg-[#005EB8]/20 font-black text-white' : 'text-slate-200'}`}>
                          <div>{val.toLocaleString()}</div>
                          {adj !== 0 && (
                            <div className={`text-[10px] font-bold ${adj > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              ({adj > 0 ? `+${adj}` : adj})
                            </div>
                          )}
                        </td>
                      );
                    })}
                    <td className={`py-2 font-bold ${b.adjTotal > 0 ? 'text-emerald-400' : b.adjTotal < 0 ? 'text-rose-400' : 'text-slate-500'}`}>
                      {b.adjTotal > 0 ? `+${b.adjTotal}` : b.adjTotal}
                    </td>
                    <td className="py-2 text-sky-300 font-bold">{b.learning}</td>
                    <td className="py-2 text-amber-300 font-black text-[13.5px]">{b.total.toLocaleString()}pt</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. ⚡ 매일 운영진 특별 보너스 / 감점 관리 */}
      <div className="bg-[#141B2B] border border-amber-500/35 rounded-2xl p-4 space-y-3">
        <div>
          <h3 className="text-[15px] font-black text-white">⚡ 매일 운영진 특별 보너스 / 감점 적용</h3>
          <p className="text-[12px] text-slate-400">
            팀빌딩 우승, 오후 올림픽, 열정 응원 보너스 또는 지각 감점을 일차별로 즉시 부여할 수 있습니다.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {/* 대상 일차 */}
          <div>
            <label className="text-[11px] font-bold text-slate-400 block mb-1">대상 일차</label>
            <div className="grid grid-cols-5 gap-1">
              {([1, 2, 3, 4, 5] as ProgramDay[]).map(d => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setAdjDay(d)}
                  className={`py-1.5 rounded-lg text-[11px] font-black border ${
                    adjDay === d ? 'bg-[#005EB8] text-white border-sky-300' : 'bg-black/30 text-slate-400 border-white/10'
                  }`}
                >
                  D{d}
                </button>
              ))}
            </div>
          </div>

          {/* 대상 조 */}
          <div>
            <label className="text-[11px] font-bold text-slate-400 block mb-1">대상 조 선택</label>
            <div className="grid grid-cols-6 gap-1">
              {WORKSHOP_TEAMS.map(t => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setAdjTeamId(t.id)}
                  className={`py-1.5 rounded-lg text-[11px] font-black border ${
                    adjTeamId === t.id ? 'bg-amber-400 text-slate-950 border-amber-300' : 'bg-black/30 text-slate-300 border-white/10'
                  }`}
                >
                  {t.name}
                </button>
              ))}
            </div>
          </div>

          {/* 점수 입력 */}
          <div>
            <label className="text-[11px] font-bold text-slate-400 block mb-1">점수 (+/- 직접 입력 가능)</label>
            <input
              type="number"
              step={10}
              value={adjDelta}
              onChange={e => setAdjDelta(Number(e.target.value))}
              className="w-full bg-black/50 border border-white/15 rounded-lg px-3 py-1.5 text-white font-black text-[13.5px]"
            />
          </div>
        </div>

        {/* 퀵 버튼 + 사유 + 적용 버튼 */}
        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK_DELTAS.map(q => (
            <button
              key={q.val}
              type="button"
              onClick={() => setAdjDelta(q.val)}
              className={`px-2.5 py-1 rounded-lg text-[11.5px] font-black border ${q.cls}`}
            >
              {q.label}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            maxLength={60}
            value={adjReason}
            onChange={e => setAdjReason(e.target.value)}
            placeholder="사유 입력 (예: 1일차 팀빌딩 우승 / 3일차 올림픽 1위 / 지각 감점)"
            className="flex-1 bg-black/50 border border-white/15 rounded-xl px-3 py-2 text-[13px] text-white placeholder-slate-500"
          />
          <button
            type="button"
            disabled={isSavingAdj}
            onClick={handleApplyAdjustment}
            className={`px-4 py-2 rounded-xl font-black text-[13px] whitespace-nowrap shadow ${
              adjDelta >= 0
                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                : 'bg-rose-500 hover:bg-rose-400 text-white'
            }`}
          >
            {isSavingAdj ? '반영 중...' : `DAY ${adjDay} ${adjDelta >= 0 ? `+${adjDelta}pt 보너스` : `${adjDelta}pt 감점`} 적용`}
          </button>
        </div>

        {/* 해당 일차 적용 내역 로그 */}
        <div className="pt-2 border-t border-white/10 space-y-1.5">
          <p className="text-[11.5px] font-bold text-slate-400">
            📋 DAY {adjDay} 운영진 보너스/감점 내역 ({dayAdjustments.length}건)
          </p>
          {dayAdjustments.length === 0 ? (
            <p className="text-[12px] text-slate-500 py-1">아직 DAY {adjDay}에 부여된 특별 보너스/감점이 없습니다.</p>
          ) : (
            <div className="space-y-1 max-h-40 overflow-y-auto">
              {dayAdjustments.map(item => (
                <div
                  key={`${item.teamId}_${item.id}`}
                  className="flex items-center justify-between bg-black/30 border border-white/8 rounded-xl px-3 py-1.5 text-[12px]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-black text-white">{item.teamName}</span>
                    <span className={`font-black ${item.delta >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {item.delta >= 0 ? `+${item.delta}pt` : `${item.delta}pt`}
                    </span>
                    <span className="text-slate-300 truncate">· {item.reason}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteAdjustment(adjDay, item.teamId, item.id)}
                    className="text-[11px] text-slate-400 hover:text-rose-400 font-bold ml-2 shrink-0"
                  >
                    취소 ✕
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 🏆 전체화면 시상식 오버레이 */}
      {awardModal && (
        <div className="fixed inset-0 z-[100] bg-gradient-to-br from-[#002855] via-[#005EB8] to-[#007A40] flex flex-col items-center justify-center p-6 text-white">
          <button
            type="button"
            onClick={() => setAwardModal(null)}
            className="absolute top-5 right-5 px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 font-black text-sm"
          >
            시상식 닫기 ✕
          </button>

          <p className="text-sm font-black tracking-[4px] text-sky-200 uppercase mb-2">DOOSAN YEONKANGWON AWARDS</p>
          <h2 className="text-3xl md:text-4xl font-black text-center mb-8 drop-shadow">{awardTitle}</h2>

          <div className="flex items-end justify-center gap-6 w-full max-w-2xl mb-8">
            {[
              { idx: 1, rankLabel: '🥈 2위', minStep: 2, h: 'h-40', bg: 'bg-white/15 border-sky-200/40' },
              { idx: 0, rankLabel: '👑 1위', minStep: 3, h: 'h-52', bg: 'bg-amber-400/25 border-amber-300 shadow-2xl' },
              { idx: 2, rankLabel: '🥉 3위', minStep: 1, h: 'h-32', bg: 'bg-white/10 border-emerald-200/40' },
            ].map(slot => {
              const team = awardTeams[slot.idx];
              const shown = revealStep >= slot.minStep;
              return (
                <div key={slot.idx} className="flex-1 flex flex-col items-center">
                  {shown && team ? (
                    <>
                      <div className={slot.idx === 0 ? 'animate-mascot-bounce mb-2' : 'mb-2'}>
                        <MascotCharacter teamId={team.id} size={slot.idx === 0 ? 110 : 84} />
                      </div>
                      <div className={`w-full ${slot.h} rounded-t-3xl border-2 p-4 flex flex-col items-center justify-between ${slot.bg}`}>
                        <span className="text-lg font-black">{slot.rankLabel}</span>
                        <div className="text-center">
                          <p className="text-2xl font-black">{team.name}</p>
                          <p className="text-xl font-black text-amber-300">{team.score.toLocaleString()}pt</p>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className={`w-full ${slot.h} rounded-t-3xl border-2 border-dashed border-white/25 bg-white/5 flex items-center justify-center text-3xl font-black text-white/40`}>
                      ?
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex gap-3">
            {revealStep < 3 ? (
              <button
                type="button"
                onClick={() => {
                  const next = revealStep + 1;
                  setRevealStep(next);
                  if (next === 3) {
                    try { fireConfetti({ count: 160, spread: 110 }); } catch {}
                  }
                }}
                className="px-8 py-4 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xl shadow-2xl active:scale-95"
              >
                {revealStep === 0 ? '🥉 3위 공개하기!' : revealStep === 1 ? '🥈 2위 공개하기!' : '👑 영광의 1위 공개!!'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => { try { fireConfetti({ count: 140, spread: 110 }); } catch {} }}
                className="px-8 py-4 rounded-2xl bg-white text-[#005EB8] font-black text-lg shadow-xl"
              >
                🎉 축하 폭죽 다시 터뜨리기!
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

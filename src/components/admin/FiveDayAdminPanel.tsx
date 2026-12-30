import React, { useState } from 'react';
import { ref, update } from 'firebase/database';
import { rtdb, FIREBASE_DB_URL } from '../../lib/firebase';
import { WORKSHOP_TEAMS } from '../../config/workshopConfig';
import {
  DEFAULT_OLYMPIC_EVENTS,
  FIVE_DAY_META,
  type ProgramDay,
} from '../../config/fiveDayConfig';
import { calculateFiveDayScores } from '../../utils/scoreCalculator';
import { MascotCharacter } from '../shared/MascotCharacter';
import { fireConfetti } from '../../lib/confetti';
import type { Team } from '../../types';

interface Props {
  currentDay: ProgramDay;
  olympicScores: Record<string, Record<string, number>>;
  rawSessionData: any;
  baseTeams: Team[];
  onChangeDay: (day: ProgramDay) => Promise<void>;
  onRefresh: () => void;
}

/**
 * 🗓️ 5일 과정 운영 & 매일 시상식 관제 패널 (관리자 /admin 전용)
 * - DAY 1~5 현재 진행 일차 원클릭 전환
 * - DAY 3 팀 올림픽 종목별 점수 실시간 입력
 * - 🏆 매일 시상식 (DAY 1~5 일일 우승 / 5일 종합 우승) 대형 스크린 모드
 */
export const FiveDayAdminPanel: React.FC<Props> = ({
  currentDay,
  olympicScores,
  rawSessionData,
  baseTeams,
  onChangeDay,
  onRefresh,
}) => {
  const [savingDay, setSavingDay] = useState(false);
  const [localOlympic, setLocalOlympic] = useState<Record<string, Record<string, number>>>(olympicScores || {});
  const [savingOlympic, setSavingOlympic] = useState(false);
  const [awardModal, setAwardModal] = useState<{ mode: 'daily' | 'total'; day: ProgramDay } | null>(null);
  const [revealStep, setRevealStep] = useState<number>(0);

  const { getTeamsForView } = calculateFiveDayScores(rawSessionData);

  const handleSelectDay = async (day: ProgramDay) => {
    setSavingDay(true);
    try {
      await onChangeDay(day);
      onRefresh();
    } finally {
      setSavingDay(false);
    }
  };

  const handleOlympicChange = (teamId: string, eventId: string, val: string) => {
    const num = Math.max(0, Number(val) || 0);
    setLocalOlympic(prev => ({
      ...prev,
      [teamId]: {
        ...(prev[teamId] || {}),
        [eventId]: num,
      },
    }));
  };

  const handleSaveOlympic = async () => {
    setSavingOlympic(true);
    try {
      await fetch(`${FIREBASE_DB_URL}/sessions/trekking2026/olympicScores.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(localOlympic),
      });
      try {
        await update(ref(rtdb, 'sessions/trekking2026/olympicScores'), localOlympic);
      } catch {}
      onRefresh();
      alert('🏅 DAY 3 팀 올림픽 점수가 실시간 반영되었습니다!');
    } finally {
      setSavingOlympic(false);
    }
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

  return (
    <div className="space-y-4">
      {/* 1. 현재 진행 일차 (DAY 1 ~ DAY 5) 원클릭 전환 */}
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

        {/* 🏆 매일 시상식 대형 스크린 모드 버튼 */}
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

      {/* 2. DAY 3 팀 올림픽 실시간 종목별 점수 입력 */}
      <div className="bg-[#141B2B] border border-amber-500/30 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-[15px] font-black text-white">🏅 DAY 3 두산 팀 올림픽 실시간 점수 입력</h3>
            <p className="text-[12px] text-slate-400">종목 종료마다 조별 점수를 입력하고 저장하면 참가자 앱 & 3D 캐릭터 레이스에 즉시 반영됩니다.</p>
          </div>
          <button
            type="button"
            disabled={savingOlympic}
            onClick={handleSaveOlympic}
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[12.5px] shadow"
          >
            {savingOlympic ? '저장 중...' : '💾 올림픽 점수 실시간 반영'}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[12px] text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-slate-400">
                <th className="py-2 pr-2">조</th>
                {DEFAULT_OLYMPIC_EVENTS.map(ev => (
                  <th key={ev.id} className="py-2 px-1.5 text-center">{ev.emoji} {ev.name.split('·')[1]?.trim()}</th>
                ))}
                <th className="py-2 pl-2 text-right text-amber-300">합계</th>
              </tr>
            </thead>
            <tbody>
              {WORKSHOP_TEAMS.map(t => {
                const row = localOlympic[t.id] || {};
                const sum = DEFAULT_OLYMPIC_EVENTS.reduce((s, ev) => s + (Number(row[ev.id]) || 0), 0);
                return (
                  <tr key={t.id} className="border-b border-white/5">
                    <td className="py-2 pr-2 font-black text-white whitespace-nowrap">{t.name}</td>
                    {DEFAULT_OLYMPIC_EVENTS.map(ev => (
                      <td key={ev.id} className="py-1.5 px-1.5">
                        <input
                          type="number"
                          min={0}
                          step={10}
                          value={row[ev.id] ?? 0}
                          onChange={e => handleOlympicChange(t.id, ev.id, e.target.value)}
                          className="w-16 mx-auto block text-center bg-black/50 border border-white/15 rounded-lg py-1 text-white font-bold"
                        />
                      </td>
                    ))}
                    <td className="py-2 pl-2 text-right font-black text-amber-300">{sum}pt</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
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

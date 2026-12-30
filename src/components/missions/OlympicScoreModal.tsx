import React from 'react';
import { WORKSHOP_TEAMS } from '../../config/workshopConfig';
import { DEFAULT_OLYMPIC_EVENTS } from '../../config/fiveDayConfig';
import { MascotCharacter } from '../shared/MascotCharacter';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  olympicScores: Record<string, Record<string, number>>;
  myTeamId: string;
}

/**
 * 🏅 DAY 3 오후: 두산 팀 올림픽 실시간 스코어보드
 * - 몸을 쓰는 오프라인 종목별 점수를 운영진이 입력하면 실시간으로 집계·표시
 */
export const OlympicScoreModal: React.FC<Props> = ({
  isOpen,
  onClose,
  olympicScores,
  myTeamId,
}) => {
  if (!isOpen) return null;

  const ranked = WORKSHOP_TEAMS.map(t => {
    const rec = olympicScores?.[t.id] || {};
    const total = DEFAULT_OLYMPIC_EVENTS.reduce((sum, ev) => sum + (Number(rec[ev.id]) || 0), 0);
    return { team: t, rec, total };
  }).sort((a, b) => b.total - a.total || a.team.id.localeCompare(b.team.id));

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-3">
      <div className="w-full max-w-[410px] max-h-[88vh] bg-white rounded-3xl shadow-2xl border border-[#005EB8]/20 flex flex-col overflow-hidden text-slate-800">
        <div className="bg-gradient-to-r from-[#005EB8] via-[#00A3E0] to-[#00A859] px-4 py-3.5 text-white flex items-center justify-between">
          <div>
            <span className="text-[11px] font-black bg-white/20 px-2 py-0.5 rounded-full">
              DAY 3 오후 · 실시간 라이브 중계
            </span>
            <h2 className="text-[17px] font-black mt-1">🏅 두산 팀 올림픽 스코어보드</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 font-black text-sm"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
          <div className="bg-[#EEF6FD] border border-[#005EB8]/15 rounded-2xl p-3 text-[12px] font-bold text-[#005EB8]">
            💡 종목이 끝날 때마다 운영진이 점수를 입력하면 우리 조 3D 캐릭터와 순위가 즉시 업데이트됩니다!
          </div>

          {ranked.map(({ team, rec, total }, idx) => {
            const isMe = team.id === myTeamId;
            return (
              <div
                key={team.id}
                className={`p-3 rounded-2xl border-2 space-y-2 ${
                  isMe ? 'bg-[#F4F9FE] border-[#005EB8]' : 'bg-white border-slate-100'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className={`font-bebas text-xl w-5 text-center ${idx === 0 ? 'text-amber-500' : 'text-slate-400'}`}>
                      {idx + 1}
                    </span>
                    <MascotCharacter teamId={team.id} size={34} />
                    <span className="text-[14.5px] font-black text-slate-900">{team.name}</span>
                    {isMe && (
                      <span className="text-[10px] font-black bg-[#005EB8] text-white px-2 py-0.5 rounded-full">
                        우리 조
                      </span>
                    )}
                  </div>
                  <span className="font-bebas text-2xl text-[#005EB8]">{total.toLocaleString()}pt</span>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {DEFAULT_OLYMPIC_EVENTS.map(ev => (
                    <div key={ev.id} className="bg-slate-50 rounded-xl px-2.5 py-1.5 flex items-center justify-between text-[11px]">
                      <span className="text-slate-600 font-bold truncate">{ev.emoji} {ev.name.split('·')[1]?.trim() || ev.name}</span>
                      <span className="font-black text-slate-800 ml-1">{Number(rec[ev.id]) || 0}pt</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        <div className="p-3.5 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-3 rounded-2xl bg-[#005EB8] text-white font-black text-[14px]"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { ref, update } from 'firebase/database';
import { rtdb, FIREBASE_DB_URL } from '../../lib/firebase';
import { CREDO_QUIZ_ROUND1, CREDO_QUIZ_ROUND2 } from '../../config/fiveDayConfig';
import { normalizeTeamId } from '../../utils/scoreCalculator';
import { fireConfetti } from '../../lib/confetti';

interface Props {
  isOpen: boolean;
  round: 1 | 2;
  onClose: () => void;
  teamId: string;
  participantName: string | null;
  onSubmitted?: () => void;
}

/**
 * 📘 두산 Credo 라이브 퀴즈 모달 (DAY 2 Round 1 / DAY 3 Round 2 · 조 대표 1명 제출)
 */
export const CredoQuizModal: React.FC<Props> = ({
  isOpen,
  round,
  onClose,
  teamId,
  participantName,
  onSubmitted,
}) => {
  const normTeamId = normalizeTeamId(teamId);
  const questions = round === 1 ? CREDO_QUIZ_ROUND1 : CREDO_QUIZ_ROUND2;
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submittedRec, setSubmittedRec] = useState<any>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    fetch(
      `${FIREBASE_DB_URL}/sessions/trekking2026/credoQuizzes/round${round}/${normTeamId}.json?t=${Date.now()}`,
      { cache: 'no-store' }
    )
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (!cancelled && d && d.completed) {
          setSubmittedRec(d);
          if (d.answers) setAnswers(d.answers);
        } else if (!cancelled) {
          setSubmittedRec(null);
          setAnswers({});
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, round, normTeamId]);

  if (!isOpen) return null;

  const answeredCount = Object.keys(answers).length;
  const allAnswered = answeredCount >= questions.length;

  const handleSubmit = async () => {
    if (!allAnswered) {
      alert(`아직 ${questions.length - answeredCount}문항이 남아 있습니다. 조원들과 상의해 모두 선택해 주세요!`);
      return;
    }
    setIsSaving(true);
    try {
      let correctCount = 0;
      let score = 0;
      questions.forEach(q => {
        if (answers[q.id] === q.correctIndex) {
          correctCount += 1;
          score += q.points;
        }
      });

      const payload = {
        round,
        answers,
        correctCount,
        totalQuestions: questions.length,
        score,
        completed: true,
        submittedBy: participantName || '조 대표',
        submittedAt: new Date().toISOString(),
      };

      await fetch(
        `${FIREBASE_DB_URL}/sessions/trekking2026/credoQuizzes/round${round}/${normTeamId}.json`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      try {
        await update(ref(rtdb, `sessions/trekking2026/credoQuizzes/round${round}/${normTeamId}`), payload);
      } catch {}

      setSubmittedRec(payload);
      onSubmitted?.();
      try {
        fireConfetti({ count: 90 });
      } catch {}
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-3">
      <div className="w-full max-w-[410px] max-h-[88vh] bg-white rounded-3xl shadow-2xl border border-[#005EB8]/20 flex flex-col overflow-hidden text-slate-800">
        {/* 헤더 */}
        <div className="bg-gradient-to-r from-[#005EB8] to-[#00A3E0] px-4 py-3.5 text-white flex items-center justify-between">
          <div>
            <span className="text-[11px] font-black bg-white/20 px-2 py-0.5 rounded-full">
              DAY {round === 1 ? '2' : '3'} 오전 · 조 대표 1명 제출
            </span>
            <h2 className="text-[17px] font-black mt-1">
              📘 두산 Credo 퀴즈 Round {round}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 font-black text-sm"
          >
            ✕
          </button>
        </div>

        {/* 본문 */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
          {submittedRec && (
            <div className="bg-[#E3F8EE] border border-[#00A859]/35 rounded-2xl p-3.5 text-center space-y-1">
              <p className="text-[12px] font-black text-[#007A40]">✓ 우리 조 제출 완료 ({submittedRec.submittedBy})</p>
              <p className="text-[22px] font-black text-[#005EB8]">
                {submittedRec.correctCount}/{submittedRec.totalQuestions} 정답 · +{submittedRec.score}pt
              </p>
            </div>
          )}

          {questions.map((q, idx) => {
            const chosen = answers[q.id];
            const showResult = !!submittedRec;
            return (
              <div key={q.id} className="bg-[#F4F9FE] border border-[#005EB8]/15 rounded-2xl p-3.5 space-y-2">
                <p className="text-[13.5px] font-extrabold text-slate-900 leading-snug">
                  <span className="text-[#005EB8] mr-1">Q{idx + 1}.</span>
                  {q.question}
                </p>
                <div className="space-y-1.5">
                  {q.options.map((opt, oi) => {
                    const isPicked = chosen === oi;
                    const isCorrect = oi === q.correctIndex;
                    let cls = 'bg-white border-slate-200 text-slate-700';
                    if (showResult) {
                      if (isCorrect) cls = 'bg-[#E3F8EE] border-[#00A859] text-[#007A40] font-extrabold';
                      else if (isPicked) cls = 'bg-rose-50 border-rose-400 text-rose-700';
                    } else if (isPicked) {
                      cls = 'bg-[#005EB8] border-[#005EB8] text-white font-extrabold shadow-sm';
                    }
                    return (
                      <button
                        key={oi}
                        type="button"
                        disabled={showResult}
                        onClick={() => setAnswers(prev => ({ ...prev, [q.id]: oi }))}
                        className={`w-full text-left px-3 py-2 rounded-xl border text-[12.5px] transition-all ${cls}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {showResult && (
                  <p className="text-[11.5px] text-slate-600 bg-white rounded-xl p-2 border border-slate-200/80">
                    💡 {q.explanation}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {/* 푸터 버튼 */}
        <div className="p-3.5 border-t border-slate-100 bg-white">
          {submittedRec ? (
            <button
              type="button"
              onClick={onClose}
              className="w-full py-3 rounded-2xl bg-[#005EB8] text-white font-black text-[14.5px]"
            >
              확인 (홈으로 돌아가기)
            </button>
          ) : (
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSubmit}
              className={`w-full py-3 rounded-2xl font-black text-[14.5px] text-white transition-all ${
                allAnswered
                  ? 'bg-gradient-to-r from-[#005EB8] to-[#00A3E0] shadow-lg shadow-[#005EB8]/25'
                  : 'bg-slate-300'
              }`}
            >
              {isSaving ? '제출 중...' : `조 대표 정답 제출하기 (${answeredCount}/${questions.length})`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

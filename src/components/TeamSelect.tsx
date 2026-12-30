import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { ref, get, update } from 'firebase/database';
import { rtdb, FIREBASE_DB_URL } from '../lib/firebase';
import {
  WORKSHOP_COMPANIES,
  WORKSHOP_TEAMS,
  MY_INFO_QUESTIONS,
  PEOPLE_QUEST_POINTS_PER_MEMBER,
  WorkshopTeamConfig,
  IS_PILOT_MODE,
} from '../config/workshopConfig';
import { createParticipantId, sanitizeFirebaseKey } from '../utils/scoreCalculator';
import doosanLogo from '../assets/Doosan_Logo.jpg';
import { getTeamMascot } from '../config/teamMascots';
import { MascotCharacter } from './shared/MascotCharacter';

const COMPANIES = WORKSHOP_COMPANIES;
const TEAMS = WORKSHOP_TEAMS;

type Step = 'info' | 'myinfo';

const TeamSelect: React.FC = () => {
  const navigate = useNavigate();
  const { selectTeam, myTeam, participantName, logout } = useAppStore();

  const [step, setStep] = useState<Step>('info');
  const [name, setName] = useState(participantName || '');
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(myTeam?.id || null);

  // 「나의 정보 4개 질문」 답변 상태 관리 (로컬 드래프트 우선 복원)
  const [answers, setAnswers] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem('my_info_answers_draft');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lastSavedTime, setLastSavedTime] = useState<string | null>(null);

  const selectedTeam = TEAMS.find(t => t.id === selectedTeamId) || null;
  const dbUrl = FIREBASE_DB_URL;

  // 1. 기존 RTDB 데이터 불러오기 (서버 데이터 우선 병합)
  useEffect(() => {
    if (!name.trim()) return;
    const participantId = createParticipantId(name.trim(), '');
    fetch(`${dbUrl}/sessions/trekking2026/participants/${encodeURIComponent(participantId)}.json?t=${Date.now()}`)
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (d && d.myInfo && Object.keys(d.myInfo).length > 0) {
          setAnswers(prev => ({ ...prev, ...d.myInfo }));
        }
      })
      .catch(() => {});
  }, [name, dbUrl]);

  // 2. 실시간 입력 디바운스 로컬 & 서버 자동 저장 (작성 도중 유실 원천 방어)
  const handleAnswerChange = (qId: string, value: string) => {
    if (value.length > 100) return;
    setAnswers(prev => {
      const updated = { ...prev, [qId]: value };
      try {
        localStorage.setItem('my_info_answers_draft', JSON.stringify(updated));
        setLastSavedTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      } catch (e) {
        console.warn('로컬 드래프트 저장 실패:', e);
      }

      // 백그라운드 REST 즉시 동기화
      if (name.trim()) {
        const pId = createParticipantId(name.trim(), '');
        fetch(`${dbUrl}/sessions/trekking2026/participants/${encodeURIComponent(pId)}.json`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: name.trim(),
            company: '',
            teamId: selectedTeam?.id || myTeam?.id || 'team1',
            teamName: selectedTeam?.name || myTeam?.name || '1조',
            course: selectedTeam?.assignedCourse || myTeam?.assignedCourse || 'forest',
            myInfo: updated,
            truth1: updated['q1_passion'] || '',
            truth2: updated['q5_unexpectedFact'] || updated['q3_bucketList'] || '',
            lie: updated['q4_dreamJob'] || '',
            status: 'active',
            updatedAt: new Date().toISOString(),
          }),
        }).catch(() => {});
      }

      return updated;
    });
  };

  // Step 1 -> Step 2 검증
  const handleInfoNext = () => {
    if (!name.trim()) { setError('이름을 입력해주세요.'); return; }
    if (!selectedTeamId) { setError('배정받은 행사 조를 선택해주세요.'); return; }
    setError('');
    setStep('myinfo');
  };

  // Step 2 완료 및 최종 입장 (절대 멈춤 없는 즉각 전환 & 타임아웃 보호 비동기 저장)
  const handleFinalEnter = async () => {
    if (!selectedTeam) return;
    setIsSubmitting(true);
    setError('');

    const trimmedName = name.trim();
    const participantId = createParticipantId(trimmedName, '');

    // 1. 즉시 로컬 스토어에 팀 및 참가자 정보 세팅 (0ms 지연)
    const initialScore = 0;
    const initialCompleted = 0;

    selectTeam({
      id: selectedTeam.id,
      name: selectedTeam.name,
      shortCode: selectedTeam.shortCode,
      color: selectedTeam.color,
      memberCount: 1,
      score: initialScore,
      rank: TEAMS.indexOf(selectedTeam) + 1,
      missionsCompleted: initialCompleted,
      totalMissions: 2,
      lastActivity: new Date(),
      status: 'active',
    }, trimmedName, '', selectedTeam.assignedCourse);

    // 2. localStorage에 즉시 답변 드래프트 영구 저장
    try {
      localStorage.setItem('my_info_answers_draft', JSON.stringify(answers));
      localStorage.setItem('participant_registered_id', participantId);
    } catch {}

    // 3. 페이로드 준비
    const payload = {
      name: trimmedName,
      company: '',
      teamId: selectedTeam.id,
      teamName: selectedTeam.name,
      course: selectedTeam.assignedCourse,
      myInfo: answers,
      truth1: answers['q1_passion'] || '',
      truth2: answers['q5_unexpectedFact'] || answers['q3_bucketList'] || '',
      lie: answers['q4_dreamJob'] || '',
      score: initialScore,
      missionsCompleted: initialCompleted,
      peopleQuestCompleted: false,
      joinedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'active',
    };

    // 4. Firebase RTDB에 안전하게 저장 (REST PATCH 3초 타임아웃)
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      await fetch(`${dbUrl}/sessions/trekking2026/participants/${encodeURIComponent(participantId)}.json`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timer);
    } catch (restErr) {
      console.warn('REST 저장 경고:', restErr);
    }

    // 5. SDK 백그라운드 푸시 (비동기 처리)
    try {
      const pRef = ref(rtdb, `sessions/trekking2026/participants/${participantId}`);
      update(pRef, payload).catch(e => console.warn('SDK update 백그라운드 경고:', e));
    } catch (sdkErr) {
      console.warn('SDK ref 경고:', sdkErr);
    }

    setIsSubmitting(false);
    navigate('/', { replace: true });
  };

  const forestTeams = TEAMS.filter(t => t.assignedCourse === 'forest');
  const lakeTeams = TEAMS.filter(t => t.assignedCourse === 'lake');

  const renderTeamCard = (team: WorkshopTeamConfig) => {
    const isSel = selectedTeamId === team.id;
    const mascot = getTeamMascot(team.id);
    return (
      <button
        key={team.id}
        type="button"
        onClick={() => setSelectedTeamId(team.id)}
        className={`w-full rounded-2xl border-2 p-2.5 text-center transition-all active:scale-95 flex flex-col items-center gap-1 shadow-sm ${
          isSel
            ? 'bg-white shadow-md scale-[1.02]'
            : 'bg-white/90 border-[#005EB8]/15 hover:border-[#005EB8]/40'
        }`}
        style={isSel ? { borderColor: '#005EB8', boxShadow: '0 6px 18px rgba(0,94,184,0.22)' } : undefined}
      >
        <div
          className="w-14 h-14 rounded-2xl flex items-center justify-center shadow-sm"
          style={{ backgroundColor: mascot.softBg }}
        >
          <MascotCharacter teamId={team.id} size={50} className={isSel ? 'animate-mascot-bounce' : ''} />
        </div>
        <span className="text-[14.5px] font-black text-slate-800 leading-tight">{team.name}</span>
        <span className="text-[10.5px] font-bold" style={{ color: mascot.accent }}>
          {mascot.name}
        </span>
        {isSel && (
          <span className="text-[10px] font-black text-white bg-[#005EB8] px-2 py-0.5 rounded-full mt-0.5">
            ✓ 선택됨
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="max-w-[430px] mx-auto bg-gradient-to-b from-[#E2EFFB] via-[#EEF6FD] to-[#F7FAF8] min-h-screen flex flex-col text-slate-800">

      {/* 상단 두산 공식 CI 브랜딩 헤더 (Endeavour Blue #005EB8) */}
      <div className="px-4 pt-5 pb-3 text-center">
        <div className="bg-white/95 backdrop-blur-md border border-[#005EB8]/15 rounded-3xl px-5 py-5 shadow-[0_10px_28px_rgba(0,94,184,0.10)]">
          <div className="flex items-center justify-center gap-2 mb-1.5">
            <img
              src={doosanLogo}
              alt="DOOSAN"
              className="h-7 object-contain select-none mix-blend-multiply"
            />
            <span className="text-[13px] font-black text-[#005EB8] bg-[#E6F1FC] border border-[#005EB8]/20 px-2.5 py-0.5 rounded-full">
              연강원
            </span>
          </div>
          <p className="text-[12px] text-[#005EB8] tracking-[3px] font-black uppercase mb-3">
            {IS_PILOT_MODE ? 'YEONKANGWON TEAM ACTIVITY' : '2026 CHRO TREKKING'}
          </p>
          <div className="flex items-center justify-center gap-1.5 flex-wrap">
            <span className="text-[11.5px] bg-[#E6F1FC] border border-[#005EB8]/20 rounded-full px-2.5 py-0.5 text-slate-700 font-bold">
              {IS_PILOT_MODE ? '🌲 두산연강원 · 두산 저수지' : '🌲 서울대공원 · 국립현대미술관'}
            </span>
            <span className="text-[11.5px] bg-[#E3F8EE] border border-[#00A859]/25 rounded-full px-2.5 py-0.5 text-[#007A40] font-bold">
              {IS_PILOT_MODE ? '🕐 오후 1:00 ~ 3:00' : '👥 CHRO 부문 워크샵'}
            </span>
          </div>
        </div>
      </div>

      {/* 스텝 인디케이터 (2단계) */}
      <div className="flex items-center justify-center gap-3 py-2.5 px-4">
        <div className="flex items-center gap-1.5">
          <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[12px] font-black shadow-sm
            ${step === 'info' ? 'bg-[#005EB8] text-white' : 'bg-[#00A859] text-white'}`}>
            {step === 'info' ? '1' : '✓'}
          </div>
          <span className={`text-[13px] ${step === 'info' ? 'text-slate-900 font-extrabold' : 'text-slate-500 font-bold'}`}>기본 정보</span>
        </div>
        <div className="w-8 h-0.5 bg-[#005EB8]/25 rounded-full" />
        <div className="flex items-center gap-1.5">
          <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[12px] font-black shadow-sm
            ${step === 'myinfo' ? 'bg-[#005EB8] text-white' : 'bg-white border border-[#005EB8]/25 text-slate-400'}`}>
            2
          </div>
          <span className={`text-[13px] ${step === 'myinfo' ? 'text-slate-900 font-extrabold' : 'text-slate-400 font-bold'}`}>나의 정보 (4문항)</span>
        </div>
      </div>

      {/* STEP 1: 참가자 기본 정보 입력 & 조 선택 */}
      {step === 'info' && (
        <div className="px-4 pt-2 flex flex-col gap-3.5 flex-1 overflow-y-auto pb-8">
          {/* 이미 로그인된 세션이 있는 경우 바로가기 & 수정 카드 */}
          {myTeam && participantName && (
            <div className="bg-white border border-[#005EB8]/25 rounded-3xl p-4 text-center space-y-2.5 shadow-md">
              <span className="text-[11.5px] bg-[#E3F8EE] text-[#007A40] border border-[#00A859]/25 px-2.5 py-0.5 rounded-full font-extrabold">
                ✓ 현재 로그인된 참가자
              </span>
              <p className="text-[16px] text-slate-800 font-bold">
                <strong className="text-[#005EB8]">{participantName}</strong>님 ({myTeam.name})
              </p>
              <div className="space-y-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  className="w-full py-3 bg-[#005EB8] hover:bg-[#004A94] text-white font-black text-[15px] rounded-2xl active:scale-98 shadow-md shadow-[#005EB8]/25"
                >
                  어드벤처 홈으로 바로 이동 →
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setStep('myinfo')}
                    className="flex-1 py-2 bg-[#E6F1FC] hover:bg-sky-100 text-[#005EB8] border border-[#005EB8]/20 text-[13px] font-extrabold rounded-xl"
                  >
                    ✏️ 4문항 수정
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      logout();
                      setName('');
                      setSelectedTeamId(null);
                    }}
                    className="px-3 py-2 bg-slate-100 text-slate-600 hover:text-slate-900 text-[12.5px] font-bold rounded-xl"
                  >
                    다른 이름 입장
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="bg-white/95 border border-[#005EB8]/15 rounded-3xl p-4 shadow-sm space-y-3">
            <div>
              <p className="text-[17px] font-black text-slate-900">👋 환영합니다! 참가자 정보 입력</p>
              <p className="text-[13px] text-slate-500">이름을 입력하고 우리 조 두산 탐험대 캐릭터를 선택하세요</p>
            </div>

            <div>
              <label className="text-[13px] text-slate-600 mb-1 block font-bold">이름 *</label>
              <input
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="이름 입력 (예: 홍길동)"
                className="w-full bg-slate-50 border border-[#005EB8]/25 rounded-2xl px-3.5 py-3
                  text-slate-900 text-[15.5px] font-bold placeholder-slate-400
                  focus:outline-none focus:border-[#005EB8] focus:bg-white transition-colors"
              />
            </div>

            {/* 조 선택 */}
            <div className="pt-1">
              <label className="text-[13px] text-slate-600 mb-2 block font-bold">
                우리 조 선택 * <span className="text-[12px] text-slate-400 font-normal">(배정받은 조 터치)</span>
              </label>

              {IS_PILOT_MODE ? (
                <div className="grid grid-cols-3 gap-2">
                  {TEAMS.map(renderTeamCard)}
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <p className="text-[12.5px] font-extrabold text-[#005EB8] mb-1.5">
                      현대미술관 코스 · 도보 3km (1~2조)
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {lakeTeams.map(renderTeamCard)}
                    </div>
                  </div>
                  <div>
                    <p className="text-[12.5px] font-extrabold text-[#00A859] mb-1.5">
                      동물원 둘레길 코스 · 도보 7km (3~8조)
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {forestTeams.map(renderTeamCard)}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {error && (
            <p className="text-[13.5px] text-rose-600 bg-rose-50 border border-rose-200 rounded-2xl px-3.5 py-2.5 font-bold">
              ⚠️ {error}
            </p>
          )}

          <div className="pt-1 mt-auto">
            <button
              onClick={handleInfoNext}
              className="w-full py-3.5 rounded-2xl font-black text-[16px] text-white
                bg-gradient-to-r from-[#005EB8] to-[#00A3E0] hover:brightness-105 active:scale-98 transition-all shadow-lg shadow-[#005EB8]/25"
            >
              다음 → 나의 정보 4문항 입력
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: 나의 정보 입력 (4개 질문 - 실시간 자동 저장 적용) */}
      {step === 'myinfo' && (
        <div className="px-4 pt-2 flex flex-col gap-3.5 flex-1 overflow-y-auto pb-8">
          <div className="px-1">
            <div className="flex items-center justify-between">
              <p className="text-[18px] font-black text-slate-900">💡 나의 정보 4문항</p>
              <span className="text-[12px] bg-[#E3F8EE] text-[#007A40] px-2.5 py-0.5 rounded-full border border-[#00A859]/25 font-extrabold">
                {lastSavedTime ? `${lastSavedTime} 저장됨` : '자동 저장'}
              </span>
            </div>
            <p className="text-[13px] text-slate-500 mt-0.5">
              동료들과 나눌 관심사와 이야기를 가볍게 작성해 주세요!
            </p>
          </div>

          <div className="space-y-3">
            {MY_INFO_QUESTIONS.map((q, idx) => {
              const val = answers[q.id] || '';
              return (
                <div key={q.id} className="bg-white border border-[#005EB8]/15 rounded-3xl p-4 space-y-2.5 shadow-sm">
                  <div className="flex justify-between items-start gap-2">
                    <span className="w-6 h-6 rounded-xl bg-[#E6F1FC] text-[#005EB8] flex items-center justify-center text-[13px] font-black flex-shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <label className="flex-1 text-[14.5px] font-extrabold text-slate-800 leading-snug">
                      {q.title}
                    </label>
                    <span className={`text-[11.5px] flex-shrink-0 ${val.length > 90 ? 'text-amber-600 font-bold' : 'text-slate-400'}`}>
                      {val.length}/100
                    </span>
                  </div>

                  <div className="bg-[#EEF6FD] border border-[#005EB8]/15 rounded-2xl p-2.5 text-[12.5px] text-slate-700 leading-relaxed">
                    💡 <strong className="text-[#005EB8]">예시:</strong> {q.placeholder.replace(/^예시?:\s*/, '')}
                  </div>

                  <input
                    type="text"
                    maxLength={100}
                    value={val}
                    onChange={e => handleAnswerChange(q.id, e.target.value)}
                    placeholder="나의 답변 입력..."
                    className="w-full bg-slate-50 border border-[#005EB8]/25 rounded-2xl px-3.5 py-3
                      text-slate-900 text-[15px] font-semibold placeholder-slate-400 focus:outline-none focus:border-[#005EB8] focus:bg-white transition-colors"
                  />
                </div>
              );
            })}
          </div>

          <div className="bg-white/80 border border-[#005EB8]/15 rounded-2xl p-3 text-[12.5px] text-slate-500 font-medium">
            🔒 입력하신 내용은 팀빌딩 행사 활동 운영을 위해서만 안전하게 활용됩니다.
          </div>

          {error && (
            <p className="text-[13.5px] text-rose-600 bg-rose-50 border border-rose-200 rounded-2xl px-3.5 py-2.5 font-bold">
              ⚠️ {error}
            </p>
          )}

          <div className="flex gap-2.5 pt-1 mt-auto">
            <button
              onClick={() => setStep('info')}
              disabled={isSubmitting}
              className="w-16 py-3.5 rounded-2xl font-black text-slate-600
                bg-white border border-[#005EB8]/20 active:scale-98 transition-all shadow-sm"
            >
              ←
            </button>
            <button
              onClick={handleFinalEnter}
              disabled={isSubmitting}
              className="flex-1 py-3.5 rounded-2xl font-black text-[16px] text-white flex items-center justify-center gap-2
                bg-gradient-to-r from-[#005EB8] to-[#00A3E0] hover:brightness-105 active:scale-98 transition-all shadow-lg shadow-[#005EB8]/25"
            >
              {isSubmitting ? '입장 중...' : '🚀 두산연강원 어드벤처 입장'}
            </button>
          </div>
        </div>
      )}

    </div>
  );
};

export default TeamSelect;

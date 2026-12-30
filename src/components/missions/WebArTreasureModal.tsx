import React, { useEffect, useRef, useState } from 'react';
import { ref, update } from 'firebase/database';
import { rtdb, FIREBASE_DB_URL } from '../../lib/firebase';
import { LIVE_EVENT_CONFIG, WORKSHOP_TEAMS } from '../../config/workshopConfig';
import { normalizeTeamId } from '../../utils/scoreCalculator';
import { fireConfetti } from '../../lib/confetti';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  teamId: string;
  participantName: string | null;
  onMissionUpdated?: () => void;
}

interface ArTreasure {
  id: string;
  step: number;
  title: string;
  subtitle: string;
  emoji: string;
  targetAngle: number;
  color: string;
}

const AR_TREASURES: ArTreasure[] = [
  {
    id: 'treasure_quiz',
    step: 1,
    title: '황금 나침반',
    subtitle: '팀워크 스피드 퀴즈',
    emoji: '🧭',
    targetAngle: 60,
    color: '#F59E0B',
  },
  {
    id: 'treasure_balance',
    step: 2,
    title: '시너지 크리스탈',
    subtitle: '극한 밸런스 게임',
    emoji: '💎',
    targetAngle: 180,
    color: '#38BDF8',
  },
  {
    id: 'treasure_crown',
    step: 3,
    title: '히든 왕관',
    subtitle: '우리 조 필승 구호',
    emoji: '👑',
    targetAngle: 300,
    color: '#C084FC',
  },
];

const QUIZ_OPTIONS = [
  { label: '① 시너지 (Synergy)', correct: true },
  { label: '② 칼로리 (Calorie)', correct: false },
  { label: '③ 아날로그 (Analog)', correct: false },
  { label: '④ 배터리 (Battery)', correct: false },
];

const BALANCE_OPTIONS = [
  '⚡ 칼퇴 보장 · 야근 제로 팀',
  '💰 성과급 200% · 주 1회 야근 팀',
];

interface ArMissionData {
  capturedIds: string[];
  quizAnswer?: string;
  balanceChoice?: string;
  cheerSlogan?: string;
  completed?: boolean;
  completedAt?: string;
  updatedBy?: string;
}

export const WebArTreasureModal: React.FC<Props> = ({
  isOpen,
  onClose,
  teamId,
  participantName,
  onMissionUpdated,
}) => {
  const normTeamId = normalizeTeamId(teamId);
  const teamObj = WORKSHOP_TEAMS.find(t => t.id === normTeamId);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const dragStartXRef = useRef<number | null>(null);
  const dragStartHeadingRef = useRef<number>(0);

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [heading, setHeading] = useState<number>(60);
  const [sensorActive, setSensorActive] = useState<boolean>(false);
  const [needsSensorPermission, setNeedsSensorPermission] = useState<boolean>(false);
  const headingRef = useRef<number>(60);
  const baseOrientationRef = useRef<number | null>(null);
  const lastRawSensorDegRef = useRef<number | null>(null);
  const sensorSourceRef = useRef<'absolute' | 'relative' | null>(null);
  const orientationEventsRef = useRef<number>(0);
  const isDraggingRef = useRef<boolean>(false);

  const [arData, setArData] = useState<ArMissionData>({ capturedIds: [] });
  const [activeTreasure, setActiveTreasure] = useState<ArTreasure | null>(null);

  // 각 보물별 입력 상태
  const [quizWrongMsg, setQuizWrongMsg] = useState<string | null>(null);
  const [cheerInput, setCheerInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const rewardPoints = Number(LIVE_EVENT_CONFIG.arMissionPoints) || 100;

  // 1) Firebase 데이터 로드
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const load = async () => {
      try {
        if (!FIREBASE_DB_URL) return;
        const res = await fetch(
          `${FIREBASE_DB_URL}/sessions/trekking2026/arMissions/${normTeamId}.json?t=${Date.now()}`,
          { cache: 'no-store' }
        );
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && data && typeof data === 'object') {
          const ids = Array.isArray(data.capturedIds) ? data.capturedIds : [];
          setArData({
            capturedIds: ids,
            quizAnswer: data.quizAnswer || '',
            balanceChoice: data.balanceChoice || '',
            cheerSlogan: data.cheerSlogan || '',
            completed: !!data.completed,
            completedAt: data.completedAt,
            updatedBy: data.updatedBy,
          });
          if (data.cheerSlogan) setCheerInput(data.cheerSlogan);
        }
      } catch {}
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [isOpen, normTeamId]);

  // 2) 후면 카메라 활성화
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setCameraError(null);
    setCameraReady(false);

    const startCamera = async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          setCameraError('카메라 미지원 브라우저 (가상 스캔 모드로 동작합니다)');
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach(t => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          setCameraReady(true);
        }
      } catch {
        setCameraError('카메라 권한이 없어 360° 가상 AR 공간 모드로 진행합니다.');
      }
    };
    startCamera();

    return () => {
      active = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop());
        streamRef.current = null;
      }
    };
  }, [isOpen]);

  // 3) 360° 공간 회전 센서 (단일 소스 잠금 + 저역통과 스무딩 + 데드존으로 모바일 흔들림 완전 제거)
  useEffect(() => {
    if (!isOpen) return;
    baseOrientationRef.current = null;
    lastRawSensorDegRef.current = null;
    sensorSourceRef.current = null;
    orientationEventsRef.current = 0;

    const doEvt = window.DeviceOrientationEvent as any;
    const dmEvt = window.DeviceMotionEvent as any;
    const requiresIosPerm =
      (doEvt && typeof doEvt.requestPermission === 'function') ||
      (dmEvt && typeof dmEvt.requestPermission === 'function');
    setNeedsSensorPermission(Boolean(requiresIosPerm));

    let rafId: number | null = null;
    let pendingHeading: number | null = null;

    const scheduleHeadingUpdate = (nextAngle: number) => {
      pendingHeading = nextAngle;
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        if (pendingHeading === null) return;
        const target = pendingHeading;
        pendingHeading = null;
        // 원형 최단 각도 차이 계산 (-180 ~ +180)
        const delta = ((target - headingRef.current + 540) % 360) - 180;
        // 0.6° 미만 미세 노이즈(데드존)는 무시하여 제자리 흔들림 차단
        if (Math.abs(delta) < 0.6) return;
        // 부드러운 저역통과 필터 (큰 회전은 빠르게, 미세 진동은 안정적으로 흡수)
        const alpha = Math.abs(delta) > 25 ? 0.35 : 0.16;
        const smoothed = (headingRef.current + delta * alpha + 720) % 360;
        headingRef.current = smoothed;
        setHeading(smoothed);
      });
    };

    const processOrientation = (source: 'absolute' | 'relative', e: any) => {
      if (isDraggingRef.current) return;

      let rawDeg: number | null = null;
      if (typeof e.webkitCompassHeading === 'number' && !Number.isNaN(e.webkitCompassHeading)) {
        rawDeg = e.webkitCompassHeading;
      } else if (typeof e.alpha === 'number' && !Number.isNaN(e.alpha)) {
        rawDeg = (360 - e.alpha) % 360;
      }
      if (rawDeg === null) return;

      // Android에서 deviceorientationabsolute와 deviceorientation이 동시에 들어오면
      // 서로 다른 기준각(자북 vs 상대각)이 충돌해 아이콘이 심하게 흔들리므로 단일 소스로 잠금!
      if (sensorSourceRef.current === null) {
        sensorSourceRef.current = source;
      } else if (sensorSourceRef.current !== source) {
        // absolute가 뒤늦게 들어온 경우 1회만 승격하고 기준각 재설정
        if (source === 'absolute' && orientationEventsRef.current < 5) {
          sensorSourceRef.current = 'absolute';
          baseOrientationRef.current = rawDeg;
        } else {
          return;
        }
      }

      orientationEventsRef.current += 1;
      lastRawSensorDegRef.current = rawDeg;
      setSensorActive(true);
      setNeedsSensorPermission(false);

      if (baseOrientationRef.current === null) {
        baseOrientationRef.current = rawDeg;
      }
      const nextAngle = (rawDeg - baseOrientationRef.current + 60 + 720) % 360;
      scheduleHeadingUpdate(nextAngle);
    };

    const handleAbsolute = (e: any) => processOrientation('absolute', e);
    const handleRelative = (e: any) => processOrientation('relative', e);

    const handleMotion = (e: DeviceMotionEvent) => {
      if (isDraggingRef.current || orientationEventsRef.current > 3) return;
      const rr = e.rotationRate;
      if (!rr) return;
      const yawRate =
        typeof rr.alpha === 'number' && Math.abs(rr.alpha) > 1.2
          ? rr.alpha
          : typeof rr.gamma === 'number' && Math.abs(rr.gamma) > 1.2
          ? rr.gamma
          : 0;
      if (!yawRate) return;
      const dt = Math.min(0.05, (e.interval || 16) / 1000);
      const nextAngle = (headingRef.current - yawRate * dt + 720) % 360;
      scheduleHeadingUpdate(nextAngle);
      setSensorActive(true);
      setNeedsSensorPermission(false);
    };

    window.addEventListener('deviceorientationabsolute', handleAbsolute as any, true);
    window.addEventListener('deviceorientation', handleRelative as any, true);
    window.addEventListener('devicemotion', handleMotion, true);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('deviceorientationabsolute', handleAbsolute as any, true);
      window.removeEventListener('deviceorientation', handleRelative as any, true);
      window.removeEventListener('devicemotion', handleMotion, true);
    };
  }, [isOpen]);

  const handleRequestSensorPermission = async () => {
    try {
      const doEvt = window.DeviceOrientationEvent as any;
      if (doEvt && typeof doEvt.requestPermission === 'function') {
        const res = await doEvt.requestPermission();
        if (res === 'granted') setSensorActive(true);
      }
      const dmEvt = window.DeviceMotionEvent as any;
      if (dmEvt && typeof dmEvt.requestPermission === 'function') {
        const res = await dmEvt.requestPermission();
        if (res === 'granted') setSensorActive(true);
      }
      setNeedsSensorPermission(false);
    } catch {
      setNeedsSensorPermission(false);
    }
  };

  if (!isOpen) return null;

  const getAngleDiff = (target: number, current: number) => {
    let diff = ((target - current + 540) % 360) - 180;
    return diff;
  };

  const nextUncaptured = AR_TREASURES.find(t => !arData.capturedIds.includes(t.id)) || null;
  const nextDiff = nextUncaptured ? getAngleDiff(nextUncaptured.targetAngle, heading) : 0;

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2600);
  };

  const persistArData = async (nextData: ArMissionData) => {
    setIsSaving(true);
    try {
      if (FIREBASE_DB_URL) {
        await fetch(`${FIREBASE_DB_URL}/sessions/trekking2026/arMissions/${normTeamId}.json`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(nextData),
        });
      }
      try {
        await update(ref(rtdb, `sessions/trekking2026/arMissions/${normTeamId}`), nextData as any);
      } catch {}
      setArData(nextData);
      onMissionUpdated?.();
    } finally {
      setIsSaving(false);
    }
  };

  // 보물 1: 스피드 퀴즈 정답 처리
  const handleSelectQuiz = async (opt: { label: string; correct: boolean }) => {
    if (!opt.correct) {
      setQuizWrongMsg('아쉬워요! 다시 한 번 골라보세요 😄');
      return;
    }
    setQuizWrongMsg(null);
    const nextIds = Array.from(new Set([...arData.capturedIds, 'treasure_quiz']));
    const allDone = nextIds.length >= AR_TREASURES.length;
    await persistArData({
      ...arData,
      capturedIds: nextIds,
      quizAnswer: opt.label,
      completed: allDone || arData.completed,
      completedAt: allDone ? new Date().toISOString() : arData.completedAt,
      updatedBy: participantName || '참가자',
    });
    setActiveTreasure(null);
    showToast('🧭 보물 1 [황금 나침반] 획득! 뒤로 돌아 보물 2를 찾아보세요!');
    try {
      fireConfetti({ count: 55 });
    } catch {}
  };

  // 보물 2: 극한 밸런스 게임 선택 처리
  const handleSelectBalance = async (choice: string) => {
    const nextIds = Array.from(new Set([...arData.capturedIds, 'treasure_balance']));
    const allDone = nextIds.length >= AR_TREASURES.length;
    await persistArData({
      ...arData,
      capturedIds: nextIds,
      balanceChoice: choice,
      completed: allDone || arData.completed,
      completedAt: allDone ? new Date().toISOString() : arData.completedAt,
      updatedBy: participantName || '참가자',
    });
    setActiveTreasure(null);
    showToast('💎 보물 2 [시너지 크리스탈] 획득! 이제 마지막 왕관을 찾으세요!');
    try {
      fireConfetti({ count: 55 });
    } catch {}
  };

  // 보물 3: 우리 조 필승 구호 봉인 해제
  const handleSaveCrown = async () => {
    if (!cheerInput.trim()) {
      alert('우리 조만의 파이팅·필승 구호를 한 줄 입력해 주세요!');
      return;
    }
    const nextIds = Array.from(new Set([...arData.capturedIds, 'treasure_crown']));
    const allDone = nextIds.length >= AR_TREASURES.length;
    await persistArData({
      ...arData,
      capturedIds: nextIds,
      cheerSlogan: cheerInput.trim(),
      completed: allDone,
      completedAt: allDone ? new Date().toISOString() : arData.completedAt,
      updatedBy: participantName || '참가자',
    });
    setActiveTreasure(null);
    showToast(
      allDone
        ? `🎉 보물 3종 모두 획득! 우리 조 보너스 +${rewardPoints}pt 적립!`
        : '👑 보물 3 [히든 왕관] 획득! 남은 보물도 찾아보세요!'
    );
    try {
      fireConfetti({ count: allDone ? 120 : 60, spread: 95 });
    } catch {}
  };

  // 수동으로 각도를 이동했을 때 센서 기준각도 함께 재보정하여 튕겨 돌아오지 않게 처리
  const jumpToHeading = (targetAngle: number) => {
    headingRef.current = targetAngle;
    setHeading(targetAngle);
    if (lastRawSensorDegRef.current !== null) {
      baseOrientationRef.current = (lastRawSensorDegRef.current - targetAngle + 60 + 720) % 360;
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    isDraggingRef.current = true;
    dragStartXRef.current = e.touches[0].clientX;
    dragStartHeadingRef.current = headingRef.current;
  };
  const handleTouchMove = (e: React.TouchEvent) => {
    if (dragStartXRef.current === null) return;
    const dx = e.touches[0].clientX - dragStartXRef.current;
    const next = (dragStartHeadingRef.current - dx * 0.45 + 720) % 360;
    jumpToHeading(next);
  };
  const handleTouchEnd = () => {
    isDraggingRef.current = false;
    dragStartXRef.current = null;
  };

  const capturedCount = arData.capturedIds.length;
  const isAllCaptured = capturedCount >= AR_TREASURES.length;

  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col max-w-[430px] mx-auto overflow-hidden select-none">
      {/* 카메라 / 가상 360° 배경 */}
      <div
        className="relative flex-1 overflow-hidden bg-gradient-to-b from-[#0A1024] via-[#101936] to-[#080D1B]"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${
            cameraReady ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {/* AR HUD 그리드 오버레이 */}
        <div
          className="absolute inset-0 pointer-events-none opacity-25"
          style={{
            backgroundImage:
              'radial-gradient(circle at center, rgba(168,85,247,0.3) 0%, transparent 70%), linear-gradient(rgba(56,189,248,0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(56,189,248,0.12) 1px, transparent 1px)',
            backgroundSize: '100% 100%, 40px 40px, 40px 40px',
          }}
        />

        {/* 상단 헤더 */}
        <div className="relative z-20 p-3.5 bg-gradient-to-b from-black/85 via-black/50 to-transparent">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-black text-purple-300 tracking-wider">
                🔮 360° AR 보물찾기 · {teamObj?.name || normTeamId}
              </span>
              <h2 className="text-[17px] font-black text-white leading-tight">
                숨겨진 보물 3종을 찾아라!
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold border border-white/20"
            >
              홈으로 ✕
            </button>
          </div>

          {/* 진행도 칩 3개 */}
          <div className="grid grid-cols-3 gap-1.5 mt-2.5">
            {AR_TREASURES.map(t => {
              const done = arData.capturedIds.includes(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    jumpToHeading(t.targetAngle);
                  }}
                  className={`px-2 py-1.5 rounded-xl border text-left transition-all ${
                    done
                      ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
                      : 'bg-black/50 border-white/15 text-slate-300 hover:border-purple-400/60'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-black">
                    <span>{t.emoji} 보물 {t.step}</span>
                    <span>{done ? '✓' : `${t.targetAngle}°`}</span>
                  </div>
                  <p className="text-[10.5px] opacity-85 truncate mt-0.5">{t.title}</p>
                </button>
              );
            })}
          </div>

          {needsSensorPermission && (
            <button
              type="button"
              onClick={handleRequestSensorPermission}
              className="mt-2 w-full py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs shadow-lg"
            >
              🧭 회전 센서 켜기 (휴대폰 돌려서 보물 찾기)
            </button>
          )}
        </div>

        {/* 토스트 메시지 */}
        {toastMsg && (
          <div className="absolute top-36 left-4 right-4 z-30 bg-emerald-500/95 text-slate-950 font-black text-[13px] px-4 py-2.5 rounded-2xl text-center shadow-2xl animate-fade-in">
            {toastMsg}
          </div>
        )}

        {/* 화면 밖 다음 보물 방향 화살표 */}
        {!isAllCaptured && nextUncaptured && Math.abs(nextDiff) > 36 && (
          <div className="absolute top-1/2 -translate-y-1/2 left-3 right-3 z-20 flex items-center justify-between pointer-events-none">
            {nextDiff < 0 ? (
              <div className="bg-purple-600/90 text-white px-3 py-1.5 rounded-full text-xs font-black border border-purple-300 shadow-xl animate-pulse">
                ◀ 왼쪽으로 돌기 ({nextUncaptured.emoji} {Math.abs(Math.round(nextDiff))}°)
              </div>
            ) : (
              <div />
            )}
            {nextDiff > 0 ? (
              <div className="bg-purple-600/90 text-white px-3 py-1.5 rounded-full text-xs font-black border border-purple-300 shadow-xl animate-pulse">
                ({nextUncaptured.emoji} {Math.abs(Math.round(nextDiff))}°) 오른쪽으로 돌기 ▶
              </div>
            ) : (
              <div />
            )}
          </div>
        )}

        {/* 360° 공간에 떠 있는 AR 보물 오브젝트 */}
        {AR_TREASURES.map(t => {
          const diff = getAngleDiff(t.targetAngle, heading);
          if (Math.abs(diff) > 55) return null;
          const xPct = 50 + (diff / 55) * 44;
          const done = arData.capturedIds.includes(t.id);
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setQuizWrongMsg(null);
                setActiveTreasure(t);
              }}
              style={{ left: `${xPct}%`, top: '48%' }}
              className="absolute -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center group active:scale-90 transition-transform"
            >
              <div
                className={`w-24 h-24 rounded-3xl flex flex-col items-center justify-center border-2 shadow-2xl backdrop-blur-md transition-transform ${
                  done
                    ? 'bg-emerald-500/30 border-emerald-300'
                    : 'bg-purple-950/80 border-amber-300 shadow-amber-400/30 ring-4 ring-amber-300/20'
                }`}
              >
                <span className="text-4xl">{t.emoji}</span>
                <span className="text-[10.5px] font-black text-white mt-1">
                  {done ? '✓ 획득 완료' : '터치해서 열기!'}
                </span>
              </div>
              <div className="mt-1.5 px-3 py-1 rounded-full bg-black/80 border border-white/20 text-center">
                <p className="text-xs font-black text-white">{t.title}</p>
                <p className="text-[10.5px] text-amber-300 font-bold">{t.subtitle}</p>
              </div>
            </button>
          );
        })}

        {/* 하단 나침반 & 완료 배너 */}
        <div className="absolute bottom-0 left-0 right-0 z-20 p-4 bg-gradient-to-t from-black/95 via-black/75 to-transparent space-y-2.5">
          {isAllCaptured ? (
            <div className="bg-emerald-500/20 border border-emerald-400/60 rounded-2xl p-3 text-center space-y-1.5">
              <p className="text-sm font-black text-emerald-300">
                🎉 3종 보물 모두 획득 완료! (+{rewardPoints}pt 적립)
              </p>
              {arData.cheerSlogan && (
                <p className="text-xs text-white font-bold">
                  👑 우리 조 필승 구호: "{arData.cheerSlogan}"
                </p>
              )}
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2 rounded-xl bg-emerald-400 text-slate-950 font-black text-xs"
              >
                홈 화면으로 돌아가기
              </button>
            </div>
          ) : (
            <div className="bg-black/60 border border-white/15 rounded-2xl px-3.5 py-2.5 flex items-center justify-between text-xs">
              <span className="text-slate-300 font-bold">
                {sensorActive ? '📡 360° 회전 감지 중' : '👆 화면을 좌우로 밀어 탐색'}
              </span>
              <span className="font-mono font-black text-amber-300">
                방위 {Math.round(heading)}° · {capturedCount}/3 획득
              </span>
            </div>
          )}
          {cameraError && (
            <p className="text-[11px] text-slate-400 text-center">{cameraError}</p>
          )}
        </div>
      </div>

      {/* 보물 터치 시 열리는 밝은 어드벤처 미니 미션 팝업 */}
      {activeTreasure && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-[380px] bg-white border-2 border-sky-100 rounded-[28px] p-5 space-y-4 shadow-2xl text-slate-800">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="w-11 h-11 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-3xl shadow-sm">
                  {activeTreasure.emoji}
                </span>
                <div>
                  <span className="text-[11px] font-black text-[#0078D4]">
                    보물 {activeTreasure.step} · {activeTreasure.title}
                  </span>
                  <h3 className="text-[16.5px] font-black text-slate-900">{activeTreasure.subtitle}</h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTreasure(null)}
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 font-bold hover:bg-slate-200"
              >
                ✕
              </button>
            </div>

            {/* 보물 1: 팀워크 스피드 퀴즈 */}
            {activeTreasure.id === 'treasure_quiz' && (
              <div className="space-y-2.5">
                <p className="text-[14px] text-slate-700 font-bold bg-sky-50 p-3.5 rounded-2xl border border-sky-200/80 leading-relaxed">
                  Q. 여러 사람이 함께 협력해 일할 때, 혼자 할 때보다 <strong className="text-[#0078D4]">'1+1이 2보다 커지는 효과'</strong>를 뜻하는 단어는?
                </p>
                {quizWrongMsg && (
                  <p className="text-xs font-bold text-rose-500 text-center">{quizWrongMsg}</p>
                )}
                <div className="space-y-2">
                  {QUIZ_OPTIONS.map(opt => (
                    <button
                      key={opt.label}
                      type="button"
                      disabled={isSaving}
                      onClick={() => handleSelectQuiz(opt)}
                      className="w-full py-3 px-4 rounded-2xl bg-slate-50 hover:bg-amber-50 border border-slate-200 hover:border-amber-400 text-left text-[14px] font-extrabold text-slate-800 transition-all active:scale-[0.98]"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 보물 2: 극한 밸런스 게임 */}
            {activeTreasure.id === 'treasure_balance' && (
              <div className="space-y-3">
                <p className="text-[14px] text-slate-700 font-bold bg-sky-50 p-3.5 rounded-2xl border border-sky-200/80 leading-relaxed">
                  Q. 우리 조가 <strong className="text-[#0078D4]">둘 중 하나를 꼭 골라야 한다면</strong> 어느 팀을 선택할까요?
                </p>
                <div className="space-y-2">
                  {BALANCE_OPTIONS.map(opt => (
                    <button
                      key={opt}
                      type="button"
                      disabled={isSaving}
                      onClick={() => handleSelectBalance(opt)}
                      className={`w-full py-3.5 px-4 rounded-2xl border-2 text-left text-[14px] font-black transition-all active:scale-[0.98] ${
                        arData.balanceChoice === opt
                          ? 'bg-sky-50 border-[#0078D4] text-[#0078D4]'
                          : 'bg-slate-50 hover:bg-sky-50 border-slate-200 hover:border-sky-300 text-slate-800'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 보물 3: 우리 조 필승 구호 봉인 해제 */}
            {activeTreasure.id === 'treasure_crown' && (
              <div className="space-y-3">
                <p className="text-[14px] text-slate-700 font-bold bg-purple-50 p-3.5 rounded-2xl border border-purple-200 leading-relaxed">
                  👑 마지막 히든 왕관의 봉인을 풀기 위해 <strong className="text-purple-700">우리 조만의 파이팅·필승 구호</strong>를 한 줄로 외쳐주세요!
                </p>
                <input
                  type="text"
                  value={cheerInput}
                  onChange={e => setCheerInput(e.target.value)}
                  maxLength={40}
                  placeholder="예: 1조가 최고다! 하나 되어 끝까지 파이팅!"
                  className="w-full bg-slate-50 border border-purple-200 rounded-2xl px-3.5 py-3 text-[14px] font-bold text-slate-900 placeholder-slate-400 focus:outline-none focus:border-purple-500 focus:bg-white"
                />
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleSaveCrown}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#0078D4] to-sky-500 hover:brightness-105 text-white font-black text-[14.5px] shadow-lg shadow-sky-500/25 active:scale-[0.98]"
                >
                  {isSaving ? '봉인 해제 중...' : '👑 필승 구호 등록 & 보물상자 열기'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

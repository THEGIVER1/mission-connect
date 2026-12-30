import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ref, update } from 'firebase/database';
import { useAppStore } from '../../store/useAppStore';
import { BottomNav } from '../dashboard/Dashboard';
import { rtdb, FIREBASE_DB_URL } from '../../lib/firebase';
import { EMERGENCY_GPS_BYPASS_CODE } from '../../config/workshopConfig';
import { YEONKANG_GPS_TREASURES, type GpsTreasureTarget } from '../../config/fiveDayConfig';
import { normalizeTeamId } from '../../utils/scoreCalculator';
import { fireConfetti } from '../../lib/confetti';

type GeoCoord = { lat: number; lng: number };

function getDistanceMeters(from: GeoCoord, to: GeoCoord): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

/**
 * 📍 두산연강원 GPS 보물찾기 (DAY 2 연동 · 6스팟 근접 사진 촬영)
 * - 두산 무궁화 · 배나무 · 감나무 · 블루베리 · 두릅나무 · 기도원
 * - 반경 30m 이내 근접 시 카메라 촬영 버튼 활성화 (두산 무궁화는 체험용 거리제한 해제)
 */
const ARScreen: React.FC = () => {
  const navigate = useNavigate();
  const { myTeam, participantName } = useAppStore();
  const teamId = normalizeTeamId(myTeam?.id);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [foundMap, setFoundMap] = useState<Record<string, { found: boolean; photoUrl?: string; foundBy?: string }>>({});
  const [selectedTarget, setSelectedTarget] = useState<GpsTreasureTarget | null>(YEONKANG_GPS_TREASURES[0]);
  const [currentLocation, setCurrentLocation] = useState<GeoCoord | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'loading' | 'ready' | 'denied'>('loading');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [bypassUnlocked, setBypassUnlocked] = useState(false);

  // 1) 팀 GPS 보물찾기 현황 로드
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch(
          `${FIREBASE_DB_URL}/sessions/trekking2026/gpsTreasures/${teamId}.json?t=${Date.now()}`,
          { cache: 'no-store' }
        );
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && data && typeof data === 'object') {
          setFoundMap(data);
        }
      } catch {}
    };
    load();
    const timer = setInterval(load, 4000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [teamId]);

  // 2) 실시간 GPS 위치 추적
  useEffect(() => {
    if (!navigator.geolocation) {
      setGpsStatus('denied');
      return;
    }
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setCurrentLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGpsStatus('ready');
      },
      () => {
        setGpsStatus('denied');
      },
      { enableHighAccuracy: true, maximumAge: 4000, timeout: 12000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  const foundCount = useMemo(
    () => YEONKANG_GPS_TREASURES.filter(t => foundMap[t.id]?.found).length,
    [foundMap]
  );
  const totalPoints = useMemo(
    () => YEONKANG_GPS_TREASURES.reduce((acc, t) => acc + (foundMap[t.id]?.found ? t.points : 0), 0),
    [foundMap]
  );

  const getDist = useCallback(
    (t: GpsTreasureTarget) => {
      if (!currentLocation) return null;
      return getDistanceMeters(currentLocation, { lat: t.lat, lng: t.lng });
    },
    [currentLocation]
  );

  const canCapture = (t: GpsTreasureTarget) => {
    if (foundMap[t.id]?.found) return false;
    if (t.bypassDistance || bypassUnlocked) return true;
    const dist = getDist(t);
    return dist !== null && dist <= t.radiusMeters;
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  // 이미지 리사이즈 (모바일 촬영 사진 빠른 저장용)
  const compressImage = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxW = 720;
          const scale = Math.min(1, maxW / img.width);
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          if (!ctx) return reject(new Error('canvas error'));
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.72));
        };
        img.onerror = reject;
        img.src = String(reader.result);
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedTarget) return;
    setBusyId(selectedTarget.id);
    try {
      const dataUrl = await compressImage(file);
      const record = {
        id: selectedTarget.id,
        name: selectedTarget.name,
        emoji: selectedTarget.emoji,
        points: selectedTarget.points,
        found: true,
        photoUrl: dataUrl,
        foundBy: participantName || '참가자',
        foundAt: new Date().toISOString(),
      };
      await fetch(
        `${FIREBASE_DB_URL}/sessions/trekking2026/gpsTreasures/${teamId}/${selectedTarget.id}.json`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(record),
        }
      );
      try {
        await update(ref(rtdb, `sessions/trekking2026/gpsTreasures/${teamId}/${selectedTarget.id}`), record);
      } catch {}

      setFoundMap(prev => ({ ...prev, [selectedTarget.id]: record }));
      showToast(`${selectedTarget.emoji} ${selectedTarget.name} 보물 사진 인증 완료! +${selectedTarget.points}pt`);
      try {
        fireConfetti({ count: 75 });
      } catch {}
    } catch {
      alert('사진 저장 중 오류가 발생했습니다. 다시 시도해 주세요.');
    } finally {
      setBusyId(null);
    }
  };

  const handleEmergencyUnlock = () => {
    const code = window.prompt('GPS 음영지역 비상 해제 코드를 입력하세요 (운영진 문의):');
    if (code?.trim() === EMERGENCY_GPS_BYPASS_CODE) {
      setBypassUnlocked(true);
      showToast('🔓 현장 비상 코드 확인! 모든 스팟 촬영이 활성화되었습니다.');
    } else if (code !== null) {
      alert('코드가 일치하지 않습니다.');
    }
  };

  return (
    <div className="max-w-[430px] mx-auto bg-gradient-to-b from-[#E2EFFB] via-[#EEF6FD] to-[#F7FAF8] min-h-screen pb-28 font-['Noto_Sans_KR'] text-slate-800">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handlePhotoSelected}
        className="hidden"
      />

      {/* 상단 플로팅 헤더 */}
      <header className="px-3.5 pt-3.5 pb-2">
        <div className="bg-white/95 backdrop-blur-md border border-[#005EB8]/15 rounded-3xl px-3.5 py-2.5 shadow-[0_8px_24px_rgba(0,94,184,0.08)] flex items-center justify-between">
          <button
            onClick={() => navigate('/')}
            className="w-9 h-9 rounded-2xl bg-[#E6F1FC] border border-[#005EB8]/20 flex items-center justify-center text-[#005EB8] font-black text-base active:scale-95"
          >
            ←
          </button>
          <div className="text-center">
            <span className="text-[15.5px] font-black text-slate-800">
              📍 연강원 <span className="text-[#005EB8]">GPS 보물찾기</span>
            </span>
            <p className="text-[11px] font-bold text-slate-500">
              발견 {foundCount}/{YEONKANG_GPS_TREASURES.length}곳 · 획득 +{totalPoints}pt
            </p>
          </div>
          <button
            type="button"
            onClick={handleEmergencyUnlock}
            className="text-[11px] bg-[#E6F1FC] text-[#005EB8] border border-[#005EB8]/20 px-2.5 py-1 rounded-full font-extrabold active:scale-95"
          >
            {bypassUnlocked ? '🔓 해제됨' : 'GPS 도움'}
          </button>
        </div>
      </header>

      {toast && (
        <div className="mx-3.5 mb-2 bg-[#00A859] text-white font-black text-[12.5px] px-4 py-2.5 rounded-2xl text-center shadow-lg">
          {toast}
        </div>
      )}

      {/* 안내 배너 */}
      <div className="mx-3.5 mb-2.5 bg-gradient-to-r from-[#005EB8] to-[#00A3E0] text-white rounded-3xl p-3.5 shadow-md shadow-[#005EB8]/20">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-extrabold text-sky-100">DAY 2 · 두산연강원 캠퍼스 탐험</p>
            <h2 className="text-[15.5px] font-black leading-snug mt-0.5">
              보물 스팟 30m 이내에 다가가면 사진 촬영 오픈!
            </h2>
          </div>
          <span className="text-[11px] font-black bg-white/20 px-2.5 py-1 rounded-full whitespace-nowrap">
            {gpsStatus === 'ready' ? '📡 GPS 연결됨' : gpsStatus === 'denied' ? '⚠️ GPS 꺼짐' : '📡 탐색 중'}
          </span>
        </div>
      </div>

      {/* 선택된 스팟 상세 & 촬영 버튼 */}
      {selectedTarget && (
        <div className="mx-3.5 mb-3 bg-white/95 border-2 border-[#005EB8]/25 rounded-3xl p-4 shadow-[0_8px_24px_rgba(0,94,184,0.10)] space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="w-12 h-12 rounded-2xl bg-[#E6F1FC] flex items-center justify-center text-2xl shadow-sm">
                {selectedTarget.emoji}
              </span>
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-[16.5px] font-black text-slate-900">{selectedTarget.name}</h3>
                  <span className="text-[11px] font-black bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                    +{selectedTarget.points}pt
                  </span>
                </div>
                <p className="text-[12px] text-slate-500 font-medium mt-0.5">{selectedTarget.hint}</p>
              </div>
            </div>
          </div>

          {foundMap[selectedTarget.id]?.photoUrl && (
            <div className="rounded-2xl overflow-hidden border border-emerald-200 bg-emerald-50/50">
              <img
                src={foundMap[selectedTarget.id].photoUrl}
                alt={selectedTarget.name}
                className="w-full h-44 object-cover"
              />
              <p className="text-[11.5px] font-bold text-[#007A40] px-3 py-1.5">
                ✓ {foundMap[selectedTarget.id].foundBy || '우리 조'} 인증 완료 (+{selectedTarget.points}pt)
              </p>
            </div>
          )}

          {!foundMap[selectedTarget.id]?.found && (
            <button
              type="button"
              disabled={!canCapture(selectedTarget) || busyId === selectedTarget.id}
              onClick={() => fileInputRef.current?.click()}
              className={`w-full py-3.5 rounded-2xl font-black text-[14.5px] transition-all active:scale-98 flex items-center justify-center gap-2 ${
                canCapture(selectedTarget)
                  ? 'bg-gradient-to-r from-[#005EB8] to-[#00A3E0] text-white shadow-lg shadow-[#005EB8]/25'
                  : 'bg-slate-100 text-slate-400 border border-slate-200'
              }`}
            >
              {busyId === selectedTarget.id ? (
                '사진 저장 중...'
              ) : canCapture(selectedTarget) ? (
                `📸 ${selectedTarget.name} 사진 촬영해서 보물 획득!`
              ) : (
                `🚶 30m 이내로 다가가세요 (${getDist(selectedTarget) !== null ? `현재 약 ${getDist(selectedTarget)}m` : 'GPS 확인 중'})`
              )}
            </button>
          )}
        </div>
      )}

      {/* 6개 보물 스팟 리스트 */}
      <div className="px-3.5 space-y-2">
        <p className="text-[12.5px] font-black text-slate-700 px-1">🗺️ 연강원 보물 스팟 6곳 (터치하여 선택)</p>
        {YEONKANG_GPS_TREASURES.map(t => {
          const isFound = !!foundMap[t.id]?.found;
          const dist = getDist(t);
          const ready = canCapture(t);
          const isSelected = selectedTarget?.id === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSelectedTarget(t)}
              className={`w-full text-left p-3 rounded-2xl border-2 transition-all active:scale-[0.99] flex items-center justify-between gap-2.5 ${
                isFound
                  ? 'bg-emerald-50/80 border-[#00A859]/40'
                  : isSelected
                  ? 'bg-white border-[#005EB8] shadow-md shadow-[#005EB8]/10'
                  : 'bg-white/90 border-[#005EB8]/12'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-[#E6F1FC] flex items-center justify-center text-xl shrink-0">
                  {t.emoji}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[14px] font-black text-slate-800">{t.name}</span>
                    <span className="text-[10.5px] font-extrabold text-[#005EB8]">+{t.points}pt</span>
                  </div>
                  <p className="text-[11px] text-slate-500 truncate">
                    {t.bypassDistance
                      ? '거리제한 없음 · 바로 체험 가능'
                      : dist !== null
                      ? `현재 거리 약 ${dist}m (30m 이내 촬영)`
                      : 'GPS 거리 계산 중...'}
                  </p>
                </div>
              </div>
              <span
                className={`text-[11px] font-black px-2.5 py-1 rounded-full shrink-0 ${
                  isFound
                    ? 'bg-[#00A859] text-white'
                    : ready
                    ? 'bg-[#005EB8] text-white'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {isFound ? '✓ 완료' : ready ? '📸 가능' : '이동중'}
              </span>
            </button>
          );
        })}
      </div>

      <BottomNav active="/ar" />
    </div>
  );
};

export default ARScreen;

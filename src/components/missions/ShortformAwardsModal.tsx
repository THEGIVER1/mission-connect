import React, { useMemo, useRef, useState } from 'react';
import { ref, update } from 'firebase/database';
import { rtdb, FIREBASE_DB_URL } from '../../lib/firebase';
import { WORKSHOP_TEAMS } from '../../config/workshopConfig';
import { CREDO_VALUE_TAGS, SHORTFORM_VOTE_POINTS } from '../../config/fiveDayConfig';
import { getVotedTeamIdsFromVoteRecord, normalizeTeamId } from '../../utils/scoreCalculator';
import { MascotCharacter } from '../shared/MascotCharacter';
import { fireConfetti } from '../../lib/confetti';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  teamId: string;
  participantName: string | null;
  shortforms: Record<string, any>;
  shortformVotes: Record<string, any>;
  voteOpen: boolean;
  onUpdated?: () => void;
}

/**
 * 🎬 DAY 5: 두산 Credo 숏폼 영상 어워즈
 * - 탭 1 (출품 등록): 조 대표가 영상 대표 썸네일 + 제목 + Credo 가치 태그 + 한 줄 소개 등록 (+100pt)
 * - 탭 2 (실시간 투표): 전 조 숏폼 상영 후 조별 실시간 투표 (자기 조 제외 최대 2표 · 1표당 +200pt)
 */
export const ShortformAwardsModal: React.FC<Props> = ({
  isOpen,
  onClose,
  teamId,
  participantName,
  shortforms,
  shortformVotes,
  voteOpen,
  onUpdated,
}) => {
  const normTeamId = normalizeTeamId(teamId);
  const myEntry = shortforms?.[normTeamId];
  const [tab, setTab] = useState<'submit' | 'vote'>(myEntry?.title ? 'vote' : 'submit');

  const [title, setTitle] = useState<string>(myEntry?.title || '');
  const [credoTag, setCredoTag] = useState<string>(myEntry?.credoTag || CREDO_VALUE_TAGS[0]);
  const [summary, setSummary] = useState<string>(myEntry?.summary || '');
  const [thumbDataUrl, setThumbDataUrl] = useState<string>(myEntry?.thumbnailUrl || '');
  const [isSaving, setIsSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const myVotedIds = useMemo(
    () => getVotedTeamIdsFromVoteRecord(shortformVotes?.[normTeamId]),
    [shortformVotes, normTeamId]
  );

  const voteCounts = useMemo(() => {
    const map: Record<string, number> = {};
    WORKSHOP_TEAMS.forEach(t => { map[t.id] = 0; });
    Object.entries(shortformVotes || {}).forEach(([voterKey, rec]) => {
      const voterTeam = normalizeTeamId(voterKey);
      getVotedTeamIdsFromVoteRecord(rec).forEach(tid => {
        if (tid !== voterTeam) map[tid] = (map[tid] || 0) + 1;
      });
    });
    return map;
  }, [shortformVotes]);

  if (!isOpen) return null;

  const handleThumbPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 640;
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setThumbDataUrl(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitEntry = async () => {
    if (!title.trim()) {
      alert('숏폼 영상 제목을 입력해 주세요!');
      return;
    }
    if (!thumbDataUrl) {
      alert('영상 대표 썸네일 이미지를 등록해 주세요!');
      return;
    }
    setIsSaving(true);
    try {
      const payload = {
        teamId: normTeamId,
        title: title.trim(),
        credoTag,
        summary: summary.trim(),
        thumbnailUrl: thumbDataUrl,
        submittedBy: participantName || '조 대표',
        updatedAt: new Date().toISOString(),
      };
      await fetch(`${FIREBASE_DB_URL}/sessions/trekking2026/shortforms/${normTeamId}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      try {
        await update(ref(rtdb, `sessions/trekking2026/shortforms/${normTeamId}`), payload);
      } catch {}
      onUpdated?.();
      setTab('vote');
      try {
        fireConfetti({ count: 70 });
      } catch {}
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleVote = async (targetTeamId: string) => {
    if (!voteOpen) {
      alert('숏폼 실시간 투표가 아직 열리지 않았습니다. 운영진 안내를 기다려 주세요!');
      return;
    }
    if (targetTeamId === normTeamId) {
      alert('우리 조 영상에는 투표할 수 없습니다! 다른 조의 멋진 영상에 투표해 주세요 😊');
      return;
    }
    let nextIds: string[];
    if (myVotedIds.includes(targetTeamId)) {
      nextIds = myVotedIds.filter(id => id !== targetTeamId);
    } else {
      if (myVotedIds.length >= 2) {
        alert('조별 최대 2표까지 투표할 수 있습니다. 기존 투표를 취소 후 다시 선택해 주세요.');
        return;
      }
      nextIds = [...myVotedIds, targetTeamId];
    }

    const payload = {
      votedTeamIds: nextIds,
      votedBy: participantName || '조 대표',
      updatedAt: new Date().toISOString(),
    };
    await fetch(`${FIREBASE_DB_URL}/sessions/trekking2026/shortformVotes/${normTeamId}.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    try {
      await update(ref(rtdb, `sessions/trekking2026/shortformVotes/${normTeamId}`), payload);
    } catch {}
    onUpdated?.();
  };

  const submittedEntries = WORKSHOP_TEAMS.map(t => ({
    team: t,
    entry: shortforms?.[t.id] || null,
    votes: voteCounts[t.id] || 0,
  }));

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-3">
      <div className="w-full max-w-[410px] max-h-[88vh] bg-white rounded-3xl shadow-2xl border border-[#005EB8]/20 flex flex-col overflow-hidden text-slate-800">
        <div className="bg-gradient-to-r from-[#005EB8] via-[#0078D4] to-[#00A859] px-4 py-3.5 text-white flex items-center justify-between">
          <div>
            <span className="text-[11px] font-black bg-white/20 px-2 py-0.5 rounded-full">
              DAY 5 파이널 · 3시간 제작 & 어워즈
            </span>
            <h2 className="text-[17px] font-black mt-1">🎬 두산 Credo 숏폼 어워즈</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 font-black text-sm"
          >
            ✕
          </button>
        </div>

        {/* 상단 탭 */}
        <div className="grid grid-cols-2 gap-2 p-3 bg-[#F4F9FE] border-b border-slate-100">
          <button
            type="button"
            onClick={() => setTab('submit')}
            className={`py-2 rounded-2xl text-[13px] font-black transition-all ${
              tab === 'submit' ? 'bg-[#005EB8] text-white shadow' : 'bg-white text-slate-600 border border-slate-200'
            }`}
          >
            🎞️ 1. 썸네일 출품
          </button>
          <button
            type="button"
            onClick={() => setTab('vote')}
            className={`py-2 rounded-2xl text-[13px] font-black transition-all ${
              tab === 'vote' ? 'bg-[#005EB8] text-white shadow' : 'bg-white text-slate-600 border border-slate-200'
            }`}
          >
            🏆 2. 실시간 투표 ({myVotedIds.length}/2표)
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {tab === 'submit' ? (
            <>
              <input ref={fileRef} type="file" accept="image/*" onChange={handleThumbPick} className="hidden" />
              <div
                onClick={() => fileRef.current?.click()}
                className="w-full h-44 rounded-2xl border-2 border-dashed border-[#005EB8]/35 bg-[#F4F9FE] flex flex-col items-center justify-center cursor-pointer overflow-hidden"
              >
                {thumbDataUrl ? (
                  <img src={thumbDataUrl} alt="썸네일 미리보기" className="w-full h-full object-cover" />
                ) : (
                  <div className="text-center space-y-1">
                    <span className="text-3xl">🖼️</span>
                    <p className="text-[13px] font-extrabold text-[#005EB8]">대표 썸네일 이미지 선택</p>
                    <p className="text-[11px] text-slate-500">영상 상영은 강당 스크린, 앱에는 썸네일만 가볍게 등록!</p>
                  </div>
                )}
              </div>

              <div>
                <label className="text-[12px] font-bold text-slate-600 mb-1 block">숏폼 영상 제목 *</label>
                <input
                  type="text"
                  maxLength={50}
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder="예: 두산의 인화, 1조가 보여줄게!"
                  className="w-full bg-slate-50 border border-[#005EB8]/25 rounded-xl px-3 py-2.5 text-[14px] font-bold focus:outline-none focus:border-[#005EB8]"
                />
              </div>

              <div>
                <label className="text-[12px] font-bold text-slate-600 mb-1.5 block">핵심 Credo 가치 태그</label>
                <div className="flex flex-wrap gap-1.5">
                  {CREDO_VALUE_TAGS.map(tag => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setCredoTag(tag)}
                      className={`px-2.5 py-1 rounded-full text-[11.5px] font-extrabold border transition-all ${
                        credoTag === tag
                          ? 'bg-[#005EB8] text-white border-[#005EB8]'
                          : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      #{tag}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-[12px] font-bold text-slate-600 mb-1 block">한 줄 기획 의도 / 어필 포인트</label>
                <input
                  type="text"
                  maxLength={80}
                  value={summary}
                  onChange={e => setSummary(e.target.value)}
                  placeholder="우리 조 영상의 관전 포인트를 한 줄로 적어주세요!"
                  className="w-full bg-slate-50 border border-[#005EB8]/25 rounded-xl px-3 py-2.5 text-[13.5px] focus:outline-none focus:border-[#005EB8]"
                />
              </div>

              <button
                type="button"
                disabled={isSaving}
                onClick={handleSubmitEntry}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#005EB8] to-[#00A3E0] text-white font-black text-[14.5px] shadow-lg shadow-[#005EB8]/25"
              >
                {isSaving ? '등록 중...' : myEntry?.title ? '✓ 출품 정보 수정 저장' : '🎬 우리 조 숏폼 출품 등록 (+100pt)'}
              </button>
            </>
          ) : (
            <>
              <div className="bg-[#EEF6FD] border border-[#005EB8]/15 rounded-2xl p-3 text-[12px] font-bold text-[#005EB8]">
                🏆 최고의 두산 Credo 숏폼 2편에 투표하세요! (자기 조 제외 · 1표당 +{SHORTFORM_VOTE_POINTS}pt)
              </div>

              {submittedEntries.map(({ team, entry, votes }) => {
                const isMe = team.id === normTeamId;
                const voted = myVotedIds.includes(team.id);
                return (
                  <div
                    key={team.id}
                    className={`rounded-2xl border-2 overflow-hidden ${
                      voted ? 'border-[#00A859] bg-emerald-50/40' : 'border-slate-100 bg-white'
                    }`}
                  >
                    {entry?.thumbnailUrl ? (
                      <img src={entry.thumbnailUrl} alt={entry.title} className="w-full h-36 object-cover" />
                    ) : (
                      <div className="w-full h-20 bg-slate-100 flex items-center justify-center text-[12px] font-bold text-slate-400">
                        아직 썸네일 출품 대기 중
                      </div>
                    )}
                    <div className="p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <MascotCharacter teamId={team.id} size={26} />
                          <span className="text-[13.5px] font-black text-slate-900">{team.name}</span>
                          {entry?.credoTag && (
                            <span className="text-[10px] font-black bg-[#E6F1FC] text-[#005EB8] px-2 py-0.5 rounded-full">
                              #{entry.credoTag}
                            </span>
                          )}
                        </div>
                        <span className="text-[12px] font-black text-[#005EB8] shrink-0">
                          🔥 {votes}표
                        </span>
                      </div>
                      <p className="text-[14px] font-black text-slate-800">
                        {entry?.title || `${team.name} 숏폼 준비 중`}
                      </p>
                      {entry?.summary && (
                        <p className="text-[12px] text-slate-500">{entry.summary}</p>
                      )}
                      {entry?.title && !isMe && (
                        <button
                          type="button"
                          onClick={() => handleToggleVote(team.id)}
                          className={`w-full mt-1 py-2 rounded-xl text-[12.5px] font-black transition-all ${
                            voted
                              ? 'bg-[#00A859] text-white'
                              : 'bg-[#E6F1FC] text-[#005EB8] hover:bg-[#005EB8] hover:text-white'
                          }`}
                        >
                          {voted ? '✓ 투표 완료 (취소 가능)' : '👍 이 영상에 투표하기'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

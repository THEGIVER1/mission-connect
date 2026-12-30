import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  WORKSHOP_TEAMS,
  MY_INFO_QUESTIONS,
  DISCOVERY_QUIZZES,
  ACTIVE_VENUE,
  PEOPLE_QUEST_POINTS_PER_MEMBER,
  THEME_GARDEN_MISSION,
  PHOTO_VOTE_POINTS_PER_VOTE,
  IS_PILOT_MODE,
  getFinalGatheringInfo,
  LIVE_EVENT_CONFIG,
  applyRemoteEventConfig,
} from '../../config/workshopConfig';
import { EventSettingsPanel } from './EventSettingsPanel';
import { LearningAdminPanel } from './LearningAdminPanel';
import { FiveDayAdminPanel } from './FiveDayAdminPanel';
import type { ProgramDay } from '../../config/fiveDayConfig';
import { exportLearningCsv } from '../learning/learningExport';
import { useEventConfig } from '../../hooks/useEventConfig';
import {
  calculateLeaderboardData,
  normalizeTeamId,
  isPqSubmittedForTeam,
  isThemeGardenDoneForTeam,
  getPqForTeam,
  calculatePhotoVoteCounts,
  getWrapupQuizScoreForTeam,
  getLearningScoreForTeam,
  createParticipantId,
} from '../../utils/scoreCalculator';
import { onValue, ref, update } from 'firebase/database';
import { rtdb, FIREBASE_DB_URL } from '../../lib/firebase';
import { fireConfetti } from '../../lib/confetti';
import { soundEffects } from '../../utils/audioEffects';
import { MCCueSheetModal } from './MCCueSheetModal';

interface ParticipantRecord {
  id: string;
  name: string;
  company: string;
  teamId: string;
  teamName: string;
  course: string;
  score: number;
  missionsCompleted: number;
  myInfo?: Record<string, string>;
  quizzes?: Record<string, {
    selectedIdx: number;
    isCorrect: boolean;
    pointsEarned: number;
    answeredAt: string;
  }>;
  truth1?: string;
  truth2?: string;
  lie?: string;
  joinedAt?: string;
}

interface PeopleQuestRecord {
  teamId: string;
  teamName: string;
  status: 'draft' | 'submitted';
  recommendation?: {
    recommendedPersonId: string;
    recommendedPersonName: string;
    recommendedPersonCompany: string;
    selectedTopic: string;
    reason: string;
  };
  submittedAt?: string;
  submittedBy?: string;
}

interface BroadcastNoticeData {
  id: string;
  title?: string;
  message: string;
  type?: 'info' | 'urgent' | 'photo' | 'dinner';
  active: boolean;
  timestamp: string;
}

interface GroundRuleRecord {
  teamId: string;
  teamName: string;
  roles?: Record<string, string>;
  selectedRuleIds?: string[];
  selectedRuleTexts?: string[];
  customRules?: string[];
  updatedBy?: string;
  updatedAt?: string;
}

interface ThemeGardenPhotoRecord {
  teamId: string;
  teamName: string;
  photoUrl: string;
  uploadedBy: string;
  uploadedCompany?: string;
  uploadedAt: string;
  status: 'submitted';
  caption?: string;
}

type AdminTab = 'fiveDay' | 'teams' | 'groundRules' | 'themeGardenGallery' | 'myInfoList' | 'peopleQuest' | 'broadcast' | 'quizMaster' | 'learning' | 'settings';

const AdminScreen: React.FC = () => {
  const navigate = useNavigate();
  const eventConfig = useEventConfig();
  const [activeTab, setActiveTab] = useState<AdminTab>('teams');
  const [rawParticipantsMap, setRawParticipantsMap] = useState<Record<string, any>>({});
  const [peopleQuests, setPeopleQuests] = useState<Record<string, PeopleQuestRecord>>({});
  const [groundRules, setGroundRules] = useState<Record<string, GroundRuleRecord>>({});
  const [themeGardenPhotos, setThemeGardenPhotos] = useState<Record<string, ThemeGardenPhotoRecord>>({});
  const [photoVotes, setPhotoVotes] = useState<Record<string, any>>({});
  const [wrapupQuizzes, setWrapupQuizzes] = useState<Record<string, any>>({});
  const [adminTutorials, setAdminTutorials] = useState<Record<string, any>>({});
  const [adminStepMissions, setAdminStepMissions] = useState<Record<string, any>>({});
  const [adminArMissions, setAdminArMissions] = useState<Record<string, any>>({});
  const [adminLearning, setAdminLearning] = useState<Record<string, any>>({});
  const [step4ForceOpen, setStep4ForceOpen] = useState<boolean>(false);
  const [nowMs, setNowMs] = useState<number>(Date.now());
  const [adminZoomPhotoUrl, setAdminZoomPhotoUrl] = useState<string | null>(null);
  const [currentBroadcast, setCurrentBroadcast] = useState<BroadcastNoticeData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCompany, setSelectedCompany] = useState<'all' | '㈜두산' | '기타'>('all');

  // 저녁 퀴즈 마스터 모드 상태
  const [blindMode, setBlindMode] = useState<boolean>(false);
  const [currentCardIndex, setCurrentCardIndex] = useState<number>(0);

  // 빔프로젝터 무대 퀴즈쇼 풀스크린 모드 상태 (3단계 점진적 힌트 오픈: 0=신비주의, 1=취미/여가, 2=버킷리스트/의외의사실, 3=정답 공개)
  const [isStageMode, setIsStageMode] = useState<boolean>(false);
  const [stageStep, setStageStep] = useState<number>(0);

  // MC 진행자 큐시트 모드 상태
  const [isCueSheetOpen, setIsCueSheetOpen] = useState<boolean>(false);

  // Web Audio 효과음 음소거 상태
  const [isMuted, setIsMuted] = useState<boolean>(soundEffects.isMuted);

  const toggleSound = () => {
    const nextMute = soundEffects.toggleMute();
    setIsMuted(nextMute);
  };

  // 최종 시상식 모드 상태 (7: 대기, 6->5->4->3->2->1: 순차 발표, 0: 전체 결과표 요약)
  const [isAwardMode, setIsAwardMode] = useState<boolean>(false);
  const [revealedAwardRank, setRevealedAwardRank] = useState<number>(7);

  // 실시간 공지 발송 폼 상태
  const [broadcastTitle, setBroadcastTitle] = useState<string>('');
  const [broadcastMessage, setBroadcastMessage] = useState<string>('');
  const [broadcastType, setBroadcastType] = useState<'info' | 'urgent' | 'photo' | 'dinner'>('info');
  const [isSendingBroadcast, setIsSendingBroadcast] = useState<boolean>(false);
  const [rawSessionSnapshot, setRawSessionSnapshot] = useState<any>({});
  const adminEventConfig = useEventConfig();

  const dbUrl = FIREBASE_DB_URL;

  const processAdminData = useCallback((data: any) => {
    if (!data || typeof data !== 'object') return;
    setRawSessionSnapshot(data);
    if (data.participants && typeof data.participants === 'object') {
      setRawParticipantsMap(data.participants);
    } else {
      setRawParticipantsMap({});
    }
    if (data.peopleQuest && typeof data.peopleQuest === 'object') {
      setPeopleQuests(data.peopleQuest);
    } else {
      setPeopleQuests({});
    }
    if (data.groundRules && typeof data.groundRules === 'object') {
      setGroundRules(data.groundRules);
    } else {
      setGroundRules({});
    }
    if (data.themeGardenPhotos && typeof data.themeGardenPhotos === 'object') {
      setThemeGardenPhotos(data.themeGardenPhotos);
    } else {
      setThemeGardenPhotos({});
    }
    if (data.photoVotes && typeof data.photoVotes === 'object') {
      setPhotoVotes(data.photoVotes);
    } else {
      setPhotoVotes({});
    }
    if (data.wrapupQuizzes && typeof data.wrapupQuizzes === 'object') {
      setWrapupQuizzes(data.wrapupQuizzes);
    } else {
      setWrapupQuizzes({});
    }
    setAdminTutorials(data.tutorials && typeof data.tutorials === 'object' ? data.tutorials : {});
    setAdminStepMissions(data.stepMissions && typeof data.stepMissions === 'object' ? data.stepMissions : {});
    setAdminArMissions(data.arMissions && typeof data.arMissions === 'object' ? data.arMissions : {});
    setAdminLearning(data.learning && typeof data.learning === 'object' ? data.learning : {});
    setStep4ForceOpen(!!data.step4ForceOpen);
    if (data.eventConfig && typeof data.eventConfig === 'object') {
      applyRemoteEventConfig(data.eventConfig);
    }
    if (data.broadcastNotice && data.broadcastNotice.active) {
      setCurrentBroadcast(data.broadcastNotice);
    } else {
      setCurrentBroadcast(null);
    }
  }, []);

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch(`${dbUrl}/sessions/trekking2026.json?t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        processAdminData(data);
      }
    } catch (e) {
      console.warn('Admin 데이터 로드 실패:', e);
    } finally {
      setIsLoading(false);
    }
  }, [dbUrl, processAdminData]);

  // Dual-Channel 실시간 동기화 (WebSocket 리스너 + 2.5s REST 폴링)
  useEffect(() => {
    fetchData();

    const pollInterval = setInterval(fetchData, 2500);

    let unsubscribe = () => {};
    try {
      const sessionRef = ref(rtdb, 'sessions/trekking2026');
      unsubscribe = onValue(
        sessionRef,
        (snapshot) => {
          if (!snapshot.exists()) return;
          const data = snapshot.val();
          processAdminData(data);
        },
        (error) => {
          console.warn('어드민 실시간 동기화 경고:', error);
        }
      );
    } catch (e) {
      console.warn('어드민 Firebase 리스너 등록 경고:', e);
    }

    return () => {
      clearInterval(pollInterval);
      unsubscribe();
    };
  }, [fetchData]);

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const photoVoteCounts = useMemo(() => {
    return calculatePhotoVoteCounts(photoVotes);
  }, [photoVotes]);

  const { formattedTimeLeft: adminTimeLeft, isStep4Open: isAdminStep3Completed } = useMemo(() => {
    return getFinalGatheringInfo(nowMs, step4ForceOpen);
  }, [nowMs, step4ForceOpen]);

  const handleToggleStep4ForceOpen = async () => {
    const nextVal = !step4ForceOpen;
    try {
      await fetch(`${dbUrl}/sessions/trekking2026.json`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ step4ForceOpen: nextVal }),
      });
      setStep4ForceOpen(nextVal);
    } catch (e) {
      alert('STEP 4 상태 변경 중 오류가 발생했습니다.');
    }
  };

  // 1. 실시간 랭킹 및 통합 점수 계산 (대시보드·리더보드와 100% 동일한 점수 계산기 연동)
  const { individuals, teams: calculatedTeams } = useMemo(() => {
    return calculateLeaderboardData(
      rawParticipantsMap,
      peopleQuests,
      undefined,
      themeGardenPhotos,
      photoVotes,
      wrapupQuizzes,
      adminTutorials,
      adminStepMissions,
      adminArMissions,
      adminLearning
    );
  }, [rawParticipantsMap, peopleQuests, themeGardenPhotos, photoVotes, wrapupQuizzes, adminTutorials, adminStepMissions, adminArMissions, adminLearning, eventConfig]);

  // 2. 관리자용 상세 참가자 목록 (myInfo, 퀴즈 상세, 점수 통합)
  const participants: ParticipantRecord[] = useMemo(() => {
    const list: ParticipantRecord[] = [];
    const mappedKeys = new Set<string>();

    individuals.forEach(ind => {
      const pId = createParticipantId(ind.name, ind.company);
      const raw =
        rawParticipantsMap[ind.id] ||
        rawParticipantsMap[pId] ||
        rawParticipantsMap[`${ind.name}_${ind.company}`.replace(/\s/g, '_')] ||
        Object.values(rawParticipantsMap).find(
          (p: any) =>
            (p?.name || '').trim().toLowerCase() === ind.name.trim().toLowerCase() &&
            (!ind.company || !p?.company || (p?.company || '').trim() === ind.company.trim())
        ) ||
        Object.values(rawParticipantsMap).find(
          (p: any) => (p?.name || '').trim().toLowerCase() === ind.name.trim().toLowerCase()
        ) ||
        {};

      mappedKeys.add(ind.id);
      mappedKeys.add(pId);
      mappedKeys.add(`${ind.name.trim()}_${ind.company || ''}`.replace(/\s/g, '_'));
      if (raw.id) mappedKeys.add(raw.id);

      const myInfo = raw.myInfo || {};

      list.push({
        id: ind.id || pId,
        name: ind.name,
        company: ind.company || raw.company || '',
        teamId: ind.teamId,
        teamName: ind.team,
        course: raw.course || (WORKSHOP_TEAMS.find(t => t.id === ind.teamId)?.assignedCourse ?? 'lake'),
        score: ind.pts,
        missionsCompleted: ind.missions,
        myInfo: {
          q1_passion: myInfo.q1_passion || raw.q1_passion || raw.truth1 || '',
          q3_bucketList: myInfo.q3_bucketList || raw.q3_bucketList || raw.q4_bucketList || '',
          q4_dreamJob: myInfo.q4_dreamJob || raw.q4_dreamJob || raw.q3_dreamJob || raw.lie || '',
          q5_unexpectedFact: myInfo.q5_unexpectedFact || raw.q5_unexpectedFact || raw.truth2 || '',
          ...myInfo,
        },
        quizzes: raw.quizzes || {},
        truth1: raw.truth1 || myInfo.q1_passion || '',
        truth2: raw.truth2 || myInfo.q5_unexpectedFact || '',
        lie: raw.lie || myInfo.q4_dreamJob || myInfo.q3_dreamJob || '',
        joinedAt: raw.joinedAt,
      });
    });

    // rawParticipantsMap에 있으나 individuals에 아직 없는 경우도 100% 포괄 추가
    if (rawParticipantsMap && typeof rawParticipantsMap === 'object') {
      Object.entries(rawParticipantsMap).forEach(([key, raw]: [string, any]) => {
        if (!raw || !raw.name) return;
        const nameTrimmed = String(raw.name).trim();
        const comp = String(raw.company || '');
        const keyId = raw.id || key;
        const altKey = createParticipantId(nameTrimmed, comp);

        if (mappedKeys.has(keyId) || mappedKeys.has(altKey) || list.some(p => p.name === nameTrimmed && p.company === comp)) {
          return;
        }

        const myInfo = raw.myInfo || {};
        const pTeamId = normalizeTeamId(raw.teamId);
        const teamConfig = WORKSHOP_TEAMS.find(t => t.id === pTeamId);

        list.push({
          id: keyId,
          name: nameTrimmed,
          company: comp,
          teamId: pTeamId,
          teamName: raw.teamName || teamConfig?.name || '1조',
          course: raw.course || teamConfig?.assignedCourse || 'forest',
          score: raw.score ?? 0,
          missionsCompleted: raw.missionsCompleted ?? 0,
          myInfo: {
            q1_passion: myInfo.q1_passion || raw.q1_passion || raw.truth1 || '',
            q3_bucketList: myInfo.q3_bucketList || raw.q3_bucketList || raw.q4_bucketList || '',
            q4_dreamJob: myInfo.q4_dreamJob || raw.q4_dreamJob || raw.q3_dreamJob || raw.lie || '',
            q5_unexpectedFact: myInfo.q5_unexpectedFact || raw.q5_unexpectedFact || raw.truth2 || '',
            ...myInfo,
          },
          quizzes: raw.quizzes || {},
          truth1: raw.truth1 || myInfo.q1_passion || '',
          truth2: raw.truth2 || myInfo.q5_unexpectedFact || '',
          lie: raw.lie || myInfo.q4_dreamJob || '',
          joinedAt: raw.joinedAt,
        });
      });
    }

    return list;
  }, [individuals, rawParticipantsMap]);

  // 3. 실시간 조별 순위 및 팀원 목록 (개인 점수 합산 100% 일치)
  const rankedTeams = useMemo(() => {
    return calculatedTeams.map(team => {
      const members = participants.filter(p => p.teamId === team.id);
      return {
        ...team,
        members,
        totalScore: team.score,
        completedCount: team.missionsCompleted,
      };
    });
  }, [calculatedTeams, participants]);

  // 필터링된 참가자 목록
  const filteredParticipants = useMemo(() => {
    return participants.filter(p => {
      if (selectedCompany !== 'all' && p.company !== selectedCompany) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        return (p.name || '').toLowerCase().includes(q) || (p.teamName || '').includes(q);
      }
      return true;
    });
  }, [participants, selectedCompany, searchQuery]);

  // Discovery 퀴즈별 실시간 풀이 통계 계산
  const discoveryStats = useMemo(() => {
    const stats: Record<string, { totalSolves: number; correctCount: number; wrongCount: number; solvesByTeam: Record<string, number> }> = {};

    DISCOVERY_QUIZZES.forEach(q => {
      stats[q.id] = { totalSolves: 0, correctCount: 0, wrongCount: 0, solvesByTeam: {} };
    });

    participants.forEach(p => {
      if (p.quizzes && typeof p.quizzes === 'object') {
        Object.entries(p.quizzes).forEach(([quizId, res]) => {
          if (stats[quizId]) {
            stats[quizId].totalSolves += 1;
            if (res.isCorrect) {
              stats[quizId].correctCount += 1;
            } else {
              stats[quizId].wrongCount += 1;
            }
            const team = p.teamName || p.teamId || '미배정';
            stats[quizId].solvesByTeam[team] = (stats[quizId].solvesByTeam[team] || 0) + 1;
          }
        });
      }
    });

    return stats;
  }, [participants]);

  // 현재 선택된 STEP 2 운영 모드 메타 정보 (실외 / 실내 / 하이브리드)
  const currentMode = eventConfig.step2Mode || 'outdoor';
  const currentModeMeta = useMemo(() => {
    if (currentMode === 'indoor') {
      return {
        mode: 'indoor' as const,
        badge: '🏢 실내 액티비티 전용 모드',
        shortLabel: '실내 액티비티',
        colorClass: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50',
        missionTabIcon: '🧩',
        missionTabLabel: '실내미션·스토리',
        missionHeaderTitle: `🏢 ${WORKSHOP_TEAMS.length}개 조 실내 액티비티 미션 · 동료 추천 통합 현황`,
        missionHeaderDesc: '실내 미션 1(3단계 스텝&토크: 공통점·강점·동료추천·슬로건)과 실내 미션 2(웹 AR: 칭찬릴레이·시너지밸런스) 입력 정보입니다.',
        photoTabIcon: '🔮',
        photoTabLabel: 'AR스냅샷·투표',
        photoHeaderTitle: '🔮 실내 웹 AR 홀로그램 단체 스냅샷 & 실시간 투표 현황',
        photoHeaderDesc: '각 조가 실내 웹 AR 3단계 봉인 해제 후 촬영한 홀로그램 단체 스냅샷 및 STEP 4 실시간 득표 현황입니다.',
      };
    }
    if (currentMode === 'hybrid') {
      return {
        mode: 'hybrid' as const,
        badge: '⚡ 하이브리드(실외+실내) 모드',
        shortLabel: '하이브리드 결합',
        colorClass: 'bg-purple-500/20 text-purple-300 border-purple-400/50',
        missionTabIcon: '⚡',
        missionTabLabel: '통합미션·스토리',
        missionHeaderTitle: `⚡ ${WORKSHOP_TEAMS.length}개 조 하이브리드(실외+실내) 미션 · 스토리 통합 현황`,
        missionHeaderDesc: '야외 최고의 스토리 동료 추천과 실내 스페셜 블록(스텝&토크 3단계 · 웹 AR 가치 캡처) 입력 정보를 한눈에 확인합니다.',
        photoTabIcon: '📸',
        photoTabLabel: '사진·AR·투표',
        photoHeaderTitle: '📸 조별 단체사진 · AR 홀로그램 스냅샷 & 실시간 투표 현황',
        photoHeaderDesc: '야외 포토스팟 단체사진 또는 실내 웹 AR 홀로그램 스냅샷 업로드 및 STEP 4 실시간 득표 현황입니다.',
      };
    }
    return {
      mode: 'outdoor' as const,
      badge: '🌳 실외 트레킹 표준 모드',
      shortLabel: '실외 트레킹',
      colorClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50',
      missionTabIcon: '💬',
      missionTabLabel: '동료추천·스토리',
      missionHeaderTitle: `🌳 ${WORKSHOP_TEAMS.length}개 조 최고의 스토리 동료 추천 현황`,
      missionHeaderDesc: `각 조가 야외 트레킹 중 대화를 통해 발견하고 추천한 최고의 스토리 동료와 추천 사유입니다. (조당 +${PEOPLE_QUEST_POINTS_PER_MEMBER}pt)`,
      photoTabIcon: IS_PILOT_MODE ? '📸' : '🌹',
      photoTabLabel: IS_PILOT_MODE ? '단체사진·투표' : '테마가든·투표',
      photoHeaderTitle: IS_PILOT_MODE
        ? '📸 포토스팟 조별 단체사진 & 실시간 투표 현황'
        : '🌹 테마가든 조별 단체사진 & 실시간 투표 현황',
      photoHeaderDesc: IS_PILOT_MODE
        ? '각 조가 포토스팟에서 촬영하여 업로드한 단체사진 및 STEP 4 실시간 득표 현황입니다.'
        : '각 조가 테마가든 스팟에서 촬영하여 업로드한 단체사진 및 STEP 4 실시간 득표 현황입니다.',
    };
  }, [currentMode]);

  // 추천 사유 내 중복 슬로건/강점 꼬리표 제거 클리너
  const cleanPqReason = useCallback((raw?: string) => {
    if (!raw) return '';
    return String(raw)
      .replace(/\s*\(🔥\s*우리\s*조\s*슬로건:.*\)\s*$/, '')
      .trim();
  }, []);

  // 조별 실외 / 실내 / 하이브리드 모든 미션 데이터를 중복 없이 하나로 통합 조회하는 헬퍼
  const getTeamUnifiedSummary = useCallback(
    (teamId: string) => {
      const normId = normalizeTeamId(teamId);
      const pq = getPqForTeam(normId, peopleQuests);
      const stepRec = adminStepMissions[normId] || adminStepMissions[teamId] || {};
      const arRec = adminArMissions[normId] || adminArMissions[teamId] || {};
      const photoRec = themeGardenPhotos[normId] || themeGardenPhotos[teamId] || {};

      const isPqDone = isPqSubmittedForTeam(normId, peopleQuests) || !!stepRec?.gate3Done;
      const recPersonName = String(
        pq?.recommendation?.recommendedPersonName || stepRec?.gate3PersonName || ''
      ).trim();
      const recPersonCompany = String(
        pq?.recommendation?.recommendedPersonCompany || (recPersonName ? eventConfig.venueName : '') || ''
      ).trim();
      const recTopic = String(
        pq?.recommendation?.selectedTopic || stepRec?.gate3Topic || ''
      ).trim();
      const recReason = cleanPqReason(
        pq?.recommendation?.reason || stepRec?.gate3Reason || ''
      );

      const totalSteps = Number(stepRec?.totalSteps || 0);
      const stepTarget = Number(eventConfig.stepMissionTarget || 300);
      const gate1Answer = String(stepRec?.gate1Answer || '').trim();
      const gate2Keyword = String(stepRec?.gate2Keyword || '').trim();
      const gate2Reason = String(stepRec?.gate2Reason || '').trim();
      const gate3Slogan = String(stepRec?.gate3Slogan || '').trim();
      const stepCompleted = !!stepRec?.completed;
      const hasAnyStepData = Boolean(
        totalSteps > 0 || gate1Answer || gate2Reason || gate3Slogan || stepCompleted
      );

      const arCapturedIds: string[] = Array.isArray(arRec?.capturedIds) ? arRec.capturedIds : [];
      const arPraiseNote = String(arRec?.praiseNote || '').trim();
      const arSynergyChoice = String(arRec?.synergyChoice || '').trim();
      const arCompleted = !!arRec?.completed;
      const hasAnyArData = Boolean(
        arCapturedIds.length > 0 || arPraiseNote || arSynergyChoice || arCompleted
      );

      const photoUrl = String(photoRec?.photoUrl || arRec?.arPhotoUrl || '').trim();
      const photoCaption = String(photoRec?.caption || arRec?.arCaption || '').trim();
      const isArPhoto = Boolean(
        arRec?.arPhotoUrl || (photoCaption && photoCaption.includes('AR'))
      );

      const submittedBy = String(
        pq?.submittedBy || pq?.updatedBy || stepRec?.updatedBy || arRec?.updatedBy || photoRec?.uploadedBy || ''
      ).trim();
      const submittedAt = String(
        pq?.submittedAt || pq?.updatedAt || stepRec?.completedAt || stepRec?.updatedAt || arRec?.completedAt || photoRec?.uploadedAt || ''
      ).trim();

      return {
        normId,
        pqStatus: isPqDone ? 'submitted' : pq?.status === 'draft' || hasAnyStepData ? 'draft' : 'none',
        isPqDone,
        recPersonName,
        recPersonCompany,
        recTopic,
        recReason,
        totalSteps,
        stepTarget,
        gate1Answer,
        gate2Keyword,
        gate2Reason,
        gate3Slogan,
        stepCompleted,
        hasAnyStepData,
        arCapturedCount: arCapturedIds.length,
        arPraiseNote,
        arSynergyChoice,
        arCompleted,
        hasAnyArData,
        photoUrl,
        photoCaption,
        isArPhoto,
        submittedBy,
        submittedAt,
      };
    },
    [peopleQuests, adminStepMissions, adminArMissions, themeGardenPhotos, eventConfig.venueName, eventConfig.stepMissionTarget, cleanPqReason]
  );

  // People Quest 추천 받은 횟수 집계 (실외 PeopleQuest + 실내 Gate3 통합 · 조별 중복 제거)
  const nominationStats = useMemo(() => {
    const map: Record<string, { count: number; byTeams: string[]; reasons: string[]; topics: string[] }> = {};
    WORKSHOP_TEAMS.forEach(team => {
      const summary = getTeamUnifiedSummary(team.id);
      if (summary.isPqDone && summary.recPersonName) {
        const name = summary.recPersonName;
        if (!map[name]) map[name] = { count: 0, byTeams: [], reasons: [], topics: [] };
        map[name].count += 1;
        map[name].byTeams.push(team.name);
        if (summary.recReason) {
          map[name].reasons.push(`[${team.name}] ${summary.recReason}`);
        }
        if (summary.recTopic) {
          map[name].topics.push(`[${team.name}] ${summary.recTopic}`);
        }
      }
    });
    return map;
  }, [getTeamUnifiedSummary]);

  // 4개 문항 답변을 작성한 참가자 수
  const answeredParticipants = useMemo(() => {
    return participants.filter(p => {
      const info = p.myInfo || {};
      return Boolean(
        (info.q1_passion && String(info.q1_passion).trim().length > 0) ||
        (info.q3_bucketList && String(info.q3_bucketList).trim().length > 0) ||
        (info.q4_dreamJob && String(info.q4_dreamJob).trim().length > 0) ||
        (info.q5_unexpectedFact && String(info.q5_unexpectedFact).trim().length > 0) ||
        (p.truth1 && String(p.truth1).trim().length > 0) ||
        (p.truth2 && String(p.truth2).trim().length > 0) ||
        (p.lie && String(p.lie).trim().length > 0)
      );
    });
  }, [participants]);

  // 키보드 단축키 핸들러 (무대 퀴즈쇼 모드 및 시상식 모드)
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    // 1. 시상식 모드 키보드 컨트롤
    if (isAwardMode) {
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        setRevealedAwardRank(prev => {
          if (prev === 7) {
            soundEffects.playDrumroll(0.6);
            return 6;
          }
          if (prev > 1) {
            const next = prev - 1;
            if (next === 1) {
              soundEffects.playChampionFanfare();
              fireConfetti({ count: 140, spread: 100 });
              setTimeout(() => fireConfetti({ count: 90, spread: 80 }), 500);
            } else if (next <= 3) {
              soundEffects.playDrumroll(0.9);
              fireConfetti({ count: 70 });
            } else {
              soundEffects.playDrumroll(0.5);
            }
            return next;
          }
          if (prev === 1) return 0; // 전체 결과표
          return 0;
        });
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setRevealedAwardRank(prev => (prev < 7 ? (prev === 0 ? 1 : prev + 1) : 7));
      } else if (e.key === 'c' || e.key === 'C') {
        soundEffects.playAnswerFanfare();
        fireConfetti({ count: 90 });
      } else if (e.key === 'Escape') {
        setIsAwardMode(false);
      }
      return;
    }

    // 2. 무대 퀴즈쇼 모드 키보드 컨트롤 (3단계 점진적 힌트 오픈)
    if (!isStageMode) return;

    if (e.key === 'ArrowRight' || e.key === ' ') {
      e.preventDefault();
      // 0 -> 1 -> 2 -> 3 (정답 공개 시 폭죽) -> 다음 참가자(0)
      if (stageStep < 3) {
        const nextStep = stageStep + 1;
        setStageStep(nextStep);
        if (nextStep === 3) {
          soundEffects.playAnswerFanfare();
          fireConfetti({ count: 90 });
        } else {
          soundEffects.playHintRevealSound();
        }
      } else {
        if (currentCardIndex < participants.length - 1) {
          setCurrentCardIndex(prev => prev + 1);
          setStageStep(0);
        }
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (stageStep > 0) {
        setStageStep(prev => prev - 1);
      } else {
        if (currentCardIndex > 0) {
          setCurrentCardIndex(prev => prev - 1);
          setStageStep(3);
        }
      }
    } else if (e.key === '0') {
      setStageStep(0);
    } else if (e.key === '1') {
      setStageStep(1);
      soundEffects.playHintRevealSound();
    } else if (e.key === '2') {
      setStageStep(2);
      soundEffects.playHintRevealSound();
    } else if (e.key === '3') {
      setStageStep(3);
      soundEffects.playAnswerFanfare();
      fireConfetti({ count: 90 });
    } else if (e.key === 'c' || e.key === 'C') {
      soundEffects.playAnswerFanfare();
      fireConfetti({ count: 90 });
    } else if (e.key === 'Escape') {
      setIsStageMode(false);
    }
  }, [isStageMode, isAwardMode, stageStep, currentCardIndex, participants.length]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  // CSV 다운로드 유틸리티 (Windows Excel UTF-8 BOM 및 개행/특수문자 완벽 처리)
  const downloadCSV = (filename: string, headers: string[], rows: (string | number | null | undefined)[][]) => {
    const escape = (val: string | number | null | undefined) => {
      if (val === null || val === undefined) return '""';
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };
    const csvContent = [
      headers.map(escape).join(','),
      ...rows.map(row => (row.length === 0 ? '' : row.map(escape).join(','))),
    ].join('\r\n');

    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // 1. 나의 정보 4문항 전체 CSV 다운로드
  const handleExportMyInfoCSV = () => {
    const headers = [
      '이름',
      '소속 회사',
      '소속 조',
      '배정 코스',
      '현재 점수(pt)',
      '완주 미션수',
      'Q1_가장 푹 빠진 취미/관심사',
      'Q2_3년 내 꼭 이루고 싶은 버킷리스트',
      'Q3_해보고 싶은 다른 직업',
      'Q4_동료들이 의외라고 생각할 나만의 사실',
      '등록 일시',
    ];

    const rows = participants.map(p => {
      const info = p.myInfo || {};
      return [
        p.name || '',
        p.company || '',
        p.teamName || p.teamId || '',
        p.course || '',
        p.score ?? 0,
        p.missionsCompleted ?? 0,
        info['q1_passion'] || p.truth1 || '',
        info['q3_bucketList'] || '',
        info['q4_dreamJob'] || p.lie || '',
        info['q5_unexpectedFact'] || p.truth2 || '',
        p.joinedAt || '',
      ];
    });

    downloadCSV(`mmazing_나의정보_4문항_원문_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  // 2. 통합 저녁 행사용 결합 CSV (참가자 4문항 + 실외/실내/하이브리드 조별 모든 미션 결합 마스터)
  const handleExportMasterMergedCSV = () => {
    const headers = [
      '구분',
      '이름',
      '소속 회사',
      '소속 조',
      '운영 모드',
      '총점(pt)',
      '완주 미션수',
      '동료추천 받은 횟수',
      '나를 추천한 조',
      '추천 사유 및 스토리',
      'Q1_최근 가장 푹 빠진 취미/관심사',
      'Q2_3년 내 꼭 이루고 싶은 버킷리스트',
      'Q3_해보고 싶은 다른 직업',
      'Q4_동료들이 의외라고 생각할 나만의 사실',
      '소속조_Gate1_공통점',
      '소속조_Gate2_강점키워드',
      '소속조_Gate3_원팀슬로건',
      '소속조_AR1_칭찬릴레이',
      '소속조_AR2_시너지밸런스',
      '가입/제출 일시',
    ];

    const rows: (string | number)[][] = [];

    // 1) 등록된 모든 참가자 데이터 매핑
    participants.forEach(p => {
      const info = p.myInfo || {};
      const trimmedName = (p.name || '').trim();
      const stat = nominationStats[trimmedName] || { count: 0, byTeams: [], reasons: [], topics: [] };
      const teamSummary = getTeamUnifiedSummary(p.teamId);

      rows.push([
        '참가자 등록',
        trimmedName,
        p.company || '',
        p.teamName || p.teamId || '',
        currentModeMeta.shortLabel,
        p.score ?? 0,
        p.missionsCompleted ?? 0,
        stat.count,
        stat.byTeams.join(' / '),
        stat.reasons.join(' | '),
        info['q1_passion'] || p.truth1 || '',
        info['q3_bucketList'] || '',
        info['q4_dreamJob'] || p.lie || '',
        info['q5_unexpectedFact'] || p.truth2 || '',
        teamSummary.gate1Answer || '-',
        teamSummary.gate2Keyword ? `[${teamSummary.gate2Keyword}] ${teamSummary.gate2Reason}` : '-',
        teamSummary.gate3Slogan || '-',
        teamSummary.arPraiseNote || '-',
        teamSummary.arSynergyChoice || '-',
        p.joinedAt || '',
      ]);
    });

    // 2) 실외/실내 동료추천에서 추천되었으나 아직 참가자 명단에 없는 인물도 누락 없이 추가
    const addedUnregistered = new Set<string>();
    WORKSHOP_TEAMS.forEach(team => {
      const summary = getTeamUnifiedSummary(team.id);
      if (summary.isPqDone && summary.recPersonName) {
        const recName = summary.recPersonName;
        const lowerName = recName.toLowerCase();
        const exists = participants.some(p => (p.name || '').trim().toLowerCase() === lowerName);
        if (!exists && !addedUnregistered.has(lowerName)) {
          addedUnregistered.add(lowerName);
          const stat = nominationStats[recName] || {
            count: 1,
            byTeams: [team.name],
            reasons: [summary.recReason],
            topics: [summary.recTopic],
          };
          rows.push([
            '조별 추천 인물 (미등록)',
            recName,
            summary.recPersonCompany || '',
            '미배정',
            currentModeMeta.shortLabel,
            0,
            0,
            stat.count,
            stat.byTeams.join(' / '),
            stat.reasons.join(' | '),
            '',
            '',
            '',
            '',
            '-',
            '-',
            '-',
            '-',
            '-',
            summary.submittedAt || '',
          ]);
        }
      }
    });

    // 3) 조별 미션 · 스토리 · 실내/실외/하이브리드 통합 최종 현황 블록 추가
    rows.push([]);
    rows.push([
      `=== [${eventConfig.brandTitle} 조별 미션·스토리 통합 현황 (${currentModeMeta.shortLabel} 모드)] ===`,
    ]);
    rows.push([
      '조 명칭',
      '운영 모드',
      '조별 총점(pt)',
      '동료추천 상태',
      '추천 동료 이름',
      '추천 동료 소속',
      '선택 주제',
      '추천 스토리(사유)',
      '실내미션1_걸음수',
      'Gate1_조원공통점',
      'Gate2_우리조강점',
      'Gate2_강점이유',
      'Gate3_원팀슬로건',
      '실내미션2_AR진행',
      'AR_1단계_칭찬릴레이',
      'AR_2단계_시너지밸런스',
      '사진/AR스냅샷_캡션',
      'STEP4_득표수',
      '제출자',
      '최근 제출일시',
    ]);

    WORKSHOP_TEAMS.forEach(team => {
      const s = getTeamUnifiedSummary(team.id);
      const ranked = rankedTeams.find(rt => rt.id === team.id);
      const votes = photoVoteCounts[team.id] || 0;

      rows.push([
        team.name,
        currentModeMeta.shortLabel,
        ranked?.totalScore ?? 0,
        s.pqStatus === 'submitted' ? '제출 완료' : s.pqStatus === 'draft' ? '진행 중' : '미제출',
        s.recPersonName || '-',
        s.recPersonCompany || '-',
        s.recTopic || '-',
        s.recReason || '-',
        s.hasAnyStepData ? `${s.totalSteps} / ${s.stepTarget}보 (${s.stepCompleted ? '완료' : '진행중'})` : '-',
        s.gate1Answer || '-',
        s.gate2Keyword || '-',
        s.gate2Reason || '-',
        s.gate3Slogan || '-',
        s.hasAnyArData ? `${s.arCapturedCount}/3 캡처 (${s.arCompleted ? '완료' : '진행중'})` : '-',
        s.arPraiseNote || '-',
        s.arSynergyChoice || '-',
        s.photoCaption || '-',
        `${votes}표 (+${votes * PHOTO_VOTE_POINTS_PER_VOTE}pt)`,
        s.submittedBy || '-',
        s.submittedAt || '-',
      ]);
    });

    downloadCSV(
      `${eventConfig.brandTitle}_통합마스터_${currentModeMeta.shortLabel}_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
  };

  // 3. 조별 미션 · 스토리 통합 현황 전용 CSV 다운로드 (실외 / 실내 / 하이브리드 완벽 지원)
  const handleExportPeopleQuestCSV = () => {
    const headers = [
      '조 명칭',
      '운영 모드',
      '조별 총점(pt)',
      '동료추천 상태',
      '추천 동료 이름',
      '추천 동료 소속',
      '선택 주제',
      '추천 스토리(사유)',
      '실내미션1_걸음수',
      'Gate1_조원공통점',
      'Gate2_우리조강점',
      'Gate2_강점이유',
      'Gate3_원팀슬로건',
      '실내미션2_AR진행',
      'AR_1단계_칭찬릴레이',
      'AR_2단계_시너지밸런스',
      '사진/AR스냅샷_캡션',
      'STEP4_득표수',
      '제출자',
      '최근 제출일시',
    ];

    const rows = WORKSHOP_TEAMS.map(team => {
      const s = getTeamUnifiedSummary(team.id);
      const ranked = rankedTeams.find(rt => rt.id === team.id);
      const votes = photoVoteCounts[team.id] || 0;

      return [
        team.name,
        currentModeMeta.shortLabel,
        ranked?.totalScore ?? 0,
        s.pqStatus === 'submitted' ? '제출 완료' : s.pqStatus === 'draft' ? '진행 중' : '미제출',
        s.recPersonName || '-',
        s.recPersonCompany || '-',
        s.recTopic || '-',
        s.recReason || '-',
        s.hasAnyStepData ? `${s.totalSteps} / ${s.stepTarget}보 (${s.stepCompleted ? '완료' : '진행중'})` : '-',
        s.gate1Answer || '-',
        s.gate2Keyword || '-',
        s.gate2Reason || '-',
        s.gate3Slogan || '-',
        s.hasAnyArData ? `${s.arCapturedCount}/3 캡처 (${s.arCompleted ? '완료' : '진행중'})` : '-',
        s.arPraiseNote || '-',
        s.arSynergyChoice || '-',
        s.photoCaption || '-',
        `${votes}표 (+${votes * PHOTO_VOTE_POINTS_PER_VOTE}pt)`,
        s.submittedBy || '-',
        s.submittedAt || '-',
      ];
    });

    downloadCSV(
      `${eventConfig.brandTitle}_조별미션_스토리_통합현황_${currentModeMeta.shortLabel}_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
  };

  // 3. 조별 최고의 스토리 동료 추천 제출 해제 (실외 PeopleQuest + 실내 Gate3 동시 해제)
  const handleResetPeopleQuest = async (teamId: string) => {
    const normTeamId = normalizeTeamId(teamId);
    if (!window.confirm(`[${teamId}]의 동료 추천 제출을 취소하고 다시 수정할 수 있도록 임시저장 상태로 되돌리시겠습니까?`)) {
      return;
    }
    try {
      // 1) REST (peopleQuest + stepMissions.gate3Done 동시 해제)
      await Promise.all([
        fetch(`${dbUrl}/sessions/trekking2026/peopleQuest/${normTeamId}.json`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'draft' }),
        }),
        fetch(`${dbUrl}/sessions/trekking2026/stepMissions/${normTeamId}.json`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ gate3Done: false, completed: false }),
        }),
      ]);

      // 2) SDK
      try {
        const pqRef = ref(rtdb, `sessions/trekking2026/peopleQuest/${normTeamId}`);
        await update(pqRef, { status: 'draft' });
        const stepRef = ref(rtdb, `sessions/trekking2026/stepMissions/${normTeamId}`);
        await update(stepRef, { gate3Done: false, completed: false });
      } catch (sdkErr) {}

      // 3) 해당 조 참가자들의 peopleQuestCompleted 플래그도 false로 해제
      Object.entries(rawParticipantsMap).forEach(async ([pKey, pVal]: [string, any]) => {
        if (normalizeTeamId(pVal?.teamId) === normTeamId) {
          try {
            await fetch(`${dbUrl}/sessions/trekking2026/participants/${encodeURIComponent(pKey)}.json`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ peopleQuestCompleted: false }),
            });
            const pRef = ref(rtdb, `sessions/trekking2026/participants/${pKey}`);
            await update(pRef, { peopleQuestCompleted: false });
          } catch (err) {}
        }
      });

      fetchData();
      alert('제출이 해제되었습니다.');
    } catch (e) {
      alert('해제 중 오류가 발생했습니다.');
    }
  };

  // 4. 실시간 긴급 공지 전송
  const handleSendBroadcast = async (customPayload?: { title: string; message: string; type: 'info' | 'urgent' | 'photo' | 'dinner' }) => {
    const titleToSend = customPayload ? customPayload.title : broadcastTitle.trim();
    const messageToSend = customPayload ? customPayload.message : broadcastMessage.trim();
    const typeToSend = customPayload ? customPayload.type : broadcastType;

    if (!messageToSend) {
      alert('공지 내용을 입력해주세요.');
      return;
    }

    setIsSendingBroadcast(true);
    try {
      const newNotice: BroadcastNoticeData = {
        id: `notice_${Date.now()}`,
        title: titleToSend || undefined,
        message: messageToSend,
        type: typeToSend,
        active: true,
        timestamp: new Date().toISOString(),
      };

      await fetch(`${dbUrl}/sessions/trekking2026/broadcastNotice.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newNotice),
      });

      setCurrentBroadcast(newNotice);
      if (!customPayload) {
        setBroadcastTitle('');
        setBroadcastMessage('');
      }
      alert('전체 참가자에게 실시간 공지가 발송되었습니다!');
    } catch (e) {
      alert('공지 발송 중 오류가 발생했습니다.');
    } finally {
      setIsSendingBroadcast(false);
    }
  };

  // 5. 현재 활성 공지 내리기/삭제
  const handleClearBroadcast = async () => {
    if (!window.confirm('현재 전체 참가자 화면에 표시 중인 공지를 내리시겠습니까?')) return;
    setIsSendingBroadcast(true);
    try {
      await fetch(`${dbUrl}/sessions/trekking2026/broadcastNotice.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: false, message: '', timestamp: new Date().toISOString() }),
      });
      setCurrentBroadcast(null);
      alert('공지가 안전하게 종료되었습니다.');
    } catch (e) {
      alert('공지 종료 중 오류가 발생했습니다.');
    } finally {
      setIsSendingBroadcast(false);
    }
  };

  // 6. 파일럿 테스트용 전체 세션 데이터 초기화 (참가자, 퀴즈 기록, 추천 내역 등)
  const handleResetSessionData = async () => {
    if (!window.confirm('⚠️ 주의: 현재 등록된 모든 참가자 데이터, 퀴즈 풀이 내역, 최고의 스토리 동료 추천 내역이 영구 초기화됩니다.\n\n새로운 파일럿 테스트를 위해 데이터를 초기화하시겠습니까?')) {
      return;
    }
    const confirmCode = window.prompt('초기화를 확정하려면 "초기화"라고 입력해주세요.');
    if (confirmCode !== '초기화') {
      alert('초기화가 취소되었습니다.');
      return;
    }

    try {
      setIsLoading(true);
      const resetTimestamp = Date.now();
      // 📚 과목별 학습 데이터(포스트잇·토의 캔버스·스탬프·코멘트)는 HRD 자산이므로 리셋 시에도 보존
      let preservedLearning: any = null;
      try {
        const lr = await fetch(`${dbUrl}/sessions/trekking2026/learning.json?t=${Date.now()}`, { cache: 'no-store' });
        if (lr.ok) preservedLearning = await lr.json();
      } catch {}
      await fetch(`${dbUrl}/sessions/trekking2026.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lastResetAt: resetTimestamp,
          resetVersion: resetTimestamp,
          eventConfig: LIVE_EVENT_CONFIG,
          broadcastNotice: { active: false, message: '', timestamp: new Date().toISOString() },
          ...(preservedLearning ? { learning: preservedLearning } : {}),
        }),
      });
      setRawParticipantsMap({});
      setPeopleQuests({});
      setGroundRules({});
      setThemeGardenPhotos({});
      setPhotoVotes({});
      setWrapupQuizzes({});
      setAdminTutorials({});
      setAdminStepMissions({});
      setAdminArMissions({});
      setStep4ForceOpen(false);
      setCurrentBroadcast(null);
      alert('✅ 파일럿 테스트 데이터가 성공적으로 초기화되었습니다.');
    } catch (e) {
      console.error('초기화 실패:', e);
      alert('데이터 초기화 중 오류가 발생했습니다.');
    } finally {
      setIsLoading(false);
    }
  };

  const currentP = participants[currentCardIndex] || participants[0];

  // ─────────────────────────────────────────────────────────────────
  // VIEW 1: 빔프로젝터 최종 시상식 모드 (16:9 와이드 풀스크린)
  // ─────────────────────────────────────────────────────────────────
  if (isAwardMode) {
    const currentAwardTeam = revealedAwardRank >= 1 && revealedAwardRank <= WORKSHOP_TEAMS.length
      ? rankedTeams[revealedAwardRank - 1]
      : null;

    return (
      <div className="fixed inset-0 z-[9999] bg-gradient-to-b from-[#0A0D18] via-[#0E1528] to-[#070A12] text-slate-100 flex flex-col font-['Noto_Sans_KR'] select-none p-6 md:p-10 overflow-hidden">
        {/* 상단 시상식 헤더 바 */}
        <div className="flex items-center justify-between border-b border-amber-500/20 pb-4">
          <div className="flex items-center gap-3">
            <span style={{ color: '#EF4444', fontSize: '28px', fontWeight: '900', letterSpacing: '2px', fontStyle: 'italic' }}>
              {eventConfig.brandTitle}
            </span>
            <div className="h-6 w-0.5 bg-amber-500/30" />
            <span className="text-xl font-extrabold text-amber-400 tracking-widest uppercase flex items-center gap-2">
              🏆 {eventConfig.eventSubtitle} · 영예의 최종 시상식
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={toggleSound}
              className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-all flex items-center gap-1 ${
                isMuted
                  ? 'bg-slate-800 text-slate-400 border-white/10'
                  : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 shadow'
              }`}
            >
              {isMuted ? '🔇 음소거' : '🔊 사운드 ON'}
            </button>
            <button
              onClick={() => {
                soundEffects.playAnswerFanfare();
                fireConfetti({ count: 110 });
              }}
              className="px-4 py-2 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/40 text-sm font-bold active:scale-95 transition-all flex items-center gap-1.5 shadow"
            >
              🎉 축하 팡파레 (C)
            </button>
            <button
              onClick={() => setIsAwardMode(false)}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 text-sm font-bold"
            >
              ✕ 시상식 종료 (ESC)
            </button>
          </div>
        </div>

        {/* 메인 무대 컨텐츠 영역 */}
        <div className="flex-1 flex flex-col justify-between py-6 max-w-5xl mx-auto w-full">
          {/* STEP 7: 시상식 발표 대기 오프닝 */}
          {revealedAwardRank === 7 && (
            <div className="my-auto text-center space-y-6 bg-gradient-to-br from-[#141C30] to-[#0B1020] border-2 border-amber-500/30 rounded-3xl p-12 shadow-2xl">
              <div className="text-7xl animate-bounce">🏆</div>
              <h1 className="text-4xl md:text-5xl font-black text-white leading-tight">
                {eventConfig.brandTitle} {eventConfig.eventSubtitle}<br />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-yellow-200 to-amber-500">
                  영예의 최종 순위 발표
                </span>
              </h1>
              <p className="text-slate-300 text-lg max-w-2xl mx-auto">
                6개 조의 열정적인 단체사진 미션과 최고의 스토리 동료 추천 점수가 모두 집계되었습니다.<br />
                지금부터 <strong>6위부터 영광의 1위 우승팀</strong>까지 순차적으로 공개합니다!
              </p>
              <div className="pt-4">
                <button
                  onClick={() => setRevealedAwardRank(6)}
                  className="px-8 py-4 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xl rounded-2xl shadow-2xl active:scale-98 transition-all"
                >
                  ▶️ 6위부터 순차 발표 시작 (Space / →)
                </button>
              </div>
            </div>
          )}

          {/* STEP 6 ~ 1: 개별 순위 발표 카드 */}
          {revealedAwardRank >= 1 && revealedAwardRank <= WORKSHOP_TEAMS.length && currentAwardTeam && (
            <div className="my-auto space-y-6">
              <div
                className={`border-2 rounded-3xl p-8 md:p-12 shadow-2xl transition-all relative overflow-hidden ${
                  revealedAwardRank === 1
                    ? 'bg-gradient-to-br from-[#2D2006] via-[#1B170B] to-[#0D111E] border-amber-400 shadow-amber-500/30 ring-4 ring-amber-400/30 animate-scale-up'
                    : revealedAwardRank === 2
                    ? 'bg-gradient-to-br from-[#1C2438] via-[#131B2D] to-[#0D111E] border-slate-300 shadow-slate-400/20'
                    : revealedAwardRank === 3
                    ? 'bg-gradient-to-br from-[#261810] via-[#1A1412] to-[#0D111E] border-amber-700 shadow-amber-700/20'
                    : 'bg-gradient-to-br from-[#131B2C] to-[#0E1524] border-white/15'
                }`}
              >
                {/* 1위 우승팀 골든 후광 및 듀얼 스포트라이트 빔 효과 */}
                {revealedAwardRank === 1 && (
                  <>
                    <div className="absolute -top-32 -left-20 w-96 h-96 bg-gradient-to-br from-amber-300/30 to-transparent rounded-full blur-3xl pointer-events-none animate-pulse" />
                    <div className="absolute -top-24 -right-24 w-96 h-96 bg-gradient-to-bl from-amber-400/30 to-transparent rounded-full blur-3xl pointer-events-none animate-pulse" />
                    <div className="absolute inset-0 bg-gradient-to-t from-amber-500/10 via-transparent to-amber-400/10 pointer-events-none" />
                  </>
                )}

                <div className="flex flex-col md:flex-row items-center justify-between gap-6 border-b border-white/10 pb-6">
                  <div className="text-center md:text-left">
                    <div className="flex items-center justify-center md:justify-start gap-3 mb-2">
                      <span className={`px-4 py-1.5 rounded-full text-base font-black uppercase tracking-wider ${
                        revealedAwardRank === 1
                          ? 'bg-amber-400 text-slate-950 shadow-lg'
                          : revealedAwardRank === 2
                          ? 'bg-slate-200 text-slate-950'
                          : revealedAwardRank === 3
                          ? 'bg-amber-700 text-white'
                          : 'bg-white/10 text-slate-300'
                      }`}>
                        {revealedAwardRank === 1 ? '🥇 최종 1위 우승 (CHAMPION)' : revealedAwardRank === 2 ? '🥈 2위 (준우승)' : revealedAwardRank === 3 ? '🥉 3위' : `제 ${revealedAwardRank}위`}
                      </span>
                    </div>
                    <h2 className="text-4xl md:text-6xl font-black text-white flex items-center gap-3">
                      <span>{currentAwardTeam.emoji}</span>
                      <span>{currentAwardTeam.name}</span>
                    </h2>
                  </div>

                  <div className="text-center md:text-right bg-black/40 border border-white/10 px-8 py-5 rounded-3xl">
                    <span className="text-xs text-slate-400 font-bold block uppercase tracking-widest mb-1">
                      TEAM FINAL SCORE
                    </span>
                    <span className={`text-4xl md:text-5xl font-black font-bebas tracking-wider ${
                      revealedAwardRank === 1 ? 'text-amber-400' : 'text-white'
                    }`}>
                      {currentAwardTeam.totalScore.toLocaleString()} <span className="text-2xl font-normal text-slate-400">PT</span>
                    </span>
                  </div>
                </div>

                {/* 팀원 명단 및 세부 활약상 */}
                <div className="pt-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-300">
                      👥 영광의 주인공 팀원 ({currentAwardTeam.members.length}명)
                    </span>
                    <span className="text-xs text-green-400 font-semibold bg-green-500/15 px-3 py-1 rounded-full">
                      ✓ 완료 미션: {currentAwardTeam.completedCount}건
                    </span>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {currentAwardTeam.members.map(m => (
                      <div key={m.id} className="bg-black/40 border border-white/10 rounded-2xl p-4 text-center space-y-1">
                        <strong className="text-lg font-bold text-white block">{m.name || '미등록'}</strong>
                        <span className="text-xs text-slate-400 block">{m.company}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 0: 6개 조 전체 순위 종합 결과표 */}
          {revealedAwardRank === 0 && (
            <div className="my-auto space-y-4 bg-[#111728] border-2 border-white/15 rounded-3xl p-6 md:p-8 shadow-2xl">
              <div className="text-center pb-2">
                <h2 className="text-3xl font-black text-white">
                  👑 {eventConfig.brandTitle} {eventConfig.eventSubtitle} · 종합 최종 순위표
                </h2>
                <p className="text-slate-400 text-sm mt-1">모든 조원들의 열정과 화합에 감사드립니다!</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                {rankedTeams.map((team, idx) => (
                  <div
                    key={team.id}
                    className={`p-4 rounded-2xl border flex items-center justify-between ${
                      idx === 0
                        ? 'bg-amber-500/20 border-amber-500 text-amber-300 font-bold'
                        : idx === 1
                        ? 'bg-slate-300/15 border-slate-300 text-slate-200'
                        : idx === 2
                        ? 'bg-amber-800/20 border-amber-700 text-amber-200'
                        : 'bg-black/30 border-white/10 text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-full bg-black/40 flex items-center justify-center font-black text-base">
                        {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}`}
                      </span>
                      <div>
                        <strong className="text-base text-white">{team.emoji} {team.name}</strong>
                        <span className="text-xs text-slate-400 ml-2">({team.members.length}명)</span>
                      </div>
                    </div>
                    <span className="text-xl font-black font-bebas text-amber-400">
                      {team.totalScore.toLocaleString()} pt
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 하단 시상식 진행 컨트롤러 */}
          <div className="flex justify-between items-center pt-4 border-t border-white/10">
            <button
              onClick={() => setRevealedAwardRank(prev => (prev < 7 ? (prev === 0 ? 1 : prev + 1) : 7))}
              disabled={revealedAwardRank === 7}
              className="px-6 py-3.5 bg-[#1A2235] hover:bg-[#232D42] disabled:opacity-30 text-white font-bold text-base rounded-2xl border border-white/10"
            >
              ← 이전 순위
            </button>

            {/* 순위 발표 단계 인디케이터 */}
            <div className="flex items-center gap-2">
              {[6, 5, 4, 3, 2, 1, 0].map(rank => {
                const isCurrent = revealedAwardRank === rank;
                const isPassed = revealedAwardRank < rank && revealedAwardRank !== 7;
                return (
                  <button
                    key={rank}
                    onClick={() => {
                      setRevealedAwardRank(rank);
                      if (rank <= 3 && rank >= 1) fireConfetti({ count: 80 });
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      isCurrent
                        ? 'bg-amber-400 text-slate-950 scale-110 shadow-lg'
                        : isPassed
                        ? 'bg-white/20 text-white'
                        : 'bg-black/40 text-slate-500'
                    }`}
                  >
                    {rank === 0 ? '종합' : `${rank}위`}
                  </button>
                );
              })}
            </div>

            <button
              onClick={() => {
                setRevealedAwardRank(prev => {
                  if (prev === 7) {
                    soundEffects.playDrumroll(0.6);
                    return 6;
                  }
                  if (prev > 1) {
                    const next = prev - 1;
                    if (next === 1) {
                      soundEffects.playChampionFanfare();
                      fireConfetti({ count: 140, spread: 100 });
                      setTimeout(() => fireConfetti({ count: 90, spread: 80 }), 500);
                    } else if (next <= 3) {
                      soundEffects.playDrumroll(0.9);
                      fireConfetti({ count: 70 });
                    } else {
                      soundEffects.playDrumroll(0.5);
                    }
                    return next;
                  }
                  if (prev === 1) return 0;
                  return 0;
                });
              }}
              disabled={revealedAwardRank === 0}
              className="px-6 py-3.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 disabled:opacity-30 text-slate-950 font-black text-base rounded-2xl shadow-lg"
            >
              {revealedAwardRank === 7
                ? '6위 발표 시작 →'
                : revealedAwardRank === 1
                ? '종합 결과표 보기 →'
                : `${revealedAwardRank - 1}위 발표 →`}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────
  // VIEW 2: 빔프로젝터 무대 퀴즈쇼 풀스크린 뷰 (3단계 점진적 힌트 오픈)
  // ─────────────────────────────────────────────────────────────────
  if (isStageMode) {
    const info = currentP?.myInfo || {};
    const stat = currentP ? nominationStats[currentP.name] : null;

    if (!currentP || participants.length === 0) {
      return (
        <div className="fixed inset-0 z-[9999] bg-gradient-to-b from-[#0A0D18] via-[#0E1528] to-[#070A12] text-slate-100 flex flex-col font-['Noto_Sans_KR'] select-none p-6 md:p-10 overflow-hidden">
          {/* 상단 무대 헤더 바 */}
          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <div className="flex items-center gap-3">
              <span style={{ color: '#EF4444', fontSize: '28px', fontWeight: '900', letterSpacing: '2px', fontStyle: 'italic' }}>
                {eventConfig.brandTitle}
              </span>
              <div className="h-6 w-0.5 bg-white/20" />
              <span className="text-lg font-bold text-white tracking-widest uppercase">
                {eventConfig.eventSubtitle} · 퀴즈쇼
              </span>
            </div>
            <button
              onClick={() => setIsStageMode(false)}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 text-sm font-bold"
            >
              ✕ 일반 모드로 복귀 (ESC)
            </button>
          </div>

          <div className="flex-1 flex items-center justify-center">
            <div className="text-center space-y-5 bg-[#131B2C] border-2 border-white/15 rounded-3xl p-10 max-w-xl shadow-2xl">
              <div className="text-6xl animate-pulse">🕵️‍♂️</div>
              <h2 className="text-2xl md:text-3xl font-black text-white">
                아직 등록된 참가자 정보가 없습니다
              </h2>
              <p className="text-slate-300 text-sm leading-relaxed">
                참가자들이 모바일 웹앱에서 <strong>팀 선택 및 나의 정보 4문항</strong>을 입력하면<br />
                실시간으로 저녁 퀴즈 카드가 자동으로 생성됩니다.
              </p>
              <div className="pt-2 flex justify-center gap-3">
                <button
                  onClick={fetchData}
                  className="px-5 py-2.5 bg-red-500 hover:bg-red-600 text-white font-bold text-sm rounded-xl shadow active:scale-95"
                >
                  🔄 실시간 데이터 새로고침
                </button>
                <button
                  onClick={() => setIsStageMode(false)}
                  className="px-5 py-2.5 bg-[#1A2235] hover:bg-[#232D42] text-slate-300 font-bold text-sm rounded-xl border border-white/10"
                >
                  일반 모드로 돌아가기
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="fixed inset-0 z-[9999] bg-[#0A0E17] text-slate-100 flex flex-col font-['Noto_Sans_KR'] select-none p-6 md:p-10 overflow-hidden">
        {/* 상단 무대 헤더 바 */}
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <span style={{ color: '#EF4444', fontSize: '28px', fontWeight: '900', letterSpacing: '2px', fontStyle: 'italic' }}>
              {eventConfig.brandTitle}
            </span>
            <div className="h-6 w-0.5 bg-white/20" />
            <span className="text-lg font-bold text-white tracking-widest uppercase">
              {eventConfig.eventSubtitle} · 퀴즈쇼
            </span>
          </div>

          {/* 3단계 힌트 오픈 인디케이터 컨트롤러 & MC 툴바 */}
          <div className="flex items-center gap-2">
            <button
              onClick={toggleSound}
              className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-all flex items-center gap-1 ${
                isMuted
                  ? 'bg-slate-800 text-slate-400 border-white/10'
                  : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 shadow'
              }`}
              title="배경음 / 효과음 토글"
            >
              {isMuted ? '🔇 음소거' : '🔊 사운드 ON'}
            </button>
            <button
              onClick={() => setIsCueSheetOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-xs font-bold transition-all flex items-center gap-1 shadow active:scale-95"
            >
              📋 MC 큐시트
            </button>
            <div className="h-4 w-px bg-white/20 mx-0.5" />
            <button
              onClick={() => setStageStep(0)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                stageStep === 0
                  ? 'bg-slate-700 text-white border-white/40 shadow-lg'
                  : 'bg-black/30 text-slate-400 border-white/10'
              }`}
            >
              0단계: ❓ 비밀
            </button>
            <button
              onClick={() => {
                setStageStep(1);
                soundEffects.playHintRevealSound();
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                stageStep === 1
                  ? 'bg-sky-500/30 text-sky-300 border-sky-400 shadow-lg'
                  : 'bg-black/30 text-slate-400 border-white/10'
              }`}
            >
              1단계: 🎯 취미·휴식·버킷
            </button>
            <button
              onClick={() => {
                setStageStep(2);
                soundEffects.playHintRevealSound();
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                stageStep === 2
                  ? 'bg-amber-500/30 text-amber-300 border-amber-400 shadow-lg'
                  : 'bg-black/30 text-slate-400 border-white/10'
              }`}
            >
              2단계: ⚡ 상상·반전·슈퍼파워
            </button>
            <button
              onClick={() => {
                setStageStep(3);
                soundEffects.playAnswerFanfare();
                fireConfetti({ count: 90 });
              }}
              className={`px-4 py-1.5 rounded-xl text-xs font-black border transition-all ${
                stageStep === 3
                  ? 'bg-red-500 text-white border-red-400 shadow-lg shadow-red-500/30'
                  : 'bg-black/30 text-slate-400 border-white/10'
              }`}
            >
              3단계: 👑 정답 공개!
            </button>
            <button
              onClick={() => {
                soundEffects.playAnswerFanfare();
                fireConfetti({ count: 80 });
              }}
              className="px-3 py-1.5 rounded-xl bg-purple-500/20 text-purple-300 border border-purple-500/40 text-xs font-bold active:scale-95 ml-1"
            >
              🎉 폭죽 (C)
            </button>
            <button
              onClick={() => setIsStageMode(false)}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 text-xs font-bold ml-1"
            >
              ✕ 일반 모드 (ESC)
            </button>
          </div>
        </div>

        {/* 퀴즈쇼 메인 플래시 카드 (와이드 16:9 대형 폰트) */}
        <div className="flex-1 flex flex-col justify-between py-6 max-w-5xl mx-auto w-full">
          <div className="bg-gradient-to-br from-[#131B2C] to-[#0E1524] border-2 border-white/15 rounded-3xl p-8 shadow-2xl space-y-6">
            <div className="flex justify-between items-center border-b border-white/10 pb-4">
              <div>
                <span className="text-sm text-red-400 font-bold tracking-widest uppercase block mb-1">
                  STAGE QUIZ #{currentCardIndex + 1} / {participants.length}
                </span>
                <h1 className="text-3xl md:text-4xl font-black text-white">
                  {stageStep < 3 ? '❓ 과연 이 답변의 주인공은 누구일까요?' : `👑 ${currentP.name || '미등록'} 님`}
                </h1>
                <p className="text-base text-slate-400 mt-1">
                  {stageStep < 3
                    ? (stageStep >= 1 ? '힌트가 순차적으로 공개됩니다.' : '잠시 후 힌트가 공개됩니다.')
                    : `${currentP.company} · ${currentP.teamName || currentP.teamId}`}
                </p>
              </div>

              {stat && stat.count > 0 && stageStep >= 2 && (
                <div className="bg-amber-500/20 border border-amber-500/40 px-4 py-2 rounded-2xl text-center animate-fade-in">
                  <span className="text-xs text-amber-300 block font-bold">낮 트레킹 추천</span>
                  <span className="text-lg font-black text-amber-400">{stat.count}개 조 지목!</span>
                </div>
              )}
            </div>

            {/* 0단계: 신비주의 (아무 힌트도 안 열렸을 때) */}
            {stageStep === 0 && (
              <div className="py-12 text-center space-y-4 bg-black/30 border border-white/5 rounded-2xl">
                <div className="text-6xl animate-pulse">🕵️‍♂️</div>
                <h3 className="text-2xl font-bold text-slate-200">
                  아직 힌트가 열리지 않았습니다.
                </h3>
                <p className="text-slate-400 text-sm">
                  스페이스바(Space) 또는 우측 화살표(→)를 누르면 <strong>1단계 힌트(취미/여가생활)</strong>가 열립니다!
                </p>
              </div>
            )}

            {/* 1단계 & 2단계 힌트 카드 그리드 뷰 (2 + 2 대칭 레이아웃) */}
            {stageStep >= 1 && (
              <div className="space-y-4">
                {/* 1단계: 취미 & 버킷리스트 (2열 그리드) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-black/60 border border-sky-500/40 rounded-2xl p-5 space-y-2 shadow-lg">
                    <span className="text-xs text-sky-400 font-bold flex items-center gap-1.5">
                      <span>🎯</span> Q1. 요즘 푹 빠진 취미/관심사
                    </span>
                    <p className="text-lg md:text-xl font-bold text-white leading-snug">
                      "{info['q1_passion'] || currentP.truth1 || '미입력'}"
                    </p>
                  </div>

                  <div className="bg-black/60 border border-sky-500/40 rounded-2xl p-5 space-y-2 shadow-lg">
                    <span className="text-xs text-sky-400 font-bold flex items-center gap-1.5">
                      <span>⭐</span> Q2. 3년 내 버킷리스트
                    </span>
                    <p className="text-lg md:text-xl font-bold text-white leading-snug">
                      "{info['q3_bucketList'] || '미입력'}"
                    </p>
                  </div>
                </div>

                {/* 2단계: 다른 직업 & 의외의 사실 (2열 그리드) */}
                {stageStep >= 2 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-fade-in">
                    <div className="bg-black/60 border border-amber-500/50 rounded-2xl p-5 space-y-2 shadow-lg">
                      <span className="text-xs text-amber-400 font-bold flex items-center gap-1.5">
                        <span>💼</span> Q3. 해보고 싶은 다른 직업
                      </span>
                      <p className="text-lg md:text-xl font-bold text-white leading-snug">
                        "{info['q4_dreamJob'] || currentP.lie || '미입력'}"
                      </p>
                    </div>

                    <div className="bg-black/60 border border-amber-500/50 rounded-2xl p-5 space-y-2 shadow-lg">
                      <span className="text-xs text-amber-400 font-bold flex items-center gap-1.5">
                        <span>😮</span> Q4. 의외의 사실 & 숨은 이력
                      </span>
                      <p className="text-lg md:text-xl font-bold text-white leading-snug">
                        "{info['q5_unexpectedFact'] || currentP.truth2 || '미입력'}"
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 낮 트레킹 추천 코멘트가 있을 때 (2단계 이상 노출) */}
            {stageStep >= 2 && stat && stat.reasons.length > 0 && (
              <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-4 space-y-1 animate-fade-in">
                <span className="text-xs text-red-400 font-bold block">
                  💬 낮 트레킹 동료들의 생생한 추천 코멘트:
                </span>
                {stat.reasons.map((r, i) => (
                  <p key={i} className="text-sm text-slate-200 italic font-medium">
                    • {r}
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* 하단 진행 컨트롤러 */}
          <div className="flex justify-between items-center pt-4">
            <button
              onClick={() => {
                if (stageStep > 0) {
                  setStageStep(prev => prev - 1);
                } else if (currentCardIndex > 0) {
                  setCurrentCardIndex(prev => prev - 1);
                  setStageStep(3);
                }
              }}
              disabled={currentCardIndex === 0 && stageStep === 0}
              className="px-6 py-4 bg-[#1A2235] hover:bg-[#232D42] disabled:opacity-30 text-white font-bold text-base rounded-2xl border border-white/10"
            >
              ← 이전 단계/참가자
            </button>
            <span className="text-slate-400 text-sm">
              키보드 <strong>Space / → (다음 단계)</strong>, <strong>0·1·2·3 (단계 점프)</strong>, <strong>C (폭죽)</strong>
            </span>
            <button
              onClick={() => {
                if (stageStep < 3) {
                  const nextStep = stageStep + 1;
                  setStageStep(nextStep);
                  if (nextStep === 3) {
                    soundEffects.playAnswerFanfare();
                    fireConfetti({ count: 90 });
                  } else {
                    soundEffects.playHintRevealSound();
                  }
                } else if (currentCardIndex < participants.length - 1) {
                  setCurrentCardIndex(prev => prev + 1);
                  setStageStep(0);
                }
              }}
              disabled={currentCardIndex === participants.length - 1 && stageStep === 3}
              className="px-6 py-4 bg-red-500 hover:bg-red-600 disabled:opacity-30 text-white font-bold text-base rounded-2xl shadow-lg"
            >
              {stageStep < 3 ? `${stageStep + 1}단계 힌트 열기 (Space) →` : '다음 참가자로 이동 →'}
            </button>
          </div>
        </div>

        {/* MC 진행자 전용 4문항 & 팁 큐시트 모달 */}
        <MCCueSheetModal
          isOpen={isCueSheetOpen}
          onClose={() => setIsCueSheetOpen(false)}
          participant={currentP}
          nominationStat={stat}
          currentIndex={currentCardIndex}
          totalCount={participants.length}
          participants={participants}
          onSelectParticipant={(idx) => {
            setCurrentCardIndex(idx);
            setStageStep(0);
          }}
        />
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────
  // VIEW 3: 일반 모바일 / 데스크톱 관리자 콘솔 화면
  // ─────────────────────────────────────────────────────────────────
  return (
    <div className="max-w-5xl mx-auto bg-[#0D1117] min-h-screen pb-16 font-['Noto_Sans_KR'] text-slate-100 flex flex-col">
      {/* 헤더 */}
      <header className="bg-[#13192A] border-b border-white/8 px-4 md:px-6 pt-4 pb-4 relative">
        <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-red-600 to-orange-500" />
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate('/')}
            className="px-3 py-1.5 rounded-xl bg-[#1A2235] hover:bg-[#232D42] border border-white/8 flex items-center gap-1.5 text-slate-300 text-xs font-bold transition-all"
          >
            ← 참여자 화면으로
          </button>
          <div className="text-center">
            <span className="font-bebas text-xl md:text-2xl tracking-widest text-white">
              ADMIN · <span className="text-red-500">CONTROL CENTER</span>
            </span>
            <p className="text-[13.5px] text-slate-400">{eventConfig.brandTitle} ({eventConfig.venueName}) 운영본부 통합 관리자 콘솔</p>
          </div>
          <button
            onClick={fetchData}
            className="px-3 py-1.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 flex items-center gap-1.5 text-red-300 text-xs font-bold active:scale-95 transition-all"
            title="새로고침"
          >
            🔄 새로고침
          </button>
        </div>
      </header>

      {/* 종합 현황 인포 바 (현재 운영 모드 실시간 배지 포함) */}
      <div className="bg-[#101626] border-b border-white/8 px-4 md:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" title="실시간 동기화 작동 중" />
            <span>👥 등록 참가자:</span>
            <strong className="text-amber-400 font-bold">{participants.length}명</strong>
          </div>
          <div className="text-slate-600">|</div>
          <div>
            <span>💡 4문항 완료:</span>
            <strong className="text-green-400 font-bold ml-1">{answeredParticipants.length}명</strong>
          </div>
          <div className="text-slate-600 hidden sm:block">|</div>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`px-2.5 py-0.5 rounded-full border font-black text-[11.5px] transition-all hover:brightness-110 ${currentModeMeta.colorClass}`}
            title="클릭하여 행사설정에서 운영 모드 변경"
          >
            {currentModeMeta.badge}  ⚙️
          </button>
        </div>
        <button
          onClick={handleResetSessionData}
          className="px-2.5 py-1 rounded bg-red-900/40 text-red-300 border border-red-500/30 text-[13.5px] font-bold hover:bg-red-800/60 transition-all flex items-center gap-1"
          title="파일럿 테스트용 세션 전체 초기화"
        >
          🧹 데이터 리셋
        </button>
      </div>

      {/* 📥 운영본부 엑셀(CSV) 즉시 다운로드 센터 (상단 고정 배치 · 실외/실내/하이브리드 자동 통합) */}
      <div className="m-4 md:m-6 bg-gradient-to-r from-[#172033] via-[#1A253C] to-[#172033] border-2 border-red-500/40 rounded-2xl p-4 md:p-5 shadow-2xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl">📊</span>
            <div>
              <h3 className="text-sm md:text-base font-black text-white flex flex-wrap items-center gap-2">
                <span>운영본부 통합 엑셀(CSV) 다운로드 센터</span>
                <span className={`text-[11.5px] px-2.5 py-0.5 rounded-full border font-extrabold ${currentModeMeta.colorClass}`}>
                  {currentModeMeta.badge}
                </span>
              </h3>
              <p className="text-[13px] text-slate-300 mt-0.5">
                실외(동료추천·단체사진) / 실내(3단계 스텝&토크·웹AR 가치캡처) / 하이브리드 중 어떤 모드를 선택하든 모든 입력 데이터가 누락·중복 없이 한 파일로 추출됩니다.
              </p>
            </div>
          </div>
          <span className="text-xs px-3 py-1 bg-green-500/20 text-green-300 border border-green-500/30 rounded-full font-bold">
            🟢 실시간 연동 완료 ({participants.length}명)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
          <button
            onClick={handleExportMasterMergedCSV}
            className="px-4 py-3 bg-gradient-to-r from-red-600 to-orange-500 hover:from-red-500 hover:to-orange-400 text-white font-black text-xs md:text-[14.5px] rounded-xl shadow-lg flex items-center justify-center gap-2 active:scale-98 transition-all"
          >
            <span>📥</span>
            <span>통합 마스터 결합 엑셀 (4문항+조별미션 전체)</span>
          </button>

          <button
            onClick={handleExportMyInfoCSV}
            className="px-4 py-3 bg-[#1F2C47] hover:bg-[#2A3B5F] text-sky-300 border border-sky-500/40 font-bold text-xs md:text-[14.5px] rounded-xl shadow flex items-center justify-center gap-2 active:scale-98 transition-all"
          >
            <span>📋</span>
            <span>참가자 4문항 원문 엑셀</span>
          </button>

          <button
            onClick={handleExportPeopleQuestCSV}
            className="px-4 py-3 bg-[#26283D] hover:bg-[#343753] text-amber-300 border border-amber-500/40 font-bold text-xs md:text-[14.5px] rounded-xl shadow flex items-center justify-center gap-2 active:scale-98 transition-all"
          >
            <span>{currentModeMeta.missionTabIcon}</span>
            <span>조별 {currentModeMeta.missionTabLabel} 통합 엑셀</span>
          </button>
        </div>
        <button
          onClick={() => exportLearningCsv(adminLearning, eventConfig.learningSubjects, eventConfig.brandTitle)}
          className="w-full px-4 py-2.5 bg-gradient-to-r from-fuchsia-700/60 to-indigo-700/60 hover:from-fuchsia-600/70 hover:to-indigo-600/70 text-white border border-fuchsia-400/40 font-bold text-xs md:text-[14px] rounded-xl shadow flex items-center justify-center gap-2 active:scale-98 transition-all"
        >
          <span>📚</span>
          <span>과목별 토의·학습데이터 통합 엑셀 (포스트잇 원문 · 조별 3단계 결론 · 공감 스탬프 · 응원 코멘트)</span>
        </button>
      </div>

      {/* 8개 관리자 탭 네비게이션 (선택된 운영 모드에 맞춰 타이틀 자동 최적화) */}
      <div className="bg-[#101626] border-b border-white/8 p-2 px-4 md:px-6 grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2 text-xs font-bold">
        <button
          onClick={() => setActiveTab('teams')}
          className={`py-2.5 rounded-xl transition-all text-center flex items-center justify-center gap-1 ${
            activeTab === 'teams' ? 'bg-amber-500 text-slate-950 font-black shadow-lg' : 'bg-[#161F33] text-slate-400 hover:text-white'
          }`}
        >
          <span>🏆</span>
          <span>조별순위</span>
        </button>
        <button
          onClick={() => setActiveTab('groundRules')}
          className={`py-2.5 rounded-xl transition-all text-center flex items-center justify-center gap-1 ${
            activeTab === 'groundRules' ? 'bg-sky-500 text-white shadow-lg' : 'bg-[#161F33] text-slate-400 hover:text-white'
          }`}
        >
          <span>🤝</span>
          <span>그라운드룰</span>
        </button>
        <button
          onClick={() => setActiveTab('themeGardenGallery')}
          className={`py-2.5 rounded-xl transition-all text-center flex items-center justify-center gap-1 ${
            activeTab === 'themeGardenGallery' ? 'bg-pink-600 text-white shadow-lg' : 'bg-[#161F33] text-slate-400 hover:text-white'
          }`}
        >
          <span>{currentModeMeta.photoTabIcon}</span>
          <span>{currentModeMeta.photoTabLabel}</span>
        </button>
        <button
          onClick={() => setActiveTab('peopleQuest')}
          className={`py-2.5 rounded-xl transition-all text-center flex items-center justify-center gap-1 ${
            activeTab === 'peopleQuest' ? 'bg-red-500 text-white shadow-lg' : 'bg-[#161F33] text-slate-400 hover:text-white'
          }`}
        >
          <span>{currentModeMeta.missionTabIcon}</span>
          <span>{currentModeMeta.missionTabLabel}</span>
        </button>
        <button
          onClick={() => setActiveTab('myInfoList')}
          className={`py-2.5 rounded-xl transition-all text-center flex items-center justify-center gap-1 ${
            activeTab === 'myInfoList' ? 'bg-red-500 text-white shadow-lg' : 'bg-[#161F33] text-slate-400 hover:text-white'
          }`}
        >
          <span>💡</span>
          <span>4문항원문</span>
        </button>
        <button
          onClick={() => setActiveTab('broadcast')}
          className={`py-2.5 rounded-xl transition-all text-center flex items-center justify-center gap-1 ${
            activeTab === 'broadcast' ? 'bg-emerald-500 text-slate-950 font-black shadow-lg' : 'bg-[#161F33] text-slate-400 hover:text-white'
          }`}
        >
          <span>📢</span>
          <span>공지발송</span>
        </button>
        <button
          onClick={() => setActiveTab('quizMaster')}
          className={`py-2.5 rounded-xl transition-all text-center flex items-center justify-center gap-1 ${
            activeTab === 'quizMaster' ? 'bg-red-500 text-white shadow-lg' : 'bg-[#161F33] text-slate-400 hover:text-white'
          }`}
        >
          <span>🎯</span>
          <span>퀴즈쇼</span>
        </button>
        <button
          onClick={() => setActiveTab('learning')}
          className={`py-2.5 rounded-xl transition-all text-center flex items-center justify-center gap-1 ${
            activeTab === 'learning'
              ? 'bg-gradient-to-r from-fuchsia-600 to-indigo-600 text-white font-black shadow-lg'
              : 'bg-[#161F33] text-fuchsia-300 hover:text-white border border-fuchsia-500/30'
          }`}
        >
          <span>📚</span>
          <span>토의·학습데이터</span>
        </button>
        <button
          onClick={() => setActiveTab('fiveDay')}
          className={`py-2.5 rounded-xl transition-all text-center flex items-center justify-center gap-1 ${
            activeTab === 'fiveDay'
              ? 'bg-[#005EB8] text-white font-black shadow-lg ring-1 ring-sky-300'
              : 'bg-[#161F33] text-sky-300 hover:text-white border border-sky-500/30'
          }`}
        >
          <span>🗓️</span>
          <span>5일운영·시상</span>
        </button>
        <button
          onClick={() => setActiveTab('settings')}
          className={`py-2.5 rounded-xl transition-all text-center flex items-center justify-center gap-1 ${
            activeTab === 'settings' ? 'bg-indigo-600 text-white font-black shadow-lg ring-1 ring-indigo-400' : 'bg-[#161F33] text-indigo-300 hover:text-white border border-indigo-500/30'
          }`}
        >
          <span>⚙️</span>
          <span>행사설정</span>
        </button>
      </div>

      {/* 탭 컨텐츠 */}
      <div className="p-4 md:p-6 space-y-4 flex-1 overflow-y-auto">
        {activeTab === 'fiveDay' && (
          <FiveDayAdminPanel
            currentDay={(adminEventConfig.currentProgramDay || 1) as ProgramDay}
            olympicScores={rawSessionSnapshot?.olympicScores || {}}
            rawSessionData={rawSessionSnapshot}
            baseTeams={computedTeams}
            onChangeDay={async (day) => {
              const nextCfg = { ...LIVE_EVENT_CONFIG, currentProgramDay: day, updatedAt: new Date().toISOString() };
              applyRemoteEventConfig(nextCfg);
              await fetch(`${dbUrl}/sessions/trekking2026/eventConfig.json`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ currentProgramDay: day, updatedAt: nextCfg.updatedAt }),
              });
              try {
                await update(ref(rtdb, 'sessions/trekking2026/eventConfig'), { currentProgramDay: day, updatedAt: nextCfg.updatedAt });
              } catch {}
            }}
            onRefresh={() => {
              fetch(`${dbUrl}/sessions/trekking2026.json?t=${Date.now()}`, { cache: 'no-store' })
                .then(r => r.json())
                .then(processAdminData)
                .catch(() => {});
            }}
          />
        )}
        {activeTab === 'settings' && <EventSettingsPanel />}
        {activeTab === 'learning' && <LearningAdminPanel onGoSettings={() => setActiveTab('settings')} />}

        {/* TAB 1: 저녁 퀴즈 마스터 모드 */}
        {activeTab === 'quizMaster' && (
          <div className="space-y-4">
            {/* 빔프로젝터 모드 실행 카드 */}
            <div className="bg-gradient-to-r from-red-900/40 to-orange-900/40 border border-red-500/40 rounded-2xl p-4 space-y-2.5 shadow-xl">
              <div className="flex items-center justify-between">
                <span className="text-[15px] font-bold text-white flex items-center gap-1.5">
                  📽️ 빔프로젝터 3단계 퀴즈쇼 모드
                </span>
                <span className="text-[12.5px] bg-red-500 text-white px-2 py-0.5 rounded-full font-bold">
                  16:9 무대용
                </span>
              </div>
              <p className="text-[14px] text-slate-300 leading-relaxed">
                저녁 식사 무대 빔프로젝터에 띄우고 방향키와 스페이스바로 <strong>3단계 점진적 힌트</strong>를 극적으로 공개할 수 있습니다.
              </p>
              <button
                onClick={() => {
                  setStageStep(0);
                  setIsStageMode(true);
                }}
                className="w-full py-3 bg-red-500 hover:bg-red-600 text-white font-bold text-[15.5px] rounded-xl shadow-lg active:scale-98 transition-all flex items-center justify-center gap-2"
              >
                <span>📽️ 무대 퀴즈쇼 풀스크린 시작</span>
              </button>
            </div>

            {/* 일반 모바일 플래시 카드 뷰 */}
            <div className="bg-[#1A2235] border border-white/10 rounded-2xl p-4 space-y-3 shadow-xl">
              <div className="flex items-center justify-between">
                <span className="text-[14px] font-bold text-slate-300">
                  모바일 프리뷰 화면
                </span>
                <button
                  onClick={() => setBlindMode(!blindMode)}
                  className={`px-3 py-1 rounded-full text-[13.5px] font-bold border transition-all ${
                    blindMode
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      : 'bg-green-500/20 text-green-300 border-green-500/40'
                  }`}
                >
                  {blindMode ? '🔒 블라인드 ON' : '🔓 정답 공개'}
                </button>
              </div>

              {/* 참가자 선택 셀렉터 */}
              {participants.length > 0 && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[13.5px] font-bold text-slate-400 whitespace-nowrap">참가자:</span>
                  <select
                    value={currentCardIndex}
                    onChange={e => setCurrentCardIndex(Number(e.target.value))}
                    className="flex-1 bg-black/40 border border-white/10 rounded-xl px-3 py-1.5 text-[14px] text-white focus:outline-none focus:border-red-500"
                  >
                    {participants.map((p, idx) => (
                      <option key={p.id} value={idx} style={{ background: '#1A2235', color: 'white' }}>
                        #{idx + 1} {p.name || '미입력'} ({p.company || ''} · {p.teamName || p.teamId || ''}) {p.myInfo ? '✓' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* 플래시 카드 */}
            {participants.length === 0 ? (
              <div className="bg-[#1A2235] border border-white/10 rounded-2xl p-6 text-center space-y-3">
                <p className="text-slate-400 text-[15px]">
                  아직 등록된 참가자 정보가 없습니다.
                </p>
              </div>
            ) : (
              (() => {
                const info = currentP?.myInfo || {};
                const stat = currentP ? nominationStats[currentP.name] : null;
                const hasInfo = Object.keys(info).length > 0;

                return (
                  <div className="bg-gradient-to-br from-[#161F33] to-[#101726] border-2 border-white/15 rounded-3xl p-5 shadow-2xl space-y-4">
                    <div className="flex justify-between items-start border-b border-white/10 pb-3">
                      <div>
                        <span className="text-[13.5px] text-red-400 font-bold tracking-wider uppercase block">
                          QUIZ CARD #{currentCardIndex + 1} / {participants.length}
                        </span>
                        <h2 className="text-[19px] font-extrabold text-white mt-0.5">
                          {blindMode ? '❓ 누구의 이야기일까요?' : `👑 ${currentP.name || '미등록'} 님`}
                        </h2>
                        <span className="text-[14px] text-slate-400">
                          {blindMode ? `소속: ${currentP.company} · ${currentP.teamName || currentP.teamId}` : `${currentP.company} · ${currentP.teamName || currentP.teamId}`}
                        </span>
                      </div>
                      {stat && stat.count > 0 && (
                        <span className="bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[13.5px] font-bold px-2.5 py-1 rounded-full">
                          ⭐ 낮 트레킹 {stat.count}개 조 추천!
                        </span>
                      )}
                    </div>

                    {!hasInfo && (
                      <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 text-[14px] text-amber-300 text-center">
                        ⚠️ 이 참가자는 아직 4문항 답변을 입력하지 않았습니다.
                      </div>
                    )}

                    {/* 7개 질문 답변 리스트 */}
                    <div className="space-y-2.5">
                      {MY_INFO_QUESTIONS.map((q, idx) => {
                        const val = info[q.id] || (idx === 0 ? currentP.truth1 : idx === 2 ? currentP.lie : idx === 4 ? currentP.truth2 : '');
                        return (
                          <div key={q.id} className="bg-black/40 border border-white/5 rounded-xl p-3 space-y-1">
                            <span className="text-[13.5px] text-red-400 font-bold block">
                              Q{idx + 1}. {q.title}
                            </span>
                            <p className="text-[15px] text-white font-medium leading-relaxed">
                              {val ? `"${val}"` : <span className="text-slate-500 italic">(미입력)</span>}
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    {/* 이전 / 다음 카드 전환 */}
                    <div className="flex gap-2 pt-2 border-t border-white/10">
                      <button
                        onClick={() => setCurrentCardIndex(prev => Math.max(0, prev - 1))}
                        disabled={currentCardIndex === 0}
                        className="flex-1 py-3 bg-[#1A2235] hover:bg-[#222C44] disabled:opacity-40 text-white font-bold text-[15px] rounded-xl border border-white/10"
                      >
                        ← 이전 참가자
                      </button>
                      <button
                        onClick={() => setCurrentCardIndex(prev => Math.min(participants.length - 1, prev + 1))}
                        disabled={currentCardIndex === participants.length - 1}
                        className="flex-1 py-3 bg-red-500 hover:bg-red-600 disabled:opacity-40 text-white font-bold text-[15px] rounded-xl shadow"
                      >
                        다음 참가자 →
                      </button>
                    </div>
                  </div>
                );
              })()
            )}

            {/* 하단 CSV 다운로드 버튼 */}
            <div className="pt-2">
              <button
                onClick={handleExportMasterMergedCSV}
                className="w-full py-3.5 bg-gradient-to-r from-red-600 to-orange-500 hover:from-red-500 hover:to-orange-400 text-white font-bold text-[16px] rounded-xl shadow-lg flex items-center justify-center gap-2"
              >
                <span>📥 저녁 퀴즈용 전체 결합 엑셀(CSV) 다운로드</span>
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: 조별 순위 및 최종 시상식 모드 */}
        {activeTab === 'teams' && (
          <div className="space-y-4">
            {/* 시상식 모드 실행 배너 */}
            <div className="bg-gradient-to-r from-amber-900/40 via-yellow-900/30 to-orange-900/40 border border-amber-500/40 rounded-2xl p-4 space-y-2.5 shadow-xl">
              <div className="flex items-center justify-between">
                <span className="text-[15px] font-bold text-amber-300 flex items-center gap-1.5">
                  🏆 빔프로젝터 최종 시상식 모드
                </span>
                <span className="text-[12.5px] bg-amber-400 text-slate-950 px-2 py-0.5 rounded-full font-black">
                  6위~1위 순차 발표
                </span>
              </div>
              <p className="text-[14px] text-slate-300 leading-relaxed">
                행사 마지막 순간, 16:9 풀스크린 무대 화면으로 6위부터 우승팀(1위)까지 긴장감 넘치게 발표하고 축하 팡파레를 터뜨릴 수 있습니다.
              </p>
              <button
                onClick={() => {
                  setRevealedAwardRank(7);
                  setIsAwardMode(true);
                }}
                className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-[16px] rounded-xl shadow-2xl active:scale-98 transition-all flex items-center justify-center gap-2"
              >
                <span>🏆 최종 시상식 풀스크린 시작</span>
              </button>
            </div>

            {/* STEP 4 투표/퀴즈 즉시 활성화 컨트롤 */}
            <div className="bg-[#1A2235] border border-purple-500/35 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[14.5px] font-bold text-purple-300 block">
                  🗳️ STEP 4 실시간 투표{IS_PILOT_MODE ? ' & Q2 퀴즈' : ''} 오픈 상태
                </span>
                <span className="text-[12.5px] text-slate-400">
                  {isAdminStep3Completed
                    ? '🟢 현재 오픈됨 (모든 조 투표 가능)'
                    : `⏳ ${IS_PILOT_MODE ? '14:20' : '17:00'} 오픈 대기 중 (남은 시간: ${adminTimeLeft})`}
                </span>
              </div>
              <button
                type="button"
                onClick={handleToggleStep4ForceOpen}
                className={`px-3 py-1.5 rounded-xl text-[13px] font-bold border transition-all ${
                  step4ForceOpen
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-purple-600 hover:bg-purple-500 text-white border-purple-400'
                }`}
              >
                {step4ForceOpen ? '✅ 강제 오픈 중 (클릭 시 자동 오픈 시간 기준 복귀)' : '🔓 지금 즉시 STEP 4 오픈하기'}
              </button>
            </div>

            {/* 현재 조별 실시간 순위표 */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[14px] font-bold text-slate-300">
                  📊 실시간 조별 종합 순위표 (조별 미션·투표·퀴즈 통합)
                </span>
                <span className={`text-[12px] px-2.5 py-0.5 rounded-full border font-bold ${currentModeMeta.colorClass}`}>
                  현재 반영 모드: {currentModeMeta.badge}
                </span>
              </div>
              {rankedTeams.map((team, idx) => {
                const isPqDone = isPqSubmittedForTeam(team.id, peopleQuests);
                const isPhotoDone = isThemeGardenDoneForTeam(team.id, themeGardenPhotos);
                const votesReceived = photoVoteCounts[team.id] || 0;
                const votePts = votesReceived * PHOTO_VOTE_POINTS_PER_VOTE;
                const wrapupInfo = getWrapupQuizScoreForTeam(team.id, wrapupQuizzes);
                const summary = getTeamUnifiedSummary(team.id);
                const stepPts = Number(eventConfig.stepMissionPoints) || 100;
                const arPts = Number(eventConfig.arMissionPoints) || 100;

                return (
                  <div key={team.id} className="bg-[#1A2235] border border-white/8 rounded-2xl p-3.5 space-y-2">
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-2">
                        <span className={`w-6 h-6 rounded-full font-bold text-[13.5px] flex items-center justify-center ${
                          idx === 0
                            ? 'bg-amber-400 text-slate-950 font-black'
                            : idx === 1
                            ? 'bg-slate-300 text-slate-950'
                            : idx === 2
                            ? 'bg-amber-700 text-white'
                            : 'bg-white/10 text-slate-300'
                        }`}>
                          {idx + 1}
                        </span>
                        <strong className="text-[16px] text-white">{team.emoji} {team.name}</strong>
                        <span className="text-[13.5px] text-slate-400">({team.members.length}명)</span>
                      </div>
                      <span className="text-[16px] font-extrabold text-amber-400">
                        {team.totalScore.toLocaleString()} pt
                      </span>
                    </div>

                    {/* 조별 점수 상세 내역 배지 (선택된 모드에 맞춰 중복 없이 표시) */}
                    <div className="flex flex-wrap gap-1.5 pt-0.5 text-[12px]">
                      {currentMode !== 'indoor' && (
                        <>
                          <span className={`px-2 py-0.5 rounded-md border font-bold ${
                            isPqDone
                              ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                              : 'bg-black/30 text-slate-500 border-white/5'
                          }`}>
                            👑 동료추천 {isPqDone ? `+${PEOPLE_QUEST_POINTS_PER_MEMBER}pt` : '대기'}
                          </span>
                          <span className={`px-2 py-0.5 rounded-md border font-bold ${
                            isPhotoDone
                              ? 'bg-pink-500/15 text-pink-300 border-pink-500/30'
                              : 'bg-black/30 text-slate-500 border-white/5'
                          }`}>
                            📸 단체사진 {isPhotoDone ? `+${THEME_GARDEN_MISSION.pointsPerMember}pt` : '대기'}
                          </span>
                        </>
                      )}

                      {(currentMode === 'indoor' || eventConfig.enableStepMission) && (
                        <span className={`px-2 py-0.5 rounded-md border font-bold ${
                          summary.stepCompleted
                            ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                            : summary.hasAnyStepData
                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            : 'bg-black/30 text-slate-500 border-white/5'
                        }`}>
                          👟 스텝&토크 {summary.stepCompleted ? `+${stepPts}pt` : summary.hasAnyStepData ? `진행중(${summary.totalSteps}보)` : '대기'}
                        </span>
                      )}

                      {(currentMode === 'indoor' || eventConfig.enableArMission) && (
                        <span className={`px-2 py-0.5 rounded-md border font-bold ${
                          summary.arCompleted
                            ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                            : summary.hasAnyArData
                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            : 'bg-black/30 text-slate-500 border-white/5'
                        }`}>
                          🔮 웹AR캡처 {summary.arCompleted ? `+${arPts}pt` : summary.hasAnyArData ? `진행중(${summary.arCapturedCount}/3)` : '대기'}
                        </span>
                      )}

                      {eventConfig.learningDisplay !== 'off' && (() => {
                        const li = getLearningScoreForTeam(team.id, adminLearning);
                        return (
                          <span className={`px-2 py-0.5 rounded-md border font-bold ${
                            li.points > 0
                              ? 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30'
                              : 'bg-black/30 text-slate-500 border-white/5'
                          }`}>
                            📚 토의 {li.canvasSubmittedCount}건 · 스탬프 {li.stampsReceived}개 (+{li.points}pt)
                          </span>
                        );
                      })()}

                      <span className={`px-2 py-0.5 rounded-md border font-bold ${
                        votesReceived > 0
                          ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                          : 'bg-black/30 text-slate-500 border-white/5'
                      }`}>
                        🗳️ 사진득표 {votesReceived}표 (+{votePts}pt)
                      </span>
                      {IS_PILOT_MODE && (
                        <span className={`px-2 py-0.5 rounded-md border font-bold ${
                          wrapupInfo.completed
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-black/30 text-slate-500 border-white/5'
                        }`}>
                          📝 Q2퀴즈 {wrapupInfo.completed ? `+${wrapupInfo.points}pt (${wrapupInfo.selectedItems.length}개)` : '대기'}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1 pt-1">
                      {team.members.map(m => (
                        <span key={m.id} className="text-[12.5px] bg-black/40 border border-white/5 px-2 py-0.5 rounded-md text-slate-300">
                          {m.name || '미등록'}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB: 조별 그라운드룰 & 역할 분담 관리 */}
        {activeTab === 'groundRules' && (
          <div className="space-y-4">
            <div className="bg-[#1A2235] border border-sky-500/30 rounded-2xl p-4 space-y-2 shadow-xl">
              <div className="flex items-center justify-between">
                <span className="text-[15px] font-bold text-sky-400 flex items-center gap-1.5">
                  🤝 6개 조 그라운드룰 & 역할 분담 현황
                </span>
                <span className="text-[13.5px] bg-sky-500/20 text-sky-300 px-2.5 py-0.5 rounded-full font-bold">
                  {IS_PILOT_MODE ? '1:00~1:30 오프닝' : '1:30~2:00 오프닝'}
                </span>
              </div>
              <p className="text-[14px] text-slate-300 leading-relaxed">
                출발 전 각 조가 의논하여 확정한 <strong>역할 분담(타임키퍼, 페이스메이커 등)</strong> 및 <strong>우리 조만의 그라운드룰 약속</strong> 현황입니다.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {WORKSHOP_TEAMS.map(team => {
                const gr = groundRules[team.id];
                const roles = gr?.roles || {};
                const ruleTexts = gr?.selectedRuleTexts || [];
                const customRules = gr?.customRules || [];
                const hasRules = gr && (Object.keys(roles).length > 0 || ruleTexts.length > 0 || customRules.length > 0);

                return (
                  <div key={team.id} className="bg-[#182035] border border-white/10 rounded-2xl p-4 space-y-3 shadow-lg">
                    <div className="flex justify-between items-center border-b border-white/10 pb-2.5">
                      <div className="flex items-center gap-2">
                        <span className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold text-white shadow"
                              style={{ background: team.color }}>
                          {team.shortCode}
                        </span>
                        <div>
                          <strong className="text-[16px] text-white">{team.name}</strong>
                          <span className="text-[13.5px] text-slate-400 ml-1.5">({team.courseName}{team.courseDistance ? ` · ${team.courseDistance}` : ''})</span>
                        </div>
                      </div>
                      <span className={`text-[13px] font-bold px-2 py-0.5 rounded-full border ${
                        hasRules
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                          : 'bg-white/5 text-slate-400 border-white/10'
                      }`}>
                        {hasRules ? '✅ 설정 완료' : '대기 중'}
                      </span>
                    </div>

                    {/* 역할 분담 */}
                    <div className="space-y-1.5">
                      <span className="text-[13.5px] font-bold text-sky-400 block">👥 조별 역할 배분</span>
                      <div className="grid grid-cols-2 gap-1.5 text-[14px]">
                        <div className="bg-black/30 p-2 rounded-xl border border-white/5">
                          <span className="text-slate-400 block text-[12.5px]">👑 조장</span>
                          <strong className="text-white">{roles['leader'] || '(미정)'}</strong>
                        </div>
                        <div className="bg-black/30 p-2 rounded-xl border border-white/5">
                          <span className="text-slate-400 block text-[12.5px]">📱 어플담당</span>
                          <strong className="text-white">{roles['app_manager'] || '(미정)'}</strong>
                        </div>
                        <div className="bg-black/30 p-2 rounded-xl border border-white/5">
                          <span className="text-slate-400 block text-[12.5px]">⏱️ 타임키퍼</span>
                          <strong className="text-white">{roles['timekeeper'] || '(미정)'}</strong>
                        </div>
                        <div className="bg-black/30 p-2 rounded-xl border border-white/5">
                          <span className="text-slate-400 block text-[12.5px]">🚶 페이스메이커</span>
                          <strong className="text-white">{roles['pacemaker'] || '(미정)'}</strong>
                        </div>
                        <div className="bg-black/30 p-2 rounded-xl border border-white/5">
                          <span className="text-slate-400 block text-[12.5px]">📸 포토그래퍼</span>
                          <strong className="text-white">{roles['photographer'] || '(미정)'}</strong>
                        </div>
                        <div className="bg-black/30 p-2 rounded-xl border border-white/5">
                          <span className="text-slate-400 block text-[12.5px]">💊 비타민/리액션</span>
                          <strong className="text-white">{roles['vitamin'] || '(미정)'}</strong>
                        </div>
                      </div>
                    </div>

                    {/* 확정된 그라운드룰 약속 */}
                    <div className="space-y-1.5">
                      <span className="text-[13.5px] font-bold text-amber-400 block">🌿 우리 조의 약속 (그라운드룰)</span>
                      {ruleTexts.length > 0 || customRules.length > 0 ? (
                        <div className="space-y-1 bg-black/30 p-2.5 rounded-xl border border-white/5 text-[14px] text-slate-200">
                          {ruleTexts.map((rt, i) => (
                            <p key={i} className="flex items-start gap-1">
                              <span className="text-emerald-400 font-bold">✓</span>
                              <span>{rt}</span>
                            </p>
                          ))}
                          {customRules.map((cr, i) => (
                            <p key={i} className="flex items-start gap-1 text-sky-200">
                              <span className="text-sky-400 font-bold">★</span>
                              <span>{cr}</span>
                            </p>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[13.5px] text-slate-500 italic bg-black/20 p-2 rounded-lg">
                          아직 설정된 그라운드룰이 없습니다.
                        </p>
                      )}
                    </div>

                    {/* 업데이트 정보 */}
                    {gr?.updatedAt && (
                      <div className="text-[12.5px] text-slate-500 text-right pt-1 border-t border-white/5">
                        작성자: {gr.updatedBy || '익명'} ({new Date(gr.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB: 단체사진 / AR 스냅샷 갤러리 및 투표 현황 */}
        {activeTab === 'themeGardenGallery' && (
          <div className="space-y-4">
            <div className="bg-[#1A2235] border border-pink-500/30 rounded-2xl p-4 space-y-2 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[15px] font-bold text-pink-400 flex items-center gap-1.5">
                  {currentModeMeta.photoHeaderTitle}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className={`text-[12px] px-2.5 py-0.5 rounded-full border font-bold ${currentModeMeta.colorClass}`}>
                    {currentModeMeta.badge}
                  </span>
                  <span className="text-[13px] bg-pink-500/20 text-pink-300 px-2.5 py-0.5 rounded-full font-bold">
                    {THEME_GARDEN_MISSION.timeRange}
                  </span>
                </div>
              </div>
              <p className="text-[14px] text-slate-300 leading-relaxed">
                {currentModeMeta.photoHeaderDesc}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {WORKSHOP_TEAMS.map(team => {
                const s = getTeamUnifiedSummary(team.id);
                const isUploaded = Boolean(s.photoUrl);
                const votes = photoVoteCounts[team.id] || 0;
                const myVotedTeams: string[] = Array.isArray(photoVotes[team.id]?.votedTeamIds)
                  ? photoVotes[team.id].votedTeamIds
                  : photoVotes[team.id]?.votedTeamId
                  ? [photoVotes[team.id].votedTeamId]
                  : [];

                return (
                  <div key={team.id} className="bg-[#182035] border border-white/10 rounded-2xl overflow-hidden shadow-xl flex flex-col justify-between">
                    <div className="p-3 border-b border-white/10 flex items-center justify-between bg-black/20">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold text-white"
                              style={{ background: team.color }}>
                          {team.shortCode}
                        </span>
                        <strong className="text-[15px] text-white">{team.name}</strong>
                      </div>
                      <div className="flex items-center gap-1">
                        {votes > 0 && (
                          <span className="text-[12px] font-bold px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/40">
                            🗳️ {votes}표 (+{votes * PHOTO_VOTE_POINTS_PER_VOTE}pt)
                          </span>
                        )}
                        <span className={`text-[12.5px] font-bold px-2 py-0.5 rounded-full border ${
                          isUploaded
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                            : 'bg-white/5 text-slate-400 border-white/10'
                        }`}>
                          {isUploaded ? '✅ 완료' : '대기 중'}
                        </span>
                      </div>
                    </div>

                    {isUploaded ? (
                      <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                        <div
                          onClick={() => setAdminZoomPhotoUrl(s.photoUrl)}
                          className="relative rounded-xl overflow-hidden border border-white/10 cursor-pointer group bg-black/50"
                        >
                          <img
                            src={s.photoUrl}
                            alt={`${team.name} 인증사진`}
                            className="w-full h-48 object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <span className={`absolute top-2 left-2 text-[11px] font-black px-2 py-0.5 rounded-full border backdrop-blur-md ${
                            s.isArPhoto
                              ? 'bg-purple-950/85 text-purple-200 border-purple-400/50'
                              : 'bg-emerald-950/85 text-emerald-200 border-emerald-400/50'
                          }`}>
                            {s.isArPhoto ? '🔮 AR 홀로그램 스냅샷' : '📸 포토스팟 단체사진'}
                          </span>
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <span className="text-white text-xs font-bold bg-black/60 px-3 py-1 rounded-full border border-white/20">
                              🔍 크게 보기
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <p className="text-[14px] font-bold text-white truncate">
                            "{s.photoCaption || '우리 조 인증사진'}"
                          </p>
                          {(s.arPraiseNote || s.arSynergyChoice) && (
                            <div className="bg-purple-950/30 border border-purple-500/25 rounded-lg p-2 text-[12px] text-purple-200 space-y-0.5">
                              {s.arPraiseNote && (
                                <p className="truncate">💬 <strong>칭찬:</strong> {s.arPraiseNote}</p>
                              )}
                              {s.arSynergyChoice && (
                                <p className="truncate">⚖️ <strong>밸런스:</strong> {s.arSynergyChoice}</p>
                              )}
                            </div>
                          )}
                          <div className="flex justify-between items-center text-[12.5px] text-slate-400">
                            <span>투표 행사: <strong className="text-purple-300">{myVotedTeams.length}/2표</strong></span>
                            <span>{s.submittedAt ? new Date(s.submittedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}</span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="p-10 text-center space-y-2 bg-black/20 flex-1 flex flex-col items-center justify-center">
                        <div className="w-12 h-12 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-xl text-slate-500">
                          {currentMode === 'indoor' ? '🔮' : '📷'}
                        </div>
                        <p className="text-[14px] text-slate-400 font-medium">
                          {currentMode === 'indoor' ? 'AR 홀로그램 스냅샷 대기 중' : '사진 촬영 및 업로드 대기 중'}
                        </p>
                        <p className="text-[12.5px] text-slate-500">
                          {currentMode === 'indoor'
                            ? '실내 미션 2 (웹 AR 3단계) 스냅샷 저장 시 즉시 반영됩니다.'
                            : '단체사진 또는 웹 AR 스냅샷 업로드 시 즉시 반영됩니다.'}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: 관리자 실시간 긴급 공지 발송 패널 */}
        {activeTab === 'broadcast' && (
          <div className="space-y-4">
            {/* 현재 활성 공지 상태 */}
            <div className="bg-[#1A2235] border border-emerald-500/30 rounded-2xl p-4 space-y-2 shadow-xl">
              <div className="flex items-center justify-between">
                <span className="text-[14px] font-bold text-emerald-400 flex items-center gap-1.5">
                  📢 실시간 브로드캐스트 공지 센터
                </span>
                <span className={`text-[12.5px] font-bold px-2.5 py-0.5 rounded-full ${
                  currentBroadcast && currentBroadcast.active
                    ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                    : 'bg-white/10 text-slate-400'
                }`}>
                  {currentBroadcast && currentBroadcast.active ? '🟢 송출 중' : '⚪ 송출 없음'}
                </span>
              </div>
              <p className="text-[14px] text-slate-300 leading-relaxed">
                공지를 발송하면 모든 참가자의 스마트폰 상단에 <strong>실시간 알림 팝업</strong>이 즉시 나타납니다.
              </p>

              {currentBroadcast && currentBroadcast.active && (
                <div className="bg-black/40 border border-emerald-500/30 rounded-xl p-3 space-y-1 mt-2">
                  <div className="flex justify-between items-center text-[13.5px]">
                    <span className="text-emerald-400 font-bold">현재 화면에 노출 중인 내용:</span>
                    <span className="text-slate-400 text-[12.5px]">{new Date(currentBroadcast.timestamp).toLocaleTimeString('ko-KR')}</span>
                  </div>
                  {currentBroadcast.title && (
                    <strong className="text-white text-[15px] block">{currentBroadcast.title}</strong>
                  )}
                  <p className="text-slate-200 text-[14px]">{currentBroadcast.message}</p>
                  <div className="pt-2 flex justify-end">
                    <button
                      onClick={handleClearBroadcast}
                      className="px-3 py-1 bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-300 text-[13.5px] font-bold rounded-lg transition-all"
                    >
                      🗑️ 현재 공지 내리기 (삭제)
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 원클릭 프리셋 버튼 모음 */}
            <div className="bg-[#1A2235] border border-white/10 rounded-2xl p-4 space-y-2.5 shadow-xl">
              <span className="text-[14px] font-bold text-slate-300 block">
                ⚡ 빠른 공지 프리셋 (1-Click 전송)
              </span>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => handleSendBroadcast({
                    title: IS_PILOT_MODE
                      ? '📸 14:20 LG인화원 강의장 최종 집결 안내'
                      : '📸 16:30 세븐일레븐 앞 공터 최종 집결 안내',
                    message: IS_PILOT_MODE
                      ? '트레킹 종료 후 14시 20분까지 LG인화원 강의장으로 최종 집결해 주시기 바랍니다. 집결 완료 후 STEP 4 단체사진 투표 및 Q2 퀴즈가 진행됩니다!'
                      : '트레킹 종료 후 16시 30분까지 세븐일레븐 앞 공터로 최종 집결해 주시기 바랍니다. 집결 완료 후 STEP 4 실시간 단체사진 투표가 진행됩니다!',
                    type: 'photo',
                  })}
                  className="w-full p-3 bg-emerald-950/40 hover:bg-emerald-900/50 border border-emerald-500/40 rounded-xl text-left flex items-center justify-between text-slate-200 text-[14px] transition-all"
                >
                  <span>
                    📸 <strong>[최종집결]</strong> {IS_PILOT_MODE ? '14:20' : '16:30'} {IS_PILOT_MODE ? 'LG인화원 강의장' : '세븐일레븐 앞 공터'} 최종 집결
                  </span>
                  <span className="text-[12.5px] bg-emerald-500 text-slate-950 px-2 py-0.5 rounded font-bold">즉시 발송</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSendBroadcast({
                    title: '⏰ 트레킹 마감 15분 전 안내',
                    message: IS_PILOT_MODE
                      ? '트레킹 미션 종료 15분 전입니다. 14시 20분까지 최종 집결지인 LG인화원 강의장으로 안전하게 복귀해 주시기 바랍니다.'
                      : '트레킹 미션 종료 15분 전입니다. 16시 30분까지 최종 집결지인 세븐일레븐 앞 공터로 안전하게 복귀해 주시기 바랍니다.',
                    type: 'urgent',
                  })}
                  className="w-full p-3 bg-red-950/40 hover:bg-red-900/50 border border-red-500/40 rounded-xl text-left flex items-center justify-between text-slate-200 text-[14px] transition-all"
                >
                  <span>
                    ⏰ <strong>[마감 15분 전]</strong> {IS_PILOT_MODE ? '14:20' : '16:30'} {IS_PILOT_MODE ? 'LG인화원 강의장' : '세븐일레븐 앞 공터'} 복귀
                  </span>
                  <span className="text-[12.5px] bg-red-500 text-white px-2 py-0.5 rounded font-bold">즉시 발송</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSendBroadcast({
                    title: '🗳️ STEP 4 단체사진 투표 오픈 안내',
                    message: IS_PILOT_MODE
                      ? 'STEP 4 단체사진 투표(조당 2표)와 Q2 LG인화원 퀴즈가 오픈되었습니다! 지금 앱에서 참여해 조별 점수를 획득하세요.'
                      : 'STEP 4 실시간 단체사진 투표(조당 2표)가 오픈되었습니다! 지금 앱에서 최고의 단체사진에 투표해 주세요.',
                    type: 'dinner',
                  })}
                  className="w-full p-3 bg-amber-950/40 hover:bg-amber-900/50 border border-amber-500/40 rounded-xl text-left flex items-center justify-between text-slate-200 text-[14px] transition-all"
                >
                  <span>🗳️ <strong>[STEP 4 오픈]</strong> 실시간 단체사진 투표 참여 안내</span>
                  <span className="text-[12.5px] bg-amber-500 text-slate-950 px-2 py-0.5 rounded font-bold">즉시 발송</span>
                </button>
              </div>
            </div>

            {/* 직접 작성 폼 */}
            <div className="bg-[#1A2235] border border-white/10 rounded-2xl p-4 space-y-3 shadow-xl">
              <span className="text-[14px] font-bold text-slate-300 block">
                ✍️ 공지 직접 작성
              </span>

              <div className="space-y-2">
                <div>
                  <label className="text-[13.5px] text-slate-400 block mb-1">공지 분류</label>
                  <select
                    value={broadcastType}
                    onChange={e => setBroadcastType(e.target.value as any)}
                    className="w-full bg-black/40 border border-white/10 rounded-xl p-2.5 text-[14px] text-white focus:outline-none focus:border-red-500"
                  >
                    <option value="info">📢 일반 알림 (하늘색)</option>
                    <option value="photo">📸 단체사진 (초록색)</option>
                    <option value="dinner">🍽️ 저녁 만찬/퀴즈 (주황색)</option>
                    <option value="urgent">⚡ 긴급 공지 (빨간색)</option>
                  </select>
                </div>

                <div>
                  <label className="text-[13.5px] text-slate-400 block mb-1">제목 (선택사항)</label>
                  <input
                    type="text"
                    value={broadcastTitle}
                    onChange={e => setBroadcastTitle(e.target.value)}
                    placeholder="예: [운영본부] 긴급 안내"
                    className="w-full bg-black/40 border border-white/10 rounded-xl p-2.5 text-[14px] text-white placeholder-slate-600 focus:outline-none focus:border-red-500"
                  />
                </div>

                <div>
                  <label className="text-[13.5px] text-slate-400 block mb-1">공지 본문 (필수)</label>
                  <textarea
                    value={broadcastMessage}
                    onChange={e => setBroadcastMessage(e.target.value)}
                    rows={3}
                    placeholder="참가자들에게 전달할 내용을 입력하세요."
                    className="w-full bg-black/40 border border-white/10 rounded-xl p-2.5 text-[14px] text-white placeholder-slate-600 focus:outline-none focus:border-red-500"
                  />
                </div>

                <button
                  type="button"
                  disabled={isSendingBroadcast || !broadcastMessage.trim()}
                  onClick={() => handleSendBroadcast()}
                  className="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 disabled:opacity-40 text-white font-bold text-[15px] rounded-xl shadow-lg active:scale-98 transition-all flex items-center justify-center gap-2"
                >
                  <span>🚀 전체 참가자에게 실시간 전송</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: 나의 정보 4문항 전체 목록 */}
        {activeTab === 'myInfoList' && (
          <div className="space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="이름 또는 조 검색"
                className="flex-1 bg-[#1A2235] border border-white/10 rounded-xl px-3 py-2 text-[14px] text-white placeholder-slate-600"
              />
              <button
                onClick={handleExportMyInfoCSV}
                className="px-3 py-2 bg-red-500 hover:bg-red-600 text-white text-[14px] font-bold rounded-xl whitespace-nowrap shadow"
              >
                CSV 받기
              </button>
            </div>

            <div className="space-y-2.5">
              {filteredParticipants.map(p => {
                const info = p.myInfo || {};
                return (
                  <div key={p.id} className="bg-[#1A2235] border border-white/8 rounded-2xl p-3.5 space-y-2">
                    <div className="flex justify-between items-center">
                      <div>
                        <strong className="text-[16px] text-white">{p.name || '미등록'}</strong>
                        <span className="text-[13.5px] text-slate-400 ml-2">
                          ({p.company || ''} · {p.teamName || p.teamId || ''})
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-1 text-[13.5px] text-slate-300 bg-black/30 p-2.5 rounded-xl">
                      <p>• <strong>1. 취미/관심사:</strong> {info['q1_passion'] || p.truth1 || '-'}</p>
                      <p>• <strong>2. 3년 버킷리스트:</strong> {info['q3_bucketList'] || '-'}</p>
                      <p>• <strong>3. 원하는 다른 직업:</strong> {info['q4_dreamJob'] || p.lie || '-'}</p>
                      <p>• <strong>4. 의외의 사실:</strong> {info['q5_unexpectedFact'] || p.truth2 || '-'}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 6: 조별 미션 · 스토리 통합 현황 (실외 / 실내 / 하이브리드 완벽 대응 & 중복 제로) */}
        {activeTab === 'peopleQuest' && (
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between bg-[#1A2235] border border-white/10 rounded-2xl p-4 gap-3 shadow-xl">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[15.5px] font-black text-white">
                    {currentModeMeta.missionHeaderTitle}
                  </span>
                  <span className={`text-[11.5px] px-2.5 py-0.5 rounded-full border font-bold ${currentModeMeta.colorClass}`}>
                    {currentModeMeta.badge}
                  </span>
                </div>
                <p className="text-[13.5px] text-slate-300">
                  {currentModeMeta.missionHeaderDesc}
                </p>
              </div>
              <button
                onClick={handleExportPeopleQuestCSV}
                className="px-4 py-2.5 bg-gradient-to-r from-red-600 to-orange-500 hover:from-red-500 hover:to-orange-400 text-white text-[13.5px] font-black rounded-xl whitespace-nowrap shadow-lg flex-shrink-0 flex items-center gap-1.5"
              >
                <span>📥</span>
                <span>조별 {currentModeMeta.missionTabLabel} 통합 CSV 받기</span>
              </button>
            </div>

            <div className="space-y-3">
              {WORKSHOP_TEAMS.map(team => {
                const s = getTeamUnifiedSummary(team.id);
                const showIndoorStepBlock =
                  currentMode === 'indoor' ||
                  currentMode === 'hybrid' ||
                  eventConfig.enableStepMission ||
                  s.hasAnyStepData;
                const showIndoorArBlock =
                  currentMode === 'indoor' ||
                  currentMode === 'hybrid' ||
                  eventConfig.enableArMission ||
                  s.hasAnyArData;

                return (
                  <div key={team.id} className="bg-[#1A2235] border border-white/10 rounded-2xl p-4 space-y-3 shadow-lg">
                    {/* 카드 상단: 조 이름 & 모드별 진행 상태 배지 */}
                    <div className="flex flex-wrap justify-between items-center gap-2 border-b border-white/10 pb-2.5">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-black text-white shadow"
                          style={{ background: team.color }}
                        >
                          {team.shortCode}
                        </span>
                        <strong className="text-[16px] text-white">{team.emoji} {team.name}</strong>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`text-[12px] font-bold px-2.5 py-0.5 rounded-full border ${
                          s.isPqDone
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                            : s.pqStatus === 'draft'
                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                            : 'bg-white/5 text-slate-400 border-white/10'
                        }`}>
                          👑 동료추천: {s.isPqDone ? '✓ 제출완료' : s.pqStatus === 'draft' ? '작성중' : '대기'}
                        </span>

                        {showIndoorStepBlock && (
                          <span className={`text-[12px] font-bold px-2.5 py-0.5 rounded-full border ${
                            s.stepCompleted
                              ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                              : s.hasAnyStepData
                              ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                              : 'bg-white/5 text-slate-400 border-white/10'
                          }`}>
                            👟 스텝&토크: {s.stepCompleted ? '✓ 3단계 완주' : `${s.totalSteps}/${s.stepTarget}보`}
                          </span>
                        )}

                        {showIndoorArBlock && (
                          <span className={`text-[12px] font-bold px-2.5 py-0.5 rounded-full border ${
                            s.arCompleted
                              ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                              : s.hasAnyArData
                              ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                              : 'bg-white/5 text-slate-400 border-white/10'
                          }`}>
                            🔮 웹AR: {s.arCompleted ? '✓ 3/3 완료' : `${s.arCapturedCount}/3 캡처`}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* 섹션 1: 최고의 스토리 동료 추천 (실외 미션 1 / 실내 Gate 3 공통 통합, 중복 없음) */}
                    <div className="bg-black/35 border border-amber-500/25 rounded-xl p-3 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[12.5px] font-black text-amber-400">
                          👑 최고의 스토리 동료 추천 {currentMode === 'indoor' ? '(실내 Gate 3 연동)' : ''}
                        </span>
                        {s.recTopic && (
                          <span className="text-[11.5px] bg-amber-500/15 text-amber-200 px-2 py-0.5 rounded-md border border-amber-500/30 font-bold">
                            주제: {s.recTopic}
                          </span>
                        )}
                      </div>

                      {s.recPersonName ? (
                        <div className="space-y-1 text-[14px]">
                          <p className="text-white font-bold">
                            추천 대상자: <span className="text-amber-300">{s.recPersonName} 님</span>
                            {s.recPersonCompany ? <span className="text-slate-400 text-[13px] font-normal"> ({s.recPersonCompany})</span> : null}
                          </p>
                          <p className="text-slate-200 text-[13.5px] bg-white/5 p-2.5 rounded-lg border border-white/5 leading-relaxed">
                            "{s.recReason || '추천 사유 없음'}"
                          </p>
                        </div>
                      ) : (
                        <p className="text-[13px] text-slate-500 italic">
                          아직 추천 동료 및 스토리가 제출되지 않았습니다.
                        </p>
                      )}
                    </div>

                    {/* 섹션 2: 실내 미션 1 (3단계 스텝 & 토크 게이트 상세: 공통점 · 강점 · 슬로건) */}
                    {showIndoorStepBlock && (
                      <div className="bg-cyan-950/25 border border-cyan-500/30 rounded-xl p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[12.5px] font-black text-cyan-300">
                            👟 실내 미션 1 · 스텝 & 토크 3단계 시너지 게이트
                          </span>
                          <span className="text-[12px] font-bold text-cyan-200">
                            누적 걸음: {s.totalSteps.toLocaleString()} / {s.stepTarget.toLocaleString()}보
                          </span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[13px]">
                          <div className="bg-black/40 border border-white/5 rounded-lg p-2.5">
                            <span className="text-[11.5px] text-cyan-400 font-bold block mb-0.5">
                              Gate 1 · 우리 조원 공통점
                            </span>
                            <p className="text-white font-medium">
                              {s.gate1Answer || <span className="text-slate-500 italic">(미입력)</span>}
                            </p>
                          </div>
                          <div className="bg-black/40 border border-white/5 rounded-lg p-2.5">
                            <span className="text-[11.5px] text-cyan-400 font-bold block mb-0.5">
                              Gate 2 · 우리 조 강점 키워드 & 이유
                            </span>
                            <p className="text-white font-medium">
                              {s.gate2Keyword || s.gate2Reason ? (
                                <>
                                  {s.gate2Keyword && (
                                    <span className="inline-block bg-cyan-500/20 text-cyan-200 text-[11px] font-black px-1.5 py-0.5 rounded mr-1">
                                      {s.gate2Keyword}
                                    </span>
                                  )}
                                  <span>{s.gate2Reason}</span>
                                </>
                              ) : (
                                <span className="text-slate-500 italic">(미입력)</span>
                              )}
                            </p>
                          </div>
                          <div className="bg-black/40 border border-white/5 rounded-lg p-2.5">
                            <span className="text-[11.5px] text-cyan-400 font-bold block mb-0.5">
                              Gate 3 · 원팀 한 줄 슬로건
                            </span>
                            <p className="text-white font-medium">
                              {s.gate3Slogan ? `"${s.gate3Slogan}"` : <span className="text-slate-500 italic">(미입력)</span>}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 섹션 3: 실내 미션 2 (웹 AR 360° 가치 캡처 상세: 칭찬 릴레이 · 시너지 밸런스) */}
                    {showIndoorArBlock && (
                      <div className="bg-purple-950/25 border border-purple-500/30 rounded-xl p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[12.5px] font-black text-purple-300">
                            🔮 실내 미션 2 · 웹 AR 360° 가치 캡처 & 홀로그램 스냅샷
                          </span>
                          <span className="text-[12px] font-bold text-purple-200">
                            봉인 해제: {s.arCapturedCount} / 3단계
                          </span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[13px]">
                          <div className="bg-black/40 border border-white/5 rounded-lg p-2.5">
                            <span className="text-[11.5px] text-purple-400 font-bold block mb-0.5">
                              1단계(60°) · 조원 칭찬 릴레이
                            </span>
                            <p className="text-white font-medium">
                              {s.arPraiseNote || <span className="text-slate-500 italic">(미입력)</span>}
                            </p>
                          </div>
                          <div className="bg-black/40 border border-white/5 rounded-lg p-2.5">
                            <span className="text-[11.5px] text-purple-400 font-bold block mb-0.5">
                              2단계(180°) · 팀 시너지 밸런스 선택
                            </span>
                            <p className="text-white font-medium">
                              {s.arSynergyChoice || <span className="text-slate-500 italic">(미선택)</span>}
                            </p>
                          </div>
                          <div className="bg-black/40 border border-white/5 rounded-lg p-2.5">
                            <span className="text-[11.5px] text-purple-400 font-bold block mb-0.5">
                              3단계(300°) · 홀로그램 스냅샷 캡션
                            </span>
                            <p className="text-white font-medium">
                              {s.photoCaption ? `"${s.photoCaption}"` : <span className="text-slate-500 italic">(미촬영)</span>}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 하단 메타 정보 & 제출 해제 버튼 */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[12px] text-slate-400">
                      <span>
                        {s.submittedBy
                          ? `최근 작성자: ${s.submittedBy}${s.submittedAt ? ` (${new Date(s.submittedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})` : ''}`
                          : '아직 제출 기록이 없습니다.'}
                      </span>
                      {s.isPqDone && (
                        <button
                          onClick={() => handleResetPeopleQuest(team.id)}
                          className="text-[12.5px] text-slate-400 hover:text-red-400 underline"
                        >
                          동료 추천 제출 취소 및 수정 허용
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

      </div>

      {/* 테마가든 사진 확대 모달 */}
      {adminZoomPhotoUrl && (
        <div
          onClick={() => setAdminZoomPhotoUrl(null)}
          className="fixed inset-0 z-[9999] bg-black/95 flex items-center justify-center p-4 animate-fade-in"
        >
          <div className="relative max-w-4xl w-full max-h-[90vh] flex flex-col items-center">
            <img
              src={adminZoomPhotoUrl}
              alt="확대 사진"
              className="max-w-full max-h-[82vh] object-contain rounded-2xl shadow-2xl border border-white/20"
            />
            <button
              onClick={() => setAdminZoomPhotoUrl(null)}
              className="mt-3 px-6 py-2 bg-white/20 hover:bg-white/30 text-white rounded-full text-xs font-bold transition-all"
            >
              닫기 ✕
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminScreen;

import {
  WORKSHOP_TEAMS,
  PEOPLE_QUEST_POINTS_PER_MEMBER,
  THEME_GARDEN_MISSION,
  PRE_REGISTERED_PARTICIPANTS,
  PHOTO_VOTE_POINTS_PER_VOTE,
  IS_PILOT_MODE,
  YEONKANG_WRAPUP_QUIZ_OPTIONS,
  WRAPUP_QUIZ_ITEMS,
  WRAPUP_QUIZ_WRONG_PENALTY,
  YEONKANG_WRAPUP_QUIZ_POINTS_PER_ITEM,
  LIVE_EVENT_CONFIG,
} from '../config/workshopConfig';
import type { Team } from '../types';

/** (LG인화원) STEP 1 연습 Quiz 정답 시 조별 점수 */
export const PRACTICE_QUIZ_POINTS = 50;

export interface IndividualItem {
  id: string;
  name: string;
  team: string;
  teamId: string;
  company: string;
  pts: number;
  missions: number;
  emoji: string;
  rank: number;
}

export interface CurrentUserContext {
  name: string | null;
  company: string | null;
  teamId: string | null;
  answeredQuizIds?: string[];
  isPeopleQuestSubmitted?: boolean;
  isThemeGardenSubmitted?: boolean;
}

const EMOJIS = ['🔥', '💡', '🤝', '⚖️', '🏆', '🌟', '💪', '🎯'];

/**
 * 조 식별자(ID) 정규화 유틸리티
 * '1조', '1', 'team1', 'team_1' 등 어떤 형태의 입력도 항상 'team1'~'team6'으로 표준화
 */
export function normalizeTeamId(raw: string | undefined | null): string {
  if (!raw) return 'team1';
  const str = String(raw).trim().toLowerCase();
  if (str === 'team1' || str === '1조' || str === '1' || str === 'team_1') return 'team1';
  if (str === 'team2' || str === '2조' || str === '2' || str === 'team_2') return 'team2';
  if (str === 'team3' || str === '3조' || str === '3' || str === 'team_3') return 'team3';
  if (str === 'team4' || str === '4조' || str === '4' || str === 'team_4') return 'team4';
  if (str === 'team5' || str === '5조' || str === '5' || str === 'team_5') return 'team5';
  if (str === 'team6' || str === '6조' || str === '6' || str === 'team_6') return 'team6';
  if (str === 'team7' || str === '7조' || str === '7' || str === 'team_7') return 'team7';
  if (str === 'team8' || str === '8조' || str === '8' || str === 'team_8') return 'team8';
  const found = WORKSHOP_TEAMS.find(t => t.id === str || t.name === str || t.shortCode === str);
  return found ? found.id : 'team1';
}

/**
 * Firebase RTDB 키로 안전하게 사용할 수 있도록 특수문자 및 공백을 정규화
 * 금지 문자: . # $ [ ] / ( ) 및 공백
 */
export function sanitizeFirebaseKey(raw: string | undefined | null): string {
  if (!raw) return 'anonymous';
  return String(raw).trim().replace(/[.#$[\]/()]/g, '_').replace(/\s+/g, '_');
}

export function createParticipantId(name: string | undefined | null, company?: string | undefined | null): string {
  const cleanName = sanitizeFirebaseKey(name || '익명');
  const cleanComp = company && String(company).trim() ? sanitizeFirebaseKey(company) : '';
  return cleanComp ? `${cleanName}_${cleanComp}` : cleanName;
}

/**
 * 특정 조의 People Quest가 제출 완료(submitted)되었는지 안전하게 판별
 */
export function isPqSubmittedForTeam(
  teamId: string | undefined | null,
  peopleQuestsData: Record<string, any> = {}
): boolean {
  if (!teamId || !peopleQuestsData || typeof peopleQuestsData !== 'object') return false;
  const targetNorm = normalizeTeamId(teamId);

  if (peopleQuestsData[targetNorm]?.status === 'submitted') return true;
  if (peopleQuestsData[teamId]?.status === 'submitted') return true;

  for (const [key, val] of Object.entries(peopleQuestsData)) {
    if (!val || typeof val !== 'object') continue;
    if (val.status === 'submitted') {
      if (normalizeTeamId(key) === targetNorm) return true;
      if (val.teamId && normalizeTeamId(val.teamId) === targetNorm) return true;
      if (val.teamName && normalizeTeamId(val.teamName) === targetNorm) return true;
    }
  }
  return false;
}

/**
 * 특정 조의 테마가든 단체사진이 제출 완료되었는지 판별
 */
export function isThemeGardenDoneForTeam(
  teamId: string | undefined | null,
  themeGardenPhotosData: Record<string, any> = {}
): boolean {
  if (!teamId || !themeGardenPhotosData || typeof themeGardenPhotosData !== 'object') return false;
  const targetNorm = normalizeTeamId(teamId);

  if (themeGardenPhotosData[targetNorm]?.photoUrl || themeGardenPhotosData[targetNorm]?.status === 'submitted') return true;
  if (themeGardenPhotosData[teamId]?.photoUrl || themeGardenPhotosData[teamId]?.status === 'submitted') return true;

  for (const [key, val] of Object.entries(themeGardenPhotosData)) {
    if (!val || typeof val !== 'object') continue;
    if (val.photoUrl || val.status === 'submitted') {
      if (normalizeTeamId(key) === targetNorm) return true;
      if (val.teamId && normalizeTeamId(val.teamId) === targetNorm) return true;
      if (val.teamName && normalizeTeamId(val.teamName) === targetNorm) return true;
    }
  }
  return false;
}

/**
 * 블록 1: 특정 조의 실내 스텝 & 토크 릴레이(3단계 시너지 게이트) 미션 완료 여부 판별
 */
export function isStepMissionDoneForTeam(
  teamId: string | undefined | null,
  stepMissionsData: Record<string, any> = {}
): boolean {
  if (!teamId || !stepMissionsData || typeof stepMissionsData !== 'object') return false;
  const targetNorm = normalizeTeamId(teamId);

  const rec = stepMissionsData[targetNorm] || stepMissionsData[teamId];
  if (rec && rec.completed === true) {
    return true;
  }

  for (const [key, val] of Object.entries(stepMissionsData)) {
    if (!val || typeof val !== 'object') continue;
    if (normalizeTeamId(key) === targetNorm || (val.teamId && normalizeTeamId(val.teamId) === targetNorm)) {
      if (val.completed === true) return true;
    }
  }
  return false;
}

/**
 * 블록 2: 특정 조의 웹 AR 360° 가치 캡처 & 홀로그램 스냅샷 미션 완료 여부 판별
 */
export function isArMissionDoneForTeam(
  teamId: string | undefined | null,
  arMissionsData: Record<string, any> = {}
): boolean {
  if (!teamId || !arMissionsData || typeof arMissionsData !== 'object') return false;
  const targetNorm = normalizeTeamId(teamId);

  const rec = arMissionsData[targetNorm] || arMissionsData[teamId];
  if (rec && rec.completed === true) {
    return true;
  }

  for (const [key, val] of Object.entries(arMissionsData)) {
    if (!val || typeof val !== 'object') continue;
    if (normalizeTeamId(key) === targetNorm || (val.teamId && normalizeTeamId(val.teamId) === targetNorm)) {
      if (val.completed === true) return true;
    }
  }
  return false;
}

/**
 * 특정 조의 People Quest 데이터를 안전하게 획득
 */
export function getPqForTeam(
  teamId: string | undefined | null,
  peopleQuestsData: Record<string, any> = {}
): any | null {
  if (!teamId || !peopleQuestsData || typeof peopleQuestsData !== 'object') return null;
  const targetNorm = normalizeTeamId(teamId);

  if (peopleQuestsData[targetNorm]) return peopleQuestsData[targetNorm];
  if (peopleQuestsData[teamId]) return peopleQuestsData[teamId];

  for (const [key, val] of Object.entries(peopleQuestsData)) {
    if (!val || typeof val !== 'object') continue;
    if (
      normalizeTeamId(key) === targetNorm ||
      (val.teamId && normalizeTeamId(val.teamId) === targetNorm) ||
      (val.teamName && normalizeTeamId(val.teamName) === targetNorm)
    ) {
      return val;
    }
  }
  return null;
}

/**
 * STEP 4 단체사진 투표 기록에서 특정 조가 선택한 최대 2개 조 ID 배열을 안전하게 추출
 * (하위 호환성: votedTeamIds 배열 또는 기존 단일 votedTeamId 모두 지원)
 */
export function getVotedTeamIdsFromVoteRecord(voteRec: any): string[] {
  if (!voteRec || typeof voteRec !== 'object') return [];
  if (Array.isArray(voteRec.votedTeamIds)) {
    const unique = Array.from(
      new Set(
        voteRec.votedTeamIds
          .filter(Boolean)
          .map((id: string) => normalizeTeamId(id))
      )
    );
    return unique.slice(0, 2);
  }
  if (voteRec.votedTeamId) {
    return [normalizeTeamId(voteRec.votedTeamId)];
  }
  return [];
}

/**
 * 전체 photoVotes 맵에서 각 조별 득표 수 집계
 */
export function calculatePhotoVoteCounts(photoVotesData: Record<string, any> = {}): Record<string, number> {
  const counts: Record<string, number> = {};
  WORKSHOP_TEAMS.forEach(t => {
    counts[t.id] = 0;
  });

  if (!photoVotesData || typeof photoVotesData !== 'object') return counts;

  Object.values(photoVotesData).forEach((voteRec: any) => {
    const targets = getVotedTeamIdsFromVoteRecord(voteRec);
    targets.forEach((targetTeamId) => {
      counts[targetTeamId] = (counts[targetTeamId] || 0) + 1;
    });
  });

  return counts;
}

/**
 * LG인화원 파일럿 STEP 4 Q2 퀴즈 점수 계산 (개당 50pt, 모두 정답, 최대 7개 = 350pt)
 */
export function getWrapupQuizScoreForTeam(
  teamId: string | undefined | null,
  wrapupQuizData: Record<string, any> = {}
): { selectedCount: number; points: number; completed: boolean; selectedItems: string[] } {
  if (!teamId || !wrapupQuizData || typeof wrapupQuizData !== 'object') {
    return { selectedCount: 0, points: 0, completed: false, selectedItems: [] };
  }
  const targetNorm = normalizeTeamId(teamId);
  const rec = wrapupQuizData[targetNorm] || wrapupQuizData[teamId];
  if (!rec || typeof rec !== 'object') {
    return { selectedCount: 0, points: 0, completed: false, selectedItems: [] };
  }
  const items = Array.isArray(rec.selectedItems) ? rec.selectedItems : [];
  const uniqueItems = (Array.from(new Set(items.filter(Boolean))) as string[])
    .filter(t => YEONKANG_WRAPUP_QUIZ_OPTIONS.includes(t));
  const count = uniqueItems.length;
  return {
    selectedCount: count,
    points: calcWrapupQuizPoints(uniqueItems),
    completed: !!rec.completed || count > 0,
    selectedItems: uniqueItems,
  };
}

/** Q2 점수: 정답 선택 +50pt, 오답 선택 -감점 (최소 0점) */
export function calcWrapupQuizPoints(selected: string[]): number {
  let pts = 0;
  for (const t of selected) {
    const item = WRAPUP_QUIZ_ITEMS.find(i => i.text === t);
    if (!item) continue;
    pts += item.correct ? YEONKANG_WRAPUP_QUIZ_POINTS_PER_ITEM : -WRAPUP_QUIZ_WRONG_PENALTY;
  }
  return Math.max(0, pts);
}

/**
 * 📚 과목별 학습 토의 점수 (모든 과목 누적)
 * - 조별 토의 캔버스 최종 제출: +learningCanvasPoints (과목당)
 * - 타 조로부터 받은 공감 스탬프 1개당: +learningStampPoints
 * - learningDisplay === 'off' 이면 0점
 */
export function getLearningScoreForTeam(
  teamId: string | undefined | null,
  learningData: Record<string, any> = {}
): { points: number; canvasSubmittedCount: number; stampsReceived: number } {
  const empty = { points: 0, canvasSubmittedCount: 0, stampsReceived: 0 };
  if (!teamId || !learningData || typeof learningData !== 'object') return empty;
  if (!LIVE_EVENT_CONFIG.learningDisplay || LIVE_EVENT_CONFIG.learningDisplay === 'off') return empty;
  const target = normalizeTeamId(teamId);
  const canvasPts = Number(LIVE_EVENT_CONFIG.learningCanvasPoints) || 0;
  const stampPts = Number(LIVE_EVENT_CONFIG.learningStampPoints) || 0;

  let canvasSubmittedCount = 0;
  let stampsReceived = 0;
  Object.values(learningData).forEach((subj: any) => {
    if (!subj || typeof subj !== 'object') return;
    if (subj.canvas?.[target]?.status === 'submitted') canvasSubmittedCount += 1;
    Object.entries(subj.votes || {}).forEach(([voter, v]: [string, any]) => {
      if (!v || normalizeTeamId(voter) === target) return;
      if (v.insight && normalizeTeamId(v.insight) === target) stampsReceived += 1;
      if (v.action && normalizeTeamId(v.action) === target) stampsReceived += 1;
    });
  });

  return {
    points: canvasSubmittedCount * canvasPts + stampsReceived * stampPts,
    canvasSubmittedCount,
    stampsReceived,
  };
}

/**
 * 대시보드, 실시간 순위(리더보드), 관리자 화면 모두에 100% 동일한 점수를 보장하는 통합 계산 엔진
 *
 * [조별 점수 규칙]
 * 1. 최고의 스토리 동료 추천 완료 시: +100pt
 * 2. 조별 단체사진 업로드 완료 시: +100pt
 * 3. STEP 4 단체사진 투표 득표 시: 1표당 +200pt (조당 최대 2표 행사 가능)
 * 4. (LG인화원 파일럿 전용) STEP 4 Q2 퀴즈: 선택 개당 +50pt (7개 모두 정답, 최대 +350pt)
 */
export function calculateLeaderboardData(
  participantsData: Record<string, any> = {},
  peopleQuestsData: Record<string, any> = {},
  currentUser?: CurrentUserContext,
  themeGardenPhotosData: Record<string, any> = {},
  photoVotesData: Record<string, any> = {},
  wrapupQuizData: Record<string, any> = {},
  tutorialsData: Record<string, any> = {},
  stepMissionsData: Record<string, any> = {},
  arMissionsData: Record<string, any> = {},
  learningData: Record<string, any> = {}
): {
  individuals: IndividualItem[];
  teams: Team[];
} {
  const listMap = new Map<string, IndividualItem>();
  const normalizedMyTeamId = normalizeTeamId(currentUser?.teamId);

  const calcMemberMissionScore = (pTeamId: string, extraPqDone = false) => {
    const isIndoorMode = LIVE_EVENT_CONFIG.step2Mode === 'indoor';
    const rawPqDone =
      isPqSubmittedForTeam(pTeamId, peopleQuestsData) ||
      extraPqDone ||
      (pTeamId === normalizedMyTeamId && !!currentUser?.isPeopleQuestSubmitted);
    const rawThemeDone =
      isThemeGardenDoneForTeam(pTeamId, themeGardenPhotosData) ||
      (pTeamId === normalizedMyTeamId && !!currentUser?.isThemeGardenSubmitted);

    const isStepDone =
      (isIndoorMode || LIVE_EVENT_CONFIG.enableStepMission) &&
      isStepMissionDoneForTeam(pTeamId, stepMissionsData);
    const stepPoints = isStepDone ? Number(LIVE_EVENT_CONFIG.stepMissionPoints) || 100 : 0;

    const isArDone =
      (isIndoorMode || LIVE_EVENT_CONFIG.enableArMission) &&
      isArMissionDoneForTeam(pTeamId, arMissionsData);
    const arPoints = isArDone ? Number(LIVE_EVENT_CONFIG.arMissionPoints) || 100 : 0;

    const outdoorPqDone = !isIndoorMode && rawPqDone;
    const outdoorThemeDone = !isIndoorMode && rawThemeDone;

    const pts =
      (outdoorPqDone ? PEOPLE_QUEST_POINTS_PER_MEMBER : 0) +
      (outdoorThemeDone ? THEME_GARDEN_MISSION.pointsPerMember : 0) +
      stepPoints +
      arPoints;
    const missions =
      (outdoorPqDone ? 1 : 0) +
      (outdoorThemeDone ? 1 : 0) +
      (isStepDone ? 1 : 0) +
      (isArDone ? 1 : 0);

    return { pts, missions };
  };

  // 1. 사전 등록 명단이 있을 경우 초기화
  PRE_REGISTERED_PARTICIPANTS.forEach((p, i) => {
    const pTeamId = normalizeTeamId(p.teamId);
    const { pts, missions } = calcMemberMissionScore(pTeamId);
    const uniqueKey = p.id || `${p.name.trim()}_${p.company || ''}_${pTeamId}`.replace(/\s/g, '_');

    listMap.set(uniqueKey, {
      id: p.id,
      name: p.name.trim(),
      team: WORKSHOP_TEAMS.find(t => t.id === pTeamId)?.name ?? '1조',
      teamId: pTeamId,
      company: p.company,
      pts,
      missions,
      emoji: EMOJIS[i % EMOJIS.length],
      rank: 1,
    });
  });

  // 2. Firebase RTDB 실제 참여자 데이터 집계
  if (participantsData && typeof participantsData === 'object') {
    Object.values(participantsData).forEach((p: any, idx: number) => {
      if (!p || !p.name) return;
      const trimmedName = String(p.name).trim();
      const pTeamId = normalizeTeamId(p.teamId);
      const teamConfig = WORKSHOP_TEAMS.find(t => t.id === pTeamId);

      const { pts: totalPts, missions: totalMissions } = calcMemberMissionScore(
        pTeamId,
        p.peopleQuestCompleted === true
      );
      const uniqueKey = p.id ? sanitizeFirebaseKey(p.id) : createParticipantId(trimmedName, p.company);

      listMap.set(uniqueKey, {
        id: uniqueKey,
        name: trimmedName,
        team: teamConfig?.name ?? '1조',
        teamId: pTeamId,
        company: p.company || '',
        pts: totalPts,
        missions: totalMissions,
        emoji: EMOJIS[idx % EMOJIS.length],
        rank: 1,
      });
    });
  }

  // 3. 현재 로그인된 사용자가 RTDB에 아직 반영 전인 경우(즉시 반영)
  if (currentUser?.name && currentUser.name.trim()) {
    const myTrimmedName = currentUser.name.trim();
    const myUniqueKey = createParticipantId(myTrimmedName, currentUser.company);
    const existing = listMap.get(myUniqueKey) || Array.from(listMap.values()).find(ind => ind.name === myTrimmedName && ind.company === (currentUser.company || ''));
    const teamConfig = WORKSHOP_TEAMS.find(t => t.id === normalizedMyTeamId);

    if (!existing) {
      const { pts: totalPts, missions: totalMissions } = calcMemberMissionScore(normalizedMyTeamId);

      listMap.set(myUniqueKey, {
        id: myUniqueKey,
        name: myTrimmedName,
        team: teamConfig?.name ?? '1조',
        teamId: normalizedMyTeamId,
        company: currentUser.company || '',
        pts: totalPts,
        missions: totalMissions,
        emoji: '🔥',
        rank: 1,
      });
    }
  }

  // 4. 개인 기여 순위 정렬
  const individuals = Array.from(listMap.values())
    .sort((a, b) => b.pts - a.pts || a.name.localeCompare(b.name))
    .map((item, idx) => ({
      ...item,
      rank: idx + 1,
    }));

  // 5. 6개 조 순위 및 총점 산출 (미션당 100pt + 단체사진 투표 득표당 200pt)
  const photoVoteCounts = calculatePhotoVoteCounts(photoVotesData);

  const teams: Team[] = WORKSHOP_TEAMS.map((teamConfig) => {
    const teamMembers = individuals.filter((ind) => ind.teamId === teamConfig.id);
    const isPqDone = isPqSubmittedForTeam(teamConfig.id, peopleQuestsData) || (teamConfig.id === normalizedMyTeamId && !!currentUser?.isPeopleQuestSubmitted);
    const isThemeDone = isThemeGardenDoneForTeam(teamConfig.id, themeGardenPhotosData) || (teamConfig.id === normalizedMyTeamId && !!currentUser?.isThemeGardenSubmitted);

    const voteCount = photoVoteCounts[teamConfig.id] || 0;
    const voteBonusPoints = voteCount * PHOTO_VOTE_POINTS_PER_VOTE;
    const wrapupQuizInfo = getWrapupQuizScoreForTeam(teamConfig.id, wrapupQuizData);

    const tutorialRec = tutorialsData?.[teamConfig.id];
    const practiceQuizPoints =
      tutorialRec?.completed && tutorialRec?.isCorrect !== false
        ? PRACTICE_QUIZ_POINTS
        : 0;

    const isIndoorMode = LIVE_EVENT_CONFIG.step2Mode === 'indoor';

    const isStepDone =
      (isIndoorMode || LIVE_EVENT_CONFIG.enableStepMission) &&
      isStepMissionDoneForTeam(teamConfig.id, stepMissionsData);
    const stepPoints = isStepDone
      ? Number(LIVE_EVENT_CONFIG.stepMissionPoints) || 100
      : 0;

    const isArDone =
      (isIndoorMode || LIVE_EVENT_CONFIG.enableArMission) &&
      isArMissionDoneForTeam(teamConfig.id, arMissionsData);
    const arPoints = isArDone
      ? Number(LIVE_EVENT_CONFIG.arMissionPoints) || 100
      : 0;

    // 스텝&토크 릴레이가 동료추천과 통합되어 있으므로 중복 가산 방지
    const outdoorPqDone = !isIndoorMode && !LIVE_EVENT_CONFIG.enableStepMission && isPqDone;
    const outdoorThemeDone = !isIndoorMode && isThemeDone;

    const learningInfo = getLearningScoreForTeam(teamConfig.id, learningData);

    const teamScore =
      (outdoorPqDone ? PEOPLE_QUEST_POINTS_PER_MEMBER : 0) +
      (outdoorThemeDone ? THEME_GARDEN_MISSION.pointsPerMember : 0) +
      stepPoints +
      arPoints +
      voteBonusPoints +
      wrapupQuizInfo.points +
      practiceQuizPoints +
      learningInfo.points;
    const completedCount =
      (outdoorPqDone ? 1 : 0) +
      (outdoorThemeDone ? 1 : 0) +
      (isStepDone ? 1 : 0) +
      (isArDone ? 1 : 0) +
      learningInfo.canvasSubmittedCount;
    const totalActiveMissions = isIndoorMode
      ? 2
      : 2 +
        (LIVE_EVENT_CONFIG.enableStepMission ? 1 : 0) +
        (LIVE_EVENT_CONFIG.enableArMission ? 1 : 0);

    return {
      id: teamConfig.id,
      name: teamConfig.name,
      shortCode: teamConfig.shortCode,
      color: teamConfig.color,
      score: teamScore,
      missionsCompleted: completedCount,
      memberCount: teamMembers.length,
      totalMissions: totalActiveMissions,
      lastActivity: new Date(),
      status: 'active' as const,
      rank: 1,
    };
  })
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .map((team, idx) => ({
      ...team,
      rank: idx + 1,
    }));

  return { individuals, teams };
}

// ─────────────────────────────────────────────────────────────────
// 🏆 5일 과정 일간 점수(DAY 1~5) & 5일 종합 점수 통합 계산 엔진
// ─────────────────────────────────────────────────────────────────
import { YEONKANG_GPS_TREASURES, SHORTFORM_VOTE_POINTS, type ProgramDay } from '../config/fiveDayConfig';

export interface DailyAdjustmentEntry {
  id: string;
  delta: number;
  reason: string;
  createdAt: string;
}

export interface TeamFiveDayBreakdown {
  teamId: string;
  day1: number; // 팀빌딩: 그라운드룰/튜토리얼 + 운영진 보너스/감점
  day2: number; // Credo 퀴즈 R1 + 연강원 GPS 보물찾기 6스팟 + 운영진 보너스/감점
  day3: number; // Credo 퀴즈 R2 + 최고의 동료 스토리 추천 + 운영진 보너스/감점
  day4: number; // 단체사진 제출 + 포토 콘테스트 득표 + Wrap-up 퀴즈 + 운영진 보너스/감점
  day5: number; // Credo 숏폼 출품(+100pt) + 숏폼 투표 득표(+200pt/표) + 운영진 보너스/감점
  adjByDay: Record<ProgramDay, number>;
  adjTotal: number;
  learning: number; // 과목별 학습 토의 보너스
  total: number;
}

export function getDailyAdjustmentsList(
  dailyAdjustments: any,
  day: ProgramDay,
  teamId: string
): DailyAdjustmentEntry[] {
  const raw = dailyAdjustments?.[`day${day}`]?.[teamId];
  if (!raw || typeof raw !== 'object') return [];
  const entries = Array.isArray(raw) ? raw : Object.values(raw);
  return entries
    .filter((e: any) => e && typeof e === 'object' && typeof e.delta === 'number')
    .map((e: any, idx: number) => ({
      id: String(e.id || idx),
      delta: Number(e.delta) || 0,
      reason: String(e.reason || ''),
      createdAt: String(e.createdAt || ''),
    }));
}

export function calculateFiveDayScores(rawSessionData: any = {}): {
  byTeam: Record<string, TeamFiveDayBreakdown>;
  getTeamsForView: (mode: 'daily' | 'total', day: ProgramDay, baseTeams: Team[]) => Team[];
} {
  const data = rawSessionData && typeof rawSessionData === 'object' ? rawSessionData : {};
  const photoVoteCounts = calculatePhotoVoteCounts(data.photoVotes || {});

  // 5일차 숏폼 투표 집계 (자기 조 제외 최대 2표)
  const shortformVoteCounts: Record<string, number> = {};
  WORKSHOP_TEAMS.forEach(t => { shortformVoteCounts[t.id] = 0; });
  if (data.shortformVotes && typeof data.shortformVotes === 'object') {
    Object.entries(data.shortformVotes).forEach(([voterKey, rec]: [string, any]) => {
      const voterTeam = normalizeTeamId(voterKey);
      const targets = getVotedTeamIdsFromVoteRecord(rec);
      targets.forEach(tid => {
        if (tid !== voterTeam) {
          shortformVoteCounts[tid] = (shortformVoteCounts[tid] || 0) + 1;
        }
      });
    });
  }

  const byTeam: Record<string, TeamFiveDayBreakdown> = {};

  WORKSHOP_TEAMS.forEach(wt => {
    const tid = wt.id;

    // 일차별 운영진 특별 보너스 / 감점 합산
    const adjByDay: Record<ProgramDay, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    ([1, 2, 3, 4, 5] as ProgramDay[]).forEach(d => {
      const list = getDailyAdjustmentsList(data.dailyAdjustments, d, tid);
      adjByDay[d] = list.reduce((sum, item) => sum + item.delta, 0);
    });
    const adjTotal = adjByDay[1] + adjByDay[2] + adjByDay[3] + adjByDay[4] + adjByDay[5];

    // DAY 1: 그라운드룰/튜토리얼(100) + 운영진 보너스/감점
    const d1Tutorial = data.tutorials?.[tid]?.completed || data.groundRules?.[tid] ? 100 : 0;
    const day1 = Math.max(0, d1Tutorial + adjByDay[1]);

    // DAY 2: Credo 퀴즈 Round 1 + 연강원 GPS 보물찾기 6스팟 + 운영진 보너스/감점
    const r1Rec = data.credoQuizzes?.round1?.[tid];
    const d2Quiz = Number(r1Rec?.score) || 0;
    const gpsTeam = data.gpsTreasures?.[tid] || {};
    const d2Gps = YEONKANG_GPS_TREASURES.reduce((acc, spot) => {
      return acc + (gpsTeam[spot.id]?.found ? spot.points : 0);
    }, 0);
    const day2 = Math.max(0, d2Quiz + d2Gps + adjByDay[2]);

    // DAY 3: Credo 퀴즈 Round 2 + 최고의 동료 스토리 추천(100) + 운영진 보너스/감점
    const r2Rec = data.credoQuizzes?.round2?.[tid];
    const d3Quiz = Number(r2Rec?.score) || 0;
    const d3Story =
      isPqSubmittedForTeam(tid, data.peopleQuest || {}) || isStepMissionDoneForTeam(tid, data.stepMissions || {})
        ? 100
        : 0;
    const day3 = Math.max(0, d3Quiz + d3Story + adjByDay[3]);

    // DAY 4: 단체사진 제출(+100) + 포토 투표 득표(+200/표) + Wrap-up 퀴즈 + 운영진 보너스/감점
    const d4Photo = isThemeGardenDoneForTeam(tid, data.themeGardenPhotos || {}) ? 100 : 0;
    const d4Votes = (photoVoteCounts[tid] || 0) * PHOTO_VOTE_POINTS_PER_VOTE;
    const d4Wrapup = getWrapupQuizScoreForTeam(tid, data.wrapupQuizzes || {}).points;
    const day4 = Math.max(0, d4Photo + d4Votes + d4Wrapup + adjByDay[4]);

    // DAY 5: 숏폼 썸네일 출품(+100) + 숏폼 투표 득표(+200/표) + 운영진 보너스/감점
    const d5Submit = data.shortforms?.[tid]?.title ? 100 : 0;
    const d5Votes = (shortformVoteCounts[tid] || 0) * SHORTFORM_VOTE_POINTS;
    const day5 = Math.max(0, d5Submit + d5Votes + adjByDay[5]);

    // 학습 토의 보너스
    const learning = getLearningScoreForTeam(tid, data.learning || {}).points;

    byTeam[tid] = {
      teamId: tid,
      day1,
      day2,
      day3,
      day4,
      day5,
      adjByDay,
      adjTotal,
      learning,
      total: day1 + day2 + day3 + day4 + day5 + learning,
    };
  });

  const getTeamsForView = (mode: 'daily' | 'total', day: ProgramDay, baseTeams: Team[]): Team[] => {
    const key = (`day${day}` as 'day1' | 'day2' | 'day3' | 'day4' | 'day5');
    const list = baseTeams.map(t => {
      const b = byTeam[t.id];
      const sc = b ? (mode === 'daily' ? b[key] : b.total) : t.score;
      return { ...t, score: sc };
    });
    list.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
    let currentRank = 1;
    return list.map((t, idx) => {
      if (idx > 0 && t.score < list[idx - 1].score) currentRank = idx + 1;
      return { ...t, rank: currentRank };
    });
  };

  return { byTeam, getTeamsForView };
}

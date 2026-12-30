export type ProgramDay = 1 | 2 | 3 | 4 | 5;

export interface GpsTreasureTarget {
  id: string;
  name: string;
  emoji: string;
  points: number;
  lat: number;
  lng: number;
  radiusMeters: number;
  bypassDistance?: boolean;
  hint: string;
}

/**
 * 📍 두산연강원 실제 GPS 보물찾기 스팟 6곳 (DAY 2 메인 연동)
 * - 30m 이내 근접 시 카메라 촬영 버튼 활성화 (두산 무궁화는 체험용 거리제한 해제)
 */
export const YEONKANG_GPS_TREASURES: GpsTreasureTarget[] = [
  {
    id: 'dusanhibiscus',
    name: '두산 무궁화',
    emoji: '🌺',
    points: 150,
    lat: 37.542577,
    lng: 127.149285,
    radiusMeters: 30,
    bypassDistance: true,
    hint: '연강원 본관 앞 상징 무궁화 (체험용 바로 촬영 가능)',
  },
  {
    id: 'pear',
    name: '배나무',
    emoji: '🍐',
    points: 100,
    lat: 37.542698,
    lng: 127.150787,
    radiusMeters: 30,
    hint: '연강원 산책로 동쪽 과수 구역 배나무',
  },
  {
    id: 'persimmon',
    name: '감나무',
    emoji: '🍊',
    points: 100,
    lat: 37.541608,
    lng: 127.152408,
    radiusMeters: 30,
    hint: '저수지 너머 남동쪽 언덕길 감나무',
  },
  {
    id: 'blueberry',
    name: '블루베리',
    emoji: '🫐',
    points: 100,
    lat: 37.541951,
    lng: 127.15133,
    radiusMeters: 30,
    hint: '두산 저수지 산책로 인근 블루베리 밭',
  },
  {
    id: 'aralia',
    name: '두릅나무',
    emoji: '🌿',
    points: 100,
    lat: 37.543243,
    lng: 127.15017,
    radiusMeters: 30,
    hint: '북쪽 숲길 초입 두릅나무 군락',
  },
  {
    id: 'prayerhouse',
    name: '기도원',
    emoji: '⛪',
    points: 150,
    lat: 37.543406,
    lng: 127.149597,
    radiusMeters: 30,
    hint: '연강원 북측 언덕 위 기도원 앞',
  },
];

export interface DayMeta {
  day: ProgramDay;
  label: string;
  shortTitle: string;
  subtitle: string;
  awardTitle: string;
  emoji: string;
  pinPos: { left: string; top: string };
}

export const FIVE_DAY_META: DayMeta[] = [
  {
    day: 1,
    label: 'DAY 1',
    shortTitle: '팀빌딩 & 결성',
    subtitle: '1시간 팀빌딩 · 우리 조 결성 & 그라운드룰 서약',
    awardTitle: 'DAY 1 베스트 팀워크상',
    emoji: '🏕️',
    pinPos: { left: '31%', top: '67%' },
  },
  {
    day: 2,
    label: 'DAY 2',
    shortTitle: 'Credo 퀴즈 ① · 보물찾기',
    subtitle: '오전 Credo 퀴즈 1라운드 + 연강원 GPS 보물찾기',
    awardTitle: 'DAY 2 크레도 퀴즈 & 탐험상',
    emoji: '📍',
    pinPos: { left: '50%', top: '52%' },
  },
  {
    day: 3,
    label: 'DAY 3',
    shortTitle: 'Credo 퀴즈 ② · 동료 추천',
    subtitle: '오전 Credo 퀴즈 2라운드 + 최고의 동료 스토리 추천',
    awardTitle: 'DAY 3 크레도 & 베스트 스토리상',
    emoji: '💬',
    pinPos: { left: '77%', top: '44%' },
  },
  {
    day: 4,
    label: 'DAY 4',
    shortTitle: '단체사진 투표',
    subtitle: '연강원 단체사진 제출 + 실시간 포토 콘테스트',
    awardTitle: 'DAY 4 포토제닉 대상',
    emoji: '📸',
    pinPos: { left: '30%', top: '36%' },
  },
  {
    day: 5,
    label: 'DAY 5',
    shortTitle: 'Credo 숏폼 어워즈',
    subtitle: '3시간 Credo 숏폼 제작 + 최종 영상 투표 & 종합 시상',
    awardTitle: 'DAY 5 숏폼 대상 & 5일 종합 우승',
    emoji: '🎬',
    pinPos: { left: '67%', top: '21%' },
  },
];

export interface CredoQuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  points: number;
}

/** 📘 DAY 2 오전: 두산 Credo 퀴즈 Round 1 (조 대표 제출 · 문항당 50pt) */
export const CREDO_QUIZ_ROUND1: CredoQuizQuestion[] = [
  {
    id: 'r1_q1',
    question: '두산의 핵심 철학이자 인재 육성 의지를 가장 잘 나타내는 대표 슬로건은?',
    options: ['① 기술이 미래다', '② 사람이 미래다', '③ 속도가 미래다', '④ 자본이 미래다'],
    correctIndex: 1,
    explanation: '두산은 사람에 대한 믿음과 성장을 최우선 가치로 삼는 "사람이 미래다" 철학을 실천합니다.',
    points: 50,
  },
  {
    id: 'r1_q2',
    question: '두산 Credo에서 구성원 간 서로 존중하고 신뢰하며 하나 되어 협력하는 가치를 무엇이라 할까요?',
    options: ['① 인화 (Inhwa)', '② 독주 (Solo)', '③ 방관 (Passivity)', '④ 경쟁 (Rivalry)'],
    correctIndex: 0,
    explanation: '인화(Inhwa)는 진정한 팀워크와 상호 존중을 바탕으로 시너지를 창출하는 두산의 핵심 가치입니다.',
    points: 50,
  },
  {
    id: 'r1_q3',
    question: '2022년 새롭게 개편된 두산 CI 공식 브랜드 블루 컬러의 명칭은?',
    options: ['① 미드나잇 블루', '② 인데버 블루 (Endeavour Blue)', '③ 파스텔 블루', '④ 네이비 블루'],
    correctIndex: 1,
    explanation: '인데버 블루(#005EB8)는 두산의 끊임없는 도전 정신과 밝은 미래를 향한 역동적 의지를 상징합니다.',
    points: 50,
  },
  {
    id: 'r1_q4',
    question: '두산 Credo가 지향하는 "열린 소통"의 올바른 실천 모습은?',
    options: [
      '① 직급이 높은 사람의 의견만 수용한다',
      '② 지위와 상관없이 사실과 논리에 기반해 자유롭게 의견을 나눈다',
      '③ 반대 의견은 회의가 끝난 뒤 개인적으로만 말한다',
      '④ 문제가 생겨도 조용히 넘어간다',
    ],
    correctIndex: 1,
    explanation: '열린 소통은 직급과 부서의 벽을 넘어 투명하고 건설적으로 토론하는 두산의 일하는 방식입니다.',
    points: 50,
  },
  {
    id: 'r1_q5',
    question: '두산 Credo에서 "고객 중심"의 의미로 가장 적절한 것은?',
    options: [
      '① 단기 매출만 극대화하는 것',
      '② 고객의 숨은 니즈까지 먼저 파악해 기대를 뛰어넘는 가치를 제공하는 것',
      '③ 고객 요청이 있을 때만 수동적으로 대응하는 것',
      '④ 내부 편의에 맞춰 서비스를 제한하는 것',
    ],
    correctIndex: 1,
    explanation: '고객의 입장에서 먼저 생각하고 지속 가능한 신뢰와 가치를 창출하는 것이 두산의 고객 중심입니다.',
    points: 50,
  },
];

/** 📗 DAY 3 오전: 두산 Credo 퀴즈 Round 2 (조 대표 제출 · 문항당 50pt) */
export const CREDO_QUIZ_ROUND2: CredoQuizQuestion[] = [
  {
    id: 'r2_q1',
    question: '두산 Credo에서 "도전과 혁신"을 실천하는 태도로 가장 옳은 것은?',
    options: [
      '① 실패가 두려워 기존 방식만 고수한다',
      '② 높은 목표를 세우고 실패를 배움의 기회로 삼아 끊임없이 개선한다',
      '③ 남들이 검증한 뒤 가장 늦게 따라간다',
      '④ 주어진 일만 최소한으로 처리한다',
    ],
    correctIndex: 1,
    explanation: '안주하지 않고 더 높은 기준에 도전하며 학습과 혁신을 이어가는 것이 두산의 성장 동력입니다.',
    points: 50,
  },
  {
    id: 'r2_q2',
    question: '두산의 모든 사업장과 교육 현장에서 어떤 성과보다 우선되어야 하는 절대 가치는?',
    options: ['① 속도', '② 안전 (Safety)', '③ 원가 절감', '④ 화려함'],
    correctIndex: 1,
    explanation: '안전은 그 무엇과도 타협할 수 없는 두산의 최우선 기본 원칙입니다.',
    points: 50,
  },
  {
    id: 'r2_q3',
    question: '두산이 추구하는 "사회적 책임과 지속가능성"과 가장 거리가 먼 것은?',
    options: [
      '① 친환경 클린에너지 기술 혁신',
      '② 공정하고 투명한 윤리경영 실천',
      '③ 지역사회와 함께 성장하는 상생 활동',
      '④ 단기 이익을 위해 환경·윤리 기준을 무시하는 것',
    ],
    correctIndex: 3,
    explanation: '두산은 클린에너지·윤리경영·사회공헌을 통해 다음 세대를 위한 지속 가능한 미래를 만듭니다.',
    points: 50,
  },
  {
    id: 'r2_q4',
    question: '두산에서 말하는 "인재의 성장"을 위해 리더와 구성원이 함께 실천해야 할 모습은?',
    options: [
      '① 스스로 학습하고 동료에게 건설적 피드백을 나누며 함께 성장한다',
      '② 업무 노하우를 혼자만 알고 공유하지 않는다',
      '③ 교육은 신입사원에게만 필요하다고 생각한다',
      '④ 실수를 숨기고 원인을 분석하지 않는다',
    ],
    correctIndex: 0,
    explanation: '끊임없는 자기계발과 코칭·피드백 문화가 두산의 인재 육성 핵심입니다.',
    points: 50,
  },
  {
    id: 'r2_q5',
    question: '오늘 오후 진행되는 "두산 팀 올림픽"에서 Credo 가치를 가장 잘 보여주는 팀은?',
    options: [
      '① 승리에만 집착해 동료를 탓하는 팀',
      '② 안전을 지키며 서로 응원하고 전략을 맞춰 끝까지 즐기는 팀',
      '③ 일부 인원만 참여하고 나머지는 구경하는 팀',
      '④ 규칙을 무시하고 편법을 쓰는 팀',
    ],
    correctIndex: 1,
    explanation: '안전·인화·도전이 어우러질 때 진정한 두산 팀워크가 완성됩니다!',
    points: 50,
  },
];

export interface OlympicEventConfig {
  id: string;
  name: string;
  emoji: string;
}

export const DEFAULT_OLYMPIC_EVENTS: OlympicEventConfig[] = [
  { id: 'ev1', name: '1종목 · 협동 릴레이', emoji: '🏃' },
  { id: 'ev2', name: '2종목 · 단체 줄넘기', emoji: '🪢' },
  { id: 'ev3', name: '3종목 · 몸으로 말해요', emoji: '🤸' },
  { id: 'ev4', name: '4종목 · 파이널 팀 챌린지', emoji: '🔥' },
];

export const CREDO_VALUE_TAGS = [
  '인화 (Inhwa)',
  '사람이 미래다',
  '도전과 혁신',
  '열린 소통',
  '안전 최우선',
  '고객 중심',
] as const;

export const SHORTFORM_VOTE_POINTS = 200; // 숏폼 1표당 +200pt

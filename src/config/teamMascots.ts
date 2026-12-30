export interface TeamMascot {
  teamId: string;
  emoji: string;
  name: string;
  accent: string;
  softBg: string;
  cheerText: string;
}

export const TEAM_MASCOTS: Record<string, TeamMascot> = {
  team1: {
    teamId: 'team1',
    emoji: '🦊',
    name: '열정 폭스',
    accent: '#005EB8',
    softBg: '#E6F1FC',
    cheerText: '지금 도전!',
  },
  team2: {
    teamId: 'team2',
    emoji: '🐧',
    name: '스마트 펭귄',
    accent: '#00A3E0',
    softBg: '#E0F5FD',
    cheerText: '가보자고!',
  },
  team3: {
    teamId: 'team3',
    emoji: '🐱',
    name: '럭키 캣',
    accent: '#00A859',
    softBg: '#E3F8EE',
    cheerText: '우리 조 최고!',
  },
  team4: {
    teamId: 'team4',
    emoji: '🐻',
    name: '든든 베어',
    accent: '#B45309',
    softBg: '#FEF3C7',
    cheerText: '함께 완주!',
  },
  team5: {
    teamId: 'team5',
    emoji: '🐶',
    name: '에너지 퍼피',
    accent: '#0284C7',
    softBg: '#E0F2FE',
    cheerText: '시너지 UP!',
  },
  team6: {
    teamId: 'team6',
    emoji: '🐰',
    name: '해피 래빗',
    accent: '#EC4899',
    softBg: '#FCE7F3',
    cheerText: '점프 업!',
  },
};

export function getTeamMascot(teamId?: string | null): TeamMascot {
  if (!teamId) return TEAM_MASCOTS.team1;
  return TEAM_MASCOTS[teamId] || TEAM_MASCOTS.team1;
}

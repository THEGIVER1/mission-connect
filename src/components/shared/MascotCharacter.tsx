import React from 'react';
import { getTeamMascot } from '../../config/teamMascots';
import foxImg from '../../assets/mascots/team1-fox.png';
import penguinImg from '../../assets/mascots/team2-penguin.png';
import catImg from '../../assets/mascots/team3-cat.png';
import bearImg from '../../assets/mascots/team4-bear.png';
import puppyImg from '../../assets/mascots/team5-puppy.png';
import rabbitImg from '../../assets/mascots/team6-rabbit.png';

const MASCOT_IMAGES: Record<string, string> = {
  team1: foxImg,
  team2: penguinImg,
  team3: catImg,
  team4: bearImg,
  team5: puppyImg,
  team6: rabbitImg,
};

interface Props {
  teamId?: string | null;
  size?: number;
  className?: string;
}

/**
 * 🐾 두산연강원 전용 3D 탐험대 전신 캐릭터 컴포넌트
 * - 두산 인데버 블루(#005EB8) & 그린 스카프를 착용한 6개 조 3D 마스코트
 */
export const MascotCharacter: React.FC<Props> = ({ teamId, size = 56, className = '' }) => {
  const m = getTeamMascot(teamId);
  const src = MASCOT_IMAGES[m.teamId] || foxImg;

  return (
    <img
      src={src}
      alt={m.name}
      width={size}
      height={size}
      draggable={false}
      style={{ width: size, height: size }}
      className={`object-contain select-none pointer-events-none drop-shadow-[0_4px_6px_rgba(0,94,184,0.22)] ${className}`}
    />
  );
};

import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../../store/useAppStore';
import { WebArTreasureModal } from '../missions/WebArTreasureModal';

const ARScreen: React.FC = () => {
  const navigate = useNavigate();
  const myTeam = useAppStore((s) => s.myTeam);
  const participantName = useAppStore((s) => s.participantName);

  return (
    <WebArTreasureModal
      isOpen={true}
      onClose={() => navigate('/')}
      teamId={myTeam?.id || 'team1'}
      participantName={participantName}
    />
  );
};

export default ARScreen;

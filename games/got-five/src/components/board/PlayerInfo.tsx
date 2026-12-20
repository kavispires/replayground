/**
 * PlayerInfo component: displays player status, certainty, and badges
 */

import { CircleCheck } from 'lucide-react';
import type React from 'react';
import { getSlotCertainties } from '../../engine/bots/deduction';
import type { Player } from '../../engine/types';
import { PlayerStatus } from '../../engine/types';
import { Tag, type TagColor } from '../common/Tag';
import './PlayerInfo.css';

interface PlayerInfoProps {
  player: Player;
  isCurrentPlayer?: boolean;
}

const PlayerInfo: React.FC<PlayerInfoProps> = ({ player, isCurrentPlayer = false }) => {
  const certainties = getSlotCertainties(player.deductionMatrix);
  const overallCertainty = (certainties.reduce((a, b) => a + b, 0) / 5) * 100;

  const getStatusColor = (): TagColor => {
    switch (player.status) {
      case PlayerStatus.ACTIVE:
        return 'blue';
      case PlayerStatus.ELIMINATED:
        return 'red';
      case PlayerStatus.WINNER:
        return 'gold';
      default:
        return 'default';
    }
  };

  const getStatusLabel = (): string => {
    switch (player.status) {
      case PlayerStatus.ACTIVE:
        return 'Active';
      case PlayerStatus.ELIMINATED:
        return 'Eliminated';
      case PlayerStatus.WINNER:
        return 'Winner';
      default:
        return 'Unknown';
    }
  };

  return (
    <div className={`player-info ${isCurrentPlayer ? 'current-player' : ''}`}>
      <div className="-mx-1 flex flex-wrap items-center justify-between gap-y-2">
        <div className="w-full px-1 min-[576px]:w-2/3">
          <div className="flex w-full flex-col gap-2">
            <div>
              <strong className="player-name">{player.name}</strong>
              {player.isBot && <span className="bot-badge">(Bot)</span>}
            </div>
            <div>
              <Tag color={getStatusColor()}>{getStatusLabel()}</Tag>
            </div>
          </div>
        </div>

        <div className="w-full px-1 min-[576px]:w-1/3">
          <div className="mb-1 text-black/45 text-sm">Certainty</div>
          <div className="text-base text-black/88">
            {overallCertainty.toFixed(0)}
            <span className="ms-1">%</span>
          </div>
        </div>
      </div>

      {/* Slot certainties visualization */}
      <div className="slot-certainties">
        {certainties.map((cert, idx) => (
          <div key={idx} className="slot-certainty-bar">
            <div className="slot-label">Slot {idx + 1}</div>
            <CertaintyBar
              percent={Math.round(cert * 100)}
              color={cert >= 0.8 ? '#389e0d' : cert >= 0.5 ? '#d48806' : '#1677ff'}
            />
          </div>
        ))}
      </div>
    </div>
  );
};

const CertaintyBar: React.FC<{ percent: number; color: string }> = ({ percent, color }) => (
  <div
    className="flex items-center gap-1 leading-none"
    role="progressbar"
    aria-valuenow={percent}
    aria-valuemin={0}
    aria-valuemax={100}
  >
    <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-black/6">
      <div
        className="h-full rounded-full transition-[width] duration-300"
        style={{ width: `${percent}%`, background: color }}
      />
    </div>
    {percent >= 100 ? (
      <CircleCheck size={12} className="shrink-0 text-[#52c41a]" aria-hidden="true" />
    ) : (
      <span className="shrink-0 text-[#334155] text-[10px]">{percent}%</span>
    )}
  </div>
);

export default PlayerInfo;

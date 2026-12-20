/**
 * ActionModal: modal for selecting action (Sort/Compare) when clicking a tile
 */

import clsx from 'clsx';
import type React from 'react';
import { useId, useState } from 'react';
import { useGameStore } from '../../engine/store';
import type { Tile } from '../../engine/types';
import { ActionType } from '../../engine/types';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';
import { Tag } from '../common/Tag';
import { message } from '../common/toast';

interface ActionModalProps {
  open: boolean;
  onClose: () => void;
  tile: Tile;
}

const ActionModal: React.FC<ActionModalProps> = ({ open, onClose, tile }) => {
  const submitAction = useGameStore((state) => state.submitAction);
  const currentPlayerId = useGameStore((state) => state.currentPlayerId);
  const currentPlayer = useGameStore((state) =>
    state.players.find((player) => player.id === state.currentPlayerId),
  );

  const [actionType, setActionType] = useState<ActionType>(ActionType.SORT);
  const [targetSlot, setTargetSlot] = useState<number | undefined>();
  const slotSelectId = useId();

  const handleSubmit = () => {
    if (!tile) {
      message.error('No tile selected');
      return;
    }

    if (actionType === ActionType.SORT) {
      submitAction(currentPlayerId, ActionType.SORT, tile);
      message.success(`Asked about sorting tile ${tile.number}`);
    } else {
      // COMPARE
      if (targetSlot === undefined) {
        message.error('Please select a slot');
        return;
      }
      // For now, just submit the action
      // In the actual game, we'd need to enhance the store to handle specific player targets
      submitAction(currentPlayerId, ActionType.COMPARE, tile, targetSlot);
      message.success(`Asked about comparing tile ${tile.number} to slot ${targetSlot + 1}`);
    }
    onClose();
  };

  const selectedSlotTile = targetSlot === undefined ? undefined : currentPlayer?.rack[targetSlot];

  return (
    <Modal
      title={`Ask about Tile ${tile.number}`}
      open={open}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={handleSubmit}>
            Submit
          </Button>
        </>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          handleSubmit();
        }}
      >
        {/* Action Type Selection */}
        <fieldset className="mb-6">
          <legend className={LABEL_CLASS}>Action Type</legend>
          <div className="flex flex-col gap-3">
            {ACTION_OPTIONS.map((option) => (
              <label key={option.value} className="flex cursor-pointer items-start gap-2">
                <input
                  type="radio"
                  name="action-type"
                  className="mt-1 size-4 cursor-pointer accent-[#1890ff]"
                  value={option.value}
                  checked={actionType === option.value}
                  onChange={() => {
                    setActionType(option.value);
                    setTargetSlot(undefined); // Reset slot when changing action
                  }}
                />
                <span>
                  <strong>{option.label}</strong>
                  <span className="mt-0.5 block text-[#666] text-xs">{option.description}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <hr className={DIVIDER_CLASS} />

        {/* Additional options based on action type */}
        {actionType === ActionType.COMPARE && (
          <div className="mb-6">
            <label htmlFor={slotSelectId} className={LABEL_CLASS}>
              Select slot to compare
            </label>
            <div className="flex items-center gap-2">
              <select
                id={slotSelectId}
                className={clsx(
                  'h-8 w-full cursor-pointer rounded-md border border-[#d9d9d9] bg-white px-[11px] text-sm transition-colors hover:border-[#1890ff] focus:border-[#1890ff] focus:outline-none',
                  targetSlot === undefined ? 'text-black/25' : 'text-black/88',
                )}
                value={targetSlot ?? ''}
                onChange={(event) => setTargetSlot(Number(event.target.value))}
              >
                <option value="" disabled>
                  Which slot on your rack?
                </option>
                {Array.from({ length: 5 }).map((_, idx) => (
                  <option key={idx} value={idx} className="text-black/88">
                    Slot {idx + 1}
                    {currentPlayer?.rack[idx] ? ` · ${capitalize(currentPlayer.rack[idx].color)}` : ''}
                  </option>
                ))}
              </select>
              {selectedSlotTile && (
                <Tag color={selectedSlotTile.color}>{capitalize(selectedSlotTile.color)}</Tag>
              )}
            </div>
          </div>
        )}

        {/* Tile info preview */}
        {actionType === ActionType.COMPARE && <hr className={DIVIDER_CLASS} />}
        <div className="rounded bg-[#f5f5f5] p-3 text-center">
          <p className="m-0">
            <strong>Tile: {tile.number}</strong> ({tile.color}, {tile.dotCount} dot
            {tile.dotCount > 1 ? 's' : ''})
          </p>
        </div>
      </form>
    </Modal>
  );
};

const LABEL_CLASS = "mb-2 block text-sm text-black/88 before:me-1 before:text-[#ff4d4f] before:content-['*']";
const DIVIDER_CLASS = 'my-6 border-black/6 border-t';

const ACTION_OPTIONS = [
  {
    value: ActionType.SORT,
    label: 'Sort',
    description: 'Ask: Where does this tile sort into my rack?',
  },
  {
    value: ActionType.COMPARE,
    label: 'Compare',
    description: 'Ask: Does your tile in slot X have the same dot count?',
  },
];

export default ActionModal;

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

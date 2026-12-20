/**
 * DeductionSheet component: 5 rows x 60 columns grid for manual deduction tracking
 */

import React, { useState } from 'react';
import { getDotCountForTileNumber } from '../../engine/bots/deduction';
import { getColorForTileNumber } from '../../engine/core/deck';
import type { Color, DeductionMatrix, Turn } from '../../engine/types';
import { Button } from '../common/Button';
import { Card } from '../common/Card';
import { Tag, type TagColor } from '../common/Tag';
import './DeductionSheet.css';

interface DeductionSheetProps {
  matrix: DeductionMatrix;
  turns?: Turn[];
  guessMode?: boolean;
  slotColors?: Color[];
  onMatrixChange?: (newMatrix: DeductionMatrix) => void;
  onGuessSubmit?: (numbers: number[]) => void;
}

const DeductionSheet: React.FC<DeductionSheetProps> = ({
  matrix,
  turns = [],
  guessMode = false,
  slotColors = [],
  onMatrixChange,
  onGuessSubmit,
}) => {
  const [expanded, setExpanded] = useState(true);
  const [guessNumbers, setGuessNumbers] = useState<number[]>([]);
  const crossedOutNumbers = getCrossedOutNumbers(matrix);
  const guessSlot = guessNumbers.length;

  const isAvailableForSlot = (tileNumber: number, slot: number): boolean => {
    const color = slotColors[slot];
    return !crossedOutNumbers.has(tileNumber) && (!color || getColorForTileNumber(tileNumber) === color);
  };

  const handleGuessNumber = (tileNumber: number) => {
    if (!guessMode || !isAvailableForSlot(tileNumber, guessSlot)) return;
    if (guessNumbers.includes(tileNumber)) {
      setGuessNumbers(guessNumbers.filter((number) => number !== tileNumber));
      return;
    }
    if (guessNumbers.length < 5) {
      setGuessNumbers([...guessNumbers, tileNumber]);
    }
  };

  const handleToggleNumber = (tileNumber: number) => {
    const newMatrix = new Map(matrix);
    const isCrossedOut = crossedOutNumbers.has(tileNumber);
    for (let slot = 0; slot < 5; slot += 1) {
      const possibilities = new Set(newMatrix.get(slot) || new Set<number>());
      const matchesKnownColor = !slotColors[slot] || getColorForTileNumber(tileNumber) === slotColors[slot];
      if (isCrossedOut && matchesKnownColor) {
        possibilities.add(tileNumber);
      } else {
        possibilities.delete(tileNumber);
      }
      newMatrix.set(slot, possibilities);
    }

    onMatrixChange?.(newMatrix);
  };

  const getSlotSummary = (slot: number) => {
    const possibilities = getSlotPossibilities(matrix, slot, slotColors);
    if (!possibilities) return '?';
    return possibilities.size === 1 ? `✓ ${Array.from(possibilities)[0]}` : `${possibilities.size} possible`;
  };

  return (
    <Card
      title="Deduction Sheet"
      extra={
        <div className="deduction-actions">
          <Button variant="text" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
            {expanded ? 'Collapse' : 'Expand'}
          </Button>
        </div>
      }
      className="deduction-sheet"
      headClassName="deduction-sheet-head"
      size="small"
    >
      {!expanded && (
        <div className="deduction-summary">
          <div className="-m-1 flex flex-wrap">
            {Array.from({ length: 5 }).map((_, slot) => (
              <div key={slot} className="w-full p-1 min-[576px]:w-1/2 md:w-1/3 min-[992px]:w-1/4">
                <Tag color={getSolvedColor(getSlotPossibilities(matrix, slot, slotColors))}>
                  Slot {slot + 1}: {getSlotSummary(slot)}
                </Tag>
              </div>
            ))}
          </div>
        </div>
      )}

      {expanded && (
        <div className="deduction-grid number-tracker">
          {guessMode && (
            <div className="guess-panel">
              <strong>Final guess</strong>
              <span>Select 5 available numbers in slot order.</span>
              <div className="guess-slots">
                {Array.from({ length: 5 }).map((_, slot) => (
                  <span key={slot} className="guess-slot">
                    Slot {slot + 1}: {guessNumbers[slot] ?? '—'}
                  </span>
                ))}
              </div>
              <Button
                variant="primary"
                disabled={guessNumbers.length !== 5}
                onClick={() => onGuessSubmit?.(guessNumbers)}
              >
                Submit Final Guess
              </Button>
            </div>
          )}

          <section className="tracker-slots" aria-label="Rack slots">
            {Array.from({ length: 5 }).map((_, slot) => (
              <div key={slot} className="tracker-slot">
                <span>Slot {slot + 1}</span>
                <strong>{getSlotSummary(slot)}</strong>
              </div>
            ))}
          </section>

          <QuestionTrack turns={turns} />

          <section className="number-board" aria-label="Number cross-out board">
            {Array.from({ length: 5 }).map((_, row) => {
              const rowNumbers = Array.from({ length: 12 }, (_, col) => row + 1 + col * 5);
              const rowColor = ['Green', 'Purple', 'Blue', 'Red', 'Yellow'][row];
              const rowClass = rowColor.toLowerCase();

              return (
                <div key={row} className={`number-board-row number-board-row-${rowClass}`}>
                  <span className="number-board-label">{rowColor}</span>
                  {rowNumbers.map((tileNumber) => {
                    const isCrossedOut = crossedOutNumbers.has(tileNumber);
                    const isGuessUnavailable = guessMode && !isAvailableForSlot(tileNumber, guessSlot);
                    const dotCount = getDotCountForTileNumber(tileNumber);
                    const lastTurn = turns[turns.length - 1];
                    const isQuestionedNumber = lastTurn?.answer.targetTile.number === tileNumber;

                    return (
                      <button
                        key={tileNumber}
                        type="button"
                        className={`number-board-cell ${isCrossedOut ? 'crossed-out' : ''}`}
                        onClick={() =>
                          guessMode ? handleGuessNumber(tileNumber) : handleToggleNumber(tileNumber)
                        }
                        disabled={isGuessUnavailable}
                        aria-label={`${isCrossedOut ? 'Restore' : 'Cross out'} number ${tileNumber}`}
                        aria-pressed={isCrossedOut}
                      >
                        <span className="number-board-number">{tileNumber}</span>
                        <span className="number-board-dots" aria-hidden="true">
                          {Array.from({ length: dotCount }).map((_, dotIndex) => (
                            <span key={dotIndex} className="number-board-dot" />
                          ))}
                        </span>
                        {isQuestionedNumber && (
                          <span
                            className={`number-board-marker number-board-marker-${lastTurn.action.actionType} ${
                              lastTurn.action.actionType === 'compare' && lastTurn.answer.sameDotCount
                                ? 'same'
                                : lastTurn.action.actionType === 'compare'
                                  ? 'different'
                                  : ''
                            }`}
                            title={
                              lastTurn.action.actionType === 'compare'
                                ? lastTurn.answer.sameDotCount
                                  ? 'Compare: same number of dots'
                                  : 'Compare: different number of dots'
                                : 'Sort question'
                            }
                          >
                            {lastTurn.action.actionType === 'compare'
                              ? lastTurn.answer.sameDotCount
                                ? '✓'
                                : '✕'
                              : '↕'}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </section>

          <p className="tracker-hint">Click a number to cross it out. Click it again to restore it.</p>
        </div>
      )}
    </Card>
  );
};

const QuestionTrack: React.FC<{ turns: Turn[] }> = ({ turns }) => {
  const lastTurn = turns[turns.length - 1];
  if (!lastTurn) return null;

  const { action, answer } = lastTurn;
  const isSort = action.actionType === 'sort';
  const compareResult = answer.sameDotCount;

  return (
    <div className={`question-track question-track-${isSort ? 'sort' : 'compare'}`}>
      <div className="question-track-title">{isSort ? 'Last SORT question' : 'Last COMPARE question'}</div>

      {isSort ? (
        <>
          <strong className="sort-placement-label">{getSortPlacementLabel(answer.sortPosition)}</strong>
          <div className="sort-question-track">
            {Array.from({ length: 5 }).map((_, slot) => (
              <React.Fragment key={slot}>
                <div className="sort-track-gap">
                  {answer.sortPosition === slot && <QuestionTile tile={answer.targetTile} />}
                </div>
                <div className="sort-track-slot">{slot + 1}</div>
              </React.Fragment>
            ))}
            <div className="sort-track-gap">
              {answer.sortPosition === 5 && <QuestionTile tile={answer.targetTile} />}
            </div>
          </div>
        </>
      ) : (
        <div className="compare-question-track">
          {Array.from({ length: 5 }).map((_, slot) => (
            <div key={slot} className="compare-track-position">
              {slot === action.targetSlot && <QuestionTile tile={answer.targetTile} />}
              <span>Slot {slot + 1}</span>
            </div>
          ))}
          <strong className={`compare-result ${compareResult ? 'same' : 'different'}`}>
            {compareResult ? '✓ Same dots' : '✕ Different dots'}
          </strong>
        </div>
      )}
    </div>
  );
};

function getSortPlacementLabel(position: number | undefined): string {
  if (position === undefined) return 'Placement pending';
  if (position === 0) return 'Placed before Slot 1';
  if (position === 5) return 'Placed after Slot 5';
  return `Placed between Slot ${position} and Slot ${position + 1}`;
}

const QuestionTile: React.FC<{ tile: Turn['answer']['targetTile'] }> = ({ tile }) => (
  <div className={`question-tile question-tile-${tile.color}`} title={`Tile ${tile.number}`}>
    <strong>{tile.number}</strong>
    <span>{'•'.repeat(tile.dotCount)}</span>
  </div>
);

function getSolvedColor(possibilities: Set<number> | undefined): TagColor {
  if (!possibilities) return 'default';
  if (possibilities.size === 1) return 'green';
  if (possibilities.size <= 3) return 'orange';
  return 'default';
}

function getSlotPossibilities(
  matrix: DeductionMatrix,
  slot: number,
  slotColors: Color[],
): Set<number> | undefined {
  const possibilities = matrix.get(slot);
  const color = slotColors[slot];
  if (!possibilities || !color) return possibilities;

  return new Set(Array.from(possibilities).filter((number) => getColorForTileNumber(number) === color));
}

function getCrossedOutNumbers(matrix: DeductionMatrix): Set<number> {
  const crossedOut = new Set<number>();

  for (let tileNumber = 1; tileNumber <= 60; tileNumber += 1) {
    const isCrossedOut = Array.from({ length: 5 }).every((_, slot) => !matrix.get(slot)?.has(tileNumber));
    if (isCrossedOut) crossedOut.add(tileNumber);
  }

  return crossedOut;
}

export default DeductionSheet;

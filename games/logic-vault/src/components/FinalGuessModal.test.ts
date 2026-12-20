import { describe, expect, it } from 'vitest';
import { initialSelection } from './FinalGuessModal';

const none = [false, false, false, false, false];

describe('initialSelection', () => {
  it('keeps proposal digits that are still possible', () => {
    expect(initialSelection([3, 2, 4], [none, none, none])).toEqual([3, 2, 4]);
  });

  it('clears crossed-out proposal digits and fills a color with one digit left', () => {
    const onlyFive = [true, true, true, true, false];
    const twoCrossed = [true, true, false, false, false];
    expect(initialSelection([1, 1, 4], [onlyFive, twoCrossed, none])).toEqual([5, null, 4]);
  });
});

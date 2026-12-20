import { Fragment } from 'react';
import type { ColorIndex } from '../engine/types';

export const SHAPES = ['▲', '■', '●'] as const;
export const COLOR_NAMES = ['Blue', 'Yellow', 'Purple'] as const;
const SHAPE_CLASSES = ['text-shape-b', 'text-shape-y', 'text-shape-p'] as const;

export function Shape({ color, className = '' }: { color: ColorIndex; className?: string }) {
  return (
    <span className={`${SHAPE_CLASSES[color]} ${className}`} role="img" aria-label={COLOR_NAMES[color]}>
      {SHAPES[color]}
    </span>
  );
}

/** Renders text with ▲ ■ ● in their colors; `named` adds the color word so similar cards are easy to tell apart. */
export function ShapeText({ text, named = false }: { text: string; named?: boolean }) {
  return (
    <>
      {text.split(/([▲■●])/).map((part, index) => {
        const color = SHAPES.indexOf(part as (typeof SHAPES)[number]);
        return color >= 0 ? (
          named ? (
            <span key={index} className={`${SHAPE_CLASSES[color]} font-bold`}>
              {SHAPES[color]} {COLOR_NAMES[color]}
            </span>
          ) : (
            <Shape key={index} color={color as ColorIndex} />
          )
        ) : (
          <Fragment key={index}>{part}</Fragment>
        );
      })}
    </>
  );
}

import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { STAGE_HEIGHT, STAGE_WIDTH } from '../engine/constants';

/** Letterboxes a fixed 960×600 logical stage into whatever space its parent offers. */
export function ScaledStage({ children, className }: { children: ReactNode; className?: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const update = () => {
      const { width, height } = box.getBoundingClientRect();
      setScale(Math.max(0.1, Math.min(width / STAGE_WIDTH, height / STAGE_HEIGHT)));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={boxRef} className={`flex min-h-0 w-full flex-1 items-center justify-center ${className ?? ''}`}>
      <div
        className="relative overflow-hidden rounded-xl shadow-2xl shadow-black/50"
        style={{
          width: STAGE_WIDTH * scale,
          height: STAGE_HEIGHT * scale,
          visibility: scale ? 'visible' : 'hidden',
        }}
      >
        <div
          className="absolute left-0 top-0 origin-top-left"
          style={{ width: STAGE_WIDTH, height: STAGE_HEIGHT, transform: `scale(${scale})` }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

/** Converts a pointer event to coordinates inside an SVG's viewBox. */
export function svgPoint(svg: SVGSVGElement, clientX: number, clientY: number): { x: number; y: number } {
  const matrix = svg.getScreenCTM();
  if (!matrix) return { x: 0, y: 0 };
  const point = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
  return { x: point.x, y: point.y };
}

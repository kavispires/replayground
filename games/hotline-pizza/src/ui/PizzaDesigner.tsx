import clsx from 'clsx';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from 'react';
import { Crust } from '../art/Crust';
import { ToppingIcon } from '../art/ToppingIcon';
import { sound } from '../audio/soundEngine';
import { CUSTOM_PREFIX, toppingName } from '../engine/toppings';
import type { CustomPizza } from '../engine/types';
import { CARD, PRIMARY, SECONDARY } from './buttons';
import { svgPoint } from './ScaledStage';

const RADIUS = 150;
const MAX_STAMPS = 40;

export function defaultCustomPizza(): CustomPizza {
  const ring = Array.from({ length: 6 }, (_, i) => {
    const angle = (i / 6) * Math.PI * 2;
    return { toppingId: 'pepperoni', x: Math.cos(angle) * 0.55, y: Math.sin(angle) * 0.55, rotation: 0 };
  });
  return {
    id: 'house',
    name: 'House Special',
    stamps: [...ring, { toppingId: 'mushroom', x: 0, y: 0, rotation: 0 }],
  };
}

export function PizzaDesigner({
  owned,
  pizzas,
  onSave,
  onDelete,
  onBack,
}: {
  owned: readonly string[];
  pizzas: CustomPizza[];
  onSave: (pizza: CustomPizza) => void;
  onDelete: (id: string) => void;
  onBack: () => void;
}) {
  const [draft, setDraft] = useState<CustomPizza>(() => structuredClone(pizzas[0] ?? defaultCustomPizza()));
  const [selected, setSelected] = useState(owned[0]);
  const [saved, setSaved] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(false), 1500);
    return () => window.clearTimeout(timer);
  }, [saved]);

  const place = (event: ReactPointerEvent) => {
    if (!svgRef.current || event.button !== 0 || draft.stamps.length >= MAX_STAMPS) return;
    const p = svgPoint(svgRef.current, event.clientX, event.clientY);
    if (Math.hypot(p.x, p.y) > RADIUS * 0.84) return;
    sound.unlock();
    sound.stamp();
    setDraft((d) => ({
      ...d,
      stamps: [
        ...d.stamps,
        {
          toppingId: selected,
          x: p.x / RADIUS,
          y: p.y / RADIUS,
          rotation: Math.round(Math.random() * 60 - 30),
        },
      ],
    }));
  };

  const remove = (key: string | number) => (event: ReactPointerEvent) => {
    event.stopPropagation();
    setDraft((d) => ({ ...d, stamps: d.stamps.filter((_, i) => i !== key) }));
  };

  const startNew = () => {
    setDraft({ id: Date.now().toString(36), name: `Pizza #${pizzas.length + 1}`, stamps: [] });
  };

  const isSaved = pizzas.some((p) => p.id === draft.id);
  const canSave = draft.name.trim().length > 0 && draft.stamps.length > 0;

  return (
    <main className="mx-auto flex min-h-dvh max-w-6xl flex-col gap-5 px-4 pb-20 pt-6">
      <header className="flex flex-wrap items-center gap-4">
        <button type="button" className={SECONDARY} onClick={onBack}>
          <ArrowLeft size={16} /> Back
        </button>
        <h2 className="font-display text-4xl font-black italic">Design your own pizza</h2>
      </header>
      <p className="-mt-2 text-cream/70">
        Custom pizzas work like toppings: put one in a kitchen and customers will order it. They level up with
        Pizza Frenzy too.
      </p>
      <div className="grid gap-5 lg:grid-cols-[220px_1fr_280px]">
        <aside className={clsx(CARD, 'flex flex-col gap-2 p-3')}>
          <h3 className="px-1 text-sm font-bold uppercase tracking-wider text-crust">My pizzas</h3>
          {pizzas.map((pizza) => (
            <button
              key={pizza.id}
              type="button"
              onClick={() => setDraft(structuredClone(pizza))}
              className={clsx(
                'flex items-center gap-2 rounded-xl px-2 py-1.5 text-left font-semibold transition',
                pizza.id === draft.id ? 'bg-tomato text-white' : 'hover:bg-cream/10',
              )}
            >
              <ToppingIcon id={`${CUSTOM_PREFIX}${pizza.id}`} size={30} />
              <span className="truncate">{pizza.name}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={startNew}
            className="flex items-center gap-2 rounded-xl px-2 py-2 font-semibold text-crust hover:bg-cream/10"
          >
            <Plus size={18} /> New pizza
          </button>
        </aside>

        <section className="flex flex-col items-center gap-3">
          <svg
            ref={svgRef}
            viewBox="-170 -170 340 340"
            className="aspect-square w-full max-w-[420px] touch-none cursor-crosshair"
            role="application"
            aria-label="Pizza editor"
            onContextMenu={(e) => e.preventDefault()}
          >
            <g onPointerDown={place}>
              <Crust
                radius={RADIUS}
                stampSize={36}
                stamps={draft.stamps.map((s, i) => ({
                  key: i,
                  toppingId: s.toppingId,
                  x: s.x * RADIUS,
                  y: s.y * RADIUS,
                  rotation: s.rotation,
                }))}
                onStampPress={remove}
              />
            </g>
          </svg>
          <p className="text-sm text-cream/60">
            {draft.stamps.length}/{MAX_STAMPS} toppings · tap a topping on the pizza to remove it
          </p>
        </section>

        <aside className={clsx(CARD, 'flex flex-col gap-3 p-4')}>
          <label className="flex flex-col gap-1 text-sm font-bold text-crust">
            Name
            <input
              value={draft.name}
              maxLength={24}
              onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
              className="rounded-lg bg-cream px-3 py-2 font-semibold text-wood outline-none focus:ring-4 focus:ring-tomato/40"
            />
          </label>
          <div className="text-sm font-bold text-crust">Toppings</div>
          <div className="grid grid-cols-5 gap-1.5">
            {owned.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setSelected(id)}
                title={toppingName(id, 1)}
                className={clsx(
                  'grid aspect-square place-items-center rounded-lg border-2 bg-cream',
                  selected === id ? 'border-tomato' : 'border-transparent opacity-80 hover:opacity-100',
                )}
              >
                <ToppingIcon id={id} size={30} />
              </button>
            ))}
          </div>
          <div className="mt-auto flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              className={PRIMARY}
              disabled={!canSave}
              onClick={() => {
                onSave({ ...draft, name: draft.name.trim() });
                setSaved(true);
              }}
            >
              {saved ? 'Saved!' : 'Save'}
            </button>
            <button
              type="button"
              className={SECONDARY}
              onClick={() => setDraft((d) => ({ ...d, stamps: [] }))}
            >
              Clear
            </button>
            <button
              type="button"
              className={SECONDARY}
              disabled={!isSaved || pizzas.length <= 1}
              onClick={() => {
                onDelete(draft.id);
                setDraft(structuredClone(pizzas.find((p) => p.id !== draft.id) ?? defaultCustomPizza()));
              }}
              aria-label="Delete pizza"
            >
              <Trash2 size={16} />
            </button>
          </div>
        </aside>
      </div>
    </main>
  );
}

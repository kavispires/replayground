export function Statistic({ title, value, precision }: { title: string; value: number; precision?: number }) {
  const formatted = value.toLocaleString('en-US', {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision ?? 20,
  });
  return (
    <div>
      <div className="pb-1 text-sm/[22px] text-ink/60">{title}</div>
      <div className="text-2xl/[1.5714] text-ink-soft">{formatted}</div>
    </div>
  );
}

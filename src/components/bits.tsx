import type { Size } from "../lib/db";

export function ProgressBar({ pct, color, label }: { pct: number; color?: string; label?: string }) {
  return (
    <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className="progress-fill" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}

const SIZE_LABEL: Record<Size, string> = { small: "S", medium: "M", big: "L" };

export function SizeTag({ size }: { size: Size }) {
  return (
    <span className={`tag size-${size}`} title={`${size} task`}>
      {SIZE_LABEL[size]}
    </span>
  );
}

export function CourseDot({ color }: { color: string }) {
  return <span className="dot" style={{ background: color }} aria-hidden />;
}

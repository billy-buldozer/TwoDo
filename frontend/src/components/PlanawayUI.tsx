import { useState, type ReactNode } from 'react';
import { ChevronDown, Plus, Search, X } from 'lucide-react';

interface ProgressRingProps {
  value: number; // 0-100
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  children?: ReactNode;
}

export function ProgressRing({
  value,
  size = 54,
  strokeWidth = 5,
  color = 'var(--accent)',
  trackColor = 'var(--accent-soft)',
  children,
}: ProgressRingProps) {
  const clamped = Math.max(0, Math.min(100, value));
  const r = (size - strokeWidth) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={trackColor} strokeWidth={strokeWidth} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          className="transition-all duration-500 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}

interface ViewHeaderProps {
  title: string;
  onBack?: () => void;
  right?: ReactNode;
}

export function ViewHeader({ title, onBack, right }: ViewHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-2 pb-1">
      <div className="w-16 flex items-center justify-start">
        {onBack && (
          <button onClick={onBack} className="ios-circle-btn" aria-label="Wróć">
            <ChevronDown className="w-5 h-5" />
          </button>
        )}
      </div>
      <h1 className="text-[17px] font-bold text-[#111827] tracking-tight truncate text-center flex-1">
        {title}
      </h1>
      <div className="min-w-16 flex items-center justify-end gap-1.5">{right}</div>
    </div>
  );
}

interface BottomSearchFabProps {
  query: string;
  onQueryChange: (val: string) => void;
  placeholder: string;
  onAdd: () => void;
}

export function BottomSearchFab({ query, onQueryChange, placeholder, onAdd }: BottomSearchFabProps) {
  return (
    <div className="fixed bottom-5 inset-x-0 z-30 pointer-events-none px-4 pb-safe">
      <div className="max-w-lg mx-auto flex items-center gap-2.5">
        <div className="ios-search-pill flex-1 h-12 rounded-full px-4 flex items-center gap-2.5 pointer-events-auto">
          <Search className="w-4 h-4 text-[#8E95A5] shrink-0" />
          <input
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder={placeholder}
            className="w-full bg-transparent text-sm font-medium text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none"
          />
          {query && (
            <button onClick={() => onQueryChange('')} className="text-[#9CA3AF] cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <button onClick={onAdd} className="ios-fab pointer-events-auto shrink-0" aria-label="Dodaj">
          <Plus className="w-6 h-6 stroke-[2.5]" />
        </button>
      </div>
    </div>
  );
}

export interface WheelOption {
  id: number | string;
  label: string;
  subtitle?: string;
}

interface SpinWheelModalProps {
  title: string;
  subtitle: string;
  options: WheelOption[];
  ctaLabel: string;
  resultPrefix: string;
  icon: ReactNode;
  onSelect: (option: WheelOption) => void;
  onClose: () => void;
}

const WHEEL_SLICE_COLORS = [
  '#4A7BF7',
  '#CFDDF9',
  '#E5A8B2',
  '#E8B48B',
  '#EBD594',
  '#A8CF9C',
  '#A9C5DF',
  '#BFA6DF',
];

export function SpinWheelModal({
  title,
  subtitle,
  options,
  ctaLabel,
  resultPrefix,
  icon,
  onSelect,
  onClose,
}: SpinWheelModalProps) {
  const safeOptions = options.slice(0, 12);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [pickedIndex, setPickedIndex] = useState(0);

  const count = Math.max(1, safeOptions.length);
  const sliceDeg = 360 / count;

  const spin = () => {
    if (spinning || safeOptions.length === 0) return;
    setSpinning(true);
    const targetIdx = Math.floor(Math.random() * safeOptions.length);
    // Align targetIdx center with 0deg (top pointer)
    const targetCenter = targetIdx * sliceDeg + sliceDeg / 2;
    const extraSpins = 4 * 360;
    const nextRotation = rotation - (rotation % 360) + extraSpins + (360 - targetCenter);
    setRotation(nextRotation);
    window.setTimeout(() => {
      setPickedIndex(targetIdx);
      setSpinning(false);
    }, 2400);
  };

  const picked = safeOptions[pickedIndex] ?? safeOptions[0];

  // Build SVG slices
  const radius = 120;
  const cx = 140;
  const cy = 140;

  return (
    <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
      <div className="w-full max-w-md rounded-[32px] bg-gradient-to-b from-[#EDF2FE] via-[#F7F9FF] to-[#FFFFFF] border border-white shadow-2xl p-5 space-y-5 animate-fade-up">
        <div className="flex items-start justify-between">
          <button onClick={onClose} className="ios-circle-btn" aria-label="Zamknij">
            <X className="w-4 h-4" />
          </button>
          <div className="text-center flex-1 pr-9">
            <h2 className="text-xl font-bold text-[#111827] tracking-tight">{title}</h2>
            <p className="text-xs font-medium text-[#6B7280] mt-0.5">{subtitle}</p>
          </div>
        </div>

        {safeOptions.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#6B7280]">
            Dodaj najpierw przynajmniej jeden tytuł na listę, aby móc losować!
          </div>
        ) : (
          <>
            {/* Wheel with Royal Blue Outer Rim + Pointer */}
            <div className="relative mx-auto w-[280px] h-[280px] flex items-center justify-center">
              {/* Top Pointer Pin */}
              <div className="absolute -top-2 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center">
                <div className="w-8 h-8 rounded-full bg-white shadow-md border border-slate-100 flex items-center justify-center">
                  <div className="w-2.5 h-2.5 rounded-full bg-[#3B6EF6]" />
                </div>
                <div className="w-0 h-0 border-l-[7px] border-r-[7px] border-t-[11px] border-l-transparent border-r-transparent border-t-white -mt-1 drop-shadow" />
              </div>

              <svg
                viewBox="0 0 280 280"
                className="w-[276px] h-[276px] drop-shadow-[0_12px_24px_rgba(59,110,246,0.25)]"
                style={{
                  transform: `rotate(${rotation}deg)`,
                  transition: spinning ? 'transform 2.4s cubic-bezier(0.17, 0.67, 0.14, 1)' : 'none',
                }}
              >
                {/* Royal Blue Rim */}
                <circle cx={cx} cy={cy} r={136} fill="#3B6EF6" />
                {/* Rim White Peg Dots */}
                {Array.from({ length: 16 }).map((_, idx) => {
                  const angle = (idx * 360) / 16;
                  const rad = ((angle - 90) * Math.PI) / 180;
                  const px = cx + 128 * Math.cos(rad);
                  const py = cy + 128 * Math.sin(rad);
                  return <circle key={idx} cx={px} cy={py} r={2.8} fill="#FFFFFF" opacity={0.9} />;
                })}

                {/* Colored Slices */}
                {safeOptions.map((opt, idx) => {
                  const startAngle = idx * sliceDeg - 90;
                  const endAngle = (idx + 1) * sliceDeg - 90;
                  const startRad = (startAngle * Math.PI) / 180;
                  const endRad = (endAngle * Math.PI) / 180;
                  const x1 = cx + radius * Math.cos(startRad);
                  const y1 = cy + radius * Math.sin(startRad);
                  const x2 = cx + radius * Math.cos(endRad);
                  const y2 = cy + radius * Math.sin(endRad);
                  const largeArc = sliceDeg > 180 ? 1 : 0;
                  const d =
                    count === 1
                      ? `M ${cx} ${cy - radius} A ${radius} ${radius} 0 1 1 ${cx - 0.01} ${cy - radius} Z`
                      : `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} Z`;

                  const midAngle = startAngle + sliceDeg / 2;
                  const color = WHEEL_SLICE_COLORS[idx % WHEEL_SLICE_COLORS.length];
                  const isDarkSlice = idx % WHEEL_SLICE_COLORS.length === 0;
                  const shortLabel = opt.label.length > 15 ? `${opt.label.slice(0, 14)}…` : opt.label;

                  return (
                    <g key={opt.id}>
                      <path d={d} fill={color} stroke="#FFFFFF" strokeWidth={1.5} />
                      <g transform={`translate(${cx}, ${cy}) rotate(${midAngle})`}>
                        <text
                          x={radius * 0.62}
                          y={0}
                          fill={isDarkSlice ? '#FFFFFF' : '#1E293B'}
                          fontSize="10.5"
                          fontWeight="600"
                          textAnchor="middle"
                          dominantBaseline="middle"
                        >
                          {shortLabel}
                        </text>
                      </g>
                    </g>
                  );
                })}

                {/* Center Hub */}
                <circle cx={cx} cy={cy} r={24} fill="#FFFFFF" />
                <circle cx={cx} cy={cy} r={14} fill="#EBF2FF" />
                <circle cx={cx} cy={cy} r={7} fill="#3B6EF6" />
              </svg>
            </div>

            {/* Picked Result Card */}
            {picked && (
              <div className="ios-card rounded-[20px] p-3.5 flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#3B6EF6] text-white flex items-center justify-center shrink-0">
                  {icon}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold text-[#3B6EF6]">{resultPrefix}</p>
                  <p className="text-sm font-bold text-[#111827] truncate">{picked.label}</p>
                  {picked.subtitle && (
                    <p className="text-xs text-[#6B7280] truncate">{picked.subtitle}</p>
                  )}
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={spin}
                disabled={spinning}
                className="py-3.5 rounded-full bg-[#F2F4F8] text-[#111827] font-semibold text-sm hover:bg-[#E7EBF2] active:scale-[0.98] transition-all cursor-pointer"
              >
                {spinning ? 'Losowanie...' : 'Zakręć ponownie'}
              </button>
              <button
                onClick={() => picked && onSelect(picked)}
                disabled={spinning || !picked}
                className="py-3.5 rounded-full bg-[#3B6EF6] text-white font-semibold text-sm shadow-md shadow-[#3B6EF6]/30 hover:bg-[#2E5CE0] active:scale-[0.98] transition-all cursor-pointer"
              >
                {ctaLabel}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

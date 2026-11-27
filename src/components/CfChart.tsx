import type { CfStepTrace, UniformStepTrace } from '../types/clinical';

interface CfChartProps {
  steps: CfStepTrace[];
  uniformSteps: UniformStepTrace[];
}

export function CfChart({ steps, uniformSteps }: CfChartProps) {
  if (steps.length === 0) return null;

  const width = 640;
  const height = 240;
  const padLeft = 48;
  const padRight = 32;
  const padTop = 28;
  const padBottom = 42;

  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const xPos = (idx: number) => {
    if (steps.length === 1) return padLeft + plotW / 2;
    return padLeft + (idx / (steps.length - 1)) * plotW;
  };
  const yPos = (val: number) => padTop + (1 - Math.min(1, Math.max(0, val))) * plotH;

  const interviewPts = steps.map((s, i) => `${xPos(i)},${yPos(s.cf_cumulative)}`).join(' ');
  const uniformPts = uniformSteps.map((s, i) => `${xPos(i)},${yPos(s.cf_cumulative)}`).join(' ');

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h4 className="text-sm font-semibold text-slate-900">
          Kurva Akumulasi CF Sekuensial (Bobot Wawancara vs Seragam 0,85)
        </h4>
        <div className="flex items-center gap-4 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-[#0F766E] inline-block" />
            Bobot Pakar (Wawancara)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 border-t-2 border-dashed border-amber-600 inline-block" />
            Bobot Seragam 0,85
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto bg-slate-50/50 border border-slate-200 rounded-lg">
        {[0, 0.25, 0.5, 0.75, 1.0].map((tick) => {
          const y = yPos(tick);
          return (
            <g key={tick}>
              <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#E2E8F0" strokeWidth="1" />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="10"
                fill="#64748B"
                className="font-mono"
              >
                {tick.toFixed(2)}
              </text>
            </g>
          );
        })}

        {steps.length > 1 && (
          <>
            <polyline
              fill="none"
              stroke="#D97706"
              strokeWidth="2"
              strokeDasharray="5 4"
              points={uniformPts}
            />
            <polyline fill="none" stroke="#0F766E" strokeWidth="2.5" points={interviewPts} />
          </>
        )}

        {uniformSteps.map((s, idx) => {
          const cx = xPos(idx);
          const cy = yPos(s.cf_cumulative);
          return (
            <g key={`u-${s.code}`}>
              <circle cx={cx} cy={cy} r="4" fill="#D97706" stroke="#FFFFFF" strokeWidth="1.5" />
              <text
                x={cx}
                y={Math.max(14, cy - 9)}
                textAnchor="middle"
                fontSize="10"
                fill="#B45309"
                className="font-mono"
              >
                {s.cf_cumulative.toFixed(4)}
              </text>
            </g>
          );
        })}

        {steps.map((s, idx) => {
          const cx = xPos(idx);
          const cy = yPos(s.cf_cumulative);
          return (
            <g key={`i-${s.code}`}>
              <circle cx={cx} cy={cy} r="4.5" fill="#0F766E" stroke="#FFFFFF" strokeWidth="1.5" />
              <text
                x={cx}
                y={Math.min(height - padBottom - 4, cy + 16)}
                textAnchor="middle"
                fontSize="10"
                fontWeight="600"
                fill="#0F766E"
                className="font-mono"
              >
                {s.cf_cumulative.toFixed(4)}
              </text>
              <text
                x={cx}
                y={height - 14}
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fill="#334155"
                className="font-mono"
              >
                {idx === 0 ? s.code : `+${s.code}`}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

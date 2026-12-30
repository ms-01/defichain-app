import React from 'react';
import styles from '../nodeStats.module.scss';

export interface ChartSeries {
  id: string;
  label: string;
  color: string;
  values: number[];
  latestFormatted?: string;
}

interface SvgAreaChartProps {
  title: string;
  series: ChartSeries[];
  unit?: string;
  targetLine?: { value: number; label: string; color?: string };
  xStartLabel?: string;
  xEndLabel?: string;
  emptyText: string;
  testId?: string;
}

const VIEW_W = 480;
const VIEW_H = 150;
const PAD_X = 6;
const PAD_TOP = 10;
const PAD_BOTTOM = 10;

const SvgAreaChart: React.FC<SvgAreaChartProps> = ({
  title,
  series,
  unit = '',
  targetLine,
  xStartLabel,
  xEndLabel,
  emptyText,
  testId,
}) => {
  const maxPoints = Math.max(0, ...series.map((s) => s.values.length));
  const allValues = series.flatMap((s) => s.values).filter(Number.isFinite);
  if (targetLine && Number.isFinite(targetLine.value)) {
    allValues.push(targetLine.value);
  }
  const rawMax = allValues.length > 0 ? Math.max(...allValues) : 0;
  const maxVal = rawMax > 0 ? rawMax * 1.12 : 1;
  const innerW = VIEW_W - PAD_X * 2;
  const innerH = VIEW_H - PAD_TOP - PAD_BOTTOM;

  const toY = (v: number): number => {
    const clamped = Math.max(0, Number.isFinite(v) ? v : 0);
    return PAD_TOP + innerH - (clamped / maxVal) * innerH;
  };

  const toX = (idx: number, count: number): number => {
    if (count <= 1) return PAD_X + innerW / 2;
    return PAD_X + (idx / (count - 1)) * innerW;
  };

  return (
    <div className={styles.chartCard} data-testid={testId}>
      <div className={styles.chartHeader}>
        <h3 className={styles.chartTitle}>{title}</h3>
        <div className={styles.chartLegend}>
          {series.map((s) => {
            const latest =
              s.latestFormatted ??
              (s.values.length > 0
                ? `${s.values[s.values.length - 1].toFixed(1)}${unit ? ` ${unit}` : ''}`
                : '–');
            return (
              <span key={s.id} className={styles.legendItem}>
                <span
                  className={styles.legendSwatch}
                  style={{ backgroundColor: s.color }}
                />
                <span>
                  {s.label}: <strong>{latest}</strong>
                </span>
              </span>
            );
          })}
        </div>
      </div>

      {maxPoints < 2 ? (
        <div className={styles.chartEmpty}>{emptyText}</div>
      ) : (
        <svg
          className={styles.chartSvg}
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          preserveAspectRatio='none'
          role='img'
          aria-label={title}
        >
          <defs>
            {series.map((s) => (
              <linearGradient
                key={`grad-${s.id}`}
                id={`nodestats-grad-${s.id}`}
                x1='0'
                y1='0'
                x2='0'
                y2='1'
              >
                <stop offset='0%' stopColor={s.color} stopOpacity='0.28' />
                <stop offset='100%' stopColor={s.color} stopOpacity='0.02' />
              </linearGradient>
            ))}
          </defs>

          {/* Subtle horizontal guide lines */}
          {[0.25, 0.5, 0.75].map((frac) => {
            const y = PAD_TOP + innerH * frac;
            return (
              <line
                key={frac}
                x1={PAD_X}
                y1={y}
                x2={VIEW_W - PAD_X}
                y2={y}
                stroke='currentColor'
                strokeOpacity='0.12'
                strokeWidth='1'
              />
            );
          })}

          {targetLine && (
            <line
              x1={PAD_X}
              y1={toY(targetLine.value)}
              x2={VIEW_W - PAD_X}
              y2={toY(targetLine.value)}
              stroke={targetLine.color || '#f59e0b'}
              strokeDasharray='5 4'
              strokeWidth='1.5'
              strokeOpacity='0.85'
            />
          )}

          {series.map((s) => {
            if (s.values.length < 2) return null;
            const coords = s.values.map(
              (v, i) => `${toX(i, s.values.length).toFixed(1)},${toY(v).toFixed(1)}`
            );
            const firstX = toX(0, s.values.length).toFixed(1);
            const lastX = toX(s.values.length - 1, s.values.length).toFixed(1);
            const baseY = (PAD_TOP + innerH).toFixed(1);
            const areaPath = `M ${firstX},${baseY} L ${coords.join(' L ')} L ${lastX},${baseY} Z`;

            return (
              <g key={s.id}>
                <path d={areaPath} fill={`url(#nodestats-grad-${s.id})`} />
                <polyline
                  fill='none'
                  stroke={s.color}
                  strokeWidth='2'
                  strokeLinejoin='round'
                  strokeLinecap='round'
                  points={coords.join(' ')}
                />
              </g>
            );
          })}
        </svg>
      )}

      <div className={styles.chartFooter}>
        <span>{xStartLabel || ''}</span>
        <span>
          {targetLine ? `${targetLine.label} · ` : ''}
          max {rawMax.toFixed(1)}
          {unit ? ` ${unit}` : ''}
        </span>
        <span>{xEndLabel || ''}</span>
      </div>
    </div>
  );
};

export default SvgAreaChart;

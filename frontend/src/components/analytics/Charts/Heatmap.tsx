import React from 'react';
import { cn } from '@/lib/utils';

export interface HeatmapDataPoint {
  x: string;
  y: string;
  value: number;
  label?: string;
}

export interface HeatmapProps {
  data: HeatmapDataPoint[];
  width?: number;
  height?: number;
  colorScheme?: 'blue' | 'green' | 'red' | 'purple' | 'warm' | 'cool';
  showLabels?: boolean;
  showValues?: boolean;
  xAxisLabel?: string;
  yAxisLabel?: string;
  title?: string;
  className?: string;
  onCellClick?: (data: HeatmapDataPoint) => void;
  onCellHover?: (data: HeatmapDataPoint | null) => void;
}

const colorSchemes = {
  blue: ['#f0f9ff', '#dbeafe', '#bfdbfe', '#93c5fd', '#60a5fa', '#3b82f6', '#2563eb', '#1d4ed8', '#1e40af', '#1e3a8a'],
  green: ['#f0fdf4', '#dcfce7', '#bbf7d0', '#86efac', '#4ade80', '#22c55e', '#16a34a', '#15803d', '#166534', '#14532d'],
  red: ['#fef2f2', '#fee2e2', '#fecaca', '#fca5a5', '#f87171', '#ef4444', '#dc2626', '#b91c1c', '#991b1b', '#7f1d1d'],
  purple: ['#faf5ff', '#f3e8ff', '#e9d5ff', '#d8b4fe', '#c084fc', '#a855f7', '#9333ea', '#7c3aed', '#6d28d9', '#5b21b6'],
  warm: ['#fffbeb', '#fef3c7', '#fde68a', '#fcd34d', '#fbbf24', '#f59e0b', '#d97706', '#b45309', '#92400e', '#78350f'],
  cool: ['#f0fdfa', '#ccfbf1', '#99f6e4', '#5eead4', '#2dd4bf', '#14b8a6', '#0d9488', '#0f766e', '#115e59', '#134e4a']
};

export const Heatmap: React.FC<HeatmapProps> = ({
  data,
  width = 800,
  height = 400,
  colorScheme = 'blue',
  showLabels = true,
  showValues = false,
  xAxisLabel,
  yAxisLabel,
  title,
  className,
  onCellClick,
  onCellHover
}) => {
  const colors = colorSchemes[colorScheme];

  // 获取唯一的x和y值
  const xValues = Array.from(new Set(data.map(d => d.x))).sort();
  const yValues = Array.from(new Set(data.map(d => d.y))).sort();

  // 计算最小和最大值
  const values = data.map(d => d.value);
  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);
  const valueRange = maxValue - minValue || 1;

  // 获取颜色值
  const getColor = (value: number): string => {
    const normalizedValue = (value - minValue) / valueRange;
    const colorIndex = Math.floor(normalizedValue * (colors.length - 1));
    return colors[Math.min(colorIndex, colors.length - 1)];
  };

  // 获取文本颜色（根据背景亮度）
  const getTextColor = (backgroundColor: string): string => {
    // 简单的亮度计算
    const hex = backgroundColor.replace('#', '');
    const r = parseInt(hex.substr(0, 2), 16);
    const g = parseInt(hex.substr(2, 2), 16);
    const b = parseInt(hex.substr(4, 2), 16);
    const brightness = (r * 299 + g * 587 + b * 114) / 1000;
    return brightness > 128 ? '#000000' : '#ffffff';
  };

  const cellWidth = width / (xValues.length + (showLabels ? 1 : 0));
  const cellHeight = height / (yValues.length + (showLabels ? 1 : 0));

  const labelWidth = showLabels ? cellWidth : 0;
  const labelHeight = showLabels ? cellHeight : 0;

  const chartWidth = width - labelWidth;
  const chartHeight = height - labelHeight;

  return (
    <div className={cn('bg-white rounded-lg shadow-sm border border-gray-200 p-6', className)}>
      {title && (
        <h3 className="text-lg font-semibold text-gray-900 mb-4">{title}</h3>
      )}

      <div className="overflow-auto">
        <svg width={width} height={height}>
          {/* Y轴标签 */}
          {showLabels && yAxisLabel && (
            <text
              x={labelWidth / 2}
              y={-10}
              textAnchor="middle"
              className="text-sm font-medium text-gray-700"
            >
              {yAxisLabel}
            </text>
          )}

          {yValues.map((yValue, yIndex) => (
            <text
              key={yValue}
              x={labelWidth - 10}
              y={labelHeight + yIndex * cellHeight + cellHeight / 2 + 5}
              textAnchor="end"
              className="text-xs text-gray-600"
            >
              {yValue}
            </text>
          ))}

          {/* X轴标签 */}
          {showLabels && xAxisLabel && (
            <text
              x={labelWidth + chartWidth / 2}
              y={height + 25}
              textAnchor="middle"
              className="text-sm font-medium text-gray-700"
            >
              {xAxisLabel}
            </text>
          )}

          {xValues.map((xValue, xIndex) => (
            <text
              key={xValue}
              x={labelWidth + xIndex * cellWidth + cellWidth / 2}
              y={height - 5}
              textAnchor="middle"
              className="text-xs text-gray-600"
            >
              {xValue}
            </text>
          ))}

          {/* 热力图单元格 */}
          {data.map((point) => {
            const xIndex = xValues.indexOf(point.x);
            const yIndex = yValues.indexOf(point.y);
            const color = getColor(point.value);
            const textColor = getTextColor(color);

            return (
              <g key={`${point.x}-${point.y}`}>
                <rect
                  x={labelWidth + xIndex * cellWidth}
                  y={labelHeight + yIndex * cellHeight}
                  width={cellWidth}
                  height={cellHeight}
                  fill={color}
                  stroke="#ffffff"
                  strokeWidth={1}
                  className="cursor-pointer hover:opacity-80 transition-opacity"
                  onClick={() => onCellClick?.(point)}
                  onMouseEnter={() => onCellHover?.(point)}
                  onMouseLeave={() => onCellHover?.(null)}
                />
                {showValues && (
                  <text
                    x={labelWidth + xIndex * cellWidth + cellWidth / 2}
                    y={labelHeight + yIndex * cellHeight + cellHeight / 2 + 5}
                    textAnchor="middle"
                    className="text-xs font-medium"
                    fill={textColor}
                  >
                    {point.value}
                  </text>
                )}
              </g>
            );
          })}

          {/* 网格线 */}
          <g stroke="#e5e7eb" strokeWidth={1} fill="none">
            {/* 垂直线 */}
            {xValues.map((_, xIndex) => (
              <line
                key={`vline-${xIndex}`}
                x1={labelWidth + xIndex * cellWidth}
                y1={labelHeight}
                x2={labelWidth + xIndex * cellWidth}
                y2={labelHeight + chartHeight}
              />
            ))}
            {/* 水平线 */}
            {yValues.map((_, yIndex) => (
              <line
                key={`hline-${yIndex}`}
                x1={labelWidth}
                y1={labelHeight + yIndex * cellHeight}
                x2={labelWidth + chartWidth}
                y2={labelHeight + yIndex * cellHeight}
              />
            ))}
          </g>
        </svg>
      </div>

      {/* 色标图例 */}
      <div className="mt-6 flex items-center justify-center">
        <div className="flex items-center gap-4">
          <span className="text-sm text-gray-600">低</span>
          <div className="flex">
            {colors.map((color, index) => (
              <div
                key={index}
                className="w-6 h-4"
                style={{ backgroundColor: color }}
              />
            ))}
          </div>
          <span className="text-sm text-gray-600">高</span>
        </div>
      </div>
    </div>
  );
};

export default Heatmap;
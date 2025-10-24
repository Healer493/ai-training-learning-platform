import React from 'react';
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  TooltipProps
} from 'recharts';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

export interface ChartDataPoint {
  name: string;
  value: number;
  date?: Date;
  [key: string]: any;
}

export interface ChartConfig {
  type: 'line' | 'area' | 'bar' | 'pie' | 'donut';
  data: ChartDataPoint[];
  dataKey?: string;
  xAxisKey?: string;
  colors?: string[];
  height?: number;
  showGrid?: boolean;
  showLegend?: boolean;
  showTooltip?: boolean;
  curved?: boolean;
  stacked?: boolean;
}

interface AnalyticsChartProps extends Omit<ChartConfig, 'type'> {
  type: ChartConfig['type'];
  title?: string;
  subtitle?: string;
  className?: string;
  onDataPointClick?: (data: ChartDataPoint) => void;
  customTooltip?: (props: any) => React.ReactNode;
}

const DEFAULT_COLORS = [
  '#3b82f6', // blue-500
  '#10b981', // emerald-500
  '#f59e0b', // amber-500
  '#ef4444', // red-500
  '#8b5cf6', // violet-500
  '#ec4899', // pink-500
  '#14b8a6', // teal-500
  '#f97316', // orange-500
];

const CustomTooltip: React.FC<TooltipProps<any, any> & { colors?: string[] }> = ({
  active,
  payload,
  label,
  colors = DEFAULT_COLORS
}) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white p-3 rounded-lg shadow-lg border border-gray-200">
        <p className="text-sm font-medium text-gray-900 mb-2">{label}</p>
        {payload.map((entry, index) => (
          <div key={entry.name} className="flex items-center gap-2 text-sm">
            <div
              className="w-3 h-3 rounded-full"
              style={{ backgroundColor: colors[index % colors.length] }}
            />
            <span className="text-gray-600">{entry.name}:</span>
            <span className="font-medium text-gray-900">
              {typeof entry.value === 'number' ? entry.value.toLocaleString() : entry.value}
            </span>
          </div>
        ))}
      </div>
    );
  }
  return null;
};

export const AnalyticsChart: React.FC<AnalyticsChartProps> = ({
  type,
  data,
  title,
  subtitle,
  dataKey = 'value',
  xAxisKey = 'name',
  colors = DEFAULT_COLORS,
  height = 300,
  showGrid = true,
  showLegend = true,
  showTooltip = true,
  curved = true,
  stacked = false,
  className,
  onDataPointClick,
  customTooltip
}) => {
  const renderChart = () => {
    const commonProps = {
      data,
      margin: { top: 5, right: 30, left: 20, bottom: 5 }
    };

    switch (type) {
      case 'line':
        return (
          <LineChart {...commonProps}>
            {showGrid && <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />}
            <XAxis
              dataKey={xAxisKey}
              stroke="#6b7280"
              fontSize={12}
              tickLine={false}
              axisLine={false}
            />
            <YAxis stroke="#6b7280" fontSize={12} tickLine={false} axisLine={false} />
            {showTooltip && (
              <Tooltip content={<CustomTooltip colors={colors} />} />
            )}
            {showLegend && <Legend />}
            <Line
              type={curved ? 'monotone' : 'linear'}
              dataKey={dataKey}
              stroke={colors[0]}
              strokeWidth={2}
              dot={{ fill: colors[0], strokeWidth: 2, r: 4 }}
              activeDot={{ r: 6 }}
              onClick={onDataPointClick}
            />
          </LineChart>
        );

      case 'area':
        return (
          <AreaChart {...commonProps}>
            {showGrid && <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />}
            <XAxis
              dataKey={xAxisKey}
              stroke="#6b7280"
              fontSize={12}
              tickLine={false}
              axisLine={false}
            />
            <YAxis stroke="#6b7280" fontSize={12} tickLine={false} axisLine={false} />
            {showTooltip && (
              <Tooltip content={<CustomTooltip colors={colors} />} />
            )}
            {showLegend && <Legend />}
            <Area
              type={curved ? 'monotone' : 'linear'}
              dataKey={dataKey}
              stroke={colors[0]}
              fill={colors[0]}
              fillOpacity={0.3}
              strokeWidth={2}
              onClick={onDataPointClick}
            />
          </AreaChart>
        );

      case 'bar':
        return (
          <BarChart {...commonProps}>
            {showGrid && <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />}
            <XAxis
              dataKey={xAxisKey}
              stroke="#6b7280"
              fontSize={12}
              tickLine={false}
              axisLine={false}
            />
            <YAxis stroke="#6b7280" fontSize={12} tickLine={false} axisLine={false} />
            {showTooltip && (
              <Tooltip content={<CustomTooltip colors={colors} />} />
            )}
            {showLegend && <Legend />}
            <Bar
              dataKey={dataKey}
              fill={colors[0]}
              radius={[4, 4, 0, 0]}
              onClick={onDataPointClick}
            />
          </BarChart>
        );

      case 'pie':
      case 'donut':
        const innerRadius = type === 'donut' ? 60 : 0;
        return (
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={innerRadius}
              outerRadius={Math.min(height, 400) / 2 - 20}
              paddingAngle={2}
              dataKey={dataKey}
              onClick={onDataPointClick}
            >
              {data.map((entry, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={colors[index % colors.length]}
                  className="hover:opacity-80 cursor-pointer transition-opacity"
                />
              ))}
            </Pie>
            {showTooltip && (
              <Tooltip content={<CustomTooltip colors={colors} />} />
            )}
            {showLegend && <Legend />}
          </PieChart>
        );

      default:
        return null;
    }
  };

  return (
    <div className={cn('bg-white rounded-lg shadow-sm border border-gray-200 p-6', className)}>
      {(title || subtitle) && (
        <div className="mb-4">
          {title && (
            <h3 className="text-lg font-semibold text-gray-900 mb-1">{title}</h3>
          )}
          {subtitle && (
            <p className="text-sm text-gray-600">{subtitle}</p>
          )}
        </div>
      )}

      <ResponsiveContainer width="100%" height={height}>
        {renderChart()}
      </ResponsiveContainer>
    </div>
  );
};

export default AnalyticsChart;
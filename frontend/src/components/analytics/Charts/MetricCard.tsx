import React from 'react';
import { LucideIcon, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface MetricCardProps {
  title: string;
  value: string | number;
  change?: {
    value: number;
    trend: 'up' | 'down' | 'neutral';
    period?: string;
  };
  icon?: LucideIcon;
  description?: string;
  color?: 'blue' | 'green' | 'yellow' | 'red' | 'purple' | 'gray';
  loading?: boolean;
  className?: string;
  onClick?: () => void;
}

const colorClasses = {
  blue: {
    bg: 'bg-blue-50',
    icon: 'text-blue-600',
    trendUp: 'text-blue-600',
    trendDown: 'text-blue-600'
  },
  green: {
    bg: 'bg-green-50',
    icon: 'text-green-600',
    trendUp: 'text-green-600',
    trendDown: 'text-green-600'
  },
  yellow: {
    bg: 'bg-yellow-50',
    icon: 'text-yellow-600',
    trendUp: 'text-yellow-600',
    trendDown: 'text-yellow-600'
  },
  red: {
    bg: 'bg-red-50',
    icon: 'text-red-600',
    trendUp: 'text-red-600',
    trendDown: 'text-red-600'
  },
  purple: {
    bg: 'bg-purple-50',
    icon: 'text-purple-600',
    trendUp: 'text-purple-600',
    trendDown: 'text-purple-600'
  },
  gray: {
    bg: 'bg-gray-50',
    icon: 'text-gray-600',
    trendUp: 'text-gray-600',
    trendDown: 'text-gray-600'
  }
};

export const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  change,
  icon: Icon,
  description,
  color = 'blue',
  loading = false,
  className,
  onClick
}) => {
  const colors = colorClasses[color];

  const renderTrendIcon = () => {
    if (!change) return null;

    const trendColors = change.trend === 'up'
      ? colors.trendUp
      : change.trend === 'down'
        ? colors.trendDown
        : 'text-gray-500';

    return (
      <div className={cn('flex items-center gap-1', trendColors)}>
        {change.trend === 'up' && <TrendingUp className="w-4 h-4" />}
        {change.trend === 'down' && <TrendingDown className="w-4 h-4" />}
        {change.trend === 'neutral' && <Minus className="w-4 h-4" />}
        <span className="text-sm font-medium">
          {Math.abs(change.value)}%
        </span>
        {change.period && (
          <span className="text-xs text-gray-500 ml-1">
            vs {change.period}
          </span>
        )}
      </div>
    );
  };

  if (loading) {
    return (
      <div className={cn(
        'bg-white rounded-lg shadow-sm border border-gray-200 p-6',
        onClick && 'cursor-pointer hover:shadow-md transition-shadow',
        className
      )}>
        <div className="animate-pulse">
          <div className="flex items-center justify-between mb-4">
            <div className="h-4 bg-gray-200 rounded w-24"></div>
            <div className="h-8 w-8 bg-gray-200 rounded"></div>
          </div>
          <div className="h-8 bg-gray-200 rounded w-32 mb-2"></div>
          <div className="h-4 bg-gray-200 rounded w-16"></div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'bg-white rounded-lg shadow-sm border border-gray-200 p-6',
        onClick && 'cursor-pointer hover:shadow-md transition-shadow',
        className
      )}
      onClick={onClick}
    >
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-medium text-gray-600">{title}</h3>
        {Icon && (
          <div className={cn('p-2 rounded-lg', colors.bg)}>
            <Icon className={cn('w-5 h-5', colors.icon)} />
          </div>
        )}
      </div>

      <div className="mb-2">
        <div className="text-2xl font-bold text-gray-900">
          {typeof value === 'number' ? value.toLocaleString() : value}
        </div>
      </div>

      {change && renderTrendIcon()}

      {description && (
        <p className="text-xs text-gray-500 mt-2">{description}</p>
      )}
    </div>
  );
};

export default MetricCard;
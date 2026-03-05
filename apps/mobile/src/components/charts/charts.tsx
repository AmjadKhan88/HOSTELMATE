import { useMemo, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Line,
  Path,
  Stop,
} from 'react-native-svg';
import { AppText } from '@/components/ui/text';
import { cn, compactNumber } from '@/lib/utils';
import { chartColors } from '@/theme/palette';

interface ChartPoint {
  label: string;
  value: number;
}

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0]!.x} ${points[0]!.y}`;
  let path = `M ${points[0]!.x} ${points[0]!.y}`;
  for (let index = 0; index < points.length - 1; index += 1) {
    const current = points[index]!;
    const next = points[index + 1]!;
    const previous = points[index - 1] ?? current;
    const afterNext = points[index + 2] ?? next;
    const control1X = current.x + (next.x - previous.x) / 6;
    const control1Y = current.y + (next.y - previous.y) / 6;
    const control2X = next.x - (afterNext.x - current.x) / 6;
    const control2Y = next.y - (afterNext.y - current.y) / 6;
    path += ` C ${control1X} ${control1Y}, ${control2X} ${control2Y}, ${next.x} ${next.y}`;
  }
  return path;
}

export function LineChart({
  data,
  height = 150,
  color = chartColors.primary,
  fill = chartColors.primaryFill,
  showGrid = true,
  className,
}: {
  data: ChartPoint[];
  height?: number;
  color?: string;
  fill?: string;
  showGrid?: boolean;
  className?: string;
}) {
  const [width, setWidth] = useState(0);
  const gradientId = useRef(`line-${Math.random().toString(36).slice(2, 8)}`).current;
  const padding = { top: 12, right: 6, bottom: 8, left: 6 };
  const chartWidth = Math.max(0, width - padding.left - padding.right);
  const chartHeight = height - padding.top - padding.bottom;

  const values = data.map((point) => point.value);
  const min = Math.min(0, ...values);
  const max = Math.max(1, ...values);
  const range = max - min || 1;

  const points = useMemo(() => {
    if (data.length === 0) return [];
    const step = data.length === 1 ? chartWidth : chartWidth / (data.length - 1);
    return data.map((point, index) => ({
      x: padding.left + index * step,
      y: padding.top + chartHeight - ((point.value - min) / range) * chartHeight,
    }));
  }, [chartHeight, chartWidth, data, min, padding.left, padding.top, range]);

  const linePath = useMemo(() => buildSmoothPath(points), [points]);
  const areaPath = useMemo(() => {
    if (!points.length) return '';
    return `${linePath} L ${points[points.length - 1]!.x} ${height - padding.bottom} L ${points[0]!.x} ${height - padding.bottom} Z`;
  }, [height, linePath, padding.bottom, points]);

  const labelIndexes = data.length <= 2 ? data.map((_, i) => i) : [0, Math.floor((data.length - 1) / 2), data.length - 1];

  return (
    <View className={cn('w-full', className)}>
      <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ height, width: '100%' }}>
        {width > 0 ? (
          <Svg width={width} height={height}>
            <Defs>
              <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={color} stopOpacity="0.28" />
                <Stop offset="1" stopColor={color} stopOpacity="0.01" />
              </LinearGradient>
            </Defs>
            {showGrid
              ? [0.25, 0.5, 0.75].map((fraction) => (
                  <Line
                    key={fraction}
                    x1={padding.left}
                    x2={width - padding.right}
                    y1={padding.top + chartHeight * fraction}
                    y2={padding.top + chartHeight * fraction}
                    stroke={chartColors.grid}
                    strokeDasharray="4 6"
                    strokeWidth={1}
                  />
                ))
              : null}
            {points.length ? (
              <>
                <Path d={areaPath} fill={`url(#${gradientId})`} />
                <Path d={linePath} fill="none" stroke={color} strokeWidth={2.6} strokeLinecap="round" />
                <Circle
                  cx={points[points.length - 1]!.x}
                  cy={points[points.length - 1]!.y}
                  r={4.5}
                  fill="#FFFFFF"
                  stroke={color}
                  strokeWidth={2.6}
                />
              </>
            ) : null}
          </Svg>
        ) : null}
      </View>
      {data.length ? (
        <View className="mt-1 flex-row justify-between px-1">
          {data.map((point, index) =>
            labelIndexes.includes(index) ? (
              <AppText key={`${point.label}-${index}`} variant="caption" tone="faint" className="text-[10px]">
                {point.label}
              </AppText>
            ) : null,
          )}
        </View>
      ) : null}
    </View>
  );
}

export function BarChart({
  data,
  height = 142,
  className,
  showLegend = true,
}: {
  data: Array<{ label: string; income: number; expense: number }>;
  height?: number;
  className?: string;
  showLegend?: boolean;
}) {
  const max = Math.max(1, ...data.map((point) => Math.max(point.income, point.expense)));
  const showEvery = data.length <= 8 ? 1 : Math.ceil(data.length / 5);

  return (
    <View className={cn('w-full', className)}>
      <ScrollView
        horizontal={data.length > 14}
        showsHorizontalScrollIndicator={false}
        contentContainerClassName={data.length > 14 ? 'min-w-full' : undefined}
      >
        <View style={{ minWidth: '100%' }}>
          <View className="flex-row items-end justify-between gap-1" style={{ height }}>
            {data.map((point, index) => {
              const incomeHeight = Math.max(3, (point.income / max) * (height - 20));
              const expenseHeight = Math.max(3, (point.expense / max) * (height - 20));
              return (
                <View key={`${point.label}-${index}`} className="flex-1 items-center justify-end gap-1">
                  <View className="flex-row items-end justify-center gap-[3px]">
                    <View
                      className="w-[7px] rounded-t-[4px] bg-primary"
                      style={{ height: incomeHeight }}
                    />
                    <View
                      className="w-[7px] rounded-t-[4px] bg-danger/80"
                      style={{ height: expenseHeight }}
                    />
                  </View>
                  <AppText variant="caption" tone="faint" className="text-[9px] leading-[12px]" numberOfLines={1}>
                    {index % showEvery === 0 || index === data.length - 1 ? point.label : ''}
                  </AppText>
                </View>
              );
            })}
          </View>
        </View>
      </ScrollView>
      {showLegend ? (
        <View className="mt-3 flex-row items-center gap-4">
          <View className="flex-row items-center gap-1.5">
            <View className="h-2.5 w-2.5 rounded-full bg-primary" />
            <AppText variant="caption" tone="muted">Money in</AppText>
          </View>
          <View className="flex-row items-center gap-1.5">
            <View className="h-2.5 w-2.5 rounded-full bg-danger/80" />
            <AppText variant="caption" tone="muted">Money out</AppText>
          </View>
        </View>
      ) : null}
    </View>
  );
}

export function DonutChart({
  data,
  size = 148,
  thickness = 17,
  centerValue,
  centerLabel,
  className,
}: {
  data: Array<{ label: string; value: number; color: string }>;
  size?: number;
  thickness?: number;
  centerValue?: string;
  centerLabel?: string;
  className?: string;
}) {
  const total = data.reduce((sum, item) => sum + Math.max(0, item.value), 0);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  let cumulative = 0;

  return (
    <View className={cn('items-center justify-center', className)} style={{ width: size, height: size }}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="#F0ECFF"
          strokeWidth={thickness}
          fill="none"
        />
        {total > 0
          ? data.map((item, index) => {
              const fraction = Math.max(0, item.value) / total;
              const length = fraction * circumference;
              const dash = Math.max(0, length - 2.5);
              const offset = cumulative * circumference;
              cumulative += fraction;
              if (length <= 0) return null;
              return (
                <Circle
                  key={`${item.label}-${index}`}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  stroke={item.color}
                  strokeWidth={thickness}
                  fill="none"
                  strokeLinecap="round"
                  strokeDasharray={`${dash} ${circumference - dash}`}
                  strokeDashoffset={-offset}
                />
              );
            })
          : null}
      </Svg>
      <View className="absolute items-center justify-center">
        {centerValue ? (
          <AppText variant="heading" className="text-[17px]" numberOfLines={1}>
            {centerValue}
          </AppText>
        ) : null}
        {centerLabel ? (
          <AppText variant="caption" tone="muted" className="mt-0.5 text-[10px]">
            {centerLabel}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

export function CategoryLegend({
  data,
  className,
}: {
  data: Array<{ label: string; value: number; color: string }>;
  className?: string;
}) {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  return (
    <View className={cn('gap-2.5', className)}>
      {data.slice(0, 5).map((item) => (
        <View key={item.label} className="flex-row items-center gap-2.5">
          <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
          <AppText variant="caption" className="flex-1" numberOfLines={1}>
            {item.label}
          </AppText>
          <AppText variant="captionStrong" tone="muted">
            {total > 0 ? `${Math.round((item.value / total) * 100)}%` : '0%'}
          </AppText>
        </View>
      ))}
    </View>
  );
}

export function Sparkline({
  values,
  color = chartColors.primary,
  height = 42,
  width = 92,
}: {
  values: number[];
  color?: string;
  height?: number;
  width?: number;
}) {
  const min = Math.min(...values, 0);
  const max = Math.max(...values, 1);
  const range = max - min || 1;
  const points = values.map((value, index) => ({
    x: 3 + (index / Math.max(1, values.length - 1)) * (width - 6),
    y: 3 + (height - 6) - ((value - min) / range) * (height - 6),
  }));
  return (
    <Svg width={width} height={height}>
      <Path
        d={buildSmoothPath(points)}
        fill="none"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
        opacity={0.95}
      />
    </Svg>
  );
}

export function formatCompact(valueMinor: number): string {
  return compactNumber(valueMinor);
}

export const palette = {
  ink: '#15132B',
  inkSoft: '#3F3B57',
  inkMuted: '#77738E',
  inkFaint: '#A5A1B8',
  primary: '#6C4EF6',
  primaryDark: '#5638D8',
  primarySoft: '#8B72FF',
  primaryPale: '#EDE8FF',
  primaryWash: '#F6F2FF',
  canvas: '#F7F5FF',
  surface: '#FFFFFF',
  lilac: '#F0ECFF',
  line: '#ECE9F5',
  success: '#12B981',
  successSoft: '#D9F8EC',
  successDark: '#07855B',
  danger: '#F04438',
  dangerSoft: '#FDE9E7',
  dangerDark: '#B42318',
  warning: '#F59E0B',
  warningSoft: '#FEF3D7',
  warningDark: '#B45309',
  navy: '#1C1740',
  navyDeep: '#130F2E',
} as const;

export const categoryColors = [
  '#6C4EF6',
  '#12B981',
  '#F59E0B',
  '#F04438',
  '#0EA5E9',
  '#EC4899',
  '#8B5CF6',
  '#14B8A6',
  '#F97316',
  '#64748B',
] as const;

export const chartColors = {
  primary: '#6C4EF6',
  primaryFill: 'rgba(108, 78, 246, 0.16)',
  success: '#12B981',
  successFill: 'rgba(18, 185, 129, 0.14)',
  danger: '#F04438',
  grid: '#ECE9F5',
  muted: '#A5A1B8',
} as const;

export const shadows = {
  card: {
    shadowColor: '#2F2360',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 4,
  },
  float: {
    shadowColor: '#6C4EF6',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.32,
    shadowRadius: 22,
    elevation: 8,
  },
} as const;

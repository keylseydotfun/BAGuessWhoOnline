export interface SchoolTheme {
  label: string;
  accent: string;
  badgeBg: string;
  gradient: string;
  pattern: string;
}

export const SCHOOL_THEMES: Record<string, SchoolTheme> = {
  Abydos: {
    label: 'Abydos',
    accent: '#00B4D8',
    badgeBg: '#0891B2',
    gradient: 'linear-gradient(155deg, #22D3EE 0%, #0EA5E9 52%, #0369A1 100%)',
    pattern: 'repeating-linear-gradient(135deg, rgba(255,255,255,0.12) 0 12px, transparent 12px 26px)',
  },
  Gehenna: {
    label: 'Gehenna',
    accent: '#DC2626',
    badgeBg: '#B91C1C',
    gradient: 'linear-gradient(155deg, #B91C1C 0%, #7F1D1D 52%, #29141C 100%)',
    pattern: 'repeating-linear-gradient(-45deg, rgba(255,255,255,0.08) 0 8px, transparent 8px 22px)',
  },
  Trinity: {
    label: 'Trinity',
    accent: '#F59E0B',
    badgeBg: '#D97706',
    gradient: 'linear-gradient(155deg, #FCD34D 0%, #F59E0B 48%, #B45309 100%)',
    pattern: 'radial-gradient(circle at 22% 18%, rgba(255,255,255,0.28) 0 28%, transparent 29%), repeating-linear-gradient(45deg, rgba(255,255,255,0.09) 0 6px, transparent 6px 20px)',
  },
  Millennium: {
    label: 'Millennium',
    accent: '#3B82F6',
    badgeBg: '#2563EB',
    gradient: 'linear-gradient(155deg, #38BDF8 0%, #2563EB 54%, #1E3A8A 100%)',
    pattern: 'linear-gradient(rgba(255,255,255,0.11) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.11) 1px, transparent 1px)',
  },
  Hyakkiyako: {
    label: 'Hyakkiyako',
    accent: '#EC4899',
    badgeBg: '#DB2777',
    gradient: 'linear-gradient(155deg, #F472B6 0%, #DB2777 52%, #831843 100%)',
    pattern: 'radial-gradient(circle at 80% 25%, rgba(255,255,255,0.2) 0 18%, transparent 19%), repeating-linear-gradient(60deg, rgba(255,255,255,0.08) 0 10px, transparent 10px 24px)',
  },
  Shanhaijing: {
    label: 'Shanhaijing',
    accent: '#10B981',
    badgeBg: '#059669',
    gradient: 'linear-gradient(155deg, #34D399 0%, #059669 52%, #064E3B 100%)',
    pattern: 'repeating-linear-gradient(45deg, rgba(255,255,255,0.09) 0 2px, transparent 2px 14px), repeating-linear-gradient(-45deg, rgba(255,255,255,0.09) 0 2px, transparent 2px 14px)',
  },
  RedWinter: {
    label: 'Red Winter',
    accent: '#E11D48',
    badgeBg: '#BE123C',
    gradient: 'linear-gradient(155deg, #FB7185 0%, #BE123C 52%, #4C0519 100%)',
    pattern: 'repeating-linear-gradient(120deg, rgba(255,255,255,0.11) 0 14px, transparent 14px 28px)',
  },
  Valkyrie: {
    label: 'Valkyrie',
    accent: '#6366F1',
    badgeBg: '#4F46E5',
    gradient: 'linear-gradient(155deg, #818CF8 0%, #4338CA 54%, #1E1B4B 100%)',
    pattern: 'repeating-linear-gradient(135deg, rgba(255,255,255,0.1) 0 4px, transparent 4px 16px)',
  },
  Arius: {
    label: 'Arius',
    accent: '#64748B',
    badgeBg: '#475569',
    gradient: 'linear-gradient(155deg, #64748B 0%, #334155 52%, #0F172A 100%)',
    pattern: 'repeating-linear-gradient(-45deg, rgba(255,255,255,0.07) 0 10px, transparent 10px 24px)',
  },
  SRT: {
    label: 'SRT',
    accent: '#475569',
    badgeBg: '#334155',
    gradient: 'linear-gradient(155deg, #94A3B8 0%, #475569 52%, #1E293B 100%)',
    pattern: 'linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)',
  },
  Highlander: {
    label: 'Highlander',
    accent: '#0284C7',
    badgeBg: '#0369A1',
    gradient: 'linear-gradient(155deg, #38BDF8 0%, #0284C7 52%, #0C4A6E 100%)',
    pattern: 'repeating-linear-gradient(90deg, rgba(255,255,255,0.1) 0 6px, transparent 6px 20px)',
  },
  WildHunt: {
    label: 'Wildhunt',
    accent: '#9333EA',
    badgeBg: '#7E22CE',
    gradient: 'linear-gradient(155deg, #C084FC 0%, #7E22CE 52%, #3B0764 100%)',
    pattern: 'radial-gradient(circle at 25% 25%, rgba(255,255,255,0.18) 0 18%, transparent 19%), repeating-linear-gradient(135deg, rgba(255,255,255,0.08) 0 8px, transparent 8px 20px)',
  },
  Odyssey: {
    label: 'Odyssey',
    accent: '#0D9488',
    badgeBg: '#0F766E',
    gradient: 'linear-gradient(155deg, #2DD4BF 0%, #0D9488 52%, #134E4A 100%)',
    pattern: 'repeating-linear-gradient(160deg, rgba(255,255,255,0.12) 0 8px, transparent 8px 22px)',
  },
  Kronos: {
    label: 'Kronos',
    accent: '#EA580C',
    badgeBg: '#C2410C',
    gradient: 'linear-gradient(155deg, #FB923C 0%, #EA580C 52%, #7C2D12 100%)',
    pattern: 'repeating-linear-gradient(45deg, rgba(255,255,255,0.1) 0 8px, transparent 8px 20px)',
  },
  Tokiwadai: {
    label: 'Tokiwadai',
    accent: '#CA8A04',
    badgeBg: '#A16207',
    gradient: 'linear-gradient(155deg, #FDE047 0%, #CA8A04 52%, #713F12 100%)',
    pattern: 'repeating-linear-gradient(135deg, rgba(255,255,255,0.12) 0 6px, transparent 6px 18px)',
  },
  Sakugawa: {
    label: 'Sakugawa',
    accent: '#16A34A',
    badgeBg: '#15803D',
    gradient: 'linear-gradient(155deg, #4ADE80 0%, #16A34A 52%, #14532D 100%)',
    pattern: 'repeating-linear-gradient(135deg, rgba(255,255,255,0.12) 0 6px, transparent 6px 18px)',
  },
  ETC: {
    label: 'Collaboration',
    accent: '#06B6D4',
    badgeBg: '#0891B2',
    gradient: 'linear-gradient(155deg, #67E8F9 0%, #06B6D4 50%, #0E7490 100%)',
    pattern: 'repeating-linear-gradient(45deg, rgba(255,255,255,0.12) 0 8px, transparent 8px 20px)',
  },
  NPC: {
    label: 'NPC',
    accent: '#0EA5E9',
    badgeBg: '#0284C7',
    gradient: 'linear-gradient(155deg, #7DD3FC 0%, #0284C7 52%, #0F172A 100%)',
    pattern: 'radial-gradient(circle at 75% 20%, rgba(255,255,255,0.18) 0 22%, transparent 23%), linear-gradient(rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.08) 1px, transparent 1px)',
  },
};

export function getSchoolTheme(school: string): SchoolTheme {
  return SCHOOL_THEMES[school] || SCHOOL_THEMES.NPC;
}

import type { CityTheme } from '../engine/types';

export type HouseStyle = 'cottage' | 'apartment' | 'hut' | 'cabin' | 'dome';
export type DecorKind = 'tree' | 'shrub' | 'palm' | 'pine' | 'crater' | 'rock' | 'lamp';

export interface ThemePalette {
  ground: string;
  groundSpeck: string;
  lot: string;
  road: string;
  roadEdge: string;
  roadLine: string;
  plaza: string;
  roofs: string[];
  walls: string[];
  houseStyle: HouseStyle;
  decor: DecorKind[];
  water: string | null;
  waterEdge: string;
  menuGradient: string;
}

export const THEMES: Record<CityTheme, ThemePalette> = {
  suburb: {
    ground: '#7CC46A',
    groundSpeck: '#6BB35A',
    lot: '#93D47F',
    road: '#6E7580',
    roadEdge: '#C9CED6',
    roadLine: '#F8E27A',
    plaza: '#D8CFBF',
    roofs: ['#3E6FD8', '#D9534F', '#8E5BB5', '#E08A2E', '#2F9E8F'],
    walls: ['#F4E3C8', '#FBEFDF', '#EAD7C0', '#F7E9E1'],
    houseStyle: 'cottage',
    decor: ['tree', 'tree', 'shrub', 'tree'],
    water: '#4FA8E0',
    waterEdge: '#9AD4F5',
    menuGradient: 'from-emerald-500/30',
  },
  metro: {
    ground: '#8E9AA6',
    groundSpeck: '#83909C',
    lot: '#A9B4BE',
    road: '#4B525C',
    roadEdge: '#B7BEC7',
    roadLine: '#F3F4F6',
    plaza: '#C8CDD3',
    roofs: ['#475569', '#334155', '#7C3AED', '#0EA5E9', '#DC2626'],
    walls: ['#E2E8F0', '#CBD5E1', '#F1F5F9', '#FDE68A'],
    houseStyle: 'apartment',
    decor: ['tree', 'lamp', 'shrub', 'lamp'],
    water: '#3B82C4',
    waterEdge: '#93C5FD',
    menuGradient: 'from-sky-500/30',
  },
  beach: {
    ground: '#F2D59B',
    groundSpeck: '#E8C784',
    lot: '#F8E3B5',
    road: '#B08D5B',
    roadEdge: '#F8EBD0',
    roadLine: '#FFF7E6',
    plaza: '#F5E6C8',
    roofs: ['#0EA5A4', '#F97316', '#EC4899', '#22C55E', '#3B82F6'],
    walls: ['#FFFFFF', '#FEF3C7', '#E0F2FE', '#FCE7F3'],
    houseStyle: 'hut',
    decor: ['palm', 'palm', 'shrub', 'rock'],
    water: '#22B5D8',
    waterEdge: '#A5F3FC',
    menuGradient: 'from-amber-400/30',
  },
  arctic: {
    ground: '#E8F1F8',
    groundSpeck: '#D5E3EE',
    lot: '#F6FAFD',
    road: '#94A3B8',
    roadEdge: '#FFFFFF',
    roadLine: '#E2E8F0',
    plaza: '#DCE7F0',
    roofs: ['#B91C1C', '#1D4ED8', '#047857', '#7C2D12', '#6D28D9'],
    walls: ['#A16207', '#92400E', '#B45309', '#78350F'],
    houseStyle: 'cabin',
    decor: ['pine', 'pine', 'rock', 'pine'],
    water: '#7DD3FC',
    waterEdge: '#E0F2FE',
    menuGradient: 'from-cyan-300/30',
  },
  moon: {
    ground: '#9CA3AF',
    groundSpeck: '#8A919C',
    lot: '#B4BAC3',
    road: '#4B5563',
    roadEdge: '#D1D5DB',
    roadLine: '#67E8F9',
    plaza: '#C5CAD1',
    roofs: ['#E5E7EB', '#D1D5DB', '#F3F4F6'],
    walls: ['#6B7280', '#4B5563', '#9CA3AF'],
    houseStyle: 'dome',
    decor: ['crater', 'crater', 'rock', 'lamp'],
    water: null,
    waterEdge: '#000000',
    menuGradient: 'from-slate-300/30',
  },
  mars: {
    ground: '#C8643B',
    groundSpeck: '#B5562F',
    lot: '#D97A50',
    road: '#6B2E1A',
    roadEdge: '#E9A07F',
    roadLine: '#FDE68A',
    plaza: '#DC8B66',
    roofs: ['#F8FAFC', '#E2E8F0', '#FDE68A'],
    walls: ['#7C2D12', '#9A3412', '#57534E'],
    houseStyle: 'dome',
    decor: ['crater', 'rock', 'rock', 'lamp'],
    water: null,
    waterEdge: '#000000',
    menuGradient: 'from-orange-500/30',
  },
};

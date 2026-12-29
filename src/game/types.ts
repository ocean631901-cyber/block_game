export const COLS = 10;
export const ROWS = 20;

export enum GameStatus {
  TitleMenu = 'TITLE_MENU',
  Playing = 'PLAYING',
  Paused = 'PAUSED',
  GameOver = 'GAME_OVER',
}

export type TetrominoType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';

export interface ActivePiece {
  type: TetrominoType;
  rotation: number; // 0..3
  x: number;
  y: number;
}

export type CellValue = TetrominoType | null;
export type BoardGrid = CellValue[][];

export interface TetrominoPalette {
  base: string;
  light: string;
  dark: string;
  border: string;
  ghost: string;
}

export const PIECE_PALETTE: Record<TetrominoType, TetrominoPalette> = {
  I: {
    base: '#38BDF8',
    light: '#7DD3FC',
    dark: '#0284C7',
    border: '#0369A1',
    ghost: 'rgba(56, 189, 248, 0.28)',
  },
  O: {
    base: '#F59E0B',
    light: '#FCD34D',
    dark: '#B45309',
    border: '#92400E',
    ghost: 'rgba(245, 158, 11, 0.28)',
  },
  T: {
    base: '#A78BFA',
    light: '#C4B5FD',
    dark: '#7C3AED',
    border: '#6D28D9',
    ghost: 'rgba(167, 139, 250, 0.28)',
  },
  S: {
    base: '#34D399',
    light: '#6EE7B7',
    dark: '#059669',
    border: '#047857',
    ghost: 'rgba(52, 211, 153, 0.28)',
  },
  Z: {
    base: '#F87171',
    light: '#FCA5A5',
    dark: '#DC2626',
    border: '#B91C1C',
    ghost: 'rgba(248, 113, 113, 0.28)',
  },
  J: {
    base: '#60A5FA',
    light: '#93C5FD',
    dark: '#2563EB',
    border: '#1D4ED8',
    ghost: 'rgba(96, 165, 250, 0.28)',
  },
  L: {
    base: '#FB923C',
    light: '#FDBA74',
    dark: '#EA580C',
    border: '#C2410C',
    ghost: 'rgba(251, 146, 60, 0.28)',
  },
};

export interface Coord {
  x: number;
  y: number;
}

// 4 rotation states per piece (SRS standard coordinates within bounding box)
export const PIECE_SHAPES: Record<TetrominoType, Coord[][]> = {
  I: [
    [{ x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 1 }],
    [{ x: 2, y: 0 }, { x: 2, y: 1 }, { x: 2, y: 2 }, { x: 2, y: 3 }],
    [{ x: 0, y: 2 }, { x: 1, y: 2 }, { x: 2, y: 2 }, { x: 3, y: 2 }],
    [{ x: 1, y: 0 }, { x: 1, y: 1 }, { x: 1, y: 2 }, { x: 1, y: 3 }],
  ],
  O: [
    [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
    [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
    [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
    [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
  ],
  T: [
    [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
    [{ x: 1, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 1, y: 2 }],
    [{ x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 1, y: 2 }],
    [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 1, y: 2 }],
  ],
  S: [
    [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }],
    [{ x: 1, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 2, y: 2 }],
    [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 0, y: 2 }, { x: 1, y: 2 }],
    [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 1, y: 2 }],
  ],
  Z: [
    [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
    [{ x: 2, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 1, y: 2 }],
    [{ x: 0, y: 1 }, { x: 1, y: 1 }, { x: 1, y: 2 }, { x: 2, y: 2 }],
    [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 0, y: 2 }],
  ],
  J: [
    [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
    [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 1 }, { x: 1, y: 2 }],
    [{ x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 2, y: 2 }],
    [{ x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 2 }, { x: 1, y: 2 }],
  ],
  L: [
    [{ x: 2, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
    [{ x: 1, y: 0 }, { x: 1, y: 1 }, { x: 1, y: 2 }, { x: 2, y: 2 }],
    [{ x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 0, y: 2 }],
    [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 1, y: 2 }],
  ],
};

export interface DifficultyPreset {
  id: 'easy' | 'normal' | 'fast';
  label: string;
  startLevel: number;
}

export const DIFFICULTY_PRESETS: DifficultyPreset[] = [
  { id: 'easy', label: '쉬움', startLevel: 1 },
  { id: 'normal', label: '보통', startLevel: 4 },
  { id: 'fast', label: '빠름', startLevel: 7 },
];

export interface ClearToast {
  id: number;
  label: string;
  points: number;
}

export interface SnapshotState {
  status: GameStatus;
  board: BoardGrid;
  active: ActivePiece | null;
  ghostY: number;
  holdPiece: TetrominoType | null;
  canHold: boolean;
  nextQueue: TetrominoType[];
  score: number;
  bestScore: number;
  level: number;
  lines: number;
  combo: number;
  maxCombo: number;
  clearingRows: number[];
  clearProgress: number; // 0..1
  lastToast: ClearToast | null;
  isNewBest: boolean;
  dropFlash: number; // 0..1 subtle impact pulse
}

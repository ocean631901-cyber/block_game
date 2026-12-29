import {
  ActivePiece,
  BoardGrid,
  COLS,
  Coord,
  PIECE_SHAPES,
  ROWS,
  TetrominoType,
} from './types';

const ALL_TYPES: TetrominoType[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

// SRS standard wall kick tables (y points down)
const JLSTZ_KICKS: Record<string, [number, number][]> = {
  '0>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '1>0': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '1>2': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '2>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '2>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '3>2': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '3>0': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '0>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
};

const I_KICKS: Record<string, [number, number][]> = {
  '0>1': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '1>0': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '1>2': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
  '2>1': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  '2>3': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '3>2': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '3>0': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  '0>3': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
};

export function createEmptyBoard(): BoardGrid {
  return Array.from({ length: ROWS }, () => Array<TetrominoType | null>(COLS).fill(null));
}

export function createBag(): TetrominoType[] {
  const bag = [...ALL_TYPES];
  for (let i = bag.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

export function getPieceCells(piece: ActivePiece): Coord[] {
  return PIECE_SHAPES[piece.type][piece.rotation].map((c) => ({
    x: piece.x + c.x,
    y: piece.y + c.y,
  }));
}

export function spawnPiece(type: TetrominoType): ActivePiece {
  return {
    type,
    rotation: 0,
    x: type === 'I' || type === 'O' ? 3 : 3,
    y: type === 'I' ? -1 : 0,
  };
}

export function isValidPosition(board: BoardGrid, piece: ActivePiece): boolean {
  const cells = getPieceCells(piece);
  for (const { x, y } of cells) {
    if (x < 0 || x >= COLS || y >= ROWS) {
      return false;
    }
    if (y >= 0 && board[y][x] !== null) {
      return false;
    }
  }
  return true;
}

export function computeGhostY(board: BoardGrid, piece: ActivePiece): number {
  let ghostY = piece.y;
  while (isValidPosition(board, { ...piece, y: ghostY + 1 })) {
    ghostY += 1;
  }
  return ghostY;
}

export function tryRotate(
  board: BoardGrid,
  piece: ActivePiece,
  dir: 1 | -1,
): ActivePiece | null {
  if (piece.type === 'O') return piece;
  const from = piece.rotation;
  const to = (from + dir + 4) % 4;
  const key = `${from}>${to}`;
  const kicks = piece.type === 'I' ? I_KICKS[key] : JLSTZ_KICKS[key];

  for (const [dx, dy] of kicks) {
    const candidate: ActivePiece = {
      ...piece,
      rotation: to,
      x: piece.x + dx,
      y: piece.y + dy,
    };
    if (isValidPosition(board, candidate)) {
      return candidate;
    }
  }
  return null;
}

export function lockPieceToBoard(board: BoardGrid, piece: ActivePiece): {
  nextBoard: BoardGrid;
  toppedOut: boolean;
} {
  const nextBoard = board.map((row) => [...row]);
  let toppedOut = false;

  for (const { x, y } of getPieceCells(piece)) {
    if (y < 0) {
      toppedOut = true;
      continue;
    }
    if (y < ROWS && x >= 0 && x < COLS) {
      nextBoard[y][x] = piece.type;
    }
  }

  return { nextBoard, toppedOut };
}

export function findFullRows(board: BoardGrid): number[] {
  const full: number[] = [];
  for (let r = 0; r < ROWS; r += 1) {
    if (board[r].every((cell) => cell !== null)) {
      full.push(r);
    }
  }
  return full;
}

export function removeRows(board: BoardGrid, rowsToRemove: number[]): BoardGrid {
  const removeSet = new Set(rowsToRemove);
  const remaining = board.filter((_, idx) => !removeSet.has(idx));
  const emptyCount = ROWS - remaining.length;
  const freshRows = Array.from({ length: emptyCount }, () =>
    Array<TetrominoType | null>(COLS).fill(null),
  );
  return [...freshRows, ...remaining];
}

export function getDropIntervalMs(level: number): number {
  // Smooth classic-feeling gravity curve (ms per row)
  const clamped = Math.max(1, Math.min(20, level));
  return Math.max(70, Math.round(900 * Math.pow(0.84, clamped - 1)));
}

export function getLineClearScore(count: number, level: number): {
  basePoints: number;
  label: string;
} {
  switch (count) {
    case 1:
      return { basePoints: 100 * level, label: '싱글' };
    case 2:
      return { basePoints: 300 * level, label: '더블!' };
    case 3:
      return { basePoints: 500 * level, label: '트리플!' };
    case 4:
      return { basePoints: 800 * level, label: '테트리스!' };
    default:
      return { basePoints: 0, label: '' };
  }
}

export const BEST_SCORE_STORAGE_KEY = 'brick-stack-best-score-v1';

export function loadBestScore(): number {
  try {
    const raw = window.localStorage.getItem(BEST_SCORE_STORAGE_KEY);
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function saveBestScore(score: number): void {
  try {
    window.localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(Math.floor(score)));
  } catch {
    // ignore storage quota errors
  }
}

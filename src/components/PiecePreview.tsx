import { PIECE_PALETTE, PIECE_SHAPES, TetrominoType } from '../game/types';

interface PiecePreviewProps {
  type: TetrominoType | null;
  dimmed?: boolean;
  size?: 'sm' | 'md';
}

export function PiecePreview({ type, dimmed = false, size = 'md' }: PiecePreviewProps) {
  if (!type) {
    return (
      <div
        className={`flex items-center justify-center ${
          size === 'sm' ? 'h-12 w-full' : 'h-16 w-full'
        }`}
        aria-hidden="true"
      >
        <div className="h-1 w-6 rounded-full bg-[#2A2F38]" />
      </div>
    );
  }

  const cells = PIECE_SHAPES[type][0];
  const palette = PIECE_PALETTE[type];

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const c of cells) {
    if (c.x < minX) minX = c.x;
    if (c.x > maxX) maxX = c.x;
    if (c.y < minY) minY = c.y;
    if (c.y > maxY) maxY = c.y;
  }

  const cols = maxX - minX + 1;
  const rows = maxY - minY + 1;
  const cellSize = size === 'sm' ? 16 : 20;
  const gap = 2;
  const width = cols * cellSize + (cols - 1) * gap;
  const height = rows * cellSize + (rows - 1) * gap;

  return (
    <div
      className={`flex items-center justify-center transition-opacity duration-150 ${
        size === 'sm' ? 'h-12 w-full' : 'h-16 w-full'
      } ${dimmed ? 'opacity-40 grayscale-[0.4]' : 'opacity-100'}`}
    >
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        aria-label={`${type} 블록`}
      >
        {cells.map((c, idx) => {
          const px = (c.x - minX) * (cellSize + gap);
          const py = (c.y - minY) * (cellSize + gap);
          const r = 3;
          return (
            <g key={idx}>
              <rect
                x={px}
                y={py}
                width={cellSize}
                height={cellSize}
                rx={r}
                fill={palette.base}
                stroke={palette.border}
                strokeWidth="0.75"
              />
              {/* Top & left subtle bevel highlight */}
              <path
                d={`M ${px + 2} ${py + cellSize - 2.5} L ${px + 2} ${py + 2.5} Q ${px + 2} ${py + 2} ${px + 2.5} ${py + 2} L ${px + cellSize - 2.5} ${py + 2}`}
                fill="none"
                stroke={palette.light}
                strokeWidth="1.5"
                strokeLinecap="round"
                opacity="0.65"
              />
              {/* Bottom & right subtle bevel shadow */}
              <path
                d={`M ${px + cellSize - 2} ${py + 3} L ${px + cellSize - 2} ${py + cellSize - 2.5} Q ${px + cellSize - 2} ${py + cellSize - 2} ${px + cellSize - 2.5} ${py + cellSize - 2} L ${px + 3} ${py + cellSize - 2}`}
                fill="none"
                stroke={palette.dark}
                strokeWidth="1.5"
                strokeLinecap="round"
                opacity="0.7"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

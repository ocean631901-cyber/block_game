import { useEffect, useRef } from 'react';
import { getPieceCells } from '../game/engine';
import {
  COLS,
  PIECE_PALETTE,
  ROWS,
  SnapshotState,
  TetrominoType,
} from '../game/types';

interface GameBoardProps {
  snapshot: SnapshotState;
  showGhost: boolean;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawBlock(
  ctx: CanvasRenderingContext2D,
  col: number,
  row: number,
  cellSize: number,
  type: TetrominoType,
  alpha = 1,
): void {
  const palette = PIECE_PALETTE[type];
  const pad = Math.max(1, cellSize * 0.055);
  const x = col * cellSize + pad;
  const y = row * cellSize + pad;
  const size = cellSize - pad * 2;
  const r = Math.max(3, cellSize * 0.14);

  ctx.save();
  ctx.globalAlpha = alpha;

  // Base tactile brick body
  drawRoundedRect(ctx, x, y, size, size, r);
  ctx.fillStyle = palette.base;
  ctx.fill();

  // Subtle matte vertical sheen gradient
  const grad = ctx.createLinearGradient(x, y, x, y + size);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
  grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.0)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.22)');
  drawRoundedRect(ctx, x, y, size, size, r);
  ctx.fillStyle = grad;
  ctx.fill();

  // Inner beveled face
  const inset = Math.max(2, cellSize * 0.13);
  if (size > inset * 2 + 2) {
    drawRoundedRect(ctx, x + inset, y + inset, size - inset * 2, size - inset * 2, r * 0.65);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Subtle crisp top highlight bar
    ctx.beginPath();
    ctx.moveTo(x + inset * 0.9, y + Math.max(1.5, cellSize * 0.07));
    ctx.lineTo(x + size - inset * 0.9, y + Math.max(1.5, cellSize * 0.07));
    ctx.strokeStyle = palette.light;
    ctx.globalAlpha = alpha * 0.7;
    ctx.lineWidth = Math.max(1.2, cellSize * 0.055);
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // Crisp outer edge
  ctx.globalAlpha = alpha;
  drawRoundedRect(ctx, x, y, size, size, r);
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.restore();
}

function drawGhostBlock(
  ctx: CanvasRenderingContext2D,
  col: number,
  row: number,
  cellSize: number,
  type: TetrominoType,
): void {
  const palette = PIECE_PALETTE[type];
  const pad = Math.max(1.5, cellSize * 0.08);
  const x = col * cellSize + pad;
  const y = row * cellSize + pad;
  const size = cellSize - pad * 2;
  const r = Math.max(3, cellSize * 0.14);

  ctx.save();
  drawRoundedRect(ctx, x, y, size, size, r);
  ctx.fillStyle = palette.ghost;
  ctx.globalAlpha = 0.22;
  ctx.fill();

  ctx.globalAlpha = 0.65;
  ctx.strokeStyle = palette.base;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([Math.max(3, cellSize * 0.14), Math.max(2, cellSize * 0.1)]);
  ctx.stroke();
  ctx.restore();
}

export function GameBoard({ snapshot, showGhost }: GameBoardProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const render = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cellSize = rect.width / COLS;
      const logicalW = rect.width;
      const logicalH = cellSize * ROWS;

      if (
        canvas.width !== Math.round(logicalW * dpr) ||
        canvas.height !== Math.round(logicalH * dpr)
      ) {
        canvas.width = Math.round(logicalW * dpr);
        canvas.height = Math.round(logicalH * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);

      // Matte recessed well background
      ctx.fillStyle = '#181B20';
      ctx.fillRect(0, 0, logicalW, logicalH);

      // Subtle architectural grid lines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.042)';
      ctx.lineWidth = 1;
      for (let c = 1; c < COLS; c += 1) {
        const x = Math.round(c * cellSize) + 0.5;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, logicalH);
        ctx.stroke();
      }
      for (let r = 1; r < ROWS; r += 1) {
        const y = Math.round(r * cellSize) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(logicalW, y);
        ctx.stroke();
      }

      // Subtle center guide crosshair dots on intersections
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      for (let c = 1; c < COLS; c += 1) {
        for (let r = 1; r < ROWS; r += 1) {
          ctx.fillRect(c * cellSize - 0.5, r * cellSize - 0.5, 1.5, 1.5);
        }
      }

      // Soft hard-drop pulse overlay
      if (snapshot.dropFlash > 0.01) {
        ctx.fillStyle = `rgba(229, 169, 60, ${snapshot.dropFlash * 0.07})`;
        ctx.fillRect(0, 0, logicalW, logicalH);
      }

      const clearingSet = new Set(snapshot.clearingRows);

      // Draw settled board cells
      for (let r = 0; r < ROWS; r += 1) {
        const isClearing = clearingSet.has(r);
        for (let c = 0; c < COLS; c += 1) {
          const val = snapshot.board[r][c];
          if (!val) continue;
          if (isClearing) {
            const fade = Math.max(0, 1 - snapshot.clearProgress);
            drawBlock(ctx, c, r, cellSize, val, fade);
          } else {
            drawBlock(ctx, c, r, cellSize, val, 1);
          }
        }

        if (isClearing) {
          const sweepAlpha = Math.sin(Math.min(1, snapshot.clearProgress) * Math.PI);
          ctx.save();
          ctx.fillStyle = `rgba(248, 250, 252, ${sweepAlpha * 0.72})`;
          ctx.fillRect(0, r * cellSize + 1, logicalW, cellSize - 2);
          ctx.restore();
        }
      }

      // Draw ghost piece & active piece
      if (snapshot.active && snapshot.clearingRows.length === 0) {
        if (showGhost && snapshot.ghostY !== snapshot.active.y) {
          const ghostCells = getPieceCells({ ...snapshot.active, y: snapshot.ghostY });
          for (const cell of ghostCells) {
            if (cell.y >= 0 && cell.y < ROWS) {
              drawGhostBlock(ctx, cell.x, cell.y, cellSize, snapshot.active.type);
            }
          }
        }

        const activeCells = getPieceCells(snapshot.active);
        for (const cell of activeCells) {
          if (cell.y >= 0 && cell.y < ROWS) {
            drawBlock(ctx, cell.x, cell.y, cellSize, snapshot.active.type, 1);
          }
        }
      }

      ctx.restore();
    };

    render();

    const ro = new ResizeObserver(render);
    ro.observe(container);
    return () => ro.disconnect();
  }, [snapshot, showGhost]);

  return (
    <div
      ref={containerRef}
      className="relative aspect-[1/2] w-full overflow-hidden rounded-lg bg-[#181B20]"
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full"
        aria-label="벽돌 쌓기 게임 보드"
      />
    </div>
  );
}

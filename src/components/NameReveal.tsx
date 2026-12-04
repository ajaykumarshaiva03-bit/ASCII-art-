import { useEffect, useRef } from 'react';
import { buildAsciiTextLine } from '../utils/asciiText';

interface NameRevealProps {
  onComplete: () => void;
  reducedMotion: boolean;
}

const TARGET_NAME = 'magluuu';
const FONT_STACK =
  '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

export function NameReveal({ onComplete, reducedMotion }: NameRevealProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let isDisposed = false;
    const startTime = performance.now();

    const charStaggerMs = 115;
    const floatAnimMs = 780;
    const fadeOutStart = 1650;
    const totalDuration = 2150;

    // Lush 2x scaled (16 rows tall) ASCII character art for "magluuu"
    const asciiLine = buildAsciiTextLine(TARGET_NAME, 0, {
      scale: 2,
      letterSpacing: 2,
      includeAura: true,
    });

    // Precompute per-letter center columns for gentle individual scale-enlarge/settle
    const letterCenterCol: number[] = new Array(TARGET_NAME.length).fill(0);
    const letterCounts: number[] = new Array(TARGET_NAME.length).fill(0);
    for (const cell of asciiLine.cells) {
      letterCenterCol[cell.charIndex] += cell.col;
      letterCounts[cell.charIndex]++;
    }
    for (let i = 0; i < TARGET_NAME.length; i++) {
      if (letterCounts[i] > 0) {
        letterCenterCol[i] /= letterCounts[i];
      }
    }

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    };

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);

    const render = (now: number) => {
      if (isDisposed) return;
      if (document.hidden) {
        rafId = requestAnimationFrame(render);
        return;
      }

      const elapsed = now - startTime;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h);

      const fadeOut =
        elapsed > fadeOutStart
          ? Math.max(0, 1 - (elapsed - fadeOutStart) / (totalDuration - fadeOutStart))
          : 1;

      const refSize = 16;
      ctx.font = `400 ${refSize}px ${FONT_STACK}`;
      const glyphRatio = Math.max(0.5, Math.min(0.72, ctx.measureText('M').width / refSize));
      const lineHeightFactor = 1.1;

      const isMobile = w < 640;
      const availW = Math.max(240, w * (isMobile ? 0.9 : 0.82));
      const availH = Math.max(160, h * 0.55);

      let fontSize = availW / (asciiLine.cols * glyphRatio);
      fontSize = Math.min(isMobile ? 5.8 : 10.2, fontSize);
      if (asciiLine.rows * fontSize * lineHeightFactor > availH) {
        fontSize = availH / (asciiLine.rows * lineHeightFactor);
      }
      fontSize = Math.max(3.2, fontSize);

      const cellW = fontSize * glyphRatio;
      const cellH = fontSize * lineHeightFactor;

      const totalW = asciiLine.cols * cellW;
      const totalH = asciiLine.rows * cellH;
      const leftX = (w - totalW) / 2;
      const topY = (h - totalH) / 2;

      ctx.font = `400 ${fontSize.toFixed(2)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Subtle glowing halo pass
      ctx.save();
      ctx.shadowColor = 'rgba(255, 255, 255, 0.45)';
      ctx.shadowBlur = isMobile ? 6 : 10;

      for (let i = 0; i < asciiLine.cells.length; i++) {
        const cell = asciiLine.cells[i];
        const charStart = 90 + cell.charIndex * charStaggerMs;
        const localElapsed = elapsed - charStart;
        if (localElapsed <= 0 && !reducedMotion) continue;

        const p = reducedMotion ? 1 : Math.min(1, localElapsed / floatAnimMs);
        // Smooth ease-out with slight enlarge & settle
        const ease = 1 - Math.pow(1 - p, 3);
        const floatY = reducedMotion ? 0 : (1 - ease) * 18 - Math.sin(p * Math.PI) * 5;

        // Slight scale swell (0.9 -> 1.07 -> 1.0) around each letter's center
        const letterScale = reducedMotion
          ? 1
          : 0.9 + 0.1 * ease + Math.sin(p * Math.PI) * 0.075;

        const centerCol = letterCenterCol[cell.charIndex] ?? cell.col;
        const centerRow = (asciiLine.rows - 1) / 2;

        const scaledCol = centerCol + (cell.col - centerCol) * letterScale;
        const scaledRow = centerRow + (cell.row - centerRow) * letterScale;

        const px = leftX + (scaledCol + 0.5) * cellW;
        const py = topY + (scaledRow + 0.5) * cellH + floatY;

        const lum = cell.isAura ? 200 : Math.round(220 + cell.brightness * 35);
        const alpha = cell.brightness * ease * fadeOut;
        if (alpha <= 0.01) continue;

        ctx.fillStyle = `rgba(${lum}, ${lum}, ${lum}, ${alpha.toFixed(3)})`;
        ctx.fillText(cell.char, px, py);
      }

      ctx.restore();

      if (elapsed >= totalDuration) {
        isDisposed = true;
        onComplete();
        return;
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      isDisposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
    };
  }, [onComplete, reducedMotion]);

  return (
    <div
      className="fixed inset-0 bg-black flex items-center justify-center overflow-hidden select-none"
      aria-live="polite"
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={TARGET_NAME}
        className="block w-full h-full"
      />
    </div>
  );
}

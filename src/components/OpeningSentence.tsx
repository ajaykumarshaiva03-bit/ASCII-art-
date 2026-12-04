import { useEffect, useRef } from 'react';
import {
  buildAsciiTextLine,
  getAsciiCursorLines,
  type AsciiTextLine,
} from '../utils/asciiText';

interface OpeningSentenceProps {
  onComplete: () => void;
  reducedMotion: boolean;
}

const FULL_SENTENCE = 'you are my seven minutes';
const FONT_STACK =
  '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

interface WrappedLine {
  text: string;
  startCharIndex: number;
  ascii: AsciiTextLine;
}

function buildWrappedAsciiLines(isMobile: boolean): WrappedLine[] {
  const chunks = isMobile
    ? ['you are', 'my seven', 'minutes']
    : ['you are my', 'seven minutes'];

  const result: WrappedLine[] = [];
  let cursor = 0;
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const idx = FULL_SENTENCE.indexOf(chunk, cursor);
    const startIdx = idx >= 0 ? idx : cursor;
    result.push({
      text: chunk,
      startCharIndex: startIdx,
      ascii: buildAsciiTextLine(chunk, startIdx, {
        scale: 1,
        letterSpacing: 1,
        includeAura: true,
      }),
    });
    cursor = startIdx + chunk.length + 1;
  }
  return result;
}

export function OpeningSentence({ onComplete, reducedMotion }: OpeningSentenceProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let isDisposed = false;
    const startTime = performance.now();

    const startTypingDelay = 340;
    const charStepMs = 70; // 24 chars * 70ms = 1680ms -> finishes around ~2.02s
    const fadeOutStart = 2580;
    const totalDuration = 3080;

    let cachedMobile = window.innerWidth < 680;
    let lines = buildWrappedAsciiLines(cachedMobile);
    const cursorRows = getAsciiCursorLines(1);

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;

      const nowMobile = w < 680;
      if (nowMobile !== cachedMobile) {
        cachedMobile = nowMobile;
        lines = buildWrappedAsciiLines(nowMobile);
      }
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

      // Compute stage alpha (fade in -> hold -> subtle fade out)
      const fadeIn = Math.min(1, elapsed / 380);
      const fadeOut =
        elapsed > fadeOutStart
          ? Math.max(0, 1 - (elapsed - fadeOutStart) / (totalDuration - fadeOutStart))
          : 1;
      const stageAlpha = fadeIn * fadeOut;

      // Determine how many characters are revealed
      const revealedFloat = reducedMotion
        ? FULL_SENTENCE.length
        : Math.max(0, (elapsed - startTypingDelay) / charStepMs);
      const revealedCount = Math.min(FULL_SENTENCE.length, Math.floor(revealedFloat));

      // Compute responsive ASCII glyph font size so all wrapped lines fit cleanly
      const maxCols = Math.max(...lines.map((l) => l.ascii.cols)) + 4;
      const refSize = 16;
      ctx.font = `400 ${refSize}px ${FONT_STACK}`;
      const glyphRatio = Math.max(0.5, Math.min(0.72, ctx.measureText('M').width / refSize));
      const lineHeightFactor = 1.15;

      const availW = Math.max(220, w * (cachedMobile ? 0.9 : 0.84));
      const availH = Math.max(180, h * 0.65);

      let fontSize = availW / (maxCols * glyphRatio);
      const maxAllowedFont = cachedMobile ? 7.2 : 11.5;
      fontSize = Math.min(maxAllowedFont, fontSize);

      const lineRowCount = 8;
      const lineGapRows = cachedMobile ? 4 : 5;
      const totalRows =
        lines.length * lineRowCount + (lines.length - 1) * lineGapRows;

      if (totalRows * fontSize * lineHeightFactor > availH) {
        fontSize = availH / (totalRows * lineHeightFactor);
      }
      fontSize = Math.max(3.6, fontSize);

      const cellW = fontSize * glyphRatio;
      const cellH = fontSize * lineHeightFactor;
      const blockHeight = totalRows * cellH;
      const topY = (h - blockHeight) / 2;

      ctx.font = `400 ${fontSize.toFixed(2)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      let activeLineIndex = lines.length - 1;
      let cursorCol = lines[activeLineIndex].ascii.cols + 1;

      for (let li = 0; li < lines.length; li++) {
        const line = lines[li];
        const lineWidth = line.ascii.cols * cellW;
        const leftX = (w - lineWidth) / 2;
        const lineTopY = topY + li * (lineRowCount + lineGapRows) * cellH;

        const lineEndChar = line.startCharIndex + line.text.length;
        if (revealedCount <= lineEndChar && revealedCount >= line.startCharIndex) {
          activeLineIndex = li;
        }

        // Track last visible column for ASCII cursor placement
        let maxVisibleColInLine = -1;

        for (let ci = 0; ci < line.ascii.cells.length; ci++) {
          const cell = line.ascii.cells[ci];
          if (cell.charIndex >= revealedCount) continue;

          if (!cell.isAura && cell.col > maxVisibleColInLine) {
            maxVisibleColInLine = cell.col;
          }

          // Gentle per-character reveal fade-in
          const ageChars = revealedFloat - cell.charIndex;
          const charFade = reducedMotion ? 1 : Math.min(1, Math.max(0, ageChars / 1.4));

          const lum = cell.isAura ? 190 : Math.round(215 + cell.brightness * 40);
          const alpha = cell.brightness * charFade * stageAlpha;
          if (alpha <= 0.01) continue;

          const px = leftX + (cell.col + 0.5) * cellW;
          const py = lineTopY + (cell.row + 0.5) * cellH;

          ctx.fillStyle = `rgba(${lum}, ${lum}, ${lum}, ${alpha.toFixed(3)})`;
          ctx.fillText(cell.char, px, py);
        }

        if (li === activeLineIndex) {
          cursorCol = maxVisibleColInLine >= 0 ? maxVisibleColInLine + 2 : 0;
        }
      }

      // Draw soft white glowing ASCII cursor
      const cursorBlink = reducedMotion
        ? 0.9
        : 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(elapsed * 0.008));
      const cursorAlpha = cursorBlink * stageAlpha;
      if (cursorAlpha > 0.02) {
        const activeLine = lines[activeLineIndex];
        const lineWidth = activeLine.ascii.cols * cellW;
        const leftX = (w - lineWidth) / 2;
        const lineTopY = topY + activeLineIndex * (lineRowCount + lineGapRows) * cellH;

        ctx.save();
        ctx.shadowColor = 'rgba(255, 255, 255, 0.9)';
        ctx.shadowBlur = 8;
        ctx.fillStyle = `rgba(255, 255, 255, ${cursorAlpha.toFixed(3)})`;

        for (let r = 0; r < cursorRows.length; r++) {
          const rowStr = cursorRows[r];
          for (let c = 0; c < rowStr.length; c++) {
            const ch = rowStr[c];
            if (ch === ' ') continue;
            const px = leftX + (cursorCol + c + 0.5) * cellW;
            const py = lineTopY + (r + 0.5) * cellH;
            ctx.fillText(ch, px, py);
          }
        }
        ctx.restore();
      }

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
        aria-label={FULL_SENTENCE}
        className="block w-full h-full"
      />
    </div>
  );
}

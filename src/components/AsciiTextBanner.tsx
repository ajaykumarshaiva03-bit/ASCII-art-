import { useEffect, useMemo, useRef } from 'react';
import { buildAsciiTextLine } from '../utils/asciiText';

interface AsciiTextBannerProps {
  /** Single line on desktop, or multi-line wrapped chunks on narrow mobile */
  desktopLines: string[];
  mobileLines?: string[];
  ariaLabel: string;
  maxFontDesktop?: number;
  maxFontMobile?: number;
  maxWidthRatio?: number;
  maxHeightPx?: number;
  brightnessScale?: number;
  className?: string;
}

const FONT_STACK =
  '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

export function AsciiTextBanner({
  desktopLines,
  mobileLines,
  ariaLabel,
  maxFontDesktop = 4.6,
  maxFontMobile = 3.2,
  maxWidthRatio = 0.92,
  maxHeightPx = 76,
  brightnessScale = 1,
  className = '',
}: AsciiTextBannerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const builtDesktop = useMemo(
    () =>
      desktopLines.map((line) =>
        buildAsciiTextLine(line, 0, {
          scale: 1,
          letterSpacing: 1,
          includeAura: false,
        })
      ),
    [desktopLines]
  );

  const builtMobile = useMemo(
    () =>
      (mobileLines ?? desktopLines).map((line) =>
        buildAsciiTextLine(line, 0, {
          scale: 1,
          letterSpacing: 1,
          includeAura: false,
        })
      ),
    [desktopLines, mobileLines]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = () => {
      const vw = window.innerWidth;
      const isMobile = vw < 640;
      const lines = isMobile ? builtMobile : builtDesktop;

      const refSize = 16;
      ctx.font = `400 ${refSize}px ${FONT_STACK}`;
      const glyphRatio = Math.max(0.5, Math.min(0.72, ctx.measureText('M').width / refSize));
      const lineHeightFactor = 1.12;

      const maxCols = Math.max(...lines.map((l) => l.cols));
      const lineRows = 8;
      const gapRows = 3;
      const totalRows = lines.length * lineRows + (lines.length - 1) * gapRows;

      const availW = Math.max(200, Math.min(960, vw * maxWidthRatio));
      let fontSize = availW / (maxCols * glyphRatio);
      fontSize = Math.min(isMobile ? maxFontMobile : maxFontDesktop, fontSize);

      if (totalRows * fontSize * lineHeightFactor > maxHeightPx) {
        fontSize = maxHeightPx / (totalRows * lineHeightFactor);
      }
      fontSize = Math.max(2.3, fontSize);

      const cellW = fontSize * glyphRatio;
      const cellH = fontSize * lineHeightFactor;

      const width = Math.ceil(maxCols * cellW + 4);
      const height = Math.ceil(totalRows * cellH + 4);

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      ctx.font = `400 ${fontSize.toFixed(2)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let li = 0; li < lines.length; li++) {
        const line = lines[li];
        const lineW = line.cols * cellW;
        const offsetX = (width - lineW) / 2;
        const offsetY = 2 + li * (lineRows + gapRows) * cellH;

        for (let ci = 0; ci < line.cells.length; ci++) {
          const cell = line.cells[ci];
          const alpha = Math.min(1, cell.brightness * brightnessScale);
          const lum = Math.round(190 + cell.brightness * 65);
          ctx.fillStyle = `rgba(${lum}, ${lum}, ${lum}, ${alpha.toFixed(3)})`;
          ctx.fillText(
            cell.char,
            offsetX + (cell.col + 0.5) * cellW,
            offsetY + (cell.row + 0.5) * cellH
          );
        }
      }
    };

    draw();
    window.addEventListener('resize', draw);
    window.addEventListener('orientationchange', draw);
    return () => {
      window.removeEventListener('resize', draw);
      window.removeEventListener('orientationchange', draw);
    };
  }, [
    builtDesktop,
    builtMobile,
    brightnessScale,
    maxFontDesktop,
    maxFontMobile,
    maxHeightPx,
    maxWidthRatio,
  ]);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={ariaLabel}
      className={`block mx-auto ${className}`}
    />
  );
}

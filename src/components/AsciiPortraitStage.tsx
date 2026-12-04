import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  buildResponsiveAsciiGrid,
  type AsciiGrid,
  type DecodedPortrait,
} from '../utils/asciiPortrait';
import { AmbientAsciiHearts } from './AmbientAsciiHearts';
import { AsciiTextBanner } from './AsciiTextBanner';

interface AsciiPortraitStageProps {
  portrait: DecodedPortrait | null;
  portraitStatus: 'loading' | 'ready' | 'missing' | 'error';
  reducedMotion: boolean;
  onReplay: () => void;
}

interface TouchBubble {
  x: number;
  y: number;
  vx: number;
  vy: number;
  startRadius: number;
  endRadius: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  createdAt: number;
  duration: number;
}

interface TouchAsciiSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  char: string;
  size: number;
  createdAt: number;
  duration: number;
}

interface TouchRipple {
  x: number;
  y: number;
  maxRadius: number;
  createdAt: number;
  duration: number;
}

const SPARK_CHARS = ['.', '*', '+', 'o'];
const FONT_STACK =
  '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

export function AsciiPortraitStage({
  portrait,
  portraitStatus,
  reducedMotion,
  onReplay,
}: AsciiPortraitStageProps) {
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gridRef = useRef<AsciiGrid | null>(null);

  const bubblesRef = useRef<TouchBubble[]>([]);
  const sparksRef = useRef<TouchAsciiSpark[]>([]);
  const ripplesRef = useRef<TouchRipple[]>([]);

  const assemblyStartRef = useRef<number | null>(null);
  const isAssembledRef = useRef<boolean>(reducedMotion);
  const scheduleFrameRef = useRef<(() => void) | null>(null);

  const [finalRevealed, setFinalRevealed] = useState(reducedMotion);
  const [canvasBox, setCanvasBox] = useState<{ width: number; height: number }>({
    width: 320,
    height: 400,
  });

  // Reveal final romantic text ("Someone Special" & "Every little detail reminds me of you.")
  // after the ~4s portrait assembly (completing the ~12s total experience).
  useEffect(() => {
    if (reducedMotion) {
      setFinalRevealed(true);
      isAssembledRef.current = true;
      return;
    }

    if (portraitStatus === 'missing' || portraitStatus === 'error') {
      const timer = window.setTimeout(() => {
        setFinalRevealed(true);
      }, 600);
      return () => window.clearTimeout(timer);
    }

    if (portraitStatus !== 'ready') return;

    const timer = window.setTimeout(() => {
      setFinalRevealed(true);
    }, 3700);

    return () => window.clearTimeout(timer);
  }, [portraitStatus, reducedMotion]);

  const recomputeGrid = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !portrait) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isMobile = vw < 540;

    // Reserve clean vertical breathing room for ASCII header above and ASCII caption + Replay button below
    const horizontalPad = isMobile ? 20 : 64;
    const verticalReserve = isMobile ? 204 : 244;

    const availW = Math.max(220, vw - horizontalPad);
    const availH = Math.max(240, vh - verticalReserve);

    const grid = buildResponsiveAsciiGrid(portrait, availW, availH, ctx, FONT_STACK);
    gridRef.current = grid;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(grid.canvasWidth * dpr);
    canvas.height = Math.round(grid.canvasHeight * dpr);
    canvas.style.width = `${grid.canvasWidth}px`;
    canvas.style.height = `${grid.canvasHeight}px`;

    setCanvasBox((prev) =>
      prev.width === grid.canvasWidth && prev.height === grid.canvasHeight
        ? prev
        : { width: grid.canvasWidth, height: grid.canvasHeight }
    );

    if (scheduleFrameRef.current) {
      scheduleFrameRef.current();
    }
  }, [portrait]);

  // Main Canvas render loop + Resize / Orientation listeners
  useEffect(() => {
    if (portraitStatus !== 'ready' || !portrait) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let isDisposed = false;
    let frameScheduled = false;

    if (assemblyStartRef.current === null) {
      assemblyStartRef.current = performance.now();
    }

    const assemblyDuration = 3800; // 8s -> ~11.8s

    const drawFrame = (now: number) => {
      frameScheduled = false;
      if (isDisposed) return;

      if (document.hidden) {
        return;
      }

      const grid = gridRef.current;
      if (!grid) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Clear to pure black
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, grid.canvasWidth, grid.canvasHeight);

      const start = assemblyStartRef.current ?? now;
      const elapsed = Math.max(0, now - start);
      const rawProgress = reducedMotion ? 1 : Math.min(1, elapsed / assemblyDuration);
      if (rawProgress >= 1) {
        isAssembledRef.current = true;
      }

      // Prune expired touch effects
      ripplesRef.current = ripplesRef.current.filter(
        (r) => now - r.createdAt < r.duration
      );
      bubblesRef.current = bubblesRef.current.filter(
        (b) => now - b.createdAt < b.duration
      );
      sparksRef.current = sparksRef.current.filter(
        (s) => now - s.createdAt < s.duration
      );

      const ripples = ripplesRef.current;
      const bubbles = bubblesRef.current;
      const sparks = sparksRef.current;

      ctx.font = `400 ${grid.fontSize.toFixed(2)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const rippleBand = Math.max(24, grid.canvasWidth * 0.085);

      // Draw ASCII portrait characters
      const cells = grid.cells;
      for (let i = 0; i < cells.length; i++) {
        const cell = cells[i];
        if (cell.char === ' ') continue;

        let x = cell.tx;
        let y = cell.ty;
        let alpha = 1;

        if (!isAssembledRef.current) {
          const localP = Math.max(
            0,
            Math.min(1, (rawProgress - cell.delay * 0.45) / (1 - cell.delay * 0.45))
          );
          const ease = 1 - Math.pow(1 - localP, 3);
          const inv = 1 - ease;
          x += cell.sx * inv;
          y += cell.sy * inv;
          alpha = 0.12 + 0.88 * ease;
        }

        let shimmerBoost = 0;

        // Apply gentle ripple displacement + shimmer near recent touch points
        if (ripples.length > 0 && !reducedMotion) {
          for (let ri = 0; ri < ripples.length; ri++) {
            const rp = ripples[ri];
            const rpProgress = (now - rp.createdAt) / rp.duration;
            const currentRadius = rp.maxRadius * (1 - Math.pow(1 - rpProgress, 2.2));
            const dx = x - rp.x;
            const dy = y - rp.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const delta = Math.abs(dist - currentRadius);

            if (delta < rippleBand) {
              const wave = Math.cos((delta / rippleBand) * (Math.PI / 2));
              const decay = 1 - rpProgress;
              const strength = wave * wave * decay;
              const invDist = dist > 0.001 ? 1 / dist : 0;
              x += dx * invDist * strength * 4.5;
              y += dy * invDist * strength * 4.5 - strength * 1.4;
              shimmerBoost = Math.max(shimmerBoost, strength);
            }
          }
        }

        // Map cell brightness + shimmer into monochrome white/soft-grey luminance
        const lum = Math.min(
          255,
          Math.round(56 + cell.brightness * 199 + shimmerBoost * 75)
        );
        const charAlpha = Math.min(1, alpha * (0.38 + cell.brightness * 0.62 + shimmerBoost * 0.35));

        ctx.fillStyle = `rgba(${lum}, ${lum}, ${lum}, ${charAlpha.toFixed(3)})`;
        ctx.fillText(cell.char, x, y);
      }

      // Draw subtle expanding ripple rings
      if (ripples.length > 0 && !reducedMotion) {
        for (let i = 0; i < ripples.length; i++) {
          const rp = ripples[i];
          const p = (now - rp.createdAt) / rp.duration;
          const easeOut = 1 - Math.pow(1 - p, 2.2);
          const radius = rp.maxRadius * easeOut;
          const ringAlpha = (1 - p) * 0.28;
          if (ringAlpha <= 0.01) continue;

          ctx.beginPath();
          ctx.arc(rp.x, rp.y, radius, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(255, 255, 255, ${ringAlpha.toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      // Draw tiny ASCII shimmer characters around touch points
      if (sparks.length > 0) {
        const sparkFontSize = Math.max(9, Math.round(grid.fontSize * 1.35));
        ctx.font = `400 ${sparkFontSize}px ${FONT_STACK}`;
        for (let i = 0; i < sparks.length; i++) {
          const sp = sparks[i];
          const p = (now - sp.createdAt) / sp.duration;
          const ease = 1 - Math.pow(1 - p, 2);
          const px = sp.x + sp.vx * ease;
          const py = sp.y + sp.vy * ease;
          const spAlpha = p < 0.2 ? p / 0.2 : Math.max(0, 1 - (p - 0.2) / 0.8);

          if (spAlpha <= 0.01) continue;
          ctx.fillStyle = `rgba(255, 255, 255, ${(spAlpha * 0.85).toFixed(3)})`;
          ctx.fillText(sp.char, px, py);
        }
      }

      // Draw translucent glowing bubbles rising from touch point
      if (bubbles.length > 0) {
        ctx.save();
        for (let i = 0; i < bubbles.length; i++) {
          const b = bubbles[i];
          const p = (now - b.createdAt) / b.duration;
          const sec = (now - b.createdAt) / 1000;
          const easeOut = 1 - Math.pow(1 - p, 2.1);

          const bx =
            b.x +
            b.vx * sec +
            Math.sin(sec * b.swayFreq + b.phase) * b.swayAmp * p;
          const by = b.y + b.vy * sec * (1 - p * 0.25);
          const radius = b.startRadius + (b.endRadius - b.startRadius) * easeOut;

          const fadeIn = Math.min(1, p / 0.14);
          const fadeOut = p > 0.55 ? Math.max(0, 1 - (p - 0.55) / 0.45) : 1;
          const bAlpha = fadeIn * fadeOut;
          if (bAlpha <= 0.01) continue;

          // Subtle translucent fill
          ctx.beginPath();
          ctx.arc(bx, by, radius, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 255, 255, ${(bAlpha * 0.055).toFixed(3)})`;
          ctx.fill();

          // Soft glowing white outline
          ctx.shadowColor = 'rgba(255, 255, 255, 0.75)';
          ctx.shadowBlur = 8;
          ctx.strokeStyle = `rgba(255, 255, 255, ${(bAlpha * 0.72).toFixed(3)})`;
          ctx.lineWidth = 1.1;
          ctx.stroke();

          // Tiny delicate specular highlight arc inside bubble
          ctx.shadowBlur = 0;
          ctx.beginPath();
          ctx.arc(
            bx - radius * 0.28,
            by - radius * 0.28,
            Math.max(1.5, radius * 0.22),
            Math.PI * 1.1,
            Math.PI * 1.65
          );
          ctx.strokeStyle = `rgba(255, 255, 255, ${(bAlpha * 0.65).toFixed(3)})`;
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }
        ctx.restore();
      }

      // Keep animating only while assembly or interactive touch particles remain active
      const needsMoreFrames =
        !isAssembledRef.current ||
        ripplesRef.current.length > 0 ||
        bubblesRef.current.length > 0 ||
        sparksRef.current.length > 0;

      if (needsMoreFrames) {
        scheduleNext();
      }
    };

    const scheduleNext = () => {
      if (isDisposed || frameScheduled) return;
      frameScheduled = true;
      rafId = requestAnimationFrame(drawFrame);
    };

    scheduleFrameRef.current = scheduleNext;
    recomputeGrid();
    scheduleNext();

    let resizeTimer = 0;
    const handleResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        recomputeGrid();
      }, 60);
    };

    const handleVisibility = () => {
      if (!document.hidden) {
        scheduleNext();
      }
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      isDisposed = true;
      scheduleFrameRef.current = null;
      cancelAnimationFrame(rafId);
      window.clearTimeout(resizeTimer);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [portrait, portraitStatus, recomputeGrid, reducedMotion]);

  const spawnBubbleBurst = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      const grid = gridRef.current;
      if (!canvas || !grid) return;

      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const x = ((clientX - rect.left) / rect.width) * grid.canvasWidth;
      const y = ((clientY - rect.top) / rect.height) * grid.canvasHeight;
      const now = performance.now();
      const isMobile = window.innerWidth < 540;

      // Subtle ripple around touched coordinates
      ripplesRef.current.push({
        x,
        y,
        maxRadius: isMobile
          ? Math.min(95, grid.canvasWidth * 0.34)
          : Math.min(135, grid.canvasWidth * 0.28),
        createdAt: now,
        duration: 850,
      });

      // Keep active pool bounded for smooth mobile FPS
      const maxBubbles = isMobile ? 24 : 38;
      const count = isMobile ? 6 : 9;

      for (let i = 0; i < count; i++) {
        if (bubblesRef.current.length >= maxBubbles) {
          bubblesRef.current.shift();
        }
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
        const speed = (isMobile ? 36 : 48) + Math.random() * 44;
        const startR = 2.5 + Math.random() * 3.5;

        bubblesRef.current.push({
          x: x + (Math.random() - 0.5) * 14,
          y: y + (Math.random() - 0.5) * 10,
          vx: Math.cos(angle) * speed * 0.65,
          vy: -Math.abs(Math.sin(angle) * speed) - 18,
          startRadius: startR,
          endRadius: startR + (isMobile ? 9 : 13) + Math.random() * 11,
          swayAmp: 6 + Math.random() * 10,
          swayFreq: 2.2 + Math.random() * 2.4,
          phase: Math.random() * Math.PI * 2,
          createdAt: now,
          duration: (reducedMotion ? 650 : 1250) + Math.random() * 550,
        });
      }

      // Tiny ASCII characters around interaction point
      const sparkCount = isMobile ? 8 : 12;
      const maxSparks = isMobile ? 32 : 52;
      for (let i = 0; i < sparkCount; i++) {
        if (sparksRef.current.length >= maxSparks) {
          sparksRef.current.shift();
        }
        const angle = (Math.PI * 2 * i) / sparkCount + (Math.random() - 0.5) * 0.45;
        const dist = 22 + Math.random() * (isMobile ? 34 : 48);
        sparksRef.current.push({
          x,
          y,
          vx: Math.cos(angle) * dist,
          vy: Math.sin(angle) * dist - 14,
          char: SPARK_CHARS[i % SPARK_CHARS.length],
          size: 11,
          createdAt: now,
          duration: 720 + Math.random() * 340,
        });
      }

      if (scheduleFrameRef.current) {
        scheduleFrameRef.current();
      }
    },
    [reducedMotion]
  );

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    spawnBubbleBurst(e.clientX, e.clientY);
  };

  return (
    <main
      ref={stageWrapperRef}
      className="relative min-h-[100dvh] w-full bg-black flex flex-col items-center justify-center px-3 py-4 sm:px-6 sm:py-6 overflow-hidden select-none"
    >
      <AmbientAsciiHearts reducedMotion={reducedMotion} />

      <div className="relative z-10 flex flex-col items-center justify-center w-full max-w-5xl">
        <header
          className={`mb-2 sm:mb-3 transition-all duration-1000 ease-out ${
            finalRevealed
              ? 'opacity-100 translate-y-0'
              : 'opacity-0 translate-y-2 pointer-events-none'
          }`}
        >
          <AsciiTextBanner
            desktopLines={['Someone Special']}
            mobileLines={['Someone Special']}
            ariaLabel="Someone Special"
            maxFontDesktop={4.4}
            maxFontMobile={2.9}
            maxHeightPx={42}
            brightnessScale={0.96}
          />
        </header>

        {portraitStatus === 'ready' && (
          <div
            className="relative flex items-center justify-center"
            style={{
              width: `${canvasBox.width}px`,
              height: `${canvasBox.height}px`,
              maxWidth: '100%',
            }}
          >
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              role="img"
              aria-label="Interactive ASCII portrait"
              className="block cursor-pointer touch-manipulation"
            />
          </div>
        )}

        {portraitStatus === 'loading' && (
          <div className="flex items-center justify-center h-72 w-full">
            <span className="text-xs tracking-[0.2em] text-neutral-400">
              assembling...
            </span>
          </div>
        )}

        {(portraitStatus === 'missing' || portraitStatus === 'error') && (
          <div className="my-4 border border-neutral-800 bg-black/90 px-6 py-10 sm:px-10 sm:py-14 max-w-md w-full text-center">
            <pre
              className="text-[10px] sm:text-xs leading-[1.15] text-neutral-500 mb-6"
              aria-hidden="true"
            >
              {[
                '    . * .   . * .    ',
                '  * # # # * # # # *  ',
                '  + # # # # # # # +  ',
                '    . # # # # # .    ',
                '      . * # * .      ',
                '        . * .        ',
              ].join('\n')}
            </pre>
            <p className="text-xs sm:text-sm text-neutral-200 tracking-wide mb-2">
              Source photograph asset is missing.
            </p>
            <p className="text-[11px] sm:text-xs text-neutral-500 leading-relaxed">
              Add the fixed photograph to{' '}
              <code className="text-neutral-300">src/assets/portrait.jpg</code> to
              generate her ASCII portrait locally.
            </p>
          </div>
        )}

        <footer
          className={`mt-2 sm:mt-3 flex flex-col items-center gap-3 transition-all duration-1000 ease-out delay-200 ${
            finalRevealed
              ? 'opacity-100 translate-y-0'
              : 'opacity-0 translate-y-2 pointer-events-none'
          }`}
        >
          <AsciiTextBanner
            desktopLines={['Every little detail reminds me of you.']}
            mobileLines={['Every little detail', 'reminds me of you.']}
            ariaLabel="Every little detail reminds me of you."
            maxFontDesktop={3.3}
            maxFontMobile={2.5}
            maxWidthRatio={0.94}
            maxHeightPx={58}
            brightnessScale={0.78}
          />

          <button
            type="button"
            onClick={onReplay}
            className="inline-flex items-center justify-center gap-2 min-h-[40px] sm:min-h-[40px] px-5 py-2 text-xs tracking-[0.16em] text-neutral-300 border border-neutral-800 rounded-md bg-black/80 hover:text-white hover:border-neutral-500 active:scale-[0.98] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/80"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Replay</span>
          </button>
        </footer>
      </div>
    </main>
  );
}

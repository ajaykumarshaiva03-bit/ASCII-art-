import { useEffect, useRef } from 'react';

interface AsciiHeartsStageProps {
  onComplete: () => void;
  reducedMotion: boolean;
}

interface HeartCharParticle {
  // Normalized target coords in [-1.35..1.35]
  hx: number;
  hy: number;
  // Initial scatter offset
  sx: number;
  sy: number;
  char: string;
  alpha: number;
  phaseOffset: number;
}

interface MiniFloatingHeart {
  nx: number;
  ny: number;
  speedY: number;
  driftAmp: number;
  driftFreq: number;
  phase: number;
  scale: number;
  alpha: number;
}

const HEART_CHARS = ['@', '#', '*', '+', '.', '/'];

// Classic 2D ASCII mini-heart art (no emojis)
const MINI_HEART_LINES = [
  ' .*. .*. ',
  '*###*###*',
  ' +#####+ ',
  '  .###.  ',
  '   .*.   ',
];

function isInsideHeart(x: number, y: number): number {
  // Implicit heart equation: (x^2 + y^2 - 1)^3 - x^2 * y^3 <= 0
  // Flip y so heart points downward
  const fy = -y;
  const a = x * x + fy * fy - 1;
  return a * a * a - x * x * fy * fy * fy;
}

export function AsciiHeartsStage({ onComplete, reducedMotion }: AsciiHeartsStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let isDisposed = false;
    const startTime = performance.now();
    const totalDuration = 3100; // ~5s -> ~8s window

    const isMobile = window.innerWidth < 640;

    // Build central ASCII heart grid of characters
    const cols = isMobile ? 34 : 52;
    const rows = isMobile ? 28 : 42;
    const particles: HeartCharParticle[] = [];

    for (let r = 0; r < rows; r++) {
      const ny = (r / (rows - 1)) * 2.5 - 1.28; // [-1.28 .. 1.22]
      for (let c = 0; c < cols; c++) {
        const nx = (c / (cols - 1)) * 2.6 - 1.3;
        const val = isInsideHeart(nx, ny);
        if (val <= 0.04) {
          // Edge gets denser '@', '#' while interior blends '*', '+', '.', '/'
          const edgeDist = Math.abs(val);
          let char = '+';
          let alpha = 0.72;
          if (edgeDist < 0.08) {
            char = (c + r) % 2 === 0 ? '@' : '#';
            alpha = 0.96;
          } else if (edgeDist < 0.25) {
            char = HEART_CHARS[(c + r) % 3]; // @, #, *
            alpha = 0.82;
          } else {
            char = HEART_CHARS[2 + ((c * 3 + r) % 4)]; // *, +, ., /
            alpha = 0.52 + ((c + r) % 3) * 0.12;
          }

          const angle = ((c * 37 + r * 73) % 360) * (Math.PI / 180);
          const dist = 120 + ((c * 19 + r * 41) % 160);

          particles.push({
            hx: nx,
            hy: ny,
            sx: Math.cos(angle) * dist,
            sy: Math.sin(angle) * dist,
            char,
            alpha,
            phaseOffset: (c * 0.17 + r * 0.23) % (Math.PI * 2),
          });
        }
      }
    }

    // Create smaller floating ASCII hearts around the central heart
    const miniCount = isMobile ? 5 : 9;
    const miniHearts: MiniFloatingHeart[] = [];
    for (let i = 0; i < miniCount; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const nx = 0.5 + side * (0.24 + ((i * 17) % 22) / 100);
      const ny = 0.18 + ((i * 19) % 72) / 100;
      miniHearts.push({
        nx,
        ny,
        speedY: 0.035 + (i % 3) * 0.015,
        driftAmp: 10 + (i % 4) * 5,
        driftFreq: 1.2 + (i % 3) * 0.4,
        phase: i * 1.1,
        scale: isMobile ? 0.68 + (i % 3) * 0.1 : 0.8 + (i % 3) * 0.14,
        alpha: 0.28 + (i % 3) * 0.14,
      });
    }

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const render = (now: number) => {
      if (isDisposed) return;

      if (document.hidden) {
        rafId = requestAnimationFrame(render);
        return;
      }

      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / totalDuration);

      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h);

      // Smooth fade in and fade out into portrait
      const fadeIn = Math.min(1, elapsed / 450);
      const fadeOut = elapsed > totalDuration - 520 ? Math.max(0, (totalDuration - elapsed) / 520) : 1;
      const stageAlpha = fadeIn * fadeOut;

      // Assembly progress (0..1 over first 1.25s)
      const gatherRaw = reducedMotion ? 1 : Math.min(1, elapsed / 1250);
      const gatherEase = 1 - Math.pow(1 - gatherRaw, 3);

      // Gentle heartbeat pulse
      const pulse = reducedMotion
        ? 1
        : 1 + Math.sin(elapsed * 0.0055) * 0.032 + Math.sin(elapsed * 0.011) * 0.014;

      const cx = w / 2;
      const cy = h / 2;
      const minDim = Math.min(w, h);
      const heartRadius = minDim * (w < 640 ? 0.28 : 0.25) * pulse;
      const charFontSize = Math.max(9, Math.round(minDim * (w < 640 ? 0.022 : 0.016)));

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `400 ${charFontSize}px "JetBrains Mono", ui-monospace, monospace`;

      // Render floating mini ASCII hearts in the periphery
      const miniFont = Math.max(8, Math.round(charFontSize * 0.72));
      ctx.font = `400 ${miniFont}px "JetBrains Mono", ui-monospace, monospace`;
      for (const mh of miniHearts) {
        const yWrapped = (mh.ny - (reducedMotion ? 0 : (elapsed / 1000) * mh.speedY) + 1) % 1;
        const px = mh.nx * w + (reducedMotion ? 0 : Math.sin(elapsed * 0.0015 * mh.driftFreq + mh.phase) * mh.driftAmp);
        const py = yWrapped * h;
        const a = mh.alpha * stageAlpha;
        if (a <= 0.01) continue;

        ctx.fillStyle = `rgba(220, 220, 220, ${a.toFixed(3)})`;
        const lineStep = miniFont * 1.05 * mh.scale;
        const startY = py - ((MINI_HEART_LINES.length - 1) * lineStep) / 2;
        for (let li = 0; li < MINI_HEART_LINES.length; li++) {
          ctx.fillText(MINI_HEART_LINES[li], px, startY + li * lineStep);
        }
      }

      // Render large central ASCII heart
      ctx.font = `400 ${charFontSize}px "JetBrains Mono", ui-monospace, monospace`;
      for (const p of particles) {
        const scatterMult = 1 - gatherEase;
        const shimmer = reducedMotion
          ? 0
          : Math.sin(elapsed * 0.004 + p.phaseOffset) * 1.6;
        const x = cx + p.hx * heartRadius + p.sx * scatterMult;
        const y = cy + p.hy * heartRadius * 0.94 + p.sy * scatterMult + shimmer;

        const a = p.alpha * stageAlpha * (0.35 + 0.65 * gatherEase);
        if (a <= 0.01) continue;

        const grey = p.char === '@' || p.char === '#' ? 255 : 205;
        ctx.fillStyle = `rgba(${grey}, ${grey}, ${grey}, ${a.toFixed(3)})`;
        ctx.fillText(p.char, x, y);
      }

      if (t >= 1) {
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
    };
  }, [onComplete, reducedMotion]);

  return (
    <div className="fixed inset-0 bg-black flex items-center justify-center overflow-hidden select-none">
      <canvas ref={canvasRef} className="block w-full h-full" aria-hidden="true" />
    </div>
  );
}

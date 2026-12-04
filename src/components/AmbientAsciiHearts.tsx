import { useEffect, useState } from 'react';

interface AmbientAsciiHeartsProps {
  reducedMotion: boolean;
}

interface CornerHeart {
  id: number;
  positionClass: string;
  delayMs: number;
  lines: string[];
}

const CORNER_HEARTS: CornerHeart[] = [
  {
    id: 1,
    positionClass: 'top-8 left-4 sm:top-14 sm:left-12 md:left-20',
    delayMs: 0,
    lines: [' .*. .*. ', '*###*###*', ' +#####+ ', '  .###.  ', '   .*.   '],
  },
  {
    id: 2,
    positionClass: 'top-12 right-4 sm:top-20 sm:right-14 md:right-24',
    delayMs: 450,
    lines: [' .+ .+. ', '+**+**+', ' ***** ', '  .*.  ', '   .   '],
  },
  {
    id: 3,
    positionClass: 'bottom-14 left-5 sm:bottom-20 sm:left-16 md:left-28',
    delayMs: 900,
    lines: [' .+ .+. ', '+**+**+', ' ***** ', '  .*.  ', '   .   '],
  },
  {
    id: 4,
    positionClass: 'bottom-10 right-5 sm:bottom-16 sm:right-14 md:right-24',
    delayMs: 1300,
    lines: [' .*. .*. ', '*###*###*', ' +#####+ ', '  .###.  ', '   .*.   '],
  },
];

export function AmbientAsciiHearts({ reducedMotion }: AmbientAsciiHeartsProps) {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (reducedMotion) return;

    let rafId = 0;
    let lastUpdate = 0;

    const loop = (now: number) => {
      if (!document.hidden && now - lastUpdate > 90) {
        lastUpdate = now;
        setTick(now);
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [reducedMotion]);

  return (
    <div
      className="pointer-events-none fixed inset-0 overflow-hidden select-none z-0"
      aria-hidden="true"
    >
      {CORNER_HEARTS.map((heart) => {
        const phase = reducedMotion ? 0 : (tick + heart.delayMs) * 0.0022;
        const offsetY = reducedMotion ? 0 : Math.sin(phase) * 5;
        const opacity = reducedMotion ? 0.3 : 0.22 + (Math.sin(phase * 1.3) + 1) * 0.12;

        return (
          <pre
            key={heart.id}
            className={`absolute ${heart.positionClass} text-[8px] sm:text-[10px] leading-[1.05] text-neutral-300 transition-opacity duration-300`}
            style={{
              opacity,
              transform: `translate3d(0, ${offsetY.toFixed(1)}px, 0)`,
            }}
          >
            {heart.lines.join('\n')}
          </pre>
        );
      })}
    </div>
  );
}

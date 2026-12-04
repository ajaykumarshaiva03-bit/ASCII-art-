import { useCallback, useEffect, useState } from 'react';
import { OpeningSentence } from './components/OpeningSentence';
import { NameReveal } from './components/NameReveal';
import { AsciiHeartsStage } from './components/AsciiHeartsStage';
import { AsciiPortraitStage } from './components/AsciiPortraitStage';
import {
  loadDecodedPortrait,
  resolveLocalPortraitAssetUrl,
  type DecodedPortrait,
} from './utils/asciiPortrait';

type Stage = 'sentence1' | 'name' | 'hearts' | 'portrait';

export default function App() {
  const [stage, setStage] = useState<Stage>('sentence1');
  const [replayCount, setReplayCount] = useState(0);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const [portrait, setPortrait] = useState<DecodedPortrait | null>(null);
  const [portraitStatus, setPortraitStatus] = useState<
    'loading' | 'ready' | 'missing' | 'error'
  >('loading');

  // Track user reduced-motion preference dynamically
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Decode the fixed local portrait photograph offscreen during the opening sequence
  useEffect(() => {
    let active = true;
    const assetUrl = resolveLocalPortraitAssetUrl();

    if (!assetUrl) {
      setPortraitStatus('missing');
      return;
    }

    loadDecodedPortrait(assetUrl)
      .then((decoded) => {
        if (!active) return;
        setPortrait(decoded);
        setPortraitStatus('ready');
      })
      .catch(() => {
        if (!active) return;
        setPortraitStatus('error');
      });

    return () => {
      active = false;
    };
  }, []);

  const handleSentenceComplete = useCallback(() => {
    setStage('name');
  }, []);

  const handleNameComplete = useCallback(() => {
    setStage('hearts');
  }, []);

  const handleHeartsComplete = useCallback(() => {
    setStage('portrait');
  }, []);

  const handleReplay = useCallback(() => {
    setReplayCount((c) => c + 1);
    setStage('sentence1');
  }, []);

  return (
    <div className="min-h-[100dvh] w-full bg-black text-neutral-100 overflow-hidden">
      {stage === 'sentence1' && (
        <OpeningSentence
          key={`sentence1-${replayCount}`}
          onComplete={handleSentenceComplete}
          reducedMotion={reducedMotion}
        />
      )}

      {stage === 'name' && (
        <NameReveal
          key={`name-${replayCount}`}
          onComplete={handleNameComplete}
          reducedMotion={reducedMotion}
        />
      )}

      {stage === 'hearts' && (
        <AsciiHeartsStage
          key={`hearts-${replayCount}`}
          onComplete={handleHeartsComplete}
          reducedMotion={reducedMotion}
        />
      )}

      {stage === 'portrait' && (
        <AsciiPortraitStage
          key={`portrait-${replayCount}`}
          portrait={portrait}
          portraitStatus={portraitStatus}
          reducedMotion={reducedMotion}
          onReplay={handleReplay}
        />
      )}
    </div>
  );
}

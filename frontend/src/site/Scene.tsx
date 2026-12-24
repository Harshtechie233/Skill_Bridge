import { useEffect, useRef, useState } from 'react';
import type { Stage, StageName } from './three/stage';

/** A 3D scene with a still picture behind it. The picture shows first, and stays if the browser can't draw 3D. */
export function Scene({ name, poster, alt, className = '', eager, onStage }: {
  name: StageName; poster: string; alt: string; className?: string; eager?: boolean; onStage?: (stage: Stage | null) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const el = host.current!;
    let stage: Stage | null = null, gone = false;
    const stop = () => { stage?.dispose(); stage = null; onStage?.(null); setReady(false); };
    const near = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      near.disconnect();
      Promise.all([import('./three/stage'), document.fonts.load('700 40px "Inter Variable"')])
        .then(([{ startStage }]) => { if (!gone) { stage = startStage(el, name, () => setReady(true), stop); onStage?.(stage); } })
        .catch((err) => console.warn('3D is not available, showing a picture instead.', err));
    }, { rootMargin: '300px' });
    near.observe(el);
    return () => { gone = true; near.disconnect(); stop(); };
  }, [name, onStage]);
  return (
    <div className={`relative overflow-hidden ${className}`}>
      <img src={poster} alt={alt} loading={eager ? 'eager' : 'lazy'} className={`absolute inset-0 h-full w-full transition-opacity duration-500 ${name === 'world' ? 'object-cover' : 'object-contain'} ${ready && name !== 'world' ? 'opacity-0' : ''}`} />
      <div ref={host} aria-hidden className={`absolute inset-0 transition-opacity duration-700 ${ready ? '' : 'opacity-0'}`} />
    </div>
  );
}

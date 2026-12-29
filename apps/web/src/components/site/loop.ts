'use client';
import { type RefObject, useEffect, useState } from 'react';
import { calm } from '@/lib/motion';

/**
 * Counts 0, 1, 2 … steps-1 and starts over, one step every `ms`, like frames of a short video.
 * It only runs while the element is on screen, the tab is visible and motion is not paused, and never for people who asked
 * their device for less motion (they see the last frame, where everything is in place).
 */
export function useLoop(box: RefObject<HTMLElement | null>, steps: number, ms: number, playing = true) {
  const still = typeof window !== 'undefined' && calm();
  const [step, setStep] = useState(0);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (still || !box.current) return;
    const io = new IntersectionObserver(([e]) => setSeen(!!e?.isIntersecting), { threshold: 0.3 });
    io.observe(box.current);
    return () => io.disconnect();
  }, [box, still]);
  useEffect(() => {
    if (still || !seen || !playing) return;
    const timer = setInterval(() => { if (!document.hidden) setStep((s) => (s + 1) % steps); }, ms);
    return () => clearInterval(timer);
  }, [seen, steps, ms, still, playing]);
  return still ? steps - 1 : step;
}

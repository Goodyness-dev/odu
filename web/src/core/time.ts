export const time = {
  scale: 1,
  now: 0,
  dt: 0,
  realNow: 0,
  realDt: 0,
};

export type EaseFn = (t: number) => number;

export const easeInOut: EaseFn = (t) => 0.5 + 0.5 * Math.cos(Math.PI * (t + 1));
export const easeOutCubic: EaseFn = (t) => 1 - Math.pow(1 - t, 3);
export const easeInCubic: EaseFn = (t) => t * t * t;

interface ActiveTween {
  duration: number;
  t: number;
  onUpdate: (v: number) => void;
  ease: EaseFn;
  resolve: () => void;
  realTime: boolean;
}

const tweens: ActiveTween[] = [];

export function tickTime(realDt: number): void {
  const clamped = Math.min(0.05, Math.max(0, realDt));
  time.realDt = clamped;
  time.realNow += clamped;
  time.dt = clamped * time.scale;
  time.now += time.dt;
}

export function tween(
  duration: number,
  onUpdate: (v: number) => void,
  ease: EaseFn = easeInOut,
  realTime = false,
): Promise<void> {
  if (duration <= 0) {
    onUpdate(1);
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    tweens.push({ duration, t: 0, onUpdate, ease, resolve, realTime });
  });
}

export function updateTweens(realDt: number): void {
  const clamped = Math.min(0.05, Math.max(0, realDt));
  const snapshot = tweens.slice();
  for (const tw of snapshot) {
    tw.t += tw.realTime ? clamped : clamped * time.scale;
    const k = Math.min(tw.t / tw.duration, 1);
    tw.onUpdate(tw.ease(k));
    if (k >= 1) {
      const idx = tweens.indexOf(tw);
      if (idx !== -1) tweens.splice(idx, 1);
      tw.resolve();
    }
  }
}

export function clearTweens(): void {
  tweens.length = 0;
  time.scale = 1;
}

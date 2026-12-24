/**
 * 非线性节间冷却刻度映射:
 * 将 0 / 0.5 / 1 / 2 / 5 / 10 秒等距分布在 0..100 轨道位置上,
 * 让高频微调区间(0.5–2 秒)拥有充裕拖动空间且刻度绝不重叠。
 */
export const COOLDOWN_STOPS: ReadonlyArray<{ seconds: number; percent: number; label: string }> = [
  { seconds: 0, percent: 0, label: "0s" },
  { seconds: 0.5, percent: 20, label: "0.5s" },
  { seconds: 1, percent: 40, label: "1s" },
  { seconds: 2, percent: 60, label: "2s" },
  { seconds: 5, percent: 80, label: "5s" },
  { seconds: 10, percent: 100, label: "10s" },
];

/** 将秒数转换为 0..100 轨道位置 */
export const secondsToSliderPos = (seconds: number): number => {
  const clamped = Math.min(10, Math.max(0, seconds));
  for (let i = 0; i < COOLDOWN_STOPS.length - 1; i += 1) {
    const left = COOLDOWN_STOPS[i];
    const right = COOLDOWN_STOPS[i + 1];
    if (clamped >= left.seconds && clamped <= right.seconds) {
      const ratio = (clamped - left.seconds) / (right.seconds - left.seconds);
      return Math.round((left.percent + ratio * (right.percent - left.percent)) * 10) / 10;
    }
  }
  return 100;
};

/** 将 0..100 轨道位置还原为步进 0.1 的秒数 */
export const sliderPosToSeconds = (pos: number): number => {
  const clamped = Math.min(100, Math.max(0, pos));
  for (let i = 0; i < COOLDOWN_STOPS.length - 1; i += 1) {
    const left = COOLDOWN_STOPS[i];
    const right = COOLDOWN_STOPS[i + 1];
    if (clamped >= left.percent && clamped <= right.percent) {
      const ratio = (clamped - left.percent) / (right.percent - left.percent);
      const raw = left.seconds + ratio * (right.seconds - left.seconds);
      return Math.round(raw * 10) / 10;
    }
  }
  return 10;
};

/** 按键盘方向键单调推进或回退冷却秒数: 0–2s 步进 0.1s，2–10s 步进 0.5s */
export const stepCooldownSeconds = (
  currentSeconds: number,
  direction: 1 | -1,
): number => {
  const rounded = Math.round(Math.min(10, Math.max(0, currentSeconds)) * 10) / 10;
  const step =
    direction > 0
      ? rounded >= 2 ? 0.5 : 0.1
      : rounded > 2 ? 0.5 : 0.1;
  const next = Math.round((rounded + direction * step) * 10) / 10;
  return Math.min(10, Math.max(0, next));
};

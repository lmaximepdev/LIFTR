/** Échelles et graduations « propres » (0 / 25 / 50…), partagées par les graphiques. */
export function niceStep(range: number, targetTicks: number): number {
  if (range <= 0) return 1;
  const rough = range / Math.max(1, targetTicks);
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const residual = rough / magnitude;
  const nice = residual >= 5 ? 10 : residual >= 2.5 ? 5 : residual >= 2 ? 2.5 : residual >= 1 ? 2 : 1;
  return nice * magnitude;
}

export function niceDomain(values: number[], options: { zeroBased?: boolean; ticks?: number } = {}) {
  const { zeroBased = false, ticks = 4 } = options;
  const finite = values.filter((v) => Number.isFinite(v));
  if (finite.length === 0) return { min: 0, max: 1, ticks: [0, 1] };
  let min = zeroBased ? 0 : Math.min(...finite);
  let max = Math.max(...finite);
  if (min === max) {
    max = max === 0 ? 1 : max * 1.1;
    min = zeroBased ? 0 : min * 0.9;
  }
  const step = niceStep(max - min, ticks);
  const niceMin = zeroBased ? 0 : Math.floor(min / step) * step;
  const niceMax = Math.ceil(max / step) * step;
  const result: number[] = [];
  for (let v = niceMin; v <= niceMax + step / 2; v += step) result.push(Math.round(v * 1000) / 1000);
  return { min: niceMin, max: niceMax, ticks: result };
}

/** Format compact pour les axes : 1 200 / 12K / 1,2M. */
export function compactNumber(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, { notation: Math.abs(value) >= 10_000 ? 'compact' : 'standard', maximumFractionDigits: 1 })
    .format(value)
    .replace(/\u202F/g, '\u00A0');
}

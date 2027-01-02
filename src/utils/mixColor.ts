/** `to` mixed into `from`, both '#RRGGBB'. `t` runs from 0 to 1. */
export function mixColor(from: string, to: string, t: number): string {
  const channel = (hex: string, at: number) =>
    parseInt(hex.slice(at, at + 2), 16);
  return `#${[1, 3, 5]
    .map(at =>
      Math.round(channel(from, at) + (channel(to, at) - channel(from, at)) * t)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`.toUpperCase();
}

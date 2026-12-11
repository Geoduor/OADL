// Delivered rate as people read it: "67%", or a dash while no order from the
// ad has finished (delivered or cancelled) yet.
export function rateText(rate: number | null): string {
  return rate === null ? '—' : `${rate}%`;
}

export const REVIEW_WINDOW = 24 * 60 * 60 * 1000;
export const reviewDeadline = (item: { createdAt: string }) =>
  Date.parse(item.createdAt) + REVIEW_WINDOW;
export function reviewExpired(item: { createdAt: string }, now = Date.now()) {
  const deadline = reviewDeadline(item);
  return !Number.isFinite(deadline) || deadline <= now;
}

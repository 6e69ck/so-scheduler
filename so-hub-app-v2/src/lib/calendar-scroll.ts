// Crossing 45% of the calendar's measured height commits the collapse.
export const CALENDAR_COLLAPSE_THRESHOLD = 0.45;

// Minimum velocity (pts/ms) that overrides the position threshold.
const VELOCITY_COMMIT = 0.2;

export function calendarSnapTarget(offset: number, height: number, velocity = 0): number | null {
  if (height <= 0 || offset >= height) return null;

  // A strong swipe commits immediately regardless of position.
  if (velocity < -VELOCITY_COMMIT) return height;   // swiping up → collapse
  if (velocity > VELOCITY_COMMIT) return 0;          // swiping down → expand

  return offset < height * CALENDAR_COLLAPSE_THRESHOLD ? 0 : height;
}

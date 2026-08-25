/** Mirrors analytics SQL: deltas are events; a lower counter is a reboot/reset. */
export function calculateMotionEvents(counts: number[], baseline?: number): number {
  let previous = baseline;
  let events = 0;
  for (const current of counts) {
    if (previous !== undefined) events += current >= previous ? current - previous : current;
    previous = current;
  }
  return events;
}

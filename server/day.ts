export const DAY = 86_400_000; // milliseconds

// Server dates use UTC. lib/day.ts gives the day in Sweden.
export const dayOf = (time: number) => new Date(time).toISOString().slice(0, 10);
export const today = (later = 0) => dayOf(Date.now() + later * DAY);

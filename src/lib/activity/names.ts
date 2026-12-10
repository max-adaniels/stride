/** "Morning run" etc. from the local hour of the start time. */
export function defaultActivityName(startedAtUtc: string, utcOffsetMin: number): string {
  const hour = new Date(Date.parse(startedAtUtc) + utcOffsetMin * 60000).getUTCHours();
  if (hour >= 5 && hour < 12) return "Morning run";
  if (hour >= 12 && hour < 17) return "Afternoon run";
  if (hour >= 17 && hour < 21) return "Evening run";
  return "Night run";
}

export interface ActivityEvent {
  userId: string | null;
  occurredAt: Date;
}

export function calculateActivityMetrics(
  events: ActivityEvent[],
  now: Date,
): { dau: number; mau: number; dauPeriodStart: Date; mauPeriodStart: Date } {
  const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const mauPeriodStart = new Date(todayStart.getTime() - 29 * 24 * 60 * 60 * 1000);
  const dauUsers = new Set<string>();
  const mauUsers = new Set<string>();

  for (const event of events) {
    if (!event.userId || event.occurredAt > now) continue;
    if (event.occurredAt >= todayStart) dauUsers.add(event.userId);
    if (event.occurredAt >= mauPeriodStart) mauUsers.add(event.userId);
  }

  return {
    dau: dauUsers.size,
    mau: mauUsers.size,
    dauPeriodStart: todayStart,
    mauPeriodStart,
  };
}

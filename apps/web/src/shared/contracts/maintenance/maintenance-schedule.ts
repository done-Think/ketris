const scheduleToleranceMs = 5 * 60 * 1000

export function isPastMaintenanceSchedule(scheduledAt: Date, now: Date = new Date()) {
  return scheduledAt.getTime() < now.getTime() - scheduleToleranceMs
}

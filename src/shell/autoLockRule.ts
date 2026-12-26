/** Auto-lock rule (pure, tested): lock when idle for at least `minutes`. */
export function shouldLock(minutes: number | null, lastActivityMs: number, nowMs: number): boolean {
  return minutes !== null && nowMs - lastActivityMs >= minutes * 60_000;
}

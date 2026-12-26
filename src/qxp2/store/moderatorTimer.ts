/** One bounded fallback re-read; stopped when its screen/session goes away. */
let moderatorTimer: ReturnType<typeof setInterval> | null = null;

export function startModeratorRefresh(isOpen: () => boolean, refresh: () => void): void {
  if (moderatorTimer !== null) return;
  moderatorTimer = setInterval(() => {
    if (isOpen()) refresh();
  }, 2000);
}

export function stopModeratorRefresh(): void {
  if (moderatorTimer === null) return;
  clearInterval(moderatorTimer);
  moderatorTimer = null;
}

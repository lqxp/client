/**
 * The ids that arrive with motion when the list's last message changes from
 * `previous` to the last of `ids`: the ones after `previous`. With no
 * previous message, only once the conversation's history has been read
 * (`ready`): the first message of an empty conversation moves, the history
 * it opens with does not. An older page added at the top moves nothing.
 */
export function arrivals(ids: readonly string[], previous: string | undefined, ready: boolean): string[] {
  if (previous === undefined) return ready ? [...ids] : [];
  const at = ids.indexOf(previous);
  return at < 0 ? [] : ids.slice(at + 1);
}

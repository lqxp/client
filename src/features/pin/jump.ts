/** Goes to a pinned message, loading older pages first when it is further back than what is loaded. */
export interface Jumpable {
  has(id: string): boolean;
  jumpTo(id: string): Promise<void>;
}

/** A conversation holds at most 1 000 messages: five full pages and one that finds no more. */
const MAX_LOADS = 6;

/** Resolves with whether the message was reached; it is not when it is gone from this device. */
export async function jumpToPin(list: Jumpable | null, id: string, loadOlder: () => Promise<boolean>): Promise<boolean> {
  if (!list) return false;
  for (let loads = 0; !list.has(id) && loads < MAX_LOADS; loads++) if (!(await loadOlder())) break;
  if (!list.has(id)) return false;
  await list.jumpTo(id);
  return true;
}

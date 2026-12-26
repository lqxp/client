/**
 * What a person already sent or deleted and that is not in the worker's
 * hands yet: texts in the send queue, a voice note being encoded, files
 * being read. It is done before the vault closes, since nothing can be done
 * for a locked account; past `LOCK_WAIT_MS` the lock no longer waits.
 * What waits for the person instead (a retry, "send anyway") is only counted.
 */
export const LOCK_WAIT_MS = 2000;

const running = new Map<Promise<unknown>, () => boolean>();
/** What each wait under way has seen run, work begun since included. */
const waits = new Set<(() => boolean)[]>();
const held = new Set<() => boolean>();

/** `waiting`: something here is not sent until the person says so. Answers how to stop asking it. */
export function holds(waiting: () => boolean): () => void {
  held.add(waiting);
  return () => void held.delete(waiting);
}
export const holding = (): boolean => [...held].some((waiting) => waiting());

const microphones = new Set<() => boolean>();
/** `recording`: the person is at it without touching the page, so it does not lock by itself. */
export function records(recording: () => boolean): () => void {
  microphones.add(recording);
  return () => void microphones.delete(recording);
}
export const beingRecorded = (): boolean => [...microphones].some((recording) => recording());

/** `unsent`: something of `work` was not sent, asked while it runs or once it has ended (a failed send). */
export function unfinished<T>(work: Promise<T>, unsent: () => boolean = () => false): Promise<T> {
  const done = (): void => void running.delete(work);
  running.set(work, unsent);
  for (const seen of waits) seen.push(unsent);
  work.then(done, done);
  return work;
}

/** Something the person sent; `work` answers whether all of it went out. */
export async function sending(work: Promise<boolean>): Promise<void> {
  let sent = false;
  await unfinished(work.then((all) => (sent = all)), () => !sent);
}

export interface Finished {
  /** Something the person sent did not go out, so far. */
  unsent: () => boolean;
  /** Everything has ended, however long that takes. */
  ended: Promise<unknown>;
}

async function allEnded(): Promise<void> {
  while (running.size) await Promise.allSettled(running.keys());
}

/** Waits until no work is left, what begins meanwhile included, `LOCK_WAIT_MS` at most. */
export async function finishWork(): Promise<Finished> {
  const seen = [...running.values()];
  waits.add(seen);
  const ended = allEnded().finally(() => waits.delete(seen));
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([ended, new Promise((resolve) => (timer = setTimeout(resolve, LOCK_WAIT_MS)))]);
  clearTimeout(timer);
  return { unsent: () => holding() || seen.some((left) => left()), ended };
}

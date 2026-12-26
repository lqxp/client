/**
 * Delete for me. The core cannot undo it, so the message hides
 * at once and the core call waits until the undo snackbar closes without an
 * undo. One batch at a time: a message of another conversation commits the
 * earlier batch first.
 */
import { reactive, ref } from "vue";
import type { AccountId } from "@/qxp2/protocol";

export interface PendingDeps {
  /** The account on screen: a delete is about the one it was asked in. */
  account: () => AccountId | null;
  /** The core call; resolves with how many messages were removed. */
  commit: (conversation: string, ids: string[], account: AccountId | null) => Promise<number>;
  /** A refusal (our own message still sending, a failed save): the messages are shown again. */
  onError: (error: unknown) => void;
  delayMs: number;
  schedule: (fn: () => void, ms: number) => number;
  cancel: (handle: number) => void;
}

export function createPendingDeletes(deps: PendingDeps) {
  /** Messages hidden while their snackbar is open or their call runs. */
  const hidden = reactive(new Set<string>());
  /** The snackbar. */
  const open = ref(false);
  let batch: { account: AccountId | null; conversation: string; ids: string[] } | null = null;
  let timer: number | null = null;
  let running: Promise<void> = Promise.resolve();

  function stopTimer(): void {
    if (timer !== null) deps.cancel(timer);
    timer = null;
  }

  function flush(): void {
    stopTimer();
    open.value = false;
    const done = batch;
    batch = null;
    if (!done) return;
    running = running.then(async () => {
      try {
        await deps.commit(done.conversation, done.ids, done.account);
      } catch (error) {
        deps.onError(error);
      } finally {
        for (const id of done.ids) hidden.delete(id);
      }
    });
  }

  return {
    hidden,
    open,
    start(conversation: string, id: string): void {
      if (batch && batch.conversation !== conversation) flush();
      if (!batch) batch = { account: deps.account(), conversation, ids: [] };
      batch.ids.push(id);
      hidden.add(id);
      open.value = true;
      stopTimer();
      timer = deps.schedule(flush, deps.delayMs);
    },
    undo(): void {
      stopTimer();
      for (const id of batch?.ids ?? []) hidden.delete(id);
      batch = null;
      open.value = false;
    },
    /** The snackbar closed (its button, or the page leaving the conversation): commit. */
    close: flush,
    /** Resolves when every commit started so far has finished. */
    settled: () => running
  };
}

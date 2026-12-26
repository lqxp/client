import { ref, type Ref } from "vue";
import { sameAccount } from "@/features/chat/chatWork";
import { sending } from "@/qxp2/store/unfinished";

/** Sends waiting at once; past this, Enter leaves the text in the field. */
export const MAX_QUEUED = 200;

/** Where a text was typed: the work of its chat or thread. */
export interface Field {
  draft: string;
}

export interface SendQueue<F extends Field> {
  /**
   * Queues one send of `text`, typed in `field`; false when the queue is
   * full. The caller empties the field on true. `onBack` runs when the text
   * comes back; `alone`: nothing else will be in the field with it.
   */
  push(field: F, text: string, send: () => Promise<void>, onBack?: (alone: boolean) => void): boolean;
  /** Sends not finished yet, the running one included. */
  readonly waiting: Readonly<Ref<number>>;
}

/**
 * Messages go out one at a time, in the order entered, while the field
 * stays free: typing and Enter never wait for the network, and nothing
 * clears the field late (the bubble shows from the worker's events before
 * a send resolves, so the next message may already be typed). A failed send
 * stops what waits behind it from the same field, to keep the order: its
 * text and theirs go back in front of what that field holds now, whichever
 * chat is open, so nothing typed is lost or lands in another chat.
 */
export function sendQueue<F extends Field>(onError: (error: unknown, field: F) => void): SendQueue<F> {
  interface Item {
    field: F;
    text: string;
    send: () => Promise<void>;
    stillHere: () => void;
    onBack: ((alone: boolean) => void) | undefined;
  }
  let queue: Item[] = [];
  const waiting = ref(0);
  let running = false;

  /** Answers whether every send went out. */
  async function drain(): Promise<boolean> {
    running = true;
    let all = true;
    for (let next = queue.shift(); next; next = queue.shift()) {
      const { field, send } = next;
      try {
        next.stillHere();
        await send();
      } catch (error) {
        all = false;
        const back = [next, ...queue.filter((item) => item.field === field)];
        queue = queue.filter((item) => item.field !== field);
        const alone = back.length === 1 && field.draft === "";
        field.draft = [...back.map((item) => item.text), field.draft].filter((text) => text !== "").join("\n");
        for (const item of back) item.onBack?.(alone);
        onError(error, field);
      }
      waiting.value = queue.length;
    }
    running = false;
    return all;
  }

  return {
    push(field, text, send, onBack) {
      if (queue.length + (running ? 1 : 0) >= MAX_QUEUED) return false;
      queue.push({ field, text, send, stillHere: sameAccount(), onBack });
      waiting.value = queue.length + (running ? 1 : 0);
      if (!running) void sending(drain());
      return true;
    },
    waiting,
  };
}

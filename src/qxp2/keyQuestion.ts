import { shallowRef } from "vue";
import type { HeldKey } from "./protocol";

export interface KeyQuestion extends HeldKey {
  answer(yes: boolean): void;
}

/** The question on screen (KeyQuestionSheet.vue), one at a time. */
export const keyQuestion = shallowRef<KeyQuestion | null>(null);

const asked = new Map<string, Promise<boolean>>();
let last: Promise<unknown> = Promise.resolve();

/** Asks whether to write to a contact under its new key; requests held for the same contact and key share one question. */
export function askKey(held: HeldKey): Promise<boolean> {
  const id = `${held.contact} ${held.key}`;
  const open = asked.get(id);
  if (open) return open;
  const answer = last.then(
    () =>
      new Promise<boolean>((resolve) => {
        keyQuestion.value = {
          ...held,
          answer: (yes) => {
            keyQuestion.value = null;
            asked.delete(id);
            resolve(yes);
          }
        };
      })
  );
  asked.set(id, answer);
  last = answer;
  return answer;
}

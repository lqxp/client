import { ref } from "vue";

/** A message the open chat should scroll to; MessageList follows it. Asked from outside the list (shared media). */
export const jumpRequest = ref<{ id: string } | null>(null);

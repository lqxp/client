/** What the "Forward" action asks the chat screen to open. */
import { ref } from "vue";
import type { MessageView } from "@/features/chat/types";

export const forwardIntent = ref<{ conversation: string; message: MessageView } | null>(null);

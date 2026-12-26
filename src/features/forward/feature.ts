/** Forward: the menu entry; the picker sheet opens from `forwardIntent`. */
import { forward } from "@/ui/icons/symbols";
import type { FeatureModule } from "@/features/registry";
import { forwardIntent } from "./intent";

export const feature: FeatureModule = {
  id: "forward",
  messageActions: [
    {
      id: "forward",
      order: 20,
      labelKey: "forward.action",
      icon: forward,
      // View-once and expired sources are refused by the core: the sheet says so.
      available: ({ message }) => message.body.kind === "text" || message.body.kind === "attachment",
      run: ({ conversationId, message }) => {
        forwardIntent.value = { conversation: conversationId, message };
      }
    }
  ]
};

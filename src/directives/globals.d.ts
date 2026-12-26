import type { Directive } from "vue";
import type { SafeHtml } from "@/ui/safeHtml";

declare module "vue" {
  interface ComponentCustomProperties {
    vSheetDismiss: Directive<HTMLElement, () => void>;
    vSafeHtml: Directive<Element, SafeHtml>;
  }
}

export {};

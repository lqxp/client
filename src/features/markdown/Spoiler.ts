import { defineComponent, h, ref, useId } from "vue";
import { useI18n } from "@/composables/useI18n";

/** Hidden words of a message; a tap shows them. */
export default defineComponent({
  setup(_, { slots }) {
    const { t } = useI18n();
    const open = ref(false);
    const id = useId();
    const reveal = (event: Event): void => {
      if (open.value) return;
      event.preventDefault();
      event.stopPropagation();
      open.value = true;
    };
    return () => {
      const content = h("span", { id: `${id}-content` }, slots.default?.());
      return h(
        "span",
        open.value
          ? { class: "spoiler motion-state is-revealed", "data-spoiler": "" }
          : {
              class: "spoiler motion-state",
              "data-spoiler": "",
              role: "button",
              tabindex: 0,
              "aria-labelledby": `${id}-label ${id}-content`,
              onClick: reveal,
              onKeydown: (event: KeyboardEvent) => {
                if (event.key === "Enter" || event.key === " ") reveal(event);
              }
            },
        open.value ? [content] : [h("span", { id: `${id}-label`, class: "m3-visually-hidden" }, t("message.spoilerHidden")), content]
      );
    };
  }
});

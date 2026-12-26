import { defineComponent, h, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import { safeHref } from "./parser";

/** A link label; a tap shows the whole address and only then offers to open it. */
export default defineComponent({
  props: { href: { type: String, required: true } },
  setup(props, { slots }) {
    const { t } = useI18n();
    const shown = ref(false);
    return () => {
      const safe = safeHref(props.href);
      const label = h(
        "button",
        { type: "button", class: "md-link", "aria-expanded": shown.value, onClick: () => (shown.value = !shown.value) },
        slots.default?.()
      );
      if (!safe || !shown.value) return label;
      return h("span", { class: "md-link-open" }, [
        label,
        h("span", { class: "md-link__card", role: "group", "aria-label": t("markdown.linkAddress") }, [
          h("span", { class: "md-link__url", "data-md-url": "" }, props.href),
          h("a", { class: "md-link__go", href: props.href, target: "_blank", rel: "noopener noreferrer" }, t("markdown.linkOpen"))
        ])
      ]);
    };
  }
});

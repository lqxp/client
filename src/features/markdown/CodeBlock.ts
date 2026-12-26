import { computed, defineComponent, h, onMounted, ref, shallowRef, type VNode } from "vue";
import { useI18n } from "@/composables/useI18n";
import type { Token } from "./highlight";

const CopyIcon = (): VNode =>
  h("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    h("rect", { x: 9, y: 9, width: 11, height: 11, rx: 2 }),
    h("path", { d: "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" })
  ]);

/** A code block: language label, Copy, coloured tokens once the highlighter has loaded. */
export default defineComponent({
  props: {
    lang: { type: String, required: true },
    source: { type: String, required: true },
    kind: { type: String, default: "code" }
  },
  setup(props) {
    const { t } = useI18n();
    const tokens = shallowRef<Token[] | null>(null);
    const copyState = ref<"idle" | "copied" | "failed">("idle");
    let timer: ReturnType<typeof setTimeout> | undefined;
    onMounted(() => {
      // Loaded on first use: most messages have no code block.
      void import("./highlight").then((m) => {
        if (m.canHighlight(props.lang)) tokens.value = m.highlight(props.lang, props.source);
      });
    });
    const copy = async (): Promise<void> => {
      try {
        await navigator.clipboard.writeText(props.source);
        copyState.value = "copied";
      } catch {
        copyState.value = "failed";
      }
      clearTimeout(timer);
      timer = setTimeout(() => (copyState.value = "idle"), 2000);
    };
    const label = computed(() => (copyState.value === "copied" ? t("message.copied") : copyState.value === "failed" ? t("message.copyFailed") : t("message.copy")));
    return () =>
      h("div", { class: "codeblock", "data-md-node": props.kind }, [
        h("div", { class: "codeblock__head" }, [
          props.lang ? h("span", { class: "codeblock__label" }, props.lang) : h("span"),
          h(
            "button",
            {
              class: ["codeblock__copy", "motion-state", { "is-copied": copyState.value === "copied" }],
              type: "button",
              "data-code-copy": "",
              "aria-label": copyState.value === "idle" ? t("message.copyCode") : label.value,
              onClick: () => void copy()
            },
            [CopyIcon(), h("span", label.value)]
          )
        ]),
        h("pre", { tabindex: 0, role: "region", "aria-label": t("message.codeBlock") }, [
          h(
            "code",
            tokens.value
              ? tokens.value.map((tok) => (tok.kind === "plain" ? tok.text : h("span", { class: `tok tok--${tok.kind}` }, tok.text)))
              : props.source
          )
        ])
      ]);
  }
});

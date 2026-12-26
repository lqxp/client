/**
 * Vue components for the math and diagram nodes of the Markdown view
 * (props `{ source }`, as `registerRichRenderer` expects). They draw on
 * mount through hydrateRichMath, which loads KaTeX or the diagram code in
 * their own chunks; until then, and when refused, the source shows.
 */
import { defineComponent, h, onMounted, ref, watch, type PropType } from "vue";
import { useI18n } from "@/composables/useI18n";
import { hydrateRichMath, richMathLabels } from "./hydrate";

type Kind = "math-inline" | "math-block" | "diagram";

function richNode(kind: Kind) {
  return defineComponent({
    name: `Rich-${kind}`,
    props: { source: { type: String, required: true }, lang: { type: String as PropType<string>, default: "" } },
    setup(props) {
      const { t } = useI18n();
      const root = ref<HTMLElement | null>(null);
      const draw = (): void => {
        const el = root.value;
        if (!el) return;
        const marked = document.createElement(kind === "math-inline" ? "code" : "pre");
        marked.dataset.richmath = kind;
        marked.textContent = props.source;
        el.replaceChildren(marked);
        void hydrateRichMath(el, richMathLabels(t));
      };
      onMounted(draw);
      watch(() => props.source, draw);
      return () => h(kind === "math-inline" ? "span" : "div", { ref: root });
    },
  });
}

export const RichMathInline = richNode("math-inline");
export const RichMathBlock = richNode("math-block");
export const RichDiagram = richNode("diagram");

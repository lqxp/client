/**
 * Math and diagrams in Markdown messages: plugs the on-device
 * renderers into the nodes the Markdown parser marks. KaTeX and the diagram
 * code stay in their own lazy chunks; only these small components load here.
 */
import type { FeatureModule } from "@/features/registry";
import { registerRichRenderer } from "@/features/markdown/MarkdownView";
import { RichDiagram, RichMathBlock, RichMathInline } from "./RichNode";

registerRichRenderer("math-inline", RichMathInline);
registerRichRenderer("math-block", RichMathBlock);
registerRichRenderer("diagram", RichDiagram);

export const feature: FeatureModule = { id: "richmath" };

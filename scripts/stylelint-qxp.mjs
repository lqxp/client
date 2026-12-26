// Local Stylelint rules: every rule sits in a cascade layer, and media
// queries on width use the window size classes of the token source.
import stylelint from "stylelint";

const { createPlugin, utils } = stylelint;

const LAYERED = "qxp/layered";
const layered = createPlugin(LAYERED, (enabled) => (root, result) => {
  if (!enabled) return;
  for (const node of root.nodes) {
    if (node.type === "comment") continue;
    if (node.type === "atrule" && ["layer", "import", "charset"].includes(node.name)) continue;
    utils.report({
      ruleName: LAYERED,
      result,
      node,
      message: "Put this rule in a cascade layer: an unlayered rule beats every layer (qxp/layered)",
    });
  }
});
layered.ruleName = LAYERED;

const MEDIA = "qxp/media-width";
const media = createPlugin(MEDIA, (allowed) => (root, result) => {
  if (!Array.isArray(allowed)) return;
  root.walkAtRules("media", (rule) => {
    for (const match of rule.params.matchAll(/(?:min-width|max-width|width)\s*(?::|[<>]=?|=)\s*(\d+(?:\.\d+)?)px/g)) {
      const px = Number(match[1]);
      if (allowed.includes(px)) continue;
      utils.report({
        ruleName: MEDIA,
        result,
        node: rule,
        message: `${px}px is not a window size class (${allowed.join(", ")}) (qxp/media-width)`,
      });
    }
  });
});
media.ruleName = MEDIA;

export default [layered, media];

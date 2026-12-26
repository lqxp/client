// CSS gate: design values come from src/styles/tokens.css
// only. `bun run stylelint` runs this through scripts/stylelint-ratchet.ts,
// which holds the old screens to their current counts until they are rebuilt.
import { tokenSource } from "./src/design/tokens.ts";

const sizeAndColour = [
  "/color$/", "fill", "stroke",
  "/^border(-top|-right|-bottom|-left)?-radius$/", "/^border-(top|bottom)-(left|right)-radius$/",
  "/^margin/", "/^padding/", "gap", "row-gap", "column-gap",
  "font-size", "font-family", "font-weight", "line-height", "letter-spacing",
  "box-shadow", "z-index",
];

export default {
  plugins: ["stylelint-declaration-strict-value", "./scripts/stylelint-qxp.mjs"],
  ignoreFiles: ["src/styles/tokens.css", "src/emoji/emoji-font.css", "src/qxp2/wasm/**", "dist/**", "node_modules/**"],
  overrides: [
    { files: ["**/*.vue"], customSyntax: "postcss-html" },
    // Transitions and keyframes belong to the motion module; the splash loads before it.
    {
      files: ["src/ui/motion/**", "src/bootstrap/splash.css"],
      rules: { "at-rule-disallowed-list": null, "property-disallowed-list": null },
    },
  ],
  rules: {
    "qxp/layered": true,
    "qxp/media-width": [Object.values(tokenSource.window)],
    "declaration-no-important": true,
    "selector-max-id": 0,
    "selector-max-specificity": "0,3,0",
    "selector-max-compound-selectors": 3,
    "selector-pseudo-element-disallowed-list": ["v-deep"],
    "selector-pseudo-class-disallowed-list": ["deep"],
    "selector-combinator-disallowed-list": [">>>", "/deep/"],
    "no-duplicate-selectors": true,
    // A fallback before a newer syntax (inline-size: auto, then calc-size()) is allowed.
    "declaration-block-no-duplicate-properties": [true, { ignore: ["consecutive-duplicates-with-different-syntaxes"] }],
    "declaration-block-no-redundant-longhand-properties": true,
    "color-no-hex": true,
    "color-named": "never",
    "function-disallowed-list": ["rgb", "rgba", "hsl", "hsla", "hwb", "lab", "lch", "oklab", "oklch", "cubic-bezier", "steps"],
    "unit-disallowed-list": ["ms", "s"],
    "at-rule-disallowed-list": ["keyframes"],
    "property-disallowed-list": ["/^transition/", "/^animation/"],
    "scale-unlimited/declaration-strict-value": [
      sizeAndColour,
      {
        ignoreValues: ["0", "auto", "none", "inherit", "initial", "unset", "normal", "currentColor", "currentcolor", "transparent", "100%", "1px", "50%", "1"],
        disableFix: true,
      },
    ],
  },
};

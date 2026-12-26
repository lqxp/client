// Lint gate: typed linting of every TypeScript file and
// .vue script block. `any` and every unsafe flow of an `any` value are
// errors; v-html is an error (markup goes through v-safe-html).
import tseslint from "typescript-eslint";
import vue from "eslint-plugin-vue";
import vueParser from "vue-eslint-parser";

export default tseslint.config(
  { ignores: ["dist/**", "dist-full/**", "release/**", "node_modules/**", "src/qxp2/wasm/**", "scripts/**/*.mjs"] },
  ...tseslint.configs.recommendedTypeChecked,
  ...vue.configs["flat/recommended"],
  {
    files: ["**/*.ts", "**/*.vue"],
    languageOptions: {
      parser: vueParser,
      parserOptions: {
        parser: tseslint.parser,
        projectService: true,
        extraFileExtensions: [".vue"],
        tsconfigRootDir: import.meta.dirname
      }
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unsafe-argument": "error",
      "@typescript-eslint/no-unsafe-assignment": "error",
      "@typescript-eslint/no-unsafe-call": "error",
      "@typescript-eslint/no-unsafe-member-access": "error",
      "@typescript-eslint/no-unsafe-return": "error",
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", ignoreRestSiblings: true }],
      "vue/no-v-html": "error",
      // Formatting is not a lint concern here.
      "vue/max-attributes-per-line": "off",
      "vue/singleline-html-element-content-newline": "off",
      "vue/multiline-html-element-content-newline": "off",
      "vue/html-self-closing": "off",
      "vue/html-indent": "off",
      "vue/html-closing-bracket-newline": "off",
      "vue/first-attribute-linebreak": "off",
      "vue/attributes-order": "off",
      "vue/multi-word-component-names": "off",
      "vue/html-closing-bracket-spacing": "off",
      "vue/no-multi-spaces": "off"
    }
  }
,
  {
    // Animation from script goes through src/ui/motion (one owner per property).
    files: ["src/**/*.ts", "src/**/*.vue"],
    ignores: ["src/ui/motion/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        { selector: "CallExpression[callee.property.name='animate']", message: "Use springTo() from src/ui/motion/spring.ts." },
        { selector: "MemberExpression[property.name='startViewTransition']", message: "View Transitions belong to src/ui/motion." },
        { selector: "MemberExpression[object.property.name='style'][property.name=/^(transition|animation)/]", message: "Transitions belong to src/ui/motion." }
      ]
    }
  },
  {
    // bun:test matchers are thenable at run time (`await expect(p).rejects…`)
    // although their declared types are not.
    files: ["**/*.test.ts"],
    rules: {
      "@typescript-eslint/await-thenable": "off",
      "@typescript-eslint/require-await": "off"
    }
  }
);

// The Material 3 primitives render the roles, names, states and variant
// classes their props ask for; the menu keys and the progress geometry are
// checked as plain functions. Behaviour in a browser (keyboard, focus, axe,
// motion) is covered by gallery/gallery.browser.test.ts.
// Run: bun test src/ui/m3/primitives.test.ts
import "../../test-shim";
import { parseHtml, textOf, type ParsedElement } from "../../test-vue";
import { describe, expect, test } from "bun:test";
import type { Component } from "vue";
import { nextMenuIndex } from "./menuKeys";
import { nextRadioIndex, tabStopValue } from "./radioGroup";
import { WAVE_SPAN, circle, wavePath } from "./progressGeometry";
import { add, palette, star } from "@/ui/icons/symbols";

async function render(load: () => Promise<{ default: Component }>, props: Record<string, unknown> = {}, slots: Record<string, string> = {}) {
  const { default: component } = await load();
  const { createSSRApp, h } = await import("vue");
  const { renderToString } = await import("@vue/server-renderer");
  const app = createSSRApp({
    render: () => h(component, props, Object.fromEntries(Object.entries(slots).map(([name, text]) => [name, () => text]))),
  });
  const html = await renderToString(app);
  return { html, all: await parseHtml(html), text: await textOf(html) };
}

const attr = (el: ParsedElement | undefined, name: string) => el?.attrs.find(([n]) => n === name)?.[1];
const classes = (el: ParsedElement | undefined) => (attr(el, "class") ?? "").split(/\s+/);
const first = (all: ParsedElement[], tag: string) => all.find((el) => el.tag === tag);
function hasClasses(el: ParsedElement | undefined, wanted: string[]): void {
  const have = classes(el);
  for (const name of wanted) expect(have).toContain(name);
}

describe("Button", () => {
  const load = () => import("./Button.vue");

  test("variant, size and shape become classes; type defaults to button", async () => {
    const { all, text } = await render(load, { variant: "tonal", size: "l", shape: "square" }, { default: "Save" });
    const button = first(all, "button");
    expect(attr(button, "type")).toBe("button");
    hasClasses(button, ["m3-button", "m3-button--tonal", "m3-button--l", "m3-button--square"]);
    expect(attr(button, "aria-pressed")).toBeUndefined();
    expect(text).toBe("Save");
  });

  test("a toggle reports aria-pressed and turns selected", async () => {
    const off = first((await render(load, { toggle: true })).all, "button");
    expect(attr(off, "aria-pressed")).toBe("false");
    const on = first((await render(load, { toggle: true, selected: true, icon: star })).all, "button");
    expect(attr(on, "aria-pressed")).toBe("true");
    expect(classes(on)).toContain("is-selected");
  });

  test("the container carries the state classes the motion module animates", async () => {
    const { all } = await render(load, { disabled: true });
    expect(attr(first(all, "button"), "disabled")).toBe("");
    const container = all.find((el) => classes(el).includes("m3-button__container"));
    hasClasses(container, ["m3-ring", "motion-state", "motion-press"]);
  });
});

describe("IconButton", () => {
  test("the label is the accessible name and the icon is decorative", async () => {
    const { all } = await render(() => import("./IconButton.vue"), { icon: add, label: "New chat", variant: "filled", size: "xs", width: "wide" });
    const button = first(all, "button");
    expect(attr(button, "aria-label")).toBe("New chat");
    hasClasses(button, ["m3-icon-button--filled", "m3-icon-button--xs", "m3-icon-button--wide"]);
    expect(attr(first(all, "svg"), "aria-hidden")).toBe("true");
  });

  test("a selected toggle shows the filled symbol", async () => {
    const { all } = await render(() => import("./IconButton.vue"), { icon: star, label: "Favourite", toggle: true, selected: true });
    expect(attr(first(all, "path"), "d")).toBe(star.filled);
  });
});

describe("ButtonGroup and SplitButton", () => {
  test("a group is a named group of its kind and size", async () => {
    const { all } = await render(() => import("./ButtonGroup.vue"), { kind: "connected", size: "m", label: "Range" }, { default: "x" });
    const group = first(all, "div");
    expect(attr(group, "role")).toBe("group");
    expect(attr(group, "aria-label")).toBe("Range");
    hasClasses(group, ["m3-button-group--connected", "m3-button-group--m"]);
  });

  test("the split button's menu half announces its menu and whether it is open", async () => {
    const closed = await render(() => import("./SplitButton.vue"), { menuLabel: "More options" }, { default: "Send" });
    const trail = closed.all.filter((el) => el.tag === "button")[1];
    expect(attr(trail, "aria-label")).toBe("More options");
    expect(attr(trail, "aria-haspopup")).toBe("menu");
    expect(attr(trail, "aria-expanded")).toBe("false");
    const open = await render(() => import("./SplitButton.vue"), { menuLabel: "More options", open: true });
    expect(attr(open.all.filter((el) => el.tag === "button")[1], "aria-expanded")).toBe("true");
    expect(classes(first(open.all, "div"))).toContain("is-open");
  });
});

describe("Fab", () => {
  test("icon only: the label names it; extended: the label is shown", async () => {
    const plain = await render(() => import("./Fab.vue"), { icon: add, label: "New chat", size: "l", color: "tertiary" });
    expect(attr(first(plain.all, "button"), "aria-label")).toBe("New chat");
    expect(plain.text).toBe("");
    hasClasses(first(plain.all, "button"), ["m3-fab--l", "m3-fab--tertiary"]);
    const extended = await render(() => import("./Fab.vue"), { icon: add, label: "New chat", extended: true });
    expect(attr(first(extended.all, "button"), "aria-label")).toBeUndefined();
    expect(extended.text).toBe("New chat");
  });
});

describe("Chip", () => {
  test("a count follows the label", async () => {
    const { text } = await render(() => import("./Chip.vue"), { kind: "filter", count: 3 }, { default: "Unread" });
    expect(text).toBe("Unread3");
  });

  test("a filter chip is a toggle with a check once selected", async () => {
    const { all } = await render(() => import("./Chip.vue"), { kind: "filter", selected: true }, { default: "Unread" });
    expect(attr(first(all, "button"), "aria-pressed")).toBe("true");
    expect(all.filter((el) => el.tag === "svg")).toHaveLength(1);
  });

  test("an input chip is text with a named remove button", async () => {
    const { all, text } = await render(() => import("./Chip.vue"), { kind: "input", removeLabel: "Remove Alice" }, { default: "Alice" });
    const buttons = all.filter((el) => el.tag === "button");
    expect(buttons).toHaveLength(1);
    expect(attr(buttons[0], "aria-label")).toBe("Remove Alice");
    expect(text).toBe("Alice");
  });

  test("assist and suggestion chips are plain buttons", async () => {
    const { all } = await render(() => import("./Chip.vue"), { kind: "suggestion" }, { default: "See you" });
    expect(attr(first(all, "button"), "aria-pressed")).toBeUndefined();
  });
});

describe("selection controls", () => {
  test("a switch is a native checkbox with role switch", async () => {
    const { all } = await render(() => import("./Switch.vue"), { modelValue: true, icons: true }, { default: "Notifications" });
    const input = first(all, "input");
    expect(attr(input, "type")).toBe("checkbox");
    expect(attr(input, "role")).toBe("switch");
    expect(attr(input, "checked")).toBe("");
    hasClasses(first(all, "label"), ["is-on", "has-icons"]);
  });

  test("a checkbox in error says so; the mark is decorative", async () => {
    const { all } = await render(() => import("./Checkbox.vue"), { error: true }, { default: "Agree" });
    expect(attr(first(all, "input"), "aria-invalid")).toBe("true");
    expect(classes(first(all, "label"))).toContain("is-error");
    expect(attr(all.find((el) => classes(el).includes("m3-checkbox__box")), "aria-hidden")).toBe("true");
  });

  test("a form name and data attributes reach the input, not the label", async () => {
    const { all } = await render(() => import("./Checkbox.vue"), { name: "written", "data-step": "1" }, { default: "Done" });
    expect(attr(first(all, "input"), "name")).toBe("written");
    expect(attr(first(all, "input"), "data-step")).toBe("1");
    expect(attr(first(all, "label"), "name")).toBeUndefined();
  });

  test("a switch that is on shows the check even without icons", async () => {
    const on = await render(() => import("./Switch.vue"), { modelValue: true }, { default: "Notifications" });
    expect(on.all.filter((el) => el.tag === "svg")).toHaveLength(1);
    const off = await render(() => import("./Switch.vue"), { modelValue: false }, { default: "Notifications" });
    expect(off.all.filter((el) => el.tag === "svg")).toHaveLength(0);
  });
});

describe("one-of-N controls", () => {
  const OPTIONS = [
    { value: "system", label: "System" },
    { value: "light", label: "Light", icon: star },
    { value: "dark", label: "Dark", disabled: true },
  ];

  test("a choice group is a named radiogroup with one tab stop and a check on the chosen option", async () => {
    const { all } = await render(() => import("./ChoiceGroup.vue"), { options: OPTIONS, label: "Theme", modelValue: "light" });
    const group = all.find((el) => attr(el, "role") === "radiogroup");
    expect(attr(group, "aria-label")).toBe("Theme");
    const radios = all.filter((el) => attr(el, "role") === "radio");
    expect(radios.map((el) => attr(el, "aria-checked"))).toEqual(["false", "true", "false"]);
    expect(radios.map((el) => attr(el, "tabindex"))).toEqual(["-1", "0", "-1"]);
    expect(attr(radios[2], "aria-disabled")).toBe("true");
    expect(classes(radios[1])).toContain("is-selected");
    expect(all.filter((el) => el.tag === "svg")).toHaveLength(1);
  });

  test("selectable cards and swatches are radios named by their label", async () => {
    const cards = await render(() => import("./SelectableCards.vue"), { options: OPTIONS, label: "Layout", modelValue: "system" });
    const cardRadios = cards.all.filter((el) => attr(el, "role") === "radio");
    expect(cardRadios.map((el) => attr(el, "aria-checked"))).toEqual(["true", "false", "false"]);
    expect(cards.all.filter((el) => classes(el).includes("m3-cards__badge"))).toHaveLength(1);
    const swatches = await render(() => import("./SwatchRow.vue"), { options: [{ value: "blue", label: "Blue", color: "blue" }, { value: "rose", label: "Rose", color: "red" }], label: "Accent", modelValue: "rose" });
    const swatchRadios = swatches.all.filter((el) => attr(el, "role") === "radio");
    expect(swatchRadios.map((el) => attr(el, "aria-label"))).toEqual(["Blue", "Rose"]);
    expect(swatchRadios.map((el) => attr(el, "tabindex"))).toEqual(["-1", "0"]);
  });

  test("a radio group is a named radiogroup of native radios sharing one name", async () => {
    const { all } = await render(() => import("./RadioGroup.vue"), { options: OPTIONS, label: "Place", modelValue: "light" });
    expect(attr(all.find((el) => attr(el, "role") === "radiogroup"), "aria-label")).toBe("Place");
    const inputs = all.filter((el) => el.tag === "input");
    expect(inputs.map((el) => attr(el, "type"))).toEqual(["radio", "radio", "radio"]);
    expect(new Set(inputs.map((el) => attr(el, "name"))).size).toBe(1);
    expect(inputs.map((el) => attr(el, "disabled"))).toEqual([undefined, undefined, ""]);
  });

  test("a slider with stops moves over their indexes and says the value", async () => {
    const { all } = await render(() => import("./Slider.vue"), { label: "Text size", stops: [85, 100, 115, 200], modelValue: 115, valueText: (n: number) => `${n} %` });
    const input = first(all, "input");
    expect(attr(input, "type")).toBe("range");
    expect([attr(input, "min"), attr(input, "max"), attr(input, "value")]).toEqual(["0", "3", "2"]);
    expect(attr(input, "aria-valuetext")).toBe("115 %");
    expect(attr(input, "aria-label")).toBe("Text size");
    // Only the stops past the value show a dot.
    expect(all.filter((el) => classes(el).includes("m3-slider__stop"))).toHaveLength(1);
  });

  test("a menu select names itself with its value; its entries are menuitemradio", async () => {
    const select = await render(() => import("./MenuSelect.vue"), { options: OPTIONS, label: "Theme", modelValue: "light" });
    const button = first(select.all, "button");
    expect(attr(button, "aria-label")).toBe("Theme, Light");
    expect(attr(button, "aria-haspopup")).toBe("menu");
    const item = await render(() => import("./MenuItem.vue"), { radio: true, checked: true }, { default: "For 1 hour" });
    expect(attr(first(item.all, "button"), "role")).toBe("menuitemradio");
    expect(attr(first(item.all, "button"), "aria-checked")).toBe("true");
  });

  test("arrows move among enabled options and wrap, mirrored right to left", () => {
    expect(nextRadioIndex("ArrowRight", 2, 3)).toBe(0);
    expect(nextRadioIndex("ArrowLeft", 0, 3)).toBe(2);
    expect(nextRadioIndex("ArrowDown", 0, 3)).toBe(1);
    expect(nextRadioIndex("ArrowUp", 1, 3)).toBe(0);
    expect(nextRadioIndex("ArrowLeft", 0, 3, true)).toBe(1);
    expect(nextRadioIndex("Home", 2, 3)).toBe(0);
    expect(nextRadioIndex("End", 0, 3)).toBe(2);
    expect(nextRadioIndex("a", 0, 3)).toBeNull();
    expect(nextRadioIndex("ArrowRight", 0, 0)).toBeNull();
  });

  test("the tab stop is the chosen option, else the first enabled one", () => {
    expect(tabStopValue(OPTIONS, "light")).toBe("light");
    expect(tabStopValue(OPTIONS, "dark")).toBe("system");
    expect(tabStopValue([{ value: "a", disabled: true }, { value: "b" }], "x")).toBe("b");
  });
});

describe("TextField", () => {
  test("the label names the input; supporting text describes it", async () => {
    const { all, text } = await render(() => import("./TextField.vue"), { label: "Display name", supporting: "Shown to contacts", maxlength: 40, modelValue: "Ann" });
    const input = first(all, "input");
    const label = first(all, "label");
    expect(attr(label, "for")).toBe(attr(input, "id"));
    expect(text).toContain("Display name");
    const describedBy = attr(input, "aria-describedby");
    expect(all.find((el) => attr(el, "id") === describedBy)).toBeDefined();
    expect(text).toContain("Shown to contacts");
    expect(text).toContain("3/40");
    expect(classes(first(all, "div"))).toContain("is-populated");
  });

  test("an error replaces the supporting text and marks the input invalid", async () => {
    const { all, text } = await render(() => import("./TextField.vue"), { label: "Passphrase", supporting: "Help", error: "Too short", variant: "outlined" });
    expect(attr(first(all, "input"), "aria-invalid")).toBe("true");
    expect(text).toContain("Too short");
    expect(text).not.toContain("Help");
    expect(attr(first(all, "fieldset"), "aria-hidden")).toBe("true");
  });

  test("other attributes reach the input; rows make a described text area", async () => {
    const field = await render(() => import("./TextField.vue"), { label: "Login", name: "login", minlength: 2, spellcheck: "false" });
    const input = first(field.all, "input");
    expect([attr(input, "name"), attr(input, "minlength"), attr(input, "spellcheck")]).toEqual(["login", "2", "false"]);
    expect(attr(first(field.all, "div"), "name")).toBeUndefined();
    const area = await render(() => import("./TextField.vue"), { label: "Words", rows: 4, name: "words", supporting: "24 words" });
    const textarea = first(area.all, "textarea");
    expect(first(area.all, "input")).toBeUndefined();
    expect([attr(textarea, "rows"), attr(textarea, "name")]).toEqual(["4", "words"]);
    expect(area.all.find((el) => attr(el, "id") === attr(textarea, "aria-describedby"))).toBeDefined();
    expect(classes(first(area.all, "div"))).toContain("is-multiline");
  });

  test("counter off keeps maxlength on the input but shows no count", async () => {
    const { all, text } = await render(() => import("./TextField.vue"), { label: "Password", maxlength: 1024, counter: false, modelValue: "abc" });
    expect(attr(first(all, "input"), "maxlength")).toBe("1024");
    expect(text).not.toContain("3/1024");
    expect(attr(first(all, "input"), "aria-describedby")).toBeUndefined();
  });
});

describe("lists, cards and surfaces", () => {
  test("an interactive item is a button marked current when selected; the trailing slot stays outside it", async () => {
    const { all } = await render(() => import("./ListItem.vue"), { headline: "Alice", supporting: "Hi", interactive: true, selected: true }, { trailing: "x" });
    const button = first(all, "button");
    expect(attr(button, "aria-current")).toBe("true");
    hasClasses(first(all, "li"), ["m3-list-item--lines-2", "is-selected"]);
    const trailing = all.findIndex((el) => classes(el).includes("m3-list-item__trailing"));
    expect(trailing).toBeGreaterThan(all.indexOf(button as ParsedElement));
  });

  test("a settings row has a toned round icon and a chevron inside its button", async () => {
    const { all } = await render(() => import("./ListItem.vue"), { headline: "Appearance", icon: palette, tone: "success", chevron: true, interactive: true });
    const lead = all.find((el) => classes(el).includes("m3-list-item__lead"));
    hasClasses(lead, ["m3-list-item__lead--success"]);
    expect(all.filter((el) => el.tag === "svg")).toHaveLength(2);
    expect(all.find((el) => classes(el).includes("m3-list-item__chevron"))?.tag).toBe("svg");
  });

  test("a plain item is no control", async () => {
    const { all } = await render(() => import("./ListItem.vue"), { headline: "Alice" });
    expect(all.some((el) => el.tag === "button")).toBe(false);
    expect(classes(first(all, "li"))).toContain("m3-list-item--lines-1");
  });

  test("a clickable card is a button, a plain card a div", async () => {
    expect(first((await render(() => import("./Card.vue"), { clickable: true, variant: "outlined" })).all, "button")).toBeDefined();
    const plain = await render(() => import("./Card.vue"), { variant: "elevated" });
    expect(plain.all.some((el) => el.tag === "button")).toBe(false);
    expect(classes(first(plain.all, "div"))).toContain("m3-card--elevated");
  });

  test("a surface takes its level, corner and elevation from props", async () => {
    const { all } = await render(() => import("./Surface.vue"), { level: "high", shape: "large", elevation: 3, tag: "section" });
    hasClasses(first(all, "section"), ["m3-surface--high", "m3-surface--r-large", "m3-surface--elevation-3"]);
  });

  test("a badge caps its count and stays out of the accessibility tree", async () => {
    const big = await render(() => import("./Badge.vue"), { count: 1200 });
    expect(big.text).toBe("999+");
    expect(attr(first(big.all, "span"), "aria-hidden")).toBe("true");
    expect((await render(() => import("./Badge.vue"))).text).toBe("");
  });
});

describe("navigation and app bars", () => {
  const items = [
    { id: "chats", label: "Chats", icon: add, badge: 3 },
    { id: "calls", label: "Calls", icon: add },
  ];

  test("the bar is a named nav; the active destination is the current page and its badge is read", async () => {
    const { all, text } = await render(() => import("./NavigationBar.vue"), { items, label: "Main", modelValue: "chats" });
    expect(attr(first(all, "nav"), "aria-label")).toBe("Main");
    const buttons = all.filter((el) => el.tag === "button");
    expect(buttons.map((b) => attr(b, "aria-current"))).toEqual(["page", undefined]);
    expect(text).toContain("3 new");
  });

  test("an expanded rail lays its items out horizontally", async () => {
    const { all } = await render(() => import("./NavigationRail.vue"), { items, label: "Main", modelValue: "calls", expanded: true });
    expect(classes(first(all, "nav"))).toContain("is-expanded");
    expect(all.filter((el) => classes(el).includes("m3-nav-item--horizontal"))).toHaveLength(2);
  });

  test("the top app bar heads its title at the asked level", async () => {
    const { all, text } = await render(() => import("./TopAppBar.vue"), { title: "Conversations", subtitle: "3 unread", variant: "large", level: 2 });
    expect(first(all, "h2")).toBeDefined();
    hasClasses(first(all, "header"), ["m3-app-bar--large", "has-subtitle"]);
    expect(text).toContain("3 unread");
  });
});

describe("feedback", () => {
  test("a determinate progress bar reports its value in percent", async () => {
    const { all } = await render(() => import("./Progress.vue"), { label: "Uploading", value: 0.426 });
    const bar = all.find((el) => attr(el, "role") === "progressbar");
    expect(attr(bar, "aria-label")).toBe("Uploading");
    expect(attr(bar, "aria-valuenow")).toBe("43");
    expect(attr(bar, "style")).toContain("--m3-progress:0.426");
  });

  test("values outside 0 to 1 are clamped; no value means indeterminate", async () => {
    const over = await render(() => import("./Progress.vue"), { label: "x", value: 3 });
    expect(attr(over.all.find((el) => attr(el, "role") === "progressbar"), "aria-valuenow")).toBe("100");
    const loop = await render(() => import("./Progress.vue"), { label: "x", kind: "circular", wavy: true });
    const bar = loop.all.find((el) => attr(el, "role") === "progressbar");
    expect(attr(bar, "aria-valuenow")).toBeUndefined();
    hasClasses(bar, ["is-indeterminate", "is-wavy"]);
    expect(loop.all.some((el) => classes(el).includes("motion-circular"))).toBe(true);
  });

  test("the loading indicator is a named progressbar with the morph and the turn", async () => {
    const { all } = await render(() => import("./LoadingIndicator.vue"), { label: "Loading", contained: true });
    const root = first(all, "div");
    expect(attr(root, "role")).toBe("progressbar");
    expect(attr(root, "aria-label")).toBe("Loading");
    expect(all.some((el) => classes(el).includes("motion-loading-morph"))).toBe(true);
    expect(all.some((el) => classes(el).includes("motion-loading"))).toBe(true);
  });
});

describe("menu keys", () => {
  test("arrows wrap, Home and End jump, other keys are not menu keys", () => {
    expect(nextMenuIndex("ArrowDown", 2, 3)).toBe(0);
    expect(nextMenuIndex("ArrowUp", 0, 3)).toBe(2);
    expect(nextMenuIndex("ArrowDown", -1, 3)).toBe(0);
    expect(nextMenuIndex("ArrowUp", -1, 3)).toBe(2);
    expect(nextMenuIndex("Home", 2, 3)).toBe(0);
    expect(nextMenuIndex("End", 0, 3)).toBe(2);
    expect(nextMenuIndex("a", 0, 3)).toBeNull();
    expect(nextMenuIndex("ArrowDown", 0, 0)).toBeNull();
  });
});

describe("progress geometry", () => {
  test("the wave spans the widest bar plus one wavelength, centred in its height", () => {
    const path = wavePath(40, 3, 10);
    expect(path.startsWith("M0 5Q10 -1 20 5")).toBe(true);
    const last = /T(\d+) 5$/.exec(path);
    expect(Number(last?.[1])).toBeGreaterThanOrEqual(WAVE_SPAN + 40 - 20);
  });

  test("circles fit their box; the track gap covers the gap token and both round caps", () => {
    const flat = circle(false);
    expect(flat.size).toBe(40);
    expect(flat.radius).toBe(18);
    expect(flat.path).toBe(flat.track);
    expect(flat.gap).toBeCloseTo((8 / (2 * Math.PI * 18)) * 100, 1);
    const wavy = circle(true);
    expect(wavy.size).toBe(48);
    expect(wavy.radius + 1.6 + 2).toBeCloseTo(24, 5);
    expect(wavy.path).not.toBe(wavy.track);
  });
});

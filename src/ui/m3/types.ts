/** Shared prop types of the Material 3 primitives. */
import type { SymbolPaths } from "@/ui/icons/symbols";

/** Expressive button sizes: 32, 40, 56, 96 and 136 px high. */
export type Size = "xs" | "s" | "m" | "l" | "xl";

/** A round container keeps full corners; a square one uses the size's corner. */
export type ContainerShape = "round" | "square";

/** `main`: the one main action of a page, in its ink; `hollow`: beside it, in the hollow of its sheet. */
export type ButtonVariant = "main" | "hollow" | "filled" | "tonal" | "outlined" | "text" | "elevated" | "danger" | "danger-tonal";
export type IconButtonVariant = "standard" | "filled" | "tonal" | "outlined";
export type IconButtonWidth = "narrow" | "default" | "wide";

export interface NavItem {
  readonly id: string;
  readonly label: string;
  readonly icon: SymbolPaths;
  /** A count, or "dot" for something new without a number. */
  readonly badge?: number | "dot";
  /** Placed at the far end of a rail, after the free space (Settings). */
  readonly end?: boolean;
}

/** One option of a one-of-N control (choice group, menu select). */
export interface ChoiceOption<V> {
  readonly value: V;
  readonly label: string;
  readonly icon?: SymbolPaths;
  /** Its icon stays when it is chosen: another sign says it (an outline). */
  readonly keepIcon?: boolean;
  readonly disabled?: boolean;
  /** A small colour preview (theme presets): `color` on a `ground` ring. */
  readonly color?: string;
  readonly ground?: string;
}

/** One selectable card: the label is its caption and name. */
export interface CardOption<V> {
  readonly value: V;
  readonly label: string;
  readonly description?: string;
  readonly disabled?: boolean;
}

/** One radio row; the `row` slot may draw more than the label. */
export interface RadioOption<V> {
  readonly value: V;
  readonly label: string;
  readonly disabled?: boolean;
}

/** One colour swatch; `color` is any CSS colour. */
export interface SwatchOption<V> {
  readonly value: V;
  readonly label: string;
  readonly color: string;
  readonly disabled?: boolean;
}

/** Colour of a list row's round leading icon. */
export type ListTone = "primary" | "secondary" | "tertiary" | "success" | "warning" | "error";

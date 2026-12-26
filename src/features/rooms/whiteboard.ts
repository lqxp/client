/**
 * Whiteboard operations (MSG `WhiteboardOp`, content type 13): carried as
 * MLS application messages batched every 200 ms, or over a call's
 * encrypted data path. Every op from a peer is decoded and checked here
 * before the board applies it.
 */

export const WHITEBOARD_TOOLS = ["pen", "marker", "line", "arrow", "rect", "ellipse"] as const;
export type WhiteboardTool = (typeof WHITEBOARD_TOOLS)[number];

export interface WireStroke {
  id: string;
  tool: WhiteboardTool;
  /** `#rrggbb` */
  c: string;
  w: number;
  /** Normalised coordinates, x0 y0 x1 y1 … in [0, 1]. */
  p: number[];
}

export type WhiteboardOp =
  | ({ k: "pts" } & WireStroke)
  | ({ k: "shape" } & WireStroke)
  | ({ k: "add" } & WireStroke)
  | { k: "del"; id: string }
  | { k: "clear" }
  | { k: "lock"; v: boolean }
  | { k: "sync-req" }
  | { k: "sync"; lock: boolean; s: Array<WireStroke & { a: string }> };

/** A peer's op travels with the sender the MLS layer authenticated. */
export interface WhiteboardTransport {
  send(op: WhiteboardOp): void;
  subscribe(listener: (op: WhiteboardOp, fromMemberId: string) => void): () => void;
}

const MAX_POINTS = 20_000;
const MAX_SYNC = 400;
const COLOR_RE = /^#[0-9a-f]{6}$/i;

type Fields = { readonly [key: string]: unknown };
function isFields(v: unknown): v is Fields {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function stroke(raw: Fields, fallbackColor: string): WireStroke | null {
  const tool = WHITEBOARD_TOOLS.find((t) => t === raw["tool"]);
  const id = raw["id"];
  const points = raw["p"];
  if (!tool || typeof id !== "string" || !id || !Array.isArray(points) || points.length > MAX_POINTS) return null;
  const p = points.filter((n): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1);
  const color = raw["c"];
  const width = raw["w"];
  return {
    id: id.slice(0, 32),
    tool,
    c: typeof color === "string" && COLOR_RE.test(color) ? color : fallbackColor,
    w: typeof width === "number" && Number.isFinite(width) ? Math.min(24, Math.max(1, width)) : 4,
    p: p.slice(0, p.length - (p.length % 2))
  };
}

/** A typed op, or `null` for anything malformed. */
export function decodeWhiteboardOp(raw: unknown, fallbackColor = "#2090ea"): WhiteboardOp | null {
  if (!isFields(raw)) return null;
  switch (raw["k"]) {
    case "pts":
    case "shape":
    case "add": {
      const s = stroke(raw, fallbackColor);
      return s ? { k: raw["k"], ...s } : null;
    }
    case "del":
      return typeof raw["id"] === "string" ? { k: "del", id: raw["id"].slice(0, 32) } : null;
    case "clear":
      return { k: "clear" };
    case "lock":
      return typeof raw["v"] === "boolean" ? { k: "lock", v: raw["v"] } : null;
    case "sync-req":
      return { k: "sync-req" };
    case "sync": {
      const list = raw["s"];
      if (!Array.isArray(list) || typeof raw["lock"] !== "boolean") return null;
      const s: Array<WireStroke & { a: string }> = [];
      for (const item of list.slice(0, MAX_SYNC)) {
        if (!isFields(item) || typeof item["a"] !== "string") continue;
        const decoded = stroke(item, fallbackColor);
        if (decoded) s.push({ ...decoded, a: item["a"] });
      }
      return { k: "sync", lock: raw["lock"], s };
    }
    default:
      return null;
  }
}

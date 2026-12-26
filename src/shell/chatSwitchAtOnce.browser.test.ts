// A person presses another chat and types, pastes, drops, speaks or sends at
// once, without waiting for anything: what they do goes to the chat they
// pressed, never to the one they left, however slow the worker or the machine.
// The real app in a real browser; a stand-in for the worker answers late.
// Run: bun test src/shell/chatSwitchAtOnce.browser.test.ts
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { chromium, type Browser, type Page } from "playwright";
import { createServer, type ViteDevServer } from "vite";
import path from "node:path";

const CHROMIUM = process.env.CHROMIUM || undefined;
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const b64 = (bytes: number) => Buffer.alloc(bytes, 7).toString("base64");
const ACCOUNT = "a".repeat(32);

const CONFIG = {
  schema: 1,
  qxp2: {
    enabled: true, guichetUrl: "wss://chat.example/g", posteRpcUrl: "wss://chat.example/p", posteFeedUrl: "wss://chat.example/f", vitrineUrl: "https://chat.example/v",
    guichetStatic: b64(1216), posteStatic: b64(1216), checkpointKey: b64(1952), logKey: b64(32), issuer: "g.example", origin: "p.example", feedId: 1, witnesses: [b64(1952)], witnessThreshold: 1
  }
};
const contact = (conversation: string, displayName: string, createdMs: number) => ({ conversation, displayName, verified: false, blocked: false, keyChanged: false, checkFailed: false, state: "active", createdMs });
const SNAPSHOT = {
  loggedIn: true, login: "me", fingerprint: null, contacts: [contact("ana", "Ana", 3), contact("leo", "Leo", 2)], pending: 0,
  feed: { initialized: false, epoch: 0, firstSeq: 0, treeSize: 0 }, badges: [], recoveryRequired: false, backupEnabled: false,
  configSeq: null, configOutdated: false, feedSplitView: false, channel: null, unread: [], chatFlags: [],
  groups: [{ conversation: "club", name: "Club", kind: "classic", timer: "off", members: 2, devices: 2, epoch: 1, removed: false, locked: false, slowModeS: 0, ownRole: "owner" }],
  vault: {
    account: ACCOUNT, locked: false, unreadable: null, refused: null, repairs: { repaired: 0, lostMessages: 0, unreadablePages: 0 }, passphrase: false, webauthn: null, autoLockMinutes: null, maxFailures: null, failures: 0,
    accounts: [{ id: ACCOUNT, label: "me", protected: false, createdMs: 1 }]
  }
};
const SETTINGS = {
  account: { profile: "standard", typing: true, readReceipts: true, defaultTimer: "off", autoDownload: "never", notify: "off", voiceBitrate: "kbps16" },
  device: { notificationsEnabled: true, mediaCacheMb: 256 }
};

interface Asked {
  op: string;
  contact?: string;
  content?: { body?: string };
  draft?: { kind: string };
}

let server: ViteDevServer | null = null;
let browser: Browser | null = null;
let page: Page;

beforeAll(async () => {
  server = await createServer({ root: ROOT, configFile: path.join(ROOT, "vite.config.ts"), server: { host: "127.0.0.1", port: 0, strictPort: false }, logLevel: "error" });
  await server.listen();
  const origin = new URL(server.resolvedUrls?.local[0] ?? "").origin;
  browser = await chromium.launch({ ...(CHROMIUM ? { executablePath: CHROMIUM } : {}), args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
  const context = await browser.newContext({ locale: "en-US", viewport: { width: 1280, height: 800 } });
  await context.grantPermissions(["microphone", "clipboard-read", "clipboard-write"], { origin });
  page = await context.newPage();
  await page.route("**/runtime-config.json", (route) => route.fulfill({ json: CONFIG }));
  await page.addInitScript(
    ([snapshot, settings]) => {
      const asked: object[] = [];
      Object.assign(window, { __asked: asked, __late: 0 });
      class LateWorker {
        onmessage: ((event: MessageEvent<unknown>) => void) | null = null;
        onerror: (() => void) | null = null;
        postMessage(request: { id: number; op: string }): void {
          const { id, op } = request;
          asked.push(request);
          const results: Record<string, unknown> = {
            init: snapshot, snapshot, "conversations.page": [], "conversations.markRead": snapshot, "settings.get": settings,
            "conversations.send": "m1", "attachments.send": "m1", "conversations.setOpen": null, "conversations.typing": null
          };
          const body = op in results ? { ok: true, result: results[op] } : { ok: false, error: { code: "internal" } };
          setTimeout(() => this.onmessage?.(new MessageEvent("message", { data: { id, op, ...body } })), Number(Reflect.get(window, "__late")));
        }
        terminate(): void {}
      }
      Reflect.set(window, "Worker", LateWorker);
    },
    [SNAPSHOT, SETTINGS] as const
  );
  await page.goto(`${origin}/`);
  await page.waitForSelector("#conversation-ana", { timeout: 60_000 });
}, 120_000);

afterAll(async () => {
  await browser?.close();
  await server?.close();
}, 30_000);

const FIELD = 'textarea[name="message"]';
const HEADER = ".conversation-header";
const row = (id: string) => `#conversation-${id}`;

/** The middle of what `selector` shows now, to press it later wherever things are by then. */
async function middle(selector: string): Promise<[number, number]> {
  const box = await page.locator(selector).boundingBox();
  if (!box) throw new Error(`${selector} is not on screen`);
  return [box.x + box.width / 2, box.y + box.height / 2];
}

/** Presses the row of `id` and, as the very next thing the page does, runs `then` (a gesture that has no key). */
const pressThen = (id: string, then: "paste" | "drop") =>
  page.evaluate(
    async ([selector, field, gesture]) => {
      document.querySelector<HTMLElement>(selector)?.click();
      await new Promise((resolve) => {
        const { port1, port2 } = new MessageChannel();
        port1.onmessage = resolve;
        port2.postMessage(null);
      });
      const data = new DataTransfer();
      data.items.add(new File([new Uint8Array([1])], "photo.png", { type: "image/png" }));
      if (gesture === "paste") document.querySelector(field)?.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
      else document.querySelector("[data-drop-zone]")?.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true }));
    },
    [row(id), FIELD, then] as const
  );

interface Case {
  name: string;
  /** What Ana's field holds before. */
  draft?: string;
  from?: string;
  to?: string;
  act: () => Promise<void>;
  /** The text that arrives; `null`: a file or a note; `undefined`: nothing is sent. */
  sent?: string | null;
}

const TEXT = "hello Leo, only you";
const CASES: Case[] = [
  {
    name: "types and presses Enter",
    draft: "for Ana",
    act: async () => {
      await page.click(row("leo"));
      await page.keyboard.type(TEXT);
      await page.keyboard.press("Enter");
    },
    sent: TEXT
  },
  {
    name: "presses the field, types and presses Enter",
    draft: "for Ana",
    act: async () => {
      const [chat, field] = [await middle(row("leo")), await middle(FIELD)];
      await page.mouse.click(...chat);
      await page.mouse.click(...field);
      await page.keyboard.type(TEXT);
      await page.keyboard.press("Enter");
    },
    sent: TEXT
  },
  {
    name: "goes on typing in the field after Alt+Down",
    draft: "for Ana",
    act: async () => {
      await page.focus(FIELD);
      await page.keyboard.press("Alt+ArrowDown");
      await page.keyboard.type(TEXT);
      await page.keyboard.press("Enter");
    },
    sent: TEXT
  },
  {
    name: "fills the field and presses Send, as a script or a screen reader does",
    draft: "for Ana",
    act: async () => {
      await page.click(row("leo"));
      await page.fill(FIELD, TEXT);
      await page.getByRole("button", { name: "Send", exact: true }).click({ timeout: 5000 });
    },
    sent: TEXT
  },
  {
    name: "presses where Send was: what was typed for Ana does not leave",
    draft: "for Ana",
    act: async () => {
      const [chat, send] = [await middle(row("leo")), await middle(".composer__send")];
      await page.mouse.click(...chat);
      await page.mouse.click(...send);
    }
  },
  {
    name: "pastes text and presses Enter",
    draft: "for Ana",
    act: async () => {
      await page.evaluate((text) => navigator.clipboard.writeText(text), TEXT);
      await page.focus(FIELD);
      await page.keyboard.press("Alt+ArrowDown");
      await page.keyboard.press("Control+V");
      await page.keyboard.press("Enter");
    },
    sent: TEXT
  },
  { name: "pastes a photo", act: () => pressThen("leo", "paste"), sent: null },
  { name: "drops a photo", act: () => pressThen("leo", "drop"), sent: null },
  {
    name: "holds the microphone",
    act: async () => {
      const [chat, mic] = [await middle(row("leo")), await middle(".composer__send")];
      await page.mouse.click(...chat);
      await page.mouse.move(...mic);
      await page.mouse.down();
      await page.waitForFunction(() => document.querySelector("[data-voice-phase=held]") !== null, undefined, { timeout: 5000 });
      await page.waitForTimeout(3200);
      await page.mouse.up();
    },
    sent: null
  },
  {
    name: "goes down the list with the arrows, opens with Enter and types",
    draft: "for Ana",
    act: async () => {
      await page.focus(row("ana"));
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      await page.keyboard.type(TEXT);
      await page.keyboard.press("Enter");
    },
    sent: TEXT
  },
  {
    name: "finds the chat with Ctrl+K, opens it with Enter and types",
    draft: "for Ana",
    act: async () => {
      await page.focus(FIELD);
      await page.keyboard.press("Control+K");
      await page.keyboard.type("Leo");
      for (let stops = 0; stops < 12 && (await page.evaluate(() => document.activeElement?.getAttribute("data-search-name"))) !== "leo"; stops++) await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      await page.keyboard.type(TEXT);
      await page.keyboard.press("Enter");
    },
    sent: TEXT
  },
  {
    name: "goes from a chat to a group and types",
    draft: "for Ana",
    to: "club",
    act: async () => {
      await page.click(row("club"));
      await page.keyboard.type(TEXT);
      await page.keyboard.press("Enter");
    },
    sent: TEXT
  },
  {
    name: "goes from a group to a chat and types",
    draft: "for the club",
    from: "club",
    act: async () => {
      await page.focus(FIELD);
      await page.keyboard.press("Alt+ArrowUp");
      await page.keyboard.type(TEXT);
      await page.keyboard.press("Enter");
    },
    sent: TEXT
  }
];

const NAMES: Record<string, string> = { ana: "Ana", leo: "Leo", club: "Club" };
const openNow = async (id: string) => {
  await page.click(row(id));
  await page.locator(HEADER).getByText(NAMES[id] ?? "", { exact: true }).first().waitFor({ timeout: 10_000 });
};

const SPEEDS = [
  { name: "a prompt worker", late: 0, cpu: 1 },
  { name: "a worker 300 ms late", late: 300, cpu: 1 },
  { name: "a worker 2 s late", late: 2000, cpu: 1 },
  { name: "a machine six times slower", late: 0, cpu: 6 }
];

for (const { name: speed, late, cpu } of SPEEDS) {
  describe(`with ${speed}, a person who presses another chat and at once`, () => {
    for (const { name, draft = "", from = "ana", to = "leo", act, sent } of CASES) {
      test(name, async () => {
        await page.reload();
        await page.waitForSelector(row(from), { timeout: 60_000 });
        await openNow(from);
        await page.fill(FIELD, draft);
        await page.waitForTimeout(500);
        const devtools = await page.context().newCDPSession(page);
        await devtools.send("Emulation.setCPUThrottlingRate", { rate: cpu });
        await page.evaluate((ms) => {
          Reflect.set(window, "__late", ms);
          (Reflect.get(window, "__asked") as unknown[]).length = 0;
        }, late);

        let stopped = "";
        await act().catch((error: unknown) => (stopped = String(error).split("\n")[0] ?? ""));
        await page.waitForTimeout(late * 2 + 700);
        await devtools.send("Emulation.setCPUThrottlingRate", { rate: 1 });
        await page.evaluate(() => Reflect.set(window, "__late", 0));

        const asked = await page.evaluate(() => Reflect.get(window, "__asked") as Asked[]);
        const went = asked.filter((r) => r.op === "conversations.send" || r.op === "attachments.send").map((r) => [r.contact, r.content?.body ?? null]);
        const typingTo = [...new Set(asked.filter((r) => r.op === "conversations.typing").map((r) => r.contact))].filter((id) => id !== to);
        // A search still typed hides the other rows.
        await page.fill('input[name="chat-search"]', "");
        await page.keyboard.press("Escape");
        await openNow(from);
        const kept = await page.inputValue(FIELD);
        expect({ stopped, went, typingTo, kept }).toEqual({ stopped: "", went: sent === undefined ? [] : [[to, sent]], typingTo: [], kept: draft });
      }, 60_000);
    }
  });
}

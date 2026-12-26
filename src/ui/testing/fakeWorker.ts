/**
 * A stand-in for the qxp2 worker in the screenshot harness (development
 * only): the page's `call()` is answered from a table of handlers, so the
 * real stores and components run with fixture data and no core. Answers go
 * through the real decoder, so a fixture the core would never send fails here.
 */
import { startWorker } from "@/qxp2/client";
import type { ErrorCode, SettingsView } from "@/qxp2/protocol";

/** A call that is never answered (loading, sending). */
export const NEVER = Symbol("never");
/** A call the core refuses. */
export interface Refusal {
  readonly refuse: ErrorCode;
}
export const refuse = (code: ErrorCode): Refusal => ({ refuse: code });

type Answer = unknown;
export type Handlers = Readonly<Record<string, Answer>>;

function isRefusal(answer: unknown): answer is Refusal {
  return answer !== null && typeof answer === "object" && "refuse" in answer;
}

let current: Handlers = {};

class FakeWorker {
  onmessage: ((event: MessageEvent<unknown>) => void) | null = null;
  onerror: (() => void) | null = null;
  postMessage(request: { id: number; op: string } & Record<string, unknown>): void {
    setTimeout(() => {
      const handler: unknown = current[request.op];
      const answer: unknown = typeof handler === "function" ? Reflect.apply(handler, undefined, [request]) : handler;
      if (answer === NEVER) return;
      const data = isRefusal(answer)
          ? { id: request.id, op: request.op, ok: false, error: { code: answer.refuse } }
          : { id: request.id, op: request.op, ok: true, result: answer === undefined ? null : answer };
      this.onmessage?.(new MessageEvent("message", { data }));
    }, 0);
  }
  terminate(): void {}
}

/** Uses `handlers` for every call from now on (the worker is installed once per page). */
export function useFakeWorker(handlers: Handlers): void {
  current = handlers;
  Reflect.set(window, "Worker", FakeWorker);
  startWorker();
}

/** What the settings pages ask for: an account on Standard with two devices; what is set stays set. */
export function settingsAnswers(): Handlers {
  let view: SettingsView = {
    account: { profile: "standard", typing: true, readReceipts: true, defaultTimer: "off", autoDownload: "wifiOnly", notify: "newMessageOnly", voiceBitrate: "kbps24" },
    device: { notificationsEnabled: true, mediaCacheMb: 500 },
  };
  const put = (part: Partial<SettingsView>): SettingsView => (view = { ...view, ...part });
  return {
    "settings.get": () => view,
    "settings.set": ({ settings }: { settings: SettingsView["account"] }) => put({ account: settings }),
    "settings.applyProfile": ({ profile }: { profile: SettingsView["account"]["profile"] }) => put({ account: { ...view.account, profile } }),
    "settings.setDevice": ({ device }: { device: SettingsView["device"] }) => {
      Reflect.set(window, "sentDevice", device);
      return put({ device });
    },
    "media.usage": { bytes: 312_000_000, items: 214 },
    "media.wipe": { bytes: 0, items: 0 },
    "devices.list": [
      { id: "11111111111111111111111111111111", name: "Mia", addedDay: 20_700, thisDevice: true },
      { id: "22222222222222222222222222222222", name: "Firefox", addedDay: 20_731, thisDevice: false },
    ],
  };
}

/**
 * Linked devices: the list, the revocation and both sides of a
 * pairing. The pairing objects travel through the Poste: each step is
 * asked again until the other device answered, for at most ten minutes
 * (the pairing's own lifetime).
 */
import { reactive } from "vue";
import { call, errorCode } from "@/qxp2/client";
import type { AccountId, ErrorCode, HouseholdDeviceView } from "@/qxp2/protocol";
import { shownAccount } from "@/qxp2/store/shown";

const POLL_MS = 1500;
const PAIR_TIMEOUT_MS = 10 * 60_000;

export type Pairing =
  | { side: "offer"; code: string | null; codes: string[] | null; chosen: boolean; linked: boolean; error: ErrorCode | null }
  | { side: "join"; started: boolean; shortCode: string | null; confirmed: boolean; joined: boolean; error: ErrorCode | null };

export const devices = reactive({
  list: [] as HouseholdDeviceView[],
  pairing: null as Pairing | null,
});

/** The account the running pairing belongs to. */
let owner: AccountId | null = null;
/** Bumped when a pairing closes: a poll of an older one stops. */
let generation = 0;

export async function loadDevices(account = shownAccount()): Promise<void> {
  devices.list = await call("devices.list", { account });
}

export async function revokeDevice(id: string, account = shownAccount()): Promise<void> {
  devices.list = await call("devices.revoke", { account, device: id });
}

/** Asks `step` until it gives a value; `null` once the pairing closed or ten minutes passed. */
async function until<T>(step: () => Promise<T | null>, mine: number): Promise<T | null> {
  const end = Date.now() + PAIR_TIMEOUT_MS;
  for (;;) {
    if (mine !== generation) return null;
    const value = await step();
    if (value !== null) return value;
    if (Date.now() > end) throw new Error("expired");
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}

async function running(mine: number, work: () => Promise<void>): Promise<void> {
  try {
    await work();
  } catch (error) {
    if (mine === generation && devices.pairing) devices.pairing.error = error instanceof Error && error.message === "expired" ? "expired" : errorCode(error);
  }
}

/** This browser holds the account: shows a code, then the three short codes once the new device answered. */
export function offerPairing(name: string): void {
  const mine = ++generation;
  const account = (owner = shownAccount());
  const p = reactive<Extract<Pairing, { side: "offer" }>>({ side: "offer", code: null, codes: null, chosen: false, linked: false, error: null });
  devices.pairing = p;
  void running(mine, async () => {
    p.code = await call("devices.pairStart", { account, name });
    p.codes = await until(() => call("devices.pairCodes", { account }), mine);
  });
}

/** The user picked the short code the new device shows. */
export function choosePairCode(index: number, name: string): void {
  const p = devices.pairing;
  if (p?.side !== "offer") return;
  const mine = generation;
  const account = owner;
  void running(mine, async () => {
    await call("devices.pairChoose", { account, index });
    p.chosen = true;
    if ((await until(async () => ((await call("devices.pairFinish", { account, name })) ? true : null), mine)) === null) return;
    p.linked = true;
    await loadDevices(account);
  });
}

/** This browser is the new device. */
export function openJoin(): void {
  ++generation;
  owner = shownAccount();
  devices.pairing = reactive<Extract<Pairing, { side: "join" }>>({ side: "join", started: false, shortCode: null, confirmed: false, joined: false, error: null });
}

export function joinPairing(code: string, name: string): void {
  const p = devices.pairing;
  if (p?.side !== "join") return;
  const mine = generation;
  const account = owner;
  p.started = true;
  p.error = null;
  void running(mine, async () => {
    await call("devices.pairScan", { account, code: code.trim(), name });
    p.shortCode = await until(() => call("devices.pairCode", { account }), mine);
  });
}

/** The new device shows the same short code as the other one. */
export function confirmPairing(name: string): void {
  const p = devices.pairing;
  if (p?.side !== "join") return;
  const mine = generation;
  const account = owner;
  void running(mine, async () => {
    await call("devices.pairConfirm", { account });
    p.confirmed = true;
    if ((await until(async () => ((await call("devices.pairJoined", { account, name })) ? true : null), mine)) === null) return;
    p.joined = true;
    await loadDevices(account);
  });
}

export function closePairing(): void {
  ++generation;
  devices.pairing = null;
}

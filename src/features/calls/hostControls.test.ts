import { describe, expect, test } from "bun:test";
import { contactKeyId } from "@/qxp2/decode";
import { hostEventStep, hostViewOf, joinStep, NO_HOST, runHostAction, type HostPort, type HostState } from "./hostControls";
import type { MemberRef } from "@/qxp2/protocol";

const FAY = contactKeyId("A".repeat(43));
const GUS = contactKeyId("B".repeat(43));
const ANA = contactKeyId("C".repeat(43));
const STATE: HostState = { waitingRoom: true, host: true, canJoin: true, mustAsk: false, waitingSelf: false, waiting: [FAY, GUS], removed: [] };
const MEMBERS = [{ member: FAY, name: "Fay" }, { member: ANA, name: "Ana" }];

function port(log: string[], fail: string[] = []): HostPort {
  const run = (line: string): Promise<void> => {
    log.push(line);
    return fail.includes(line) ? Promise.reject(new Error("conflict")) : Promise.resolve();
  };
  return { admit: (m) => run(`admit ${m}`), deny: (m) => run(`deny ${m}`), muteAll: () => run("muteAll"), remove: (m) => run(`remove ${m}`) };
}

describe("call host controls", () => {
  test("without a host view from the core nobody is a host and nobody waits", () => {
    expect(hostViewOf(null, MEMBERS, "Someone")).toEqual(NO_HOST);
  });

  test("a member who is not a host sees no waiting list, whatever the core lists", () => {
    expect(hostViewOf({ ...STATE, host: false }, MEMBERS, "Someone")).toEqual(NO_HOST);
  });

  test("a host sees who waits, oldest first, named from the group's member list", () => {
    const view = hostViewOf(STATE, MEMBERS, "Someone");
    expect(view.host).toBe(true);
    expect(view.waiting.map((w) => [w.id, w.name, w.trust])).toEqual([[FAY, "Fay", "auto"], [GUS, "Someone", "auto"]]);
  });

  test("every control is refused here without the core, or for a member who is not a host", async () => {
    const log: string[] = [];
    await expect(runHostAction(null, STATE, { kind: "muteAll" }, () => null)).rejects.toThrow("unsupported");
    await expect(runHostAction(port(log), null, { kind: "muteAll" }, () => null)).rejects.toThrow("unsupported");
    await expect(runHostAction(port(log), { ...STATE, host: false }, { kind: "admit", id: FAY }, () => null)).rejects.toThrow("unsupported");
    expect(log).toEqual([]);
  });

  test("admit and deny reach the core only for someone on the waiting list", async () => {
    const log: string[] = [];
    await runHostAction(port(log), STATE, { kind: "admit", id: FAY }, () => null);
    await runHostAction(port(log), STATE, { kind: "deny", id: GUS }, () => null);
    await expect(runHostAction(port(log), STATE, { kind: "admit", id: ANA }, () => null)).rejects.toThrow("unsupported");
    expect(log).toEqual([`admit ${FAY}`, `deny ${GUS}`]);
  });

  test("admit all admits each waiting member in order, and goes on past a refusal", async () => {
    const log: string[] = [];
    await expect(runHostAction(port(log, [`admit ${FAY}`]), STATE, { kind: "admitAll" }, () => null)).rejects.toThrow("conflict");
    expect(log).toEqual([`admit ${FAY}`, `admit ${GUS}`]);
  });

  test("remove names the member behind a tile; an unknown tile is refused here", async () => {
    const log: string[] = [];
    const memberOf = (tile: string): MemberRef | null => (tile === "7" ? ANA : null);
    await runHostAction(port(log), STATE, { kind: "remove", id: "7" }, memberOf);
    await expect(runHostAction(port(log), STATE, { kind: "remove", id: "9" }, memberOf)).rejects.toThrow("unsupported");
    await runHostAction(port(log), STATE, { kind: "muteAll" }, memberOf);
    expect(log).toEqual([`remove ${ANA}`, "muteAll"]);
  });

  test("a refusal by the core (a host cannot remove a host) reaches the caller", async () => {
    await expect(runHostAction(port([], [`remove ${ANA}`]), STATE, { kind: "remove", id: "7" }, () => ANA)).rejects.toThrow("conflict");
  });

  test("joining: connect at once, or ask first and wait for a host", () => {
    expect(joinStep(null)).toBe("connect");
    expect(joinStep({ ...STATE, mustAsk: false, canJoin: true })).toBe("connect");
    expect(joinStep({ ...STATE, host: false, mustAsk: true, canJoin: false })).toBe("ask");
    expect(joinStep({ ...STATE, host: false, mustAsk: false, canJoin: false, waitingSelf: true })).toBe("wait");
  });

  test("each host event has one consequence", () => {
    expect(hostEventStep("waitingChanged")).toBe("refresh");
    expect(hostEventStep("admitted")).toBe("connect");
    expect(hostEventStep("denied")).toBe("hangUp");
    expect(hostEventStep("muteRequested")).toBe("mute");
    expect(hostEventStep("moved")).toBe("renegotiate");
    // The core ends the call itself after "removed"; a stalled key stops our media in the core.
    expect(hostEventStep("removed")).toBe("none");
    expect(hostEventStep("keyStalled")).toBe("refresh");
  });
});

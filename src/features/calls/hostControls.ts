/**
 * Host controls of a group call: waiting room (admit, deny, admit all),
 * mute everyone, remove from the call. The core decides and enforces all
 * of it (call::host: `CallHostView`,
 * `admitToCall`, `denyFromCall`, `muteAllInCall`, `removeFromCall`,
 * `sendJoinRequest`, the `callHost` event); this file only shapes the
 * core's view for the screen and passes the user's action on.
 * Tiles map to members through `CallPeerView.leaf` and the group's member
 * list. A `moved` event takes fresh frame keys and negotiates media again.
 */
import type { CallHostView, MemberRef } from "@/qxp2/protocol";
import type { DeepReadonly } from "vue";
import type { CallTrust, HostAction, HostView } from "./types";

export type HostState = DeepReadonly<CallHostView>;

/** The core's host calls for one call, behind the worker boundary. Each rejects with the core's refusal. */
export interface HostPort {
  admit(member: MemberRef): Promise<void>;
  deny(member: MemberRef): Promise<void>;
  muteAll(): Promise<void>;
  remove(member: MemberRef): Promise<void>;
}

export type HostEventKind = "waitingChanged" | "admitted" | "denied" | "removed" | "muteRequested" | "moved" | "keyStalled";

export const NO_HOST: HostView = { host: false, waiting: [] };

const WAITING_TRUST: CallTrust = "auto";

/** What the people panel shows: the waiting list only for a host, named from the group's member list. */
export function hostViewOf(state: HostState | null, members: readonly { member: MemberRef; name: string }[], unnamed: string, accent: (member: MemberRef) => string = () => "blue"): HostView {
  if (!state?.host) return NO_HOST;
  return {
    host: true,
    waiting: state.waiting.map((id) => ({ id, name: members.find((m) => m.member === id)?.name || unnamed, accent: accent(id), trust: WAITING_TRUST }))
  };
}

function unsupported(action: HostAction): Promise<never> {
  return Promise.reject(new Error(`unsupported: ${action.kind}`));
}

/**
 * Passes a host's action to the core. Refused here only when it cannot be
 * one (no core port, not a host, nobody of that id waiting, a tile without
 * a member); whether it is allowed is the core's answer, passed on.
 * `memberOf` names the group member behind a call tile.
 */
export async function runHostAction(port: HostPort | null, state: HostState | null, action: HostAction, memberOf: (tile: string) => MemberRef | null): Promise<void> {
  if (!port || !state?.host) return unsupported(action);
  switch (action.kind) {
    case "admit":
    case "deny":
      if (!state.waiting.includes(action.id)) return unsupported(action);
      return action.kind === "admit" ? port.admit(action.id) : port.deny(action.id);
    case "admitAll": {
      // Everyone gets their answer; the first refusal is reported after the last one.
      const results = await Promise.allSettled(state.waiting.map((m) => port.admit(m)));
      const failed = results.find((r) => r.status === "rejected");
      if (failed?.status === "rejected") throw failed.reason instanceof Error ? failed.reason : new Error("refused");
      return;
    }
    case "muteAll":
      return port.muteAll();
    case "remove": {
      const member = memberOf(action.id);
      return member === null ? unsupported(action) : port.remove(member);
    }
  }
}

/** After `acceptCall`: join at once, ask a host first, or keep waiting for one. */
export function joinStep(state: HostState | null): "connect" | "ask" | "wait" {
  if (!state || state.canJoin) return "connect";
  return state.mustAsk ? "ask" : "wait";
}

/** What a `callHost` event asks of the page. */
export function hostEventStep(kind: HostEventKind): "refresh" | "connect" | "hangUp" | "mute" | "renegotiate" | "none" {
  switch (kind) {
    case "waitingChanged":
    case "keyStalled":
      return "refresh";
    case "admitted":
      return "connect";
    case "denied":
      return "hangUp";
    case "muteRequested":
      return "mute";
    case "moved":
      return "renegotiate";
    case "removed":
      return "none";
  }
}

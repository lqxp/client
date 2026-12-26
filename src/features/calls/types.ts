import type { MemberRef } from "@/qxp2/protocol";

/** What the call screens show of one person; presentational, filled by CallStage or a fixture. */
export type CallTrust = "verified" | "auto" | "changed";

export interface CallPerson {
  id: string;
  name: string;
  accent: string;
  /** null: avatar instead of video. */
  stream: MediaStream | null;
  muted: boolean;
  speaking: boolean;
  trust: CallTrust;
  /** The relay or this person's link is slow. */
  poor: boolean;
  /** Who the avatar shows when the label is not a name ("You"). */
  face?: { name: string; src: string };
  /** The tile shows this person's shared screen: drawn whole, never cropped. */
  screen?: boolean;
  /** The viewer starts fitted or filled and zoomed (screenshots). */
  screenView?: { fill?: boolean; zoom?: number };
}

export interface WaitingPerson {
  id: MemberRef;
  name: string;
  accent: string;
  trust: CallTrust;
}

/** Host controls of a group call. Empty and `host: false` outside one. */
export interface HostView {
  host: boolean;
  waiting: readonly WaitingPerson[];
}

export type HostAction = { kind: "admit" | "deny"; id: MemberRef } | { kind: "remove"; id: string } | { kind: "admitAll" | "muteAll" };

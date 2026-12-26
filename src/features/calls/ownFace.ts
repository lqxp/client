import { accentFor } from "@/features/chat/types";
import { avatars } from "@/qxp2/store/avatars";
import { session } from "@/qxp2/store/session";
import type { CallPerson } from "./types";

/** You in a call: labelled "You", drawn with your own picture or initials as everywhere else in the app. */
export function ownFace(): Pick<CallPerson, "accent" | "face"> {
  const name = session.state.snapshot.login ?? "";
  return { accent: accentFor(name), face: { name, src: avatars.state.own } };
}

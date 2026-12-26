/** Our profile and what each contact shared, from the core. */
import { call } from "../client";
import type { ContactProfile, ConversationId, Profile } from "../protocol";
import { shownAccount } from "./shown";

export const profiles = {
  own: (account = shownAccount()): Promise<Profile> => call("profile.get", { account }),
  /** Each contact receives it at its own random time within 30 minutes. */
  save: (profile: Profile, account = shownAccount()): Promise<Profile> => call("profile.set", { account, profile }),
  of: (contact: ConversationId, account = shownAccount()): Promise<ContactProfile> => call("profile.contact", { account, contact }),
  /** Our banner (WebP) or `null`. */
  banner: (account = shownAccount()): Promise<Uint8Array | null> => call("profile.banner", { account }),
  /** Sets or removes (`null`) our banner; the core refuses anything but a small WebP. */
  setBanner: (image: Uint8Array | null, account = shownAccount()): Promise<Uint8Array | null> => call("profile.setBanner", { account, image }),
  /** The banner a contact shared, once fetched; `null` while none. */
  contactBanner: (contact: ConversationId, account = shownAccount()): Promise<Uint8Array | null> => call("profile.contactBanner", { account, contact })
};

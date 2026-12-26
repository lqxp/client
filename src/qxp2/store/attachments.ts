/**
 * Attachments slice: the viewer state of each file message of the open
 * conversation and the `blob:` URLs of what is shown. Bytes come from the
 * worker already checked by the core; a URL is minted only with the type
 * the core chose (`RenderDecision.blobType`), so an image that claims to be
 * something else never becomes a document of this origin. A file that is
 * only saved is opened at the moment it is saved, as
 * `application/octet-stream`, and its URL revoked at once.
 */

import { reactive } from "vue";
import { call } from "../client";
import { messageId as parseMessageId } from "../decode";
import type { AccountId, AttachmentDraft, AttachmentState, ConversationId, MediaId, MediaPart, MediaState, MediaUsage, MessageId } from "../protocol";
import { shownAccount, shownChat } from "./shown";
import type { MediaLookup } from "./views";
import { wavOf } from "@/features/voice/voice";

interface AttachmentsState {
  parts: Map<MessageId, AttachmentState>;
  urls: Map<MediaId, string>;
}

const state = reactive<AttachmentsState>({ parts: new Map(), urls: new Map() });
/** Media being opened, so that two renders do not mint two URLs. */
const opening = new Set<MediaId>();
/** Raised when everything here is forgotten: what was still being opened then is not kept. */
let epoch = 0;

/** The media id a part shows from, when its bytes are on this device. */
function shownMedia(part: MediaState | undefined): { media: MediaId; pieces: number; type: string } | null {
  if (!part) return null;
  if (part.state === "ready" && part.render.policy !== "downloadOnly" && part.render.policy !== "refused") return { media: part.media, pieces: part.pieces, type: part.render.blobType };
  return null;
}

/** A voice note plays as the WAV this page decodes from its frames, never as the bytes received. */
async function playable(account: AccountId | null, media: MediaId, pieces: number): Promise<Uint8Array> {
  const { decodeNote } = await import("@/features/voice/recorder");
  const { samples, rate } = await decodeNote(await call("attachments.voice", { account, media, pieces }));
  return wavOf(samples, rate);
}

async function mint(account: AccountId | null, media: MediaId, pieces: number, type: string, voice = false): Promise<void> {
  if (state.urls.has(media) || opening.has(media)) return;
  const mine = epoch;
  opening.add(media);
  try {
    const bytes = voice ? await playable(account, media, pieces) : await call("attachments.open", { account, media, pieces });
    if (mine === epoch) state.urls.set(media, URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: voice ? "audio/wav" : type })));
  } finally {
    if (mine === epoch) opening.delete(media);
  }
}

/** Our own copy while it uploads: the core kept it in the cache, with the type it was sent as. */
async function mintOwn(account: AccountId | null, part: MediaState | undefined, type: string): Promise<void> {
  // The thumbnail of our own upload is one piece (it fits one object frame).
  if (part?.state === "uploading" && part.media) await mint(account, part.media, 1, type);
}

function apply(account: AccountId | null, message: MessageId, parts: AttachmentState): void {
  state.parts.set(message, parts);
  for (const part of [parts.full, parts.thumbnail]) {
    const shown = shownMedia(part);
    // A failure to open leaves the part as it is; the next event reads it again.
    const voice = part?.state === "ready" && part.render.policy === "voiceMemo";
    if (shown) mint(account, shown.media, shown.pieces, shown.type, voice).catch(() => undefined);
  }
  mintOwn(account, parts.thumbnail, "image/webp").catch(() => undefined);
}

async function load(message: MessageId, account: AccountId | null): Promise<void> {
  try {
    apply(account, message, await call("attachments.state", { account, message }));
  } catch {
    // The message left the conversation meanwhile (expired, removed).
    state.parts.delete(message);
  }
}

function saveBytes(bytes: Uint8Array, name: string): void {
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "application/octet-stream" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export const attachments = {
  lookup: {
    parts: (message: MessageId) => state.parts.get(message),
    urls: (media: MediaId) => state.urls.get(media) ?? null
  } satisfies MediaLookup,
  /** Reads the state of file messages not seen yet (`force`: again, after an event). */
  track: (messages: readonly MessageId[], force = false, account = shownAccount()) => {
    for (const message of messages) if (force || !state.parts.has(message)) void load(message, account);
  },
  send: (contact: ConversationId, draft: AttachmentDraft, account = shownAccount(), shown = shownChat()): Promise<MessageId> => call("attachments.send", { account, onScreen: shown, contact, draft }),
  /** `message` comes from a view (validated here). */
  fetch: async (message: string, part: MediaPart, account = shownAccount()) => {
    const id = parseMessageId(message);
    apply(account, id, await call("attachments.fetch", { account, message: id, part }));
  },
  cancel: async (message: string, account = shownAccount()) => {
    const id = parseMessageId(message);
    apply(account, id, await call("attachments.cancel", { account, message: id }));
  },
  /** Writes a received file to the user's downloads, never opening it. */
  save: async (message: string, name: string, account = shownAccount()) => {
    const part = state.parts.get(parseMessageId(message))?.full;
    if (part?.state !== "ready" || part.render.policy === "refused") return;
    saveBytes(await call("attachments.open", { account, media: part.media, pieces: part.pieces }), name);
  },
  usage: (account = shownAccount()): Promise<MediaUsage> => call("media.usage", { account }),
  wipe: async (account = shownAccount()): Promise<MediaUsage> => {
    const usage = await call("media.wipe", { account });
    attachments.reset();
    return usage;
  },
  /** Forgets every state and revokes every URL (conversation closed, account closed). */
  reset: () => {
    epoch += 1;
    opening.clear();
    for (const url of state.urls.values()) URL.revokeObjectURL(url);
    state.urls.clear();
    state.parts.clear();
  }
};

/**
 * View models of the chat components built from the core's typed data.
 * Pure functions (no worker, no store): unit-tested on their own.
 */
import { accentFor, type DeliveryStatus, type MediaView, type MemberView, type MessageBody, type MessageView, type PollView as PollBody, type ReplyPreview, type Tick } from "@/features/chat/types";
import type { AttachmentState, Author, ContactKeyId, ContactView, DeliveryStatus as CoreStatus, MediaId, MediaState, MessageView as CoreMessage, PollCreate, MessageState, PollView as CorePollView, Quote, RenderPolicy } from "../protocol";

export const SELF: MemberView = { id: "self", displayName: "", avatarSrc: "", accent: "blue" };

export function deliveryStatus(status: CoreStatus): DeliveryStatus {
  switch (status.state) {
    case "queued":
      return "queued";
    case "acked":
      return "sent";
    case "included":
      return "included";
    case "received":
      return "received";
  }
}

/** The tick of one of our messages from the core's state; `null` for a received one. */
export function tickOf(state: MessageState): Tick | null {
  return state === "received" ? null : state;
}

export function memberOf(contact: ContactView, fallbackName: string, avatarSrc = ""): MemberView {
  const name = contact.displayName || fallbackName;
  return { id: contact.conversation, displayName: name, avatarSrc, accent: accentFor(contact.conversation) };
}

/** Decrypted media already turned into `blob:` URLs, by media id. */
export type MediaUrls = (media: MediaId) => string | null;

const SHOW: Readonly<Record<RenderPolicy, "image" | "video" | "audio" | "voice" | "save" | null>> = {
  inlineImage: "image",
  inlineVideo: "video",
  inlineAudio: "audio",
  voiceMemo: "voice",
  downloadOnly: "save",
  refused: null
};

function percent(done: number, total: number): number {
  return total > 0 ? Math.floor((done * 100) / total) : 0;
}

export function mediaView(state: MediaState | undefined, urls: MediaUrls): MediaView {
  if (!state) return { phase: "loading" };
  switch (state.state) {
    case "uploading":
      return { phase: "uploading", percent: percent(state.done, state.total), url: state.media ? urls(state.media) : null };
    case "remote":
    case "scheduled":
    case "expired":
      return { phase: state.state };
    case "downloading":
      return { phase: "downloading", percent: percent(state.done, state.total) };
    // Every piece is in; the core checks it whole before it is shown.
    case "checking":
      return { phase: "loading" };
    case "ready": {
      const show = SHOW[state.render.policy];
      // A refused file is never shown nor saved.
      if (!show) return { phase: "failed", failure: "refused" };
      return { phase: "ready", show, url: show === "save" ? null : urls(state.media) };
    }
    case "failed":
      return { phase: "failed", failure: state.failure };
  }
}

/** What a bubble reads of the core's `PollView` (also through a readonly store). */
export type PollTally = Readonly<Pick<CorePollView, "voters" | "ownChoices" | "closed" | "canClose">> & { readonly options: readonly { readonly voters: readonly ContactKeyId[] }[] };

/** A poll as the bubble shows it: the core's tally once read, the question alone before. */
export function pollView(poll: PollCreate, tally: PollTally | undefined, voterOf: (key: ContactKeyId) => MemberView): PollBody {
  const options = poll.options.map((label, i) => {
    const voters = tally?.options[i]?.voters ?? [];
    return { label, votes: voters.length, mine: ((tally?.ownChoices ?? 0) >> i) & 1 ? true : false, voters: voters.map(voterOf) };
  });
  return { question: poll.question, options, multi: poll.multi, totalVotes: tally?.voters ?? 0, voted: (tally?.ownChoices ?? 0) !== 0, closed: tally?.closed ?? false, canClose: tally?.canClose ?? false };
}

function bodyOf(content: CoreMessage["content"], parts: AttachmentState | undefined, urls: MediaUrls, tally: PollTally | undefined, voterOf: (key: ContactKeyId) => MemberView): MessageBody {
  switch (content.type) {
    case "text":
      return { kind: "text", text: content.body, format: content.format ?? "plain" };
    case "attachment":
      return {
        kind: "attachment",
        attachment: {
          // Avatars never arrive as messages; one that did is shown as a file.
          kind: content.kind === "avatar" ? "file" : content.kind,
          name: content.name ?? null,
          size: content.size,
          ...(content.durationMs !== undefined ? { durationMs: content.durationMs } : {}),
          ...(content.waveform !== undefined ? { waveform: content.waveform } : {}),
          full: mediaView(parts?.full, urls),
          preview: content.hasThumbnail ? mediaView(parts?.thumbnail, urls) : null
        }
      };
    case "expiryChange":
      return { kind: "timer", timer: content.timer };
    case "deleted":
      return { kind: "deleted" };
    case "pollCreate":
      return { kind: "poll", poll: pollView(content, tally, voterOf) };
    case "profile":
    case "edit":
    case "delete":
    case "reaction":
    case "receipt":
    case "groupEvent":
    case "pollVote":
    case "pollClose":
    case "badgeGift":
    case "profileExtra":
    case "pin":
    case "linkPreview":
    case "checklist":
    case "event":
    case "sharedNote":
    case "whiteboard":
    case "unsupported":
      // The core lists none of the changes as messages; a newer content
      // type asks the reader to update.
      return { kind: "unsupported" };
  }
}

/** How long the author may edit a text (the core counts it between checkpoint times). */
export const EDIT_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Whether to offer "Edit": our own text, younger than 24 hours by this
 * device's clock. The core still refuses with `notEditable` when the
 * checkpoint times say otherwise or after 10 edits.
 */
export function canEdit(message: Pick<CoreMessage, "author" | "content" | "sentAtMs">, nowMs: number): boolean {
  return message.author === "me" && message.content.type === "text" && nowMs - message.sentAtMs < EDIT_WINDOW_MS;
}

/**
 * Whether to offer "Delete for everyone": our own text or attachment,
 * younger than 24 hours by this device's clock. The core refuses with
 * `notEditable` by checkpoint time.
 */
export function canDelete(message: Pick<CoreMessage, "author" | "content" | "sentAtMs">, nowMs: number): boolean {
  if (message.author !== "me" || (message.content.type !== "text" && message.content.type !== "attachment")) return false;
  return nowMs - message.sentAtMs < EDIT_WINDOW_MS;
}

function replyPreview(quote: Quote, nameOf: (author: Author) => string): ReplyPreview {
  switch (quote.type) {
    case "text":
      return { state: "text", messageId: quote.id, author: nameOf(quote.author), text: quote.snippet, truncated: quote.truncated };
    case "unsupported":
      return { state: "unsupported", messageId: quote.id, author: nameOf(quote.author) };
    case "unavailable":
      return { state: "unavailable", messageId: quote.id };
  }
}

export interface MediaLookup {
  parts: (message: CoreMessage["id"]) => AttachmentState | undefined;
  urls: MediaUrls;
  /** The tally of a poll, once read (groups only). */
  polls?: (message: CoreMessage["id"]) => PollTally | undefined;
}

const NO_MEDIA: MediaLookup = { parts: () => undefined, urls: () => null };

/** The other side: one contact, or in a group the member of each contact key. */
export type PeerOf = MemberView | ((contactKey: ContactKeyId) => MemberView);

export function messageView(message: CoreMessage, peer: PeerOf, self: MemberView = SELF, nowMs = Date.now(), media: MediaLookup = NO_MEDIA): MessageView {
  const own = message.author === "me";
  const viewOf = (author: Author): MemberView => (author === "me" ? self : typeof peer === "function" ? peer(author.peer.contactKey) : peer);
  const nameOf = (author: Author) => viewOf(author).displayName;
  const tick = own ? tickOf(message.status) : null;
  const flagged = (message.content.type === "text" || message.content.type === "attachment") && message.content.flags?.forwarded === true;
  return {
    id: message.id,
    author: viewOf(message.author),
    own,
    body: bodyOf(message.content, media.parts(message.id), media.urls, media.polls?.(message.id), (key) => (typeof peer === "function" ? peer(key) : peer)),
    sentAtMs: message.sentAtMs,
    status: deliveryStatus(message.delivery),
    edited: message.edited,
    editable: canEdit(message, nowMs),
    deletable: canDelete(message, nowMs),
    reactions: message.reactions,
    replyTo: message.quote ? replyPreview(message.quote, nameOf) : null,
    threadReplies: message.threadReplies,
    ...(tick ? { receipt: { tick, seenBy: message.seenBy ? message.seenBy.members.map((key) => (typeof peer === "function" ? peer(key) : peer)) : null } } : {}),
    ...(message.notSent ? { notSent: message.notSent } : {}),
    ...(flagged ? { forwarded: true } : {}),
    ...(message.pinned ? { pinned: true } : {}),
    // the star is this device's own mark.
    ...(message.saved ? { saved: true } : {})
  };
}

/** Deep equality of plain view data (objects, arrays, primitives). */
function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((key) => Object.hasOwn(b, key) && sameValue(Reflect.get(a, key), Reflect.get(b, key)));
}

/**
 * Every reload of a conversation brings new objects from the worker. A
 * message whose view did not change keeps its previous object, so the list
 * re-renders only the rows that did (a new message, a new status).
 */
export function keepUnchanged(previous: ReadonlyMap<string, MessageView>, next: readonly MessageView[]): MessageView[] {
  return next.map((view) => {
    const before = previous.get(view.id);
    return before && sameValue(before, view) ? before : view;
  });
}

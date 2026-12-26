/** User-facing text of a typed error code. */
import type { ErrorCode } from "@/qxp2/protocol";

type Translate = (key: string, params?: Record<string, string>) => string;

const KEYS: Readonly<Record<ErrorCode, string>> = {
  invalid: "qxp2.errors.generic",
  notAnImage: "qxp2.errors.generic",
  unsupported: "shell.errors.upgrade",
  unauthorized: "qxp2.errors.unauthorized",
  quota: "qxp2.errors.quota",
  powRequired: "qxp2.errors.quota",
  conflict: "qxp2.errors.conflict",
  unavailable: "qxp2.errors.unavailable",
  upgrade: "shell.errors.upgrade",
  notFound: "qxp2.errors.notFound",
  expired: "qxp2.errors.notFound",
  credentials: "qxp2.errors.credentials",
  network: "qxp2.errors.network",
  timeout: "qxp2.errors.network",
  tooLarge: "shell.errors.tooLarge",
  // The session this device held is gone (expired, or rotated away by a
  // household rotation): only here is "log in with your password" the right
  // action — `unauthorized` is also the generic refusal of an admin key.
  notLoggedIn: "qxp2.errors.notLoggedIn",
  busy: "qxp2.errors.busy",
  notStarted: "qxp2.errors.start",
  untrusted: "qxp2.errors.untrusted",
  locked: "shell.lock.locked",
  weakPassphrase: "shell.vault.weak",
  blocked: "shell.contact.blockedError",
  keyUnconfirmed: "conversation.keyGate.notSent",
  notEditable: "shell.errors.notEditable",
  configInvalid: "shell.config.invalid",
  configRollback: "shell.config.rollback",
  configKeyChanged: "shell.config.keyChanged",
  configExpired: "shell.config.expired",
  configSplitView: "shell.config.splitView",
  configNotLogged: "shell.config.notLogged",
  rollback: "shell.backup.rollback",
  stateCorrupted: "shell.stateCorrupted.error",
  oldStore: "qxp2.errors.oldStore",
  storage: "qxp2.errors.storage",
  notKept: "qxp2.errors.notKept",
  tooManyAccounts: "qxp2.errors.tooManyAccounts",
  otherLogin: "qxp2.errors.otherLogin",
  internal: "qxp2.errors.generic"
};

export function errorText(t: Translate, code: ErrorCode): string {
  return t(KEYS[code]);
}

/** What the user did when a channel call failed: the core words the same refusal differently for each. */
export type ChannelAction = "create" | "follow" | "post" | "addModerator" | "revokeModerator";

/**
 * Channel failures. The core reports a spent day of channel creations as
 * `unavailable` and a malformed link, key or name as `invalid`; here the
 * action says which it was.
 */
export function channelErrorText(t: Translate, code: ErrorCode, action: ChannelAction): string {
  if (action === "create" && code === "unavailable") return t("shell.channel.noToken");
  if (action === "follow" && code === "notFound") return t("shell.channel.linkNotFound");
  if (action === "follow" && code === "invalid") return t("shell.channel.linkFailed");
  if (action === "addModerator" && code === "invalid") return t("shell.channel.badKey");
  if (action === "post" && code === "invalid") return t("shell.channel.postFailed");
  return errorText(t, code);
}

/**
 * IndexedDB side of the vault (`qxp-store`): several accounts in one
 * browser, each with its own key slot and sealed state.
 *
 * Schema (IndexedDB version 1): `meta` ("registry" → Registry); `keys`
 * and `state`, keyed by account id (32 hex digits); `pages` ([account id,
 * conversation, page index] → sealed page record), the messages; `media`
 * ([account id, media id, piece] → the core's sealed blob).
 *
 * Accounts are isolated by construction: each has its own data key, the
 * worker opens one account at a time, and a wrap or a sealed state is bound
 * to its account id (AAD), so records cannot be swapped between accounts.
 *
 * The registry is not secret (account ids, creation time, auto-lock
 * minutes) and holds no login: a locked account is shown as "locked" until
 * opened. Its format is versioned (`v`) like every persisted record.
 */

import { openPage, openVaultRecord, sealPage, sealVault, VAULT_DB, VAULT_DB_VERSION, VaultFormatError, type EnvelopeField, type VaultContents, isUndecryptable } from "./vault";
import { LOCK_PICTURE_KEY } from "./lockPictureKey";
import type { MessagePageBlob } from "./protocol";
import {
  decodeSlot,
  importDek,
  newDek,
  newDeviceKey,
  openWraps,
  passphraseWrap,
  SlotError,
  webauthnWrap,
  type KeySlot,
  type Unlock,
  type Wrap,
  type WrapKind,
  requireIntact,
  withCheck
} from "./keyslot";

export const REGISTRY_VERSION = 1;
const REGISTRY_KEY = "registry";
/**
 * Highest signed-configuration sequence number this browser accepted:
 * a public number, kept for the whole browser so that a profile without an
 * account (no core state yet) refuses a replayed older configuration too.
 */
const CONFIG_FLOOR_KEY = "config-floor";
export const MAX_ACCOUNTS = 16;

/** Allowed auto-lock delays in minutes (only for accounts with a passphrase or a security key). */
export const AUTO_LOCK_CHOICES = [1, 5, 15, 60] as const;

export interface AccountEntry {
  id: string;
  createdMs: number;
  autoLockMinutes: number | null;
}

export interface Registry {
  v: 1;
  current: string | null;
  accounts: AccountEntry[];
}

export class StoreError extends Error {
  /** `oldStore`: the browser holds a store from a development build before the first release. */
  constructor(readonly reason: "format" | "full" | "notFound" | "oldStore") {
    super(`vault store: ${reason}`);
    this.name = "StoreError";
  }
}

export function emptyRegistry(): Registry {
  return { v: 1, current: null, accounts: [] };
}

const ACCOUNT_ID = /^[0-9a-f]{32}$/;

export function isAccountId(value: unknown): value is string {
  return typeof value === "string" && ACCOUNT_ID.test(value);
}

export function newAccountId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
}

type Fields = { readonly [key: string]: unknown };

function isFields(value: unknown): value is Fields {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** A stored registry of any known version (`undefined`: none yet). */
export function decodeRegistry(value: unknown): Registry {
  if (value === undefined) return emptyRegistry();
  if (!isFields(value) || value["v"] !== 1 || !Array.isArray(value["accounts"])) throw new StoreError("format");
  const accounts: AccountEntry[] = [];
  for (const raw of value["accounts"]) {
    if (!isFields(raw) || !isAccountId(raw["id"])) throw new StoreError("format");
    const created = raw["createdMs"];
    const lock = raw["autoLockMinutes"];
    if (typeof created !== "number" || !Number.isFinite(created)) throw new StoreError("format");
    if (lock !== null && !AUTO_LOCK_CHOICES.some((c) => c === lock)) throw new StoreError("format");
    if (accounts.some((a) => a.id === raw["id"])) throw new StoreError("format");
    accounts.push({ id: raw["id"], createdMs: created, autoLockMinutes: typeof lock === "number" ? lock : null });
  }
  const raw = value["current"];
  let current: string | null = null;
  if (raw !== null) {
    if (!isAccountId(raw) || !accounts.some((a) => a.id === raw)) throw new StoreError("format");
    current = raw;
  }
  return { v: 1, current, accounts };
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("indexeddb error"));
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("indexeddb transaction failed"));
    tx.onabort = () => reject(tx.error ?? new Error("indexeddb transaction aborted"));
  });
}

function createStores(db: IDBDatabase): void {
  for (const name of ["keys", "state", "meta", "pages", "media"]) db.createObjectStore(name);
}

function openDb(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = factory.open(VAULT_DB, VAULT_DB_VERSION);
    req.onupgradeneeded = () => createStores(req.result);
    req.onsuccess = () => {
      // A newer version opened in another tab: let it upgrade (this tab's
      // next access fails and the page reloads into the new version).
      req.result.onversionchange = () => req.result.close();
      resolve(req.result);
    };
    // A store of a higher version: written by a development build before the
    // first release, which numbered its schema from 1 to 5.
    req.onerror = () => reject(req.error?.name === "VersionError" ? new StoreError("oldStore") : (req.error ?? new Error("indexeddb open failed")));
    req.onblocked = () => reject(new Error("indexeddb blocked"));
  });
}

/** A sealed page record and where it is stored. */
export interface SealedPage {
  conversation: string;
  index: number;
  sealed: Uint8Array;
}

/** A stored page once opened; `bytes` is null when it does not open (damaged, or of a newer version). */
export interface OpenedPage {
  conversation: string;
  index: number;
  bytes: Uint8Array | null;
}

type PageKey = [account: string, conversation: string, index: number];

/** Every key of one account's pages (array keys sort after strings and numbers). */
function pagesOf(id: string): IDBKeyRange {
  return IDBKeyRange.bound([id], [id, []]);
}

/** The place a key names; `null` for a key this app never wrote. */
function pageKeyOf(value: IDBValidKey): PageKey | null {
  if (!Array.isArray(value) || value.length !== 3) return null;
  const [account, conversation, index]: unknown[] = value;
  if (!isAccountId(account) || typeof conversation !== "string" || typeof index !== "number" || !Number.isInteger(index) || index < 0) return null;
  return [account, conversation, index];
}

/** Page writes of one save: a sealed record to store, or `null` to delete the page. */
export interface PageWrite {
  conversation: string;
  index: number;
  sealed: Uint8Array | null;
}

/** Media writes of one save: the core's blob to store, or `null` to delete it (evicted, wiped). */
/** One piece of a media cache entry; `bytes` null deletes every piece of `media`. */
export interface MediaWrite {
  media: string;
  piece: number;
  bytes: Uint8Array | null;
}

/** Every piece of one media entry of an account. */
function piecesOf(id: string, media: string): IDBKeyRange {
  return IDBKeyRange.bound([id, media], [id, media, []]);
}

function bytesOf(value: unknown): Uint8Array | null {
  if (value instanceof Uint8Array) return new Uint8Array(value);
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  return null;
}

/** The accounts of this browser profile. */
export class VaultStore {
  private constructor(private readonly db: IDBDatabase) {}

  static async open(factory: IDBFactory = indexedDB): Promise<VaultStore> {
    return new VaultStore(await openDb(factory));
  }

  close(): void {
    this.db.close();
  }

  async registry(): Promise<Registry> {
    return decodeRegistry(await request(this.db.transaction("meta", "readonly").objectStore("meta").get(REGISTRY_KEY)));
  }

  async saveRegistry(registry: Registry): Promise<void> {
    const tx = this.db.transaction("meta", "readwrite");
    tx.objectStore("meta").put(registry, REGISTRY_KEY);
    await done(tx);
  }

  async configFloor(): Promise<number> {
    const value: unknown = await request(this.db.transaction("meta", "readonly").objectStore("meta").get(CONFIG_FLOOR_KEY));
    return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : 0;
  }

  /** Raises the floor to `seq` (never lowers it). */
  async raiseConfigFloor(seq: number): Promise<void> {
    if (seq <= (await this.configFloor())) return;
    const tx = this.db.transaction("meta", "readwrite");
    tx.objectStore("meta").put(seq, CONFIG_FLOOR_KEY);
    await done(tx);
  }

  async setCurrent(id: string | null): Promise<Registry> {
    const registry = await this.registry();
    if (id !== null && !registry.accounts.some((a) => a.id === id)) throw new StoreError("notFound");
    const next: Registry = { ...registry, current: id };
    await this.saveRegistry(next);
    return next;
  }

  async setAutoLock(id: string, minutes: number | null): Promise<Registry> {
    const registry = await this.registry();
    const next: Registry = { ...registry, accounts: registry.accounts.map((a) => (a.id === id ? { ...a, autoLockMinutes: minutes } : a)) };
    await this.saveRegistry(next);
    return next;
  }

  async slot(id: string): Promise<KeySlot> {
    const raw: unknown = await request(this.db.transaction("keys", "readonly").objectStore("keys").get(id));
    if (raw === undefined) throw new StoreError("notFound");
    return decodeSlot(raw);
  }

  async sealedState(id: string): Promise<Uint8Array | null> {
    const raw: unknown = await request(this.db.transaction("state", "readonly").objectStore("state").get(id));
    if (raw === undefined) return null;
    const sealed = bytesOf(raw);
    if (!sealed) throw new StoreError("format");
    return sealed;
  }

  /** The account's sealed pages, in key order. */
  async sealedPages(id: string): Promise<SealedPage[]> {
    const tx = this.db.transaction("pages", "readonly");
    const store = tx.objectStore("pages");
    const [keys, values] = await Promise.all([request(store.getAllKeys(pagesOf(id))), request(store.getAll(pagesOf(id)))]);
    if (keys.length !== values.length) throw new StoreError("format");
    return keys.flatMap((key, i) => {
      const place = pageKeyOf(key);
      // No bytes open as no page: that place alone is unreadable.
      return place ? [{ conversation: place[1], index: place[2], sealed: bytesOf(values[i]) ?? new Uint8Array() }] : [];
    });
  }

  /**
   * Writes a slot and, when given, the state sealed under it and every page
   * resealed under it, in one transaction.
   */
  async write(id: string, slot: KeySlot, sealed: Uint8Array | null, pages: readonly SealedPage[] = []): Promise<void> {
    const tx = this.db.transaction(["keys", "state", "pages"], "readwrite");
    tx.objectStore("keys").put(slot, id);
    if (sealed) tx.objectStore("state").put(sealed, id);
    for (const page of pages) tx.objectStore("pages").put(page.sealed, [id, page.conversation, page.index]);
    await done(tx);
  }

  /**
   * The state (when given) and the page changes in one transaction: a crash
   * never leaves a state whose messages are neither in it nor in its pages.
   */
  async writeState(id: string, sealed: Uint8Array | null, pages: readonly PageWrite[] = [], media: readonly MediaWrite[] = []): Promise<void> {
    const tx = this.db.transaction(["state", "pages", "media"], "readwrite");
    if (sealed) tx.objectStore("state").put(sealed, id);
    for (const page of pages) {
      const key: PageKey = [id, page.conversation, page.index];
      if (page.sealed) tx.objectStore("pages").put(page.sealed, key);
      else tx.objectStore("pages").delete(key);
    }
    for (const entry of media) {
      if (entry.bytes) tx.objectStore("media").put(entry.bytes, [id, entry.media, entry.piece]);
      else tx.objectStore("media").delete(piecesOf(id, entry.media));
    }
    await done(tx);
  }

  /** One piece of a media blob of the account; `null` when the vault does not have it. */
  async mediaBlob(id: string, media: string, piece: number): Promise<Uint8Array | null> {
    const raw: unknown = await request(this.db.transaction("media", "readonly").objectStore("media").get([id, media, piece]));
    if (raw === undefined) return null;
    const blob = bytesOf(raw);
    if (!blob) throw new StoreError("format");
    return blob;
  }

  /** Bytes and number of the account's media blobs. */
  async mediaUsage(id: string): Promise<{ bytes: number; items: number }> {
    const values = await request(this.db.transaction("media", "readonly").objectStore("media").getAll(pagesOf(id)));
    let bytes = 0;
    for (const value of values) {
      const blob = bytesOf(value);
      if (!blob) throw new StoreError("format");
      bytes += blob.length;
    }
    return { bytes, items: values.length };
  }

  /** A new account (device slot), made current. */
  async addAccount(id: string, slot: KeySlot, nowMs: number): Promise<Registry> {
    const registry = await this.registry();
    if (registry.accounts.length >= MAX_ACCOUNTS) throw new StoreError("full");
    const next: Registry = { v: 1, current: id, accounts: [...registry.accounts, { id, createdMs: nowMs, autoLockMinutes: null }] };
    const tx = this.db.transaction(["keys", "meta"], "readwrite");
    tx.objectStore("keys").put(slot, id);
    tx.objectStore("meta").put(next, REGISTRY_KEY);
    await done(tx);
    return next;
  }

  /**
   * Erases an account's key, state and messages. The only place a key is
   * deleted: a log-out or a deletion the person asked for, or the
   * wrong-attempts erasure they turned on. Never because something is
   * unreadable: without its key, nothing of the account can come back.
   */
  async removeAccount(id: string): Promise<Registry> {
    const registry = await this.registry();
    const next: Registry = {
      v: 1,
      current: registry.current === id ? null : registry.current,
      accounts: registry.accounts.filter((a) => a.id !== id)
    };
    const tx = this.db.transaction(["keys", "state", "meta", "pages", "media"], "readwrite");
    tx.objectStore("keys").delete(id);
    tx.objectStore("state").delete(id);
    tx.objectStore("pages").delete(pagesOf(id));
    tx.objectStore("media").delete(pagesOf(id));
    // The lock's picture is of the device, and may be of the one who leaves.
    tx.objectStore("meta").delete(LOCK_PICTURE_KEY);
    tx.objectStore("meta").put(next, REGISTRY_KEY);
    await done(tx);
    return next;
  }
}

export interface Protection {
  passphrase: boolean;
  webauthn: boolean;
}

export function protectionOf(slot: KeySlot): Protection {
  if (slot.mode === "device") return { passphrase: false, webauthn: false };
  return { passphrase: slot.wraps.some((w) => w.kind === "passphrase"), webauthn: slot.wraps.some((w) => w.kind === "webauthn") };
}

/** A WebAuthn wrap's public parameters (to ask the authenticator before unlocking). */
export function webauthnParams(slot: KeySlot): { credentialId: Uint8Array; prfSalt: Uint8Array } | null {
  if (slot.mode !== "sealed") return null;
  const wrap = slot.wraps.find((w) => w.kind === "webauthn");
  return wrap && wrap.kind === "webauthn" ? { credentialId: wrap.credentialId, prfSalt: wrap.prfSalt } : null;
}

/**
 * An account whose data key is in memory (worker only). The raw DEK is kept
 * while unlocked only for sealed slots, to add or remove a wrap without
 * re-encrypting; `close()` erases it.
 */
export class OpenAccount {
  private extra: EnvelopeField[] = [];
  /**
   * Page changes not written yet, by place. The core reports a change only
   * once, so a failed save keeps them for the next one.
   */
  private unsaved = new Map<string, MessagePageBlob>();
  /** Media cache changes not written yet, by media and piece (latest wins; a delete covers every piece). */
  private unsavedMedia = new Map<string, MediaWrite>();
  /** The last state given to `save` is not written: the core no longer says it changed. */
  stateUnsaved = false;

  private constructor(
    private readonly store: VaultStore,
    readonly id: string,
    private key: CryptoKey,
    private dek: Uint8Array | null,
    private current: KeySlot
  ) {}

  get slot(): KeySlot {
    return this.current;
  }

  /** A new account protected by a device key, made current. */
  static async create(store: VaultStore, nowMs = Date.now()): Promise<OpenAccount> {
    const id = newAccountId();
    const key = await newDeviceKey();
    const slot: KeySlot = { v: 1, mode: "device", key };
    await store.addAccount(id, slot, nowMs);
    return new OpenAccount(store, id, key, null, slot);
  }

  /** Opens an account without a user secret; `null` when it needs one. */
  static async openDevice(store: VaultStore, id: string): Promise<OpenAccount | null> {
    const slot = await store.slot(id);
    if (slot.mode !== "device") return null;
    return new OpenAccount(store, id, slot.key, null, slot);
  }

  /**
   * Opens a sealed account. The failure counter is written before trying
   * (killing the worker mid-attempt cannot skip it) and reset on success; at
   * `maxFailures` the account is erased (`wiped: true`). Trouble that says
   * nothing of the secret (memory, storage) uses up no attempt.
   */
  static async unlock(store: VaultStore, id: string, unlock: Unlock): Promise<{ account: OpenAccount } | { account: null; wiped: boolean }> {
    const slot = await store.slot(id);
    if (slot.mode !== "sealed") throw new SlotError("noWrap");
    // Before anything is counted: no secret opens a damaged wrap.
    await requireIntact(slot.wraps, unlock.kind);
    const counted: KeySlot = { ...slot, failures: slot.failures + 1 };
    await store.write(id, counted, null);
    try {
      const { dek, wrap } = await openWraps(id, slot.wraps, unlock);
      const checked = wrap.check ? wrap : await withCheck(wrap);
      const opened: KeySlot = { ...slot, wraps: slot.wraps.map((w) => (w === wrap ? checked : w)), failures: 0 };
      await store.write(id, opened, null);
      return { account: new OpenAccount(store, id, await importDek(dek), dek, opened) };
    } catch (error) {
      if (!(error instanceof SlotError) || error.reason !== "credentials") {
        await store.write(id, slot, null).catch(() => undefined);
        throw error;
      }
      if (slot.maxFailures !== null && counted.failures >= slot.maxFailures) {
        await store.removeAccount(id);
        return { account: null, wiped: true };
      }
      return { account: null, wiped: false };
    }
  }

  /**
   * Whether `unlock` opens this account, which stays open either way. A wrong
   * attempt counts as on the lock screen; the one that would erase the account
   * is refused untried, for a call needs the account.
   */
  async check(unlock: Unlock): Promise<boolean> {
    const slot = await this.store.slot(this.id);
    if (slot.mode === "sealed" && slot.maxFailures !== null && slot.failures + 1 >= slot.maxFailures) return false;
    const { account } = await OpenAccount.unlock(this.store, this.id, unlock);
    account?.close();
    return account !== null;
  }

  /** The stored state. */
  async load(): Promise<VaultContents | null> {
    const sealed = await this.store.sealedState(this.id);
    if (!sealed) return null;
    const opened = await openVaultRecord(this.key, sealed);
    this.extra = opened.extra;
    return opened.contents;
  }

  /** The stored message pages, opened one by one, for `loadMessagePage`: one that does not open costs no other. */
  async pages(): Promise<OpenedPage[]> {
    const sealed = await this.store.sealedPages(this.id);
    return Promise.all(
      sealed.map(async ({ conversation, index, sealed: record }) => ({
        conversation,
        index,
        bytes: await openPage(this.key, { account: this.id, conversation, index }, record).catch(() => null)
      }))
    );
  }

  /** True while page changes wait for a save. */
  get pagesPending(): boolean {
    return this.unsaved.size > 0 || this.unsavedMedia.size > 0;
  }

  mediaBlob(media: string, piece: number): Promise<Uint8Array | null> {
    return this.store.mediaBlob(this.id, media, piece);
  }

  mediaUsage(): Promise<{ bytes: number; items: number }> {
    return this.store.mediaUsage(this.id);
  }

  /**
   * Saves the state (unless `null`) and the page changes of
   * `exportMessagePages()` in one transaction, in the current format.
   */
  async save(contents: VaultContents | null, pages: readonly MessagePageBlob[] = [], media: readonly MediaWrite[] = []): Promise<void> {
    if (contents) this.stateUnsaved = true;
    for (const page of pages) this.unsaved.set(JSON.stringify([page.conversation, page.index]), page);
    for (const entry of media) {
      if (entry.bytes) {
        this.unsavedMedia.set(`${entry.media}/${entry.piece}`, entry);
        continue;
      }
      for (const key of this.unsavedMedia.keys()) if (key.startsWith(`${entry.media}/`)) this.unsavedMedia.delete(key);
      this.unsavedMedia.set(`${entry.media}/*`, entry);
    }
    const writes = await Promise.all(
      Array.from(this.unsaved.values(), async (page) => ({
        conversation: page.conversation,
        index: page.index,
        sealed: page.bytes ? await sealPage(this.key, { account: this.id, conversation: page.conversation, index: page.index }, page.bytes) : null
      }))
    );
    await this.store.writeState(this.id, contents ? await sealVault(this.key, contents, this.extra) : null, writes, [...this.unsavedMedia.values()]);
    if (contents) this.stateUnsaved = false;
    this.unsaved.clear();
    this.unsavedMedia.clear();
  }

  /**
   * Every stored page, opened with the current key and sealed again under
   * `next`. A damaged one opens under no key: it stays as it is. One of a
   * newer version only opens with the current key: nothing changes then.
   */
  private async resealPages(next: CryptoKey): Promise<SealedPage[]> {
    const stored = await this.store.sealedPages(this.id);
    const resealed = await Promise.all(
      stored.map(async (p) => {
        const place = { account: this.id, conversation: p.conversation, index: p.index };
        let opened: Uint8Array;
        try {
          opened = await openPage(this.key, place, p.sealed);
        } catch (error) {
          // Only a page that is itself damaged stays behind: the key that opens the others goes.
          if (error instanceof VaultFormatError ? error.reason !== "newerFormat" : isUndecryptable(error)) return null;
          throw error;
        }
        return { ...p, sealed: await sealPage(next, place, opened) };
      })
    );
    return resealed.filter((p) => p !== null);
  }

  /** Re-keys under a fresh DEK with `wraps` (built from it), state resealed, in one transaction. */
  private async rekey(contents: VaultContents, makeWraps: (dek: Uint8Array) => Promise<Wrap[]>, maxFailures: number | null): Promise<void> {
    const dek = newDek();
    const wraps = await makeWraps(dek);
    const key = await importDek(dek);
    const slot: KeySlot = { v: 1, mode: "sealed", wraps, failures: 0, maxFailures };
    await this.store.write(this.id, slot, await sealVault(key, contents, this.extra), await this.resealPages(key));
    this.dek?.fill(0);
    this.dek = dek;
    this.key = key;
    this.current = slot;
  }

  private async replaceWraps(wraps: Wrap[]): Promise<void> {
    if (this.current.mode !== "sealed") throw new SlotError("noWrap");
    const slot: KeySlot = { ...this.current, wraps };
    await this.store.write(this.id, slot, null);
    this.current = slot;
  }

  private keptWraps(except: WrapKind): Wrap[] {
    return this.current.mode === "sealed" ? this.current.wraps.filter((w) => w.kind !== except) : [];
  }

  /** A protected account takes a new way in only from someone who has a current one. */
  private async confirm(current: Unlock | null): Promise<void> {
    if (this.current.mode === "device") return;
    if (!current || !(await this.check(current))) throw new SlotError("credentials");
  }

  /** Sets (or replaces) the passphrase; the first protection re-keys the account. */
  async setPassphrase(contents: VaultContents, passphrase: string, current: Unlock | null = null): Promise<void> {
    await this.confirm(current);
    if (this.current.mode === "device" || !this.dek) {
      await this.rekey(contents, async (dek) => [await passphraseWrap(this.id, dek, passphrase)], null);
      return;
    }
    await this.replaceWraps([...this.keptWraps("passphrase"), await passphraseWrap(this.id, this.dek, passphrase)]);
  }

  /**
   * Adds (or replaces) the security-key wrap from a PRF output, next to a
   * passphrase only: a passkey can be lost with the phone or its cloud account.
   */
  async setWebAuthn(credentialId: Uint8Array, prfSalt: Uint8Array, secret: Uint8Array, current: Unlock): Promise<void> {
    if (!this.dek || !this.keptWraps("webauthn").length) throw new SlotError("noPassphrase");
    await this.confirm(current);
    await this.replaceWraps([...this.keptWraps("webauthn"), await webauthnWrap(this.id, this.dek, credentialId, prfSalt, secret)]);
  }

  /**
   * Removes one kind of wrap, the passphrase last. Removing the last one goes
   * back to a device key, which opens for anyone with this browser: only
   * someone who has the current secret may.
   */
  async removeWrap(contents: VaultContents, kind: WrapKind, current: Unlock | null = null): Promise<void> {
    const kept = this.keptWraps(kind);
    if (kind === "passphrase" && kept.length) throw new SlotError("noPassphrase");
    if (!kept.length) await this.confirm(current);
    if (kept.length) {
      await this.replaceWraps(kept);
      return;
    }
    const key = await newDeviceKey();
    const slot: KeySlot = { v: 1, mode: "device", key };
    await this.store.write(this.id, slot, await sealVault(key, contents, this.extra), await this.resealPages(key));
    this.dek?.fill(0);
    this.dek = null;
    this.key = key;
    this.current = slot;
  }

  async setMaxFailures(max: number | null): Promise<void> {
    if (this.current.mode !== "sealed") throw new SlotError("noWrap");
    const slot: KeySlot = { ...this.current, maxFailures: max };
    await this.store.write(this.id, slot, null);
    this.current = slot;
  }

  /** Forgets the key material (lock, switch, logout). */
  close(): void {
    this.dek?.fill(0);
    this.dek = null;
  }
}

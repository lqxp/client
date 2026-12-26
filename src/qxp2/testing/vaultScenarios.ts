/**
 * Vault scenarios run inside a real browser (Chromium, real IndexedDB,
 * WebCrypto, WebAuthn with a virtual authenticator): bundled and driven by `vault.browser.test.ts`. Each
 * scenario returns "ok" or what went wrong.
 */

import { openVaultRecord, VAULT_DB, type VaultContents } from "../vault";
import { LOCK_PICTURE_KEY } from "../lockPictureKey";
import { OpenAccount, StoreError, VaultStore, type PageWrite } from "../vaultStore";
import { conversationId } from "../decode";
import type { Unlock, Wrap } from "../keyslot";
import { webauthnCreate, webauthnSecret } from "../webauthn";
import type { MessagePageBlob } from "../protocol";

const PASS = "correct horse battery staple";

function same(a: Uint8Array | undefined, b: Uint8Array | undefined): boolean {
  return a !== undefined && b !== undefined && a.length === b.length && a.every((v, i) => v === b[i]);
}

function contents(label: string): VaultContents {
  return { coreState: crypto.getRandomValues(new Uint8Array(4096)), savedAtMs: Date.now(), label };
}

function deleteDb(): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(VAULT_DB);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error("delete failed"));
    req.onblocked = () => reject(new Error("delete blocked"));
  });
}

/** Every record of the database, as bytes where they are bytes (to look for plaintext). */
function dump(): Promise<{ stores: string[]; keys: Record<string, string[]>; blobs: Uint8Array[] }> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(VAULT_DB);
    req.onerror = () => reject(req.error ?? new Error("open failed"));
    req.onsuccess = () => {
      const db = req.result;
      const stores = Array.from(db.objectStoreNames);
      const tx = db.transaction(stores, "readonly");
      const keys: Record<string, string[]> = {};
      const blobs: Uint8Array[] = [];
      for (const name of stores) {
        const store = tx.objectStore(name);
        const k = store.getAllKeys();
        k.onsuccess = () => {
          keys[name] = k.result.map(String);
        };
        const v = store.getAll();
        v.onsuccess = () => {
          for (const value of v.result) if (value instanceof Uint8Array) blobs.push(value);
        };
      }
      tx.oncomplete = () => {
        db.close();
        resolve({ stores, keys, blobs });
      };
    };
  });
}

function contains(haystack: Uint8Array, needle: Uint8Array): boolean {
  outer: for (let i = 0; i + needle.length <= haystack.length; i++) {
    for (let j = 0; j < needle.length; j++) if (haystack[i + j] !== needle[j]) continue outer;
    return true;
  }
  return false;
}

/** An account behind both a passphrase and a security key's secret, closed; its slot as `change` leaves it. */
async function twoWraps(change: (wrap: Wrap) => Wrap): Promise<{ store: VaultStore; id: string; secret: Uint8Array }> {
  await deleteDb();
  const store = await VaultStore.open();
  const account = await OpenAccount.create(store);
  const secret = crypto.getRandomValues(new Uint8Array(32));
  await account.setPassphrase(contents("frank"), PASS);
  await account.setWebAuthn(new Uint8Array([1, 2, 3]), crypto.getRandomValues(new Uint8Array(32)), secret, { kind: "passphrase", passphrase: PASS });
  await account.setMaxFailures(5);
  account.close();
  const slot = await store.slot(account.id);
  if (slot.mode !== "sealed") throw new Error("not sealed");
  await store.write(account.id, { ...slot, wraps: slot.wraps.map(change) }, null);
  return { store, id: account.id, secret };
}

async function sealedSlot(store: VaultStore, id: string): Promise<{ failures: number; wrap: (kind: Wrap["kind"]) => Wrap | undefined }> {
  const slot = await store.slot(id);
  if (slot.mode !== "sealed") throw new Error("not sealed");
  return { failures: slot.failures, wrap: (kind) => slot.wraps.find((w) => w.kind === kind) };
}

type Scenario = () => Promise<string>;

const scenarios: Record<string, Scenario> = {
  /** A store left by a development build (schema 5) is refused with its own error, and left as it is. */
  async refusesOldStore(): Promise<string> {
    await deleteDb();
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open(VAULT_DB, 5);
      req.onupgradeneeded = () => req.result.createObjectStore("keys");
      req.onerror = () => reject(req.error ?? new Error("open failed"));
      req.onsuccess = () => {
        req.result.close();
        resolve();
      };
    });
    try {
      (await VaultStore.open()).close();
      return "an old store opened";
    } catch (error) {
      if (!(error instanceof StoreError) || error.reason !== "oldStore") return `threw ${String(error)}`;
    }
    const after = await dump();
    return after.stores.join() === "keys" ? "ok" : `stores ${after.stores.join()}`;
  },

  /** Pages: written and deleted with the state, resealed on a re-key, erased with the account; one that does not open costs no other and is never deleted. */
  async pagesFollowTheAccount(): Promise<string> {
    await deleteDb();
    const store = await VaultStore.open();
    const account = await OpenAccount.create(store);
    const c1 = conversationId("c_1-AZ");
    const a = crypto.getRandomValues(new Uint8Array(3000));
    const b = crypto.getRandomValues(new Uint8Array(500));
    const page = (index: number, bytes?: Uint8Array): MessagePageBlob => (bytes ? { conversation: c1, index, bytes } : { conversation: c1, index });
    const data = contents("pages-login");
    await account.save(data, [page(0, a), page(1, b)]);
    let opened = await account.pages();
    if (opened.length !== 2 || !same(opened[0]?.bytes ?? undefined, a) || !same(opened[1]?.bytes ?? undefined, b)) return "pages after save";
    await account.save(null, [page(1)]);
    opened = await account.pages();
    if (opened.length !== 1 || !same(opened[0]?.bytes ?? undefined, a)) return "page not deleted";
    if (account.pagesPending) return "pages left pending after a save";

    await account.setPassphrase(data, PASS);
    account.close();
    const unlocked = await OpenAccount.unlock(store, account.id, { kind: "passphrase", passphrase: PASS });
    const reopened = await unlocked.account?.pages();
    if (!reopened || reopened.length !== 1 || !same(reopened[0]?.bytes ?? undefined, a)) return "page after the re-key";
    for (const blob of (await dump()).blobs) if (contains(blob, a.subarray(0, 32))) return "plaintext page stored";

    const other = await OpenAccount.create(store);
    await other.save(contents("other"), [page(0, b)]);
    // A damaged page, then one of a newer version, beside a good one.
    const good = await store.sealedPages(other.id);
    const spoilt = (first: number): PageWrite => ({ conversation: c1, index: 1, sealed: new Uint8Array(64).fill(first) });
    await store.writeState(other.id, null, [spoilt(1)]);
    const mixed = await other.pages();
    if (mixed.length !== 2 || !same(mixed[0]?.bytes ?? undefined, b) || mixed[1]?.bytes !== null) return "a damaged page cost another";
    await other.setPassphrase(contents("other"), PASS);
    if ((await store.sealedPages(other.id)).length !== 2) return "the re-key dropped a damaged page";
    await store.writeState(other.id, null, [{ ...spoilt(1), sealed: new Uint8Array(64).fill(9) }]);
    const rekeyed = await other.removeWrap(contents("other"), "passphrase", { kind: "passphrase", passphrase: PASS }).then(
      () => true,
      () => false
    );
    if (rekeyed) return "a re-key lost the key of a newer page";
    if (good.length !== 1 || !same((await other.pages())[0]?.bytes ?? undefined, b)) return "the good page after a refused re-key";
    await store.removeAccount(account.id);
    return (await store.sealedPages(account.id)).length === 0 ? "ok" : "pages left after removal";
  },

  /** Two accounts: separate keys, a key never opens the other account's state. */
  async isolatesAccounts(): Promise<string> {
    await deleteDb();
    const store = await VaultStore.open();
    const a = await OpenAccount.create(store);
    const ca = contents("alice");
    await a.save(ca);
    const b = await OpenAccount.create(store);
    await b.save(contents("bob"));
    const registry = await store.registry();
    if (registry.accounts.length !== 2 || registry.current !== b.id) return "registry";
    const slotA = await store.slot(a.id);
    const sealedB = await store.sealedState(b.id);
    if (slotA.mode !== "device" || !sealedB) return "slots";
    const crossed = await openVaultRecord(slotA.key, sealedB).then(
      () => true,
      () => false
    );
    if (crossed) return "account A's key opened account B";
    const back = await (await OpenAccount.openDevice(store, a.id))?.load();
    if (!same(back?.coreState, ca.coreState) || back?.label !== "alice") return "account A reload";
    await store.removeAccount(b.id);
    const left = await store.registry();
    return left.accounts.length === 1 && left.current === null && (await store.sealedState(b.id)) === null ? "ok" : "removal";
  },

  /** Passphrase: re-keyed, closed without it, wrong attempts counted, nothing readable stored. */
  async passphraseLock(): Promise<string> {
    await deleteDb();
    const store = await VaultStore.open();
    const account = await OpenAccount.create(store);
    const data = contents("carol-login");
    await account.save(data);
    const before = await store.sealedState(account.id);
    await account.setPassphrase(data, PASS);
    account.close();
    if ((await OpenAccount.openDevice(store, account.id)) !== null) return "opened without the passphrase";
    const after = await store.sealedState(account.id);
    if (!after || !before || same(after, before)) return "state not resealed";
    const wrong = await OpenAccount.unlock(store, account.id, { kind: "passphrase", passphrase: "not the passphrase at all" });
    if (wrong.account) return "wrong passphrase opened";
    const counted = await store.slot(account.id);
    if (counted.mode !== "sealed" || counted.failures !== 1) return "failure not counted";
    const right = await OpenAccount.unlock(store, account.id, { kind: "passphrase", passphrase: PASS });
    const loaded = await right.account?.load();
    if (!same(loaded?.coreState, data.coreState)) return "state after unlock";
    const reset = await store.slot(account.id);
    if (reset.mode !== "sealed" || reset.failures !== 0) return "failures not reset";
    const all = await dump();
    const enc = new TextEncoder();
    for (const blob of all.blobs) {
      if (contains(blob, enc.encode("carol-login")) || contains(blob, enc.encode(PASS)) || contains(blob, data.coreState.subarray(0, 32))) return "plaintext stored";
    }
    return "ok";
  },

  /** The lock's picture goes with any account that leaves, even beside another one. */
  async erasureTakesTheLockPicture(): Promise<string> {
    await deleteDb();
    const store = await VaultStore.open();
    const [a, b] = [await OpenAccount.create(store), await OpenAccount.create(store)];
    await a.save(contents("ivy"));
    await b.save(contents("joe"));
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open(VAULT_DB);
      req.onerror = () => reject(req.error ?? new Error("open failed"));
      req.onsuccess = () => {
        const tx = req.result.transaction("meta", "readwrite");
        tx.objectStore("meta").put({ v: 1, jpeg: new Uint8Array([0xff, 0xd8, 0xff]), tone: "#336699" }, LOCK_PICTURE_KEY);
        tx.oncomplete = () => (req.result.close(), resolve());
      };
    });
    if (!(await dump()).keys["meta"]?.includes(LOCK_PICTURE_KEY)) return "not stored";
    await store.removeAccount(b.id);
    if ((await dump()).keys["meta"]?.includes(LOCK_PICTURE_KEY)) return "picture kept";
    return (await store.registry()).accounts.length === 1 ? "ok" : "the other account went too";
  },

  /** Erase after N wrong attempts (app-enforced). */
  async erasesAfterFailures(): Promise<string> {
    await deleteDb();
    const store = await VaultStore.open();
    const account = await OpenAccount.create(store);
    const data = contents("dave");
    await account.setPassphrase(data, PASS);
    await account.setMaxFailures(5);
    account.close();
    for (let i = 1; i <= 5; i++) {
      const result = await OpenAccount.unlock(store, account.id, { kind: "passphrase", passphrase: `wrong guess number ${i}` });
      if (result.account) return "opened";
      if (result.wiped !== (i === 5)) return `wiped at ${i}: ${String(result.wiped)}`;
    }
    const registry = await store.registry();
    return registry.accounts.length === 0 && (await store.sealedState(account.id)) === null ? "ok" : "not erased";
  },

  /** A passkey only next to a passphrase, which goes last, and no change of either without a current way in. */
  async passkeyNeedsThePassphrase(): Promise<string> {
    await deleteDb();
    const store = await VaultStore.open();
    const account = await OpenAccount.create(store);
    const data = contents("grace");
    await account.save(data);
    const secret = crypto.getRandomValues(new Uint8Array(32));
    const id = new Uint8Array([1, 2, 3]);
    const salt = new Uint8Array(32).fill(4);
    const refused = (change: Promise<void>) =>
      change.then(
        () => "accepted",
        (error: unknown) => (error instanceof Error ? error.message : String(error))
      );
    const right: Unlock = { kind: "passphrase", passphrase: PASS };
    const wrong: Unlock = { kind: "passphrase", passphrase: "not the passphrase at all" };
    const other = "another passphrase of five words";
    if ((await refused(account.setWebAuthn(id, salt, secret, right))) !== "keyslot: noPassphrase") return "passkey without a passphrase";
    await account.setPassphrase(data, PASS);
    if ((await refused(account.setWebAuthn(id, salt, secret, wrong))) !== "keyslot: credentials") return "passkey added with a wrong passphrase";
    const counted = await store.slot(account.id);
    if (counted.mode !== "sealed" || counted.failures !== 1) return "wrong passphrase not counted";
    if ((await refused(account.setPassphrase(data, other, wrong))) !== "keyslot: credentials") return "passphrase changed with a wrong one";
    if ((await refused(account.setPassphrase(data, other))) !== "keyslot: credentials") return "passphrase changed without the current one";
    await account.setMaxFailures(5);
    for (let i = 0; i < 6; i++) if ((await refused(account.setWebAuthn(id, salt, secret, wrong))) !== "keyslot: credentials") return "not refused";
    if ((await store.registry()).accounts.length !== 1) return "erased under the open account";
    await account.setMaxFailures(null);
    await account.setWebAuthn(id, salt, secret, right);
    if ((await refused(account.removeWrap(data, "passphrase"))) !== "keyslot: noPassphrase") return "passphrase removed under a passkey";
    await account.setPassphrase(data, other, { kind: "webauthn", secret });
    account.close();
    if ((await OpenAccount.unlock(store, account.id, right)).account) return "the old passphrase still opens";
    const reopened = await OpenAccount.unlock(store, account.id, { kind: "passphrase", passphrase: other });
    return same((await reopened.account?.load())?.coreState, data.coreState) ? "ok" : "state after the changes";
  },

  /** Security key (WebAuthn PRF, virtual authenticator) next to a passphrase; removal back to a device key. */
  async securityKey(): Promise<string> {
    await deleteDb();
    const store = await VaultStore.open();
    const account = await OpenAccount.create(store);
    const data = contents("erin");
    await account.save(data);
    const created = await webauthnCreate("erin");
    await account.setPassphrase(data, PASS);
    await account.setWebAuthn(created.credentialId, created.prfSalt, created.secret, { kind: "passphrase", passphrase: PASS });
    account.close();
    const secret = await webauthnSecret({ credentialId: created.credentialId, prfSalt: created.prfSalt });
    if (!same(secret, created.secret)) return "PRF output not stable";
    const viaKey = await OpenAccount.unlock(store, account.id, { kind: "webauthn", secret });
    if (!viaKey.account || !same((await viaKey.account.load())?.coreState, data.coreState)) return "security key did not open";
    const other = await OpenAccount.unlock(store, account.id, { kind: "webauthn", secret: crypto.getRandomValues(new Uint8Array(32)) });
    if (other.account) return "another PRF output opened";
    const viaPass = await OpenAccount.unlock(store, account.id, { kind: "passphrase", passphrase: PASS });
    if (!viaPass.account) return "passphrase did not open";
    await viaPass.account.removeWrap(data, "webauthn");
    const asked = async (current: Unlock | null) => viaPass.account?.removeWrap(data, "passphrase", current).then(() => "removed", (error: unknown) => String(error));
    for (const current of [null, { kind: "passphrase", passphrase: "not the passphrase at all" }, { kind: "webauthn", secret }] as const) {
      if ((await asked(current)) === "removed") return "passphrase removed without it";
      if ((await store.slot(account.id)).mode !== "sealed") return "back to a device key without the passphrase";
    }
    await viaPass.account.removeWrap(data, "passphrase", { kind: "passphrase", passphrase: PASS });
    const device = await OpenAccount.openDevice(store, account.id);
    return device && same((await device.load())?.coreState, data.coreState) ? "ok" : "back to device key";
  },

  /** One of two wraps rots on disk: opening with the other must not vouch for it, or its right passphrase is counted as wrong up to the erasure. */
  async damagedWrapStaysKnown(): Promise<string> {
    const { store, id, secret } = await twoWraps((w) => (w.kind === "passphrase" ? { ...w, sealed: w.sealed.map((b, i) => (i === 20 ? b ^ 1 : b)) } : w));
    const before = (await sealedSlot(store, id)).wrap("passphrase")?.check;
    const opened = await OpenAccount.unlock(store, id, { kind: "webauthn", secret });
    if (!opened.account) return "the whole wrap did not open";
    opened.account.close();
    if (!before || !same((await sealedSlot(store, id)).wrap("passphrase")?.check, before)) return "the damaged wrap got a new check";
    for (let i = 0; i < 5; i++) {
      const answer = await OpenAccount.unlock(store, id, { kind: "passphrase", passphrase: PASS }).then(
        () => "tried",
        (error: unknown) => String(error)
      );
      if (!answer.includes("format")) return `the right passphrase on a damaged wrap: ${answer}`;
    }
    return (await sealedSlot(store, id)).failures === 0 && (await store.registry()).accounts.length === 1 ? "ok" : "counted as wrong";
  },

  /** Wraps written before the check: nothing says whether the one not used is whole. */
  async onlyTheOpenedWrapGetsItsCheck(): Promise<string> {
    const { store, id, secret } = await twoWraps(({ check: _, ...w }) => w);
    await OpenAccount.unlock(store, id, { kind: "webauthn", secret });
    let slot = await sealedSlot(store, id);
    if (!slot.wrap("webauthn")?.check) return "the opened wrap has no check";
    if (slot.wrap("passphrase")?.check) return "a wrap nobody opened got a check";
    await OpenAccount.unlock(store, id, { kind: "passphrase", passphrase: PASS });
    slot = await sealedSlot(store, id);
    return slot.wrap("passphrase")?.check ? "ok" : "no check once opened";
  },

  /** The browser fails while the secret is tried: an attempt was not wrong for that. */
  async troubleUsesNoAttempt(): Promise<string> {
    const { store, id } = await twoWraps((w) => w);
    const passphrase = (text: string) => OpenAccount.unlock(store, id, { kind: "passphrase", passphrase: text });
    await passphrase("not the passphrase at all");
    // An own property hides the browser's method; deleting it brings the method back.
    Object.defineProperty(crypto.subtle, "importKey", { configurable: true, value: () => Promise.reject(new DOMException("refused by the test", "OperationError")) });
    try {
      const answer = await passphrase(PASS).then(
        () => "opened",
        (error: unknown) => String(error)
      );
      if (!answer.includes("refused by the test")) return `with the trouble: ${answer}`;
    } finally {
      Reflect.deleteProperty(crypto.subtle, "importKey");
    }
    const { failures } = await sealedSlot(store, id);
    if (failures !== 1) return `failures ${failures}`;
    return (await passphrase(PASS)).account ? "ok" : "did not open afterwards";
  }
};

export async function runVaultScenarios(): Promise<Record<string, string>> {
  const results: Record<string, string> = {};
  for (const [name, scenario] of Object.entries(scenarios)) {
    try {
      results[name] = await scenario();
    } catch (error) {
      results[name] = `threw ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`;
    }
  }
  return results;
}

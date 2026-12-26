/**
 * Moves a client's state, message pages and media cache between the core
 * and the vault. The core keeps messages out of its state blob: a vault that saved
 * only `exportState()` would lose every message at the next start.
 */

import type { QxpClient } from "./wasm/qxp_core_wasm.js";
import type { VaultContents } from "./vault";
import type { OpenAccount, OpenedPage } from "./vaultStore";
import { conversationId } from "./decode";

export function contentsOf(client: QxpClient): VaultContents {
  return { coreState: client.exportState(), savedAtMs: Date.now(), label: client.login_name() ?? null };
}

/**
 * Loads every stored page; call before anything reads messages or uses the
 * network. The core repairs what an earlier version damaged and leaves alone
 * a page nobody can read (`storeRepairs()` counts both).
 */
export function importPages(client: QxpClient, pages: readonly OpenedPage[]): number {
  let refused = 0;
  for (const page of pages) {
    try {
      client.loadMessagePage(conversationId(page.conversation), page.index, page.bytes ?? undefined);
    } catch {
      // Left there, and told: stored under no conversation's name, or the core did not take it.
      refused += 1;
    }
  }
  return refused;
}

/**
 * Saves the changed pages, media blobs and the state (`force`: even when
 * unchanged, as after a save that failed) in one transaction. Pages and blobs are exported first and the state right after,
 * with no other core call in between, so the saved state never refers to
 * messages its pages do not hold. Resolves with the contents written, or
 * `null` when the state was not.
 */
export async function saveClient(account: OpenAccount, client: QxpClient, force: boolean): Promise<VaultContents | null> {
  const pages = client.exportMessagePages();
  const media = client.exportMediaBlobs().map((m) => ({ media: m.media, piece: m.piece, bytes: m.bytes ?? null }));
  const contents = force || client.isDirty() || account.stateUnsaved ? contentsOf(client) : null;
  if (!contents && !pages.length && !media.length && !account.pagesPending) return null;
  await account.save(contents, pages, media);
  return contents;
}

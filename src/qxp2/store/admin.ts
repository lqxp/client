/** The server-admin connection of this page: the operator key stays in the worker. */
import { ref } from "vue";
import { call } from "../client";
import { shownAccount } from "./shown";

/** Badges the connected operator may grant; null until the operator key is given. */
export const adminCatalogue = ref<readonly string[] | null>(null);

/** Checks the listener and the key with a signed read of the catalogue. */
export async function adminConnect(url: string, key: string, account = shownAccount()): Promise<void> {
  adminCatalogue.value = await call("admin.connect", { account, url, key });
}

export function adminAccountBadges(login: string, account = shownAccount()): Promise<string[]> {
  return call("admin.accountBadges", { account, login });
}

export function adminGrant(login: string, badge: string, account = shownAccount()): Promise<null> {
  return call("admin.grant", { account, login, badge });
}

export function adminRevoke(login: string, badge: string, account = shownAccount()): Promise<null> {
  return call("admin.revoke", { account, login, badge });
}

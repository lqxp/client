/**
 * What `unreadable.browser.test.ts` runs in the page: an account written
 * to the real vault, damaged as asked, then opened by the real worker.
 */
import { openDamaged, stored } from "./unreadableAccount";

declare global {
  interface Window {
    __unreadable?: { openDamaged: typeof openDamaged; stored: typeof stored };
  }
}

window.__unreadable = { openDamaged, stored };

/**
 * List-detail pane changes through the View Transitions API: the panes
 * cross on the shared X axis, and on phones the conversation's avatar and
 * name travel between its list row and the header (motion.css names them).
 * Without the API, or with reduced motion, the change happens at once.
 * Nothing waits for the animation: the new pane takes input as soon as the
 * update has run.
 */
import { nextTick } from "vue";
import { reducedMotion } from "./spring";

export type PaneDirection = "forward" | "back";

const DIRECTIONS: readonly PaneDirection[] = ["forward", "back"];
let latest = 0;

/** Runs `update` (a Vue state change) as a pane transition towards `direction`. */
export async function paneTransition(update: () => void | Promise<void>, direction: PaneDirection): Promise<void> {
  const apply = async () => {
    await update();
    await nextTick();
  };
  if (!("startViewTransition" in document) || reducedMotion()) {
    await apply();
    return;
  }
  const root = document.documentElement;
  root.classList.remove(...DIRECTIONS.map((d) => `vt-${d}`));
  root.classList.add(`vt-${direction}`);
  const id = ++latest;
  const transition = document.startViewTransition(apply);
  // A newer transition skips this one and owns the class from then on.
  const done = () => {
    if (id === latest) root.classList.remove(`vt-${direction}`);
  };
  void transition.finished.then(done, done);
  await transition.updateCallbackDone;
}

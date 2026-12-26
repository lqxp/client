import "./styles/layers.css";
import "./styles/tokens.css";
import { createApp } from "vue";
import App from "@/App.vue";
import { sheetDismiss } from "@/directives/sheetDismiss";
import { installBrokenImageWatch } from "@/utils/brokenImages";
import { installTheme } from "@/shell/theme";
import { revealField } from "@/ui/keyboard";
import { vSafeHtml } from "@/ui/safeHtml";
import router from "./router";
import { loadStartLocale } from "@/composables/useI18n";
import { initializeRuntimeConfig, runtimeConfigStatus } from "./config/runtime";
import { showRuntimeConfigError } from "./bootstrap/runtimeConfigBanner";
import { WINDOW_ZOOM_EVENT, isWindowZoomEnabled } from "./utils/windowZoom";
import "./styles.css";
import "./ui/motion/motion.css";
import "./emoji/emoji.css";
import { startEmojiAnimations } from "@/emoji/animate";

function resetRootScroll() {
  if (window.scrollY !== 0 || window.scrollX !== 0) {
    window.scrollTo(0, 0);
  }
  if (document.documentElement.scrollTop !== 0) {
    document.documentElement.scrollTop = 0;
  }
  if (document.body.scrollTop !== 0) {
    document.body.scrollTop = 0;
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return Boolean(target.closest?.("input, textarea, select, [contenteditable='true']"));
}

type VirtualKeyboardHandle = {
  overlaysContent?: boolean;
  boundingRect?: { height?: number };
  addEventListener?: (type: string, cb: () => void) => void;
};

function readVirtualKeyboard(): VirtualKeyboardHandle | undefined {
  try {
    const vk: unknown = Reflect.get(navigator, "virtualKeyboard");
    return vk !== null && typeof vk === "object" ? {
      overlaysContent: Reflect.get(vk, "overlaysContent") === true,
      boundingRect: { height: Number(Reflect.get(Reflect.get(vk, "boundingRect") ?? {}, "height") ?? 0) },
      addEventListener: (type: string, cb: () => void) => {
        const add: unknown = Reflect.get(vk, "addEventListener");
        if (typeof add === "function") Reflect.apply(add, vk, [type, cb]);
      }
    } : undefined;
  } catch {
    return undefined;
  }
}

/** Chrome/Edge/Samsung Internet: keyboard rect even when no viewport resizes. CSS px. */
function readVirtualKeyboardHeight(): number {
  const h = Number(readVirtualKeyboard()?.boundingRect?.height ?? 0);
  return Number.isFinite(h) ? Math.max(0, h) : 0;
}

/** The height the field in use was last brought into view for. */
let revealedAt = 0;
function syncViewportHeight() {
  const viewport = window.visualViewport;
  // While the WebView is natively pinch-zoomed (scale !== 1) the visual
  // viewport is offset and resized: deriving --app-viewport-* from it would
  // shrink/shift the fixed app shell and push the sidebar header under the
  // Android status bar. Fall back to the (unzoomed) layout viewport instead.
  const nativePinch = (viewport?.scale ?? 1) !== 1;
  // Layout viewport: already shrunk by the keyboard when the browser uses
  // `interactive-widget=resizes-content` (Android Chrome). Stays full height
  // when the keyboard overlays instead (iOS Safari, resizes-visual).
  const layoutHeight = window.innerHeight;
  const layoutWidth = window.innerWidth;
  const visualHeight = nativePinch ? layoutHeight : Math.round(viewport?.height ?? layoutHeight);
  const offsetTop = nativePinch ? 0 : Math.max(0, Math.round(viewport?.offsetTop ?? 0));
  // Overlay keyboard height: the bottom strip of the layout viewport hidden
  // behind the virtual keyboard. 0 when the layout already resized
  // (resizes-content / adjustResize) — the app shell shrank on its own and no
  // compensation is needed. >0 on iOS Safari / resizes-visual / overlaid
  // VirtualKeyboard — the shell would otherwise stay tall with its bottom
  // (composer included) buried under the keyboard. Two independent sources,
  // take the max: visualViewport diff and VirtualKeyboard.boundingRect
  // (Chrome/Samsung even when no viewport event fires).
  const vkHeight = readVirtualKeyboardHeight();
  const keyboardRaw = nativePinch
    ? 0
    : Math.max(0, layoutHeight - visualHeight - offsetTop, vkHeight);
  // CSS `zoom` does not rescale viewport units (vh/vw/dvh) nor
  // window.innerHeight/innerWidth: they stay in unzoomed pixels. Divide by
  // the current zoom so both vars always equal the *visual* viewport and
  // full-screen shells keep filling exactly one screen at any zoom level.
  const width = Math.max(1, Math.round(layoutWidth / windowScale));
  const keyboardHeight = Math.max(0, Math.round(keyboardRaw / windowScale));
  // The app shell resizes itself above an overlaid keyboard
  // (layout - keyboard = the actually visible strip), emulating adjustResize
  // where the platform refuses to do it. In-flow content (feed, composer,
  // sidebar) follows automatically since every shell height derives from
  // this var; --keyboard-inset is then only for position:fixed overlays
  // (thread panel, bottom sheets) still anchored to the full layout viewport.
  const height = Math.max(
    1,
    Math.round(layoutHeight / windowScale) - keyboardHeight,
  );
  const root = document.documentElement;
  root.style.setProperty("--app-viewport-height", `${height}px`);
  root.style.setProperty("--app-viewport-width", `${width}px`);
  root.style.setProperty("--keyboard-height", `${keyboardHeight}px`);
  // >4px filters out rounding noise / URL-bar transitions: only a real
  // keyboard counts as "open" (drives composer padding + feed pinning).
  const open = keyboardHeight > 4;
  if (root.classList.toggle("is-keyboard-open", open) && height !== revealedAt) requestAnimationFrame(revealField);
  revealedAt = open ? height : 0;
}

const WEB_DESKTOP_QUERY = "(min-width: 901px) and (hover: hover) and (pointer: fine)";
function syncPlatformChromeOffset() {
  // The desktop title bar sits at --z-window-chrome, above every overlay, and
  // the ones teleported to `body` start at y=0: without this offset their top
  // controls end up underneath it. Same conditions InboxView uses to show it.
  // Re-evaluated on resize/media change so a window enlarged after a narrow
  // start still gets the offset (and vice versa).
  const isWebDesktop = window.matchMedia(WEB_DESKTOP_QUERY).matches;
  document.documentElement.style.setProperty("--app-chrome-top", isWebDesktop ? "30px" : "0px");
}

function watchPlatformChromeOffset() {
  syncPlatformChromeOffset();
  window.addEventListener("resize", syncPlatformChromeOffset, { passive: true });
  window.matchMedia(WEB_DESKTOP_QUERY).addEventListener?.("change", syncPlatformChromeOffset);
}

function preventMobileZoom() {
  const preventDefaultGesture = (e: Event) => {
    e.preventDefault();
  };
  document.addEventListener("gesturestart", preventDefaultGesture, { passive: false });
  document.addEventListener("gesturechange", preventDefaultGesture, { passive: false });
  document.addEventListener("gestureend", preventDefaultGesture, { passive: false });

  // Two-finger touches must always be blocked (gesturestart above is
  // WebKit-only — Chromium never fires it): the WebView's native page
  // pinch-zoom is what leaves the client in a broken scale.
  document.addEventListener(
    "touchmove",
    (e: TouchEvent) => {
      if (e.touches.length > 1) {
        e.preventDefault();
      }
    },
    { passive: false }
  );

  let lastTouchEnd = 0;
  document.addEventListener(
    "touchend",
    (e: TouchEvent) => {
      const now = Date.now();
      if (now - lastTouchEnd <= 300) {
        const target = e.target as HTMLElement | null;
        // A double tap in a text field still selects a word.
        if (target && !target.closest("input, textarea, [contenteditable='true']")) {
          e.preventDefault();
        }
      }
      lastTouchEnd = now;
    },
    { passive: false }
  );
}

// Browser-like window zoom (Ctrl/Cmd + +, -, 0, wheel/pinch).
//
// This uses the CSS `zoom` property, not `transform: scale()`. `transform: scale()` on <html> does not reflow layout:
// it leaves a blank area, breaks `position: fixed` descendants (dialogs,
// settings, titlebar) and requires closing the app to reset. `zoom` reflows
// like a real browser zoom, so <body> resizes and fixed overlays stay correct.
const ZOOM_STORAGE_KEY = "qxchat2:window-zoom";
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 2;
const ZOOM_STEP = 0.1;

let windowScale = 1;

function readStoredZoom(): number {
  try {
    const raw = localStorage.getItem(ZOOM_STORAGE_KEY);
    if (raw == null) return 1;
    const n = Number(raw);
    if (!Number.isFinite(n)) return 1;
    return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(n * 100) / 100));
  } catch {
    return 1;
  }
}

function applyWindowZoom(scale: number) {
  if (!isWindowZoomEnabled()) {
    // Touch runtime: never scale the shell, just keep the viewport vars fresh.
    windowScale = 1;
    syncViewportHeight();
    return;
  }
  windowScale = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(scale * 100) / 100));
  const root = document.documentElement;
  // `zoom` reflows layout (no blank areas, fixed modals keep working).
  (root.style as CSSStyleDeclaration & { zoom?: string }).zoom =
    windowScale === 1 ? "" : String(windowScale);
  try {
    localStorage.setItem(ZOOM_STORAGE_KEY, String(windowScale));
  } catch {
    /* storage unavailable */
  }
  // Viewport units don't follow `zoom`: re-resolve the compensated viewport
  // vars so heights (and fullscreen widths) track the new visual viewport.
  syncViewportHeight();
  // CSS `zoom` reflows without firing `resize`: tell positioned overlays to
  // recompute their placement.
  window.dispatchEvent(new CustomEvent(WINDOW_ZOOM_EVENT, { detail: { scale: windowScale } }));
}

function zoomIn() {
  applyWindowZoom(windowScale + ZOOM_STEP);
}

function zoomOut() {
  applyWindowZoom(windowScale - ZOOM_STEP);
}

function zoomReset() {
  applyWindowZoom(1);
}

function zoomOnShortcut(e: KeyboardEvent) {
  if (!isWindowZoomEnabled()) return;
  const mod = e.ctrlKey || e.metaKey;
  if (!mod) return;
  // Like browsers, these shortcuts work even when an input is focused.
  if (e.key === "=" || e.key === "+" || e.code === "NumpadAdd") {
    e.preventDefault();
    e.stopPropagation();
    zoomIn();
  } else if (e.key === "-" || e.key === "_" || e.code === "NumpadSubtract") {
    e.preventDefault();
    e.stopPropagation();
    zoomOut();
  } else if (e.key === "0" || e.code === "Numpad0") {
    e.preventDefault();
    e.stopPropagation();
    zoomReset();
  }
}

function zoomOnWheel(e: WheelEvent) {
  if (!isWindowZoomEnabled()) return;
  if (!(e.ctrlKey || e.metaKey)) return;
  // Ctrl/Cmd+wheel (touchpad pinch included) drives our own zoom, like a
  // browser, instead of letting the WebView apply a native zoom that leaves
  // the client in a broken scale.
  e.preventDefault();
  e.stopPropagation();
  if (e.deltaY < 0) zoomIn();
  else if (e.deltaY > 0) zoomOut();
}

function setupScrollLockdown() {
  const scheduleReset = () => {
    resetRootScroll();
    requestAnimationFrame(resetRootScroll);
    setTimeout(resetRootScroll, 50);
    setTimeout(resetRootScroll, 150);
  };

  // Sync on every visualViewport change (keyboard open/close animates through
  // several resize+scroll events): this keeps --keyboard-height tracking the
  // real keyboard instead of jumping once at the end.
  const scheduleSync = () => {
    syncViewportHeight();
    requestAnimationFrame(syncViewportHeight);
  };

  // Window-scroll lockdown with one exception: while an editable holds focus,
  // the browser is panning to keep the caret above the keyboard, and yanking
  // the scroll back to zero would bury the field. The lockdown resumes on
  // focusout (see below).
  const onWindowScroll = () => {
    if (isEditableTarget(document.activeElement)) return;
    resetRootScroll();
  };

  window.addEventListener("scroll", onWindowScroll, { passive: true });
  window.visualViewport?.addEventListener("scroll", scheduleSync, { passive: true });
  window.visualViewport?.addEventListener("resize", scheduleSync, { passive: true });

  // Forcing scrollTo(0,0) while an input is focused fights the browser's
  // "keep the caret above the keyboard" pan: on iOS Safari / adjustPan
  // WebViews the field ends up stuck under the keyboard and the visual
  // viewport never settles. When the focus lands in an editable, sync the
  // keyboard vars (with delayed passes for slow opening animations) and let
  // the caret pan plus the composer padding do the lifting instead of
  // yanking the scroll back to zero. The lockdown resumes on focusout.
  document.addEventListener(
    "focusin",
    (event) => {
      scheduleSync();
      setTimeout(syncViewportHeight, 120);
      setTimeout(syncViewportHeight, 350);
      // Slow WebViews animate the keyboard with few or no geometry events:
      // one late pass catches the settled size.
      setTimeout(syncViewportHeight, 800);
      if (isEditableTarget(event.target)) {
        // Once the keyboard has (mostly) opened, a feed that was at its end
        // goes back to it, so the latest messages stay visible above the
        // composer. One that was elsewhere (unread divider, older messages)
        // or has moved since keeps its place. Then bring the focused field
        // itself into view: on login/onboarding/settings screens there is no
        // feed, and the shell shrink alone does not scroll a field that sits
        // low in a scrollable container.
        const feed = document.querySelector(".feed");
        const top = feed?.scrollTop;
        const atEnd = !!feed && feed.scrollHeight - feed.scrollTop - feed.clientHeight <= 48;
        setTimeout(() => {
          if (feed && atEnd && feed.scrollTop === top) feed.scrollTop = feed.scrollHeight;
          const el = document.activeElement;
          if (el instanceof HTMLElement && isEditableTarget(el)) el.scrollIntoView({ block: "nearest" });
        }, 350);
        return;
      }
      scheduleReset();
    },
    { passive: true },
  );
  document.addEventListener(
    "focusout",
    () => {
      scheduleSync();
      setTimeout(syncViewportHeight, 120);
      setTimeout(syncViewportHeight, 350);
      scheduleReset();
    },
    { passive: true },
  );
  window.addEventListener("orientationchange", scheduleReset, { passive: true });

  // Do not force `overlaysContent = true` here. Opting into the
  // overlay disables the native resize path (Android `adjustResize` +
  // `interactive-widget=resizes-content`) that the app shell follows through
  // `--app-viewport-height`, and leaves every platform fully dependent on the
  // measured `--keyboard-height` fallback. On WebViews where neither the
  // visual viewport nor boundingRect moves, that means no shrink and no lift:
  // the field ends up buried under the keyboard with no recovery. Let each
  // platform do its native thing instead — resizes-content browsers shrink
  // the layout (the shell follows), genuine overlay platforms (iOS Safari,
  // resizes-visual) are still measured below and lift the composer through
  // `--keyboard-inset`. `geometrychange` still fires per animation frame
  // while the keyboard opens/closes, even when neither window.resize nor
  // visualViewport.resize fires (Samsung Internet, some WebViews).
  readVirtualKeyboard()?.addEventListener?.("geometrychange", scheduleSync);

  // Remote-diagnosis helper (adb/devtools console): __lqxpKbDebug() shows why
  // the app shell does or does not shrink above the keyboard.
  Reflect.set(window, "__lqxpKbDebug", () => {
    const viewport = window.visualViewport;
    return {
      layoutH: window.innerHeight,
      layoutW: window.innerWidth,
      visualH: viewport?.height ?? null,
      visualW: viewport?.width ?? null,
      offsetTop: viewport?.offsetTop ?? null,
      scale: viewport?.scale ?? null,
      vkHeight: readVirtualKeyboardHeight(),
      shellVar: getComputedStyle(document.documentElement).getPropertyValue("--app-viewport-height").trim(),
      keyboardVar: getComputedStyle(document.documentElement).getPropertyValue("--keyboard-height").trim(),
      keyboardOpen: document.documentElement.classList.contains("is-keyboard-open"),
      vkOverlay: readVirtualKeyboard()?.overlaysContent ?? null,
    };
  });

  // Display-scale bridge for Settings (UI section): preset buttons call
  // __lqxpSetZoom(pct/100) instead of reaching into module state. No-ops on
  // touch runtimes where applyWindowZoom() intentionally stays at 1.
  Reflect.set(window, "__lqxpSetZoom", (scale: unknown) => {
    if (typeof scale !== "number" || !Number.isFinite(scale)) return;
    applyWindowZoom(scale);
  });
}

// applyWindowZoom() also syncs the zoom-compensated viewport vars, so it
// replaces the standalone syncViewportHeight() call here.
applyWindowZoom(readStoredZoom());
watchPlatformChromeOffset();
preventMobileZoom();
setupScrollLockdown();
window.addEventListener("keydown", zoomOnShortcut, { capture: true });
window.addEventListener("wheel", zoomOnWheel, { passive: false, capture: true });

/**
 * A file dropped outside a drop zone must not take the window with it.
 *
 * The default action for a dropped file is to open it, which in a single page
 * app means the session, the draft and the call all go. The conversation has
 * its own handler and still receives the drop first; this only stops the
 * navigation that would otherwise follow everywhere else.
 */
function blockStrayFileDrop(event: DragEvent) {
  if (!Array.from(event.dataTransfer?.types || []).includes("Files")) return;
  event.preventDefault();
}

window.addEventListener("dragover", blockStrayFileDrop);
window.addEventListener("drop", blockStrayFileDrop);

window.addEventListener("resize", syncViewportHeight, { passive: true });
window.addEventListener("contextmenu", (event) => {
  const target = event.target as HTMLElement | null;
  if (target?.closest("[data-allow-native-context-menu]")) return;
  event.preventDefault();
});

// Leaving the page (reload, navigation) cancels the runtime-config fetch: that
// is not a configuration failure. If the document comes back from the
// back/forward cache, the failure is reported then.
let leavingPage = false;
window.addEventListener("pagehide", () => {
  leavingPage = true;
});
window.addEventListener("pageshow", () => {
  leavingPage = false;
});

function reportRuntimeConfigError(message: string) {
  console.error("[runtime-config]", message);
  showRuntimeConfigError(message);
}

Promise.all([initializeRuntimeConfig(), loadStartLocale()])
  .catch((error: unknown) => {
    // Keep the safe defaults; the notice below tells the user.
    runtimeConfigStatus.error ||= error instanceof Error ? error.message : "unexpected error";
  })
  .finally(() => {
    // Where the configuration came from (local or defaults):
    // observable by end-to-end tests and support, carries no configuration value.
    document.documentElement.dataset.runtimeConfig = runtimeConfigStatus.error ? "defaults" : runtimeConfigStatus.source;
    const configError = runtimeConfigStatus.error;
    if (configError && leavingPage) window.addEventListener("pageshow", () => reportRuntimeConfigError(configError), { once: true });
    else if (configError) reportRuntimeConfigError(configError);
    installBrokenImageWatch();
    installTheme();
    createApp(App).use(router).directive("sheet-dismiss", sheetDismiss).directive("safe-html", vSafeHtml).mount("#app");
    startEmojiAnimations();
    const splash = document.getElementById("splash");
    if (splash) {
      // One frame for Vue to finish the first render.
      requestAnimationFrame(() => {
        splash.classList.add("is-hidden");
        // No transition under reduced motion: then it goes at once.
        void Promise.allSettled(splash.getAnimations().map((a) => a.finished)).then(() => splash.remove());
      });
    }
  });

// Who walks with Tab sees where the focus is on the fields drawn without a ring
// (composer, arrival); a finger or a mouse does not (the approved pictures).
window.addEventListener("keydown", (event: KeyboardEvent) => event.key === "Tab" && (document.documentElement.dataset["keys"] = ""), true);
window.addEventListener("pointerdown", () => delete document.documentElement.dataset["keys"], true);

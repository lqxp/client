import { createRouter, createWebHashHistory } from "vue-router";
import type { RouteRecordRaw } from "vue-router";
import { takeSignupLink } from "@/shell/signupInvite";

// Before the router reads the address: the invitation leaves it, and the history, at once.
takeSignupLink();

// The primitives gallery and the screenshot screens exist in development
// builds only: in a release build the condition is false and the bundler
// drops the routes and their chunks.
const devRoutes: RouteRecordRaw[] = import.meta.env.DEV
  ? [
      { path: "/gallery", name: "gallery", component: () => import("@/ui/m3/gallery/GalleryView.vue") },
      { path: "/screens/:name", name: "screens", component: () => import("@/ui/testing/ScreensView.vue") },
    ]
  : [];

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    ...devRoutes,
    { path: "/", name: "app", component: () => import("@/shell/AppShell.vue") },
    // Invitation links: the secret stays in the fragment (`#/join?invite=…`).
    { path: "/join", name: "join", component: () => import("@/shell/AppShell.vue") },
    { path: "/:pathMatch(.*)*", redirect: "/" }
  ]
});

export default router;

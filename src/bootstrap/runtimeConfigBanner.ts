/**
 * Visible notice when the server runtime configuration could not be used.
 * Built with DOM APIs only (no HTML strings) and styled by a class from
 * its own stylesheet, so it works under `script-src 'self'` / `style-src 'self'`.
 */
import "./runtimeConfigBanner.css";

export function showRuntimeConfigError(detail: string) {
  if (typeof document === "undefined" || document.getElementById("runtime-config-error")) return;
  const banner = document.createElement("div");
  banner.id = "runtime-config-error";
  banner.className = "runtime-config-error";
  banner.setAttribute("role", "alert");

  const title = document.createElement("strong");
  title.textContent = "Server configuration unavailable.";
  const text = document.createElement("span");
  text.textContent = ` Using defaults based on this page's address (${detail.slice(0, 200)}).`;
  const close = document.createElement("button");
  close.type = "button";
  close.className = "runtime-config-error__close";
  close.setAttribute("aria-label", "Dismiss");
  close.textContent = "×";
  close.addEventListener("click", () => banner.remove());

  banner.append(title, text, close);
  document.body.appendChild(banner);
}

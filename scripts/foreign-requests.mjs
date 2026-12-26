/**
 * Zero third-party requests at run time: the client may only talk to the
 * server under test. `guardForeignRequests` watches a Playwright browser
 * context and records every request whose host (host:port) is not one of
 * `allowedHosts`: documents, scripts, styles, fonts, images, fetch/XHR,
 * WebSockets, dedicated and service workers. Foreign HTTP requests (pages
 * and workers) and the page's own WebSockets are aborted too. A dedicated
 * worker's WebSocket cannot be routed by Playwright: it is seen when its
 * handshake goes out, so it is reported but not stopped, and a worker
 * socket that never connects is not seen at all (the CSP still blocks it).
 *
 * `data:`, `blob:` and `about:` URLs carry no host and are not requests to
 * anyone.
 */

const LOCAL_SCHEMES = new Set(["data:", "blob:", "about:"]);

// Playwright 1.56 reports (and routes) the requests of a Chromium service
// worker only with this switch (playwright-core crServiceWorker.js); it is
// read when the worker starts, so setting it before the first page is enough.
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = "1";

/** The host of `url` when it is a network request, else `null`. */
export function requestHost(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    // Not a URL Chromium could fetch: report it as it is.
    return url;
  }
  return LOCAL_SCHEMES.has(parsed.protocol) ? null : parsed.host;
}

/** Hosts of the URLs: the origin of each, as `host:port`. */
export function hostsOf(urls) {
  return [...new Set(urls.map((u) => new URL(u).host))];
}

/**
 * Watches `context`. `foreign` gets `{ who, kind, url }` for every foreign
 * request; `watched` counts every request and WebSocket seen, allowed or
 * not. Several contexts may share one `foreign` list. Install it before
 * the first page opens.
 */
export async function guardForeignRequests(context, allowedHosts, who, foreign = []) {
  const allowed = new Set(allowedHosts);
  const watched = { requests: 0, websockets: 0 };
  const isForeign = (url) => {
    const host = requestHost(url);
    return host !== null && !allowed.has(host);
  };
  const seen = new Set();
  const record = (kind, url) => {
    // The listener and the route both see one request: count it once.
    const key = `${kind} ${url}`;
    if (seen.has(key)) return;
    seen.add(key);
    foreign.push({ who, kind, url });
  };
  context.on("request", (request) => {
    watched.requests += 1;
    if (isForeign(request.url())) record(request.resourceType(), request.url());
  });
  context.on("serviceworker", (worker) => {
    if (isForeign(worker.url())) record("serviceworker", worker.url());
  });
  const watchPage = (page) => {
    page.on("websocket", (ws) => {
      watched.websockets += 1;
      if (isForeign(ws.url())) record("websocket", ws.url());
    });
    page.on("worker", (worker) => {
      if (isForeign(worker.url())) record("worker", worker.url());
    });
  };
  context.on("page", watchPage);
  for (const page of context.pages()) watchPage(page);
  await context.route(isForeign, (route) => {
    record(route.request().resourceType(), route.request().url());
    return route.abort("blockedbyclient");
  });
  await context.routeWebSocket(isForeign, (ws) => {
    record("websocket", ws.url());
    return ws.close({ code: 1008, reason: "foreign host" });
  });
  return { foreign, watched };
}

/** One line per foreign request, for a failed check. */
export function describeForeign(foreign) {
  return foreign.map((f) => `${f.who} ${f.kind} ${f.url}`).join(" | ");
}

/** Paths the probe page asks the foreign host for, one per kind of request. */
export const PROBE_PATHS = ["/font.woff2", "/image.png", "/style-image.png", "/fetch", "/socket", "/from-worker", "/worker-socket", "/from-service-worker"];

function listen(server, host) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, host, () => resolve(`http://${host}:${server.address().port}`));
  });
}

function close(server) {
  server.closeAllConnections();
  server.close();
}

/**
 * Proves the guard on a page that does make foreign requests: a page on a
 * loopback server of its own (the allowed host) loads a font, images, a
 * fetch, a WebSocket, a dedicated worker and a service worker that each
 * reach for another host, a sink listening on 127.0.0.2. Resolves with the
 * foreign paths the guard caught, the paths that reached the sink anyway
 * and what the guard flagged on a clean page of the same server.
 */
export async function probeGuard(browser, createServer) {
  const reached = [];
  // Answers nothing useful; a WebSocket upgrade without a listener is dropped.
  const sink = createServer((req, res) => {
    reached.push(new URL(req.url, "http://x").pathname);
    res.writeHead(404).end();
  });
  sink.on("upgrade", (req, socket) => {
    reached.push(new URL(req.url, "http://x").pathname);
    socket.destroy();
  });
  const foreignBase = await listen(sink, "127.0.0.2");
  const socketBase = foreignBase.replace("http:", "ws:");
  const pages = {
    "/": `<!doctype html><meta charset="utf-8"><title>probe</title>
<style>@font-face{font-family:p;src:url(${foreignBase}/font.woff2)}body{font-family:p;background:url(${foreignBase}/style-image.png)}</style>
<p>probe</p><img src="${foreignBase}/image.png"><script src="/probe.js"></script>`,
    "/probe.js": `fetch("${foreignBase}/fetch").catch(() => {});
new WebSocket("${socketBase}/socket");
new Worker("/worker.js");
navigator.serviceWorker.register("/sw.js").then(() => navigator.serviceWorker.ready).then(() => { document.title = "sw ready"; });`,
    "/worker.js": `fetch("${foreignBase}/from-worker").catch(() => {});
new WebSocket("${socketBase}/worker-socket");`,
    "/sw.js": `self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(fetch("${foreignBase}/from-service-worker").catch(() => {})); });
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));`,
    "/clean": `<!doctype html><meta charset="utf-8"><title>clean</title><p>clean</p>`
  };
  const app = createServer((req, res) => {
    const body = pages[new URL(req.url, "http://x").pathname];
    if (body === undefined) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "content-type": req.url.endsWith(".js") ? "text/javascript" : "text/html" }).end(body);
  });
  try {
    const origin = await listen(app, "127.0.0.1");
    const caught = async (path) => {
      const context = await browser.newContext();
      const { foreign } = await guardForeignRequests(context, hostsOf([origin]), "probe");
      const page = await context.newPage();
      await page.goto(`${origin}${path}`);
      if (path === "/") {
        await page.waitForFunction(() => document.title === "sw ready", null, { timeout: 15000 });
        const deadline = Date.now() + 15000;
        while (Date.now() < deadline && PROBE_PATHS.some((p) => !foreign.some((f) => new URL(f.url).pathname === p))) {
          await new Promise((r) => setTimeout(r, 100));
        }
      } else {
        await page.waitForLoadState("networkidle");
      }
      await context.close();
      return foreign;
    };
    const dirty = await caught("/");
    const clean = await caught("/clean");
    return { caughtPaths: [...new Set(dirty.map((f) => new URL(f.url).pathname))].sort(), reached: [...new Set(reached)].sort(), dirty, clean };
  } finally {
    close(app);
    close(sink);
  }
}

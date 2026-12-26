/**
 * Screen sharing end to end, run by e2e-calls.mjs with
 * QXP_E2E_ONLY=screen on its real server, relay, TURN server and browsers.
 *
 * Security first: nothing of the screen leaves while the sharer looks at
 * the preview; what the relay forwards is ciphertext of the sharer's own
 * transform and never a clear frame; a group member who did not join the
 * call receives nothing. Then: 1:1 and a group of three, preview, start,
 * the others decode, the source switched while sharing without a gap, a
 * preset changed live, stop (the others' tile leaves and they are told).
 *
 * QXP_E2E_SCREEN_METRICS=<file.json> measures instead: for each preset of
 * QXP_E2E_PRESETS (default "720p30:text,1080p30:text,1080p60:motion,
 * 1440p60:motion,native:text"), the viewer's getStats every second for
 * QXP_E2E_SECONDS (30) seconds, the first-frame time, the sender's
 * limitation and the CPU of both browsers. Sharer and viewer run in two
 * browsers of their own so the CPU of each is its own.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { loadavg } from "node:os";

/** Title of the text page a tab-capture run shares (Chromium's --auto-select-tab-capture-source-by-title). */
export const TEXT_TITLE = "QXTEXT";
/** Rows of 12 px text under a bar animated every frame (a still tab would send almost no frame). */
export const TEXT_BAR = 24;
export const TEXT_PAGE = `<!doctype html><title>${TEXT_TITLE}</title><style>html,body{overflow:hidden}body{margin:0;background:#fff;color:#000;font:12px/15px "DejaVu Sans",sans-serif}#bar{height:${TEXT_BAR}px;background:#1565c0;width:0}p{margin:2px 8px;white-space:nowrap;overflow:hidden}</style><div id=bar></div><main></main><script>
const words="The quick brown fox jumps over the lazy dog 0123456789 call screen share padding tier relay frame".split(" ");let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const m=document.querySelector("main");for(let i=0;i<90;i++){const p=document.createElement("p");let t="";while(t.length<330)t+=words[Math.floor(rnd()*words.length)]+" ";p.textContent=i+": "+t;m.append(p);}
const bar=document.getElementById("bar");const tick=(t)=>{bar.style.width=((t/20)%100)+"%";requestAnimationFrame(tick)};requestAnimationFrame(tick);</script>`;

/** Pages read the screen line through these (the third transceiver: microphone, camera, screen). */
function senderStats(page) {
  return page.evaluate(async () => {
    const out = { bytes: 0, packets: 0, frames: 0, trackId: null, width: 0, height: 0, fps: 0, limit: null, limitDurations: null, estimate: 0, target: 0, encoder: null, contentHint: null };
    for (const pc of window.__callProbe.connections) {
      if (pc.connectionState === "closed") continue;
      const t = pc.getTransceivers()[2];
      if (!t) continue;
      out.trackId = t.sender.track?.id ?? null;
      out.contentHint = t.sender.track?.contentHint ?? null;
      (await pc.getStats()).forEach((s) => {
        if (s.type === "outbound-rtp" && s.mid === t.mid) {
          out.bytes += s.bytesSent;
          out.packets += s.packetsSent;
          out.frames += s.framesEncoded ?? 0;
          out.width = s.frameWidth ?? 0;
          out.height = s.frameHeight ?? 0;
          out.fps = s.framesPerSecond ?? 0;
          out.limit = s.qualityLimitationReason ?? null;
          out.limitDurations = s.qualityLimitationDurations ?? null;
          out.target = s.targetBitrate ?? 0;
          out.encoder = s.encoderImplementation ?? null;
          out.nacks = s.nackCount ?? 0;
          out.plis = s.pliCount ?? 0;
          out.resent = s.retransmittedPacketsSent ?? 0;
          out.keyframes = s.keyFramesEncoded ?? 0;
        }
        if (s.type === "candidate-pair" && s.nominated) {
          if (s.availableOutgoingBitrate) out.estimate = s.availableOutgoingBitrate;
          if (s.currentRoundTripTime !== undefined) out.rtt = Math.round(s.currentRoundTripTime * 1000);
        }
      });
    }
    return out;
  });
}

/** The receiver behind the viewer's screen tile, and its inbound-rtp numbers. */
function viewerStats(page) {
  return page.evaluate(async () => {
    const track = document.querySelector("[data-call-screen-tile] video")?.srcObject?.getVideoTracks()[0];
    if (!track) return null;
    for (const pc of window.__callProbe.connections) {
      if (pc.connectionState === "closed") continue;
      const r = pc.getReceivers().find((x) => x.track === track);
      if (!r) continue;
      let row = null;
      (await r.getStats()).forEach((s) => {
        if (s.type === "inbound-rtp")
          row = {
            width: s.frameWidth ?? 0,
            height: s.frameHeight ?? 0,
            fps: s.framesPerSecond ?? 0,
            bytes: s.bytesReceived,
            packets: s.packetsReceived,
            lost: s.packetsLost,
            decoded: s.framesDecoded ?? 0,
            dropped: s.framesDropped ?? 0,
            freezes: s.freezeCount ?? 0,
            freezeSeconds: s.totalFreezesDuration ?? 0,
            jitter: s.jitter ?? 0,
            nacks: s.nackCount ?? 0,
            plis: s.pliCount ?? 0,
            keyframes: s.keyFramesDecoded ?? 0
          };
      });
      return row;
    }
    return null;
  });
}

/** Video bytes a page received on every live connection (any slot). */
function videoBytesIn(page) {
  return page.evaluate(async () => {
    let bytes = 0;
    let connections = 0;
    for (const pc of window.__callProbe.connections) {
      if (pc.connectionState === "closed") continue;
      connections++;
      (await pc.getStats()).forEach((s) => {
        if (s.type === "inbound-rtp" && s.kind === "video") bytes += s.bytesReceived;
      });
    }
    return { bytes, connections };
  });
}

/**
 * Watches the viewer's screen tile: the time of its first presented frame
 * (Date.now(), same clock as the test) and the longest gap between two
 * presented frames from then on (the longest freeze seen).
 */
function watchFrames(page) {
  return page.evaluate(() => {
    const w = { first: null, last: null, maxGap: 0, gaps2s: 0, frames: 0, video: null };
    window.__screenWatch = w;
    const hook = (video) => {
      const tick = () => {
        if (window.__screenWatch !== w || !video.isConnected) return;
        const now = performance.now();
        if (w.first === null) w.first = Date.now();
        else {
          const gap = now - w.last;
          if (gap > w.maxGap) w.maxGap = gap;
          if (gap > 2000) w.gaps2s++;
        }
        w.last = now;
        w.frames++;
        video.requestVideoFrameCallback(tick);
      };
      video.requestVideoFrameCallback(tick);
    };
    const timer = setInterval(() => {
      if (window.__screenWatch !== w) return clearInterval(timer);
      const video = document.querySelector("[data-call-screen-tile] video");
      if (video && video !== w.video) {
        w.video = video;
        hook(video);
      }
    }, 5);
  });
}

function readWatch(page) {
  return page.evaluate(() => {
    const w = window.__screenWatch;
    return w ? { first: w.first, maxGap: Math.round(w.maxGap), gaps2s: w.gaps2s, frames: w.frames } : null;
  });
}

/** Jiffies (utime + stime) of a process and all its descendants. */
function treeTicks(root) {
  const parent = new Map();
  const ticks = new Map();
  for (const name of readdirSync("/proc")) {
    if (!/^\d+$/.test(name)) continue;
    try {
      const stat = readFileSync(`/proc/${name}/stat`, "utf8");
      const f = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
      parent.set(Number(name), Number(f[1]));
      ticks.set(Number(name), Number(f[11]) + Number(f[12]));
    } catch {}
  }
  let sum = 0;
  for (const [pid, t] of ticks) {
    for (let p = pid; p > 1; p = parent.get(p) ?? 0) {
      if (p === root) {
        sum += t;
        break;
      }
    }
  }
  return sum;
}

/** Direct children of this process (to tell the PID of a browser just launched). */
function children() {
  const out = new Set();
  for (const name of readdirSync("/proc")) {
    if (!/^\d+$/.test(name)) continue;
    try {
      const stat = readFileSync(`/proc/${name}/stat`, "utf8");
      if (Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[1]) === process.pid) out.add(Number(name));
    } catch {}
  }
  return out;
}

/** Launches a browser and returns it with the PID of its root process. */
export async function launchTracked(launch) {
  const before = children();
  const browser = await launch();
  const pid = [...children()].find((p) => !before.has(p)) ?? null;
  return { browser, pid };
}

const median = (xs) => {
  const s = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

/**
 * Luma PSNR (dB) of the viewer's current screen frame against the source
 * tab, below the animated bar, at the frame's own size (the source scaled
 * to it). `save`: also writes both crops (PNG) for a look.
 */
export async function readability(textTab, viewer, save = "") {
  const png = (await textTab.screenshot({ type: "png" })).toString("base64");
  const r = await viewer.evaluate(
    async ({ png, bar }) => {
      const video = document.querySelector("[data-call-screen-tile] video");
      const w = video.videoWidth;
      const h = video.videoHeight;
      const img = new Image();
      img.src = `data:image/png;base64,${png}`;
      await img.decode();
      // The tab is captured at its real size, which may be shorter than the
      // emulated viewport the screenshot shows: the reference is the top of
      // the screenshot with the frame's aspect, scaled to the frame.
      const crop = { width: img.naturalWidth, height: Math.round((img.naturalWidth * h) / w) };
      const luma = (source, from = null) => {
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const g = c.getContext("2d");
        if (from) g.drawImage(source, 0, 0, from.width, from.height, 0, 0, w, h);
        else g.drawImage(source, 0, 0, w, h);
        return { data: g.getImageData(0, 0, w, h).data, url: c.toDataURL("image/png") };
      };
      const a = luma(video);
      const b = luma(img, crop);
      const top = Math.ceil(((bar + 4) * h) / crop.height);
      let se = 0;
      let n = 0;
      for (let y = top; y < h; y++)
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const ya = 0.299 * a.data[i] + 0.587 * a.data[i + 1] + 0.114 * a.data[i + 2];
          const yb = 0.299 * b.data[i] + 0.587 * b.data[i + 1] + 0.114 * b.data[i + 2];
          se += (ya - yb) ** 2;
          n++;
        }
      return { width: w, height: h, source: `${img.naturalWidth}x${img.naturalHeight}`, psnr: +(10 * Math.log10((255 * 255) / (se / n))).toFixed(2), frame: a.url, reference: b.url };
    },
    { png, bar: TEXT_BAR }
  );
  if (save) {
    writeFileSync(`${save}-viewer.png`, Buffer.from(r.frame.split(",")[1], "base64"));
    writeFileSync(`${save}-source.png`, Buffer.from(r.reference.split(",")[1], "base64"));
  }
  return { width: r.width, height: r.height, source: r.source, psnr: r.psnr };
}

export function screenHelpers(h) {
  const { check, waitFor, qxpWorker } = h;

  /** Opens the sheet, sets the options and opens the browser's picker; the preview shows. */
  async function pick(page, { source = "monitor", preset = "1080p30", hint = "text" } = {}) {
    const sheet = page.locator("[data-call-share-sheet]");
    if (!(await sheet.isVisible().catch(() => false))) await page.locator("[data-call-share]").click();
    await sheet.waitFor({ timeout: 15000 });
    await setOptions(page, { source, preset, hint });
    await page.locator("[data-call-share-pick]").click();
    return waitFor(() => page.evaluate(() => document.querySelector("[data-call-share-preview]")?.videoWidth || 0), "the screen preview", 30000).catch(() => 0);
  }

  async function setOptions(page, options) {
    for (const [attr, value] of [["data-share-source", options.source], ["data-share-preset", options.preset], ["data-share-hint", options.hint]]) {
      if (!value) continue;
      const el = page.locator(`[${attr}="${value}"]`).first();
      if (!(await el.count())) continue;
      await el.click().catch(() => el.check({ force: true }));
    }
  }

  async function screenFrames(page) {
    return (await qxpWorker(page)).evaluate(() => self.__frameProbe().screen);
  }

  /** Clicks Start; returns the time of the click. */
  async function start(page) {
    const t0 = Date.now();
    await page.locator("[data-call-share-start]").click();
    await page.locator("[data-call-sharing]").waitFor({ timeout: 30000 });
    await closeSheet(page);
    return t0;
  }

  async function stop(page) {
    await page.locator("[data-call-share-stop]").first().click();
    await page.locator("[data-call-sharing]").waitFor({ state: "detached", timeout: 30000 });
  }

  /** The viewer's tile decodes (a picture and its clock moving). */
  async function decodes(page, timeout = 60000) {
    return waitFor(
      async () => {
        const a = await viewerStats(page);
        await page.waitForTimeout(700);
        const b = await viewerStats(page);
        return a && b && b.decoded > a.decoded && b.width > 0 ? b : null;
      },
      "the shared screen decoding",
      timeout
    ).catch(() => null);
  }

  /** Every screen frame the viewer received is ciphertext of the sharer's screen transform; none is clear. */
  async function cipherChecks(label, sharer, viewer) {
    const s = await screenFrames(sharer);
    const v = await (await qxpWorker(viewer)).evaluate(() => self.__frameProbe());
    const out = new Set(s.out);
    const plain = new Set(s.in);
    const fromScreen = v.recv.in.filter((x) => out.has(x)).length;
    check(`${label}: the relay forwarded the sharer's screen as ciphertext of its transform`, fromScreen > 30, `${fromScreen} screen ciphertexts received of ${s.out.length} sent`);
    check(`${label}: no clear screen frame reached the viewer from the relay`, v.recv.in.every((x) => !plain.has(x)) && s.out.every((x) => !plain.has(x)));
    const decrypted = v.recv.out.filter((x) => plain.has(x)).length;
    check(`${label}: the viewer decrypts the sharer's screen frames back to the encoder's output`, decrypted > 30, `${decrypted} frames`);
  }

  /** Nothing of the screen leaves while the preview shows (transform and RTP counters), for `ms`. */
  async function previewSendsNothing(label, page, ms = 3000) {
    const before = await screenFrames(page);
    const statsBefore = await senderStats(page);
    await page.waitForTimeout(ms);
    const after = await screenFrames(page);
    const statsAfter = await senderStats(page);
    // With RTX the browser may probe the bandwidth with padding-only packets on any video line (0 payload bytes): counted, not content.
    check(
      `${label}: during the preview no screen frame is encoded or sent (no payload byte, no track on the line)`,
      after.framesIn === 0 && after.framesOut === 0 && statsAfter.frames === 0 && statsAfter.bytes === 0 && statsAfter.trackId === null,
      JSON.stringify({ before: [before.framesIn, before.framesOut, statsBefore.bytes], after: { transformIn: after.framesIn, transformOut: after.framesOut, encoded: statsAfter.frames, payloadBytes: statsAfter.bytes, paddingPackets: statsAfter.packets }, track: statsAfter.trackId })
    );
  }

  return { pick, setOptions, start, stop, decodes, cipherChecks, previewSendsNothing, screenFrames };
}

/** Closes the share sheet if it is open (Done in its live step, Cancel otherwise). */
async function closeSheet(page) {
  const sheet = page.locator("[data-call-share-sheet]");
  if (!(await sheet.isVisible().catch(() => false))) return;
  // The sheet resizes between its steps: let it settle (the click waits for a still button).
  await page.waitForTimeout(700);
  if (!(await sheet.isVisible().catch(() => false))) return;
  await page.locator("[data-call-share-cancel]").first().click({ timeout: 10000 });
  await sheet.waitFor({ state: "hidden", timeout: 15000 }).catch(() => {});
}

/** Starts a video call from a group's header; the members in `answer` take it, the ones in `decline` decline. */
async function ringGroup(caller, answer, decline) {
  await caller.locator('[data-group-header] [data-call-start="video"]').click();
  await caller.locator('[data-call-phase="prejoin"]').waitFor({ timeout: 30000 });
  await caller.locator("[data-call-join]:not([disabled])").waitFor({ timeout: 30000 });
  await caller.locator("[data-call-join]").click();
  for (const page of [...answer, ...decline]) await page.locator('[data-call-phase="incoming"]').waitFor({ timeout: 90000 });
  for (const page of decline) await page.getByRole("button", { name: "Decline" }).click();
  for (const page of answer) await page.locator('[data-call-accept="video"]').click();
  for (const page of [caller, ...answer]) await page.locator('[data-call-phase="active"]').waitFor({ timeout: 120000 });
}

/** A 1:1 video call Alice places and Bob answers. */
async function videoCall(h, alice, bob, first) {
  await h.startCall(alice, "video", { notice: first, dontShowAgain: first });
  await bob.locator('[data-call-phase="incoming"]').waitFor({ timeout: 60000 });
  await bob.locator('[data-call-accept="video"]').click();
  for (const page of [alice, bob]) await page.locator('[data-call-phase="active"]').waitFor({ timeout: 90000 });
}

async function hangUpAll(h, pages) {
  for (const page of pages) {
    if (await page.locator('[data-call-phase="active"] [data-call-hangup]').count()) await page.locator("[data-call-hangup]").first().click().catch(() => {});
  }
  for (const page of pages) if (await page.locator("[data-call-phase]").count()) await h.closeEnded(page).catch(() => {});
}

/** The security and functional checks (no metrics). */
export async function screenSuite(h, { alice, bob, carol }) {
  const { check, waitFor, shoot } = h;
  const s = screenHelpers(h);

  // ---- 1:1 ----
  await videoCall(h, alice, bob, true);
  await waitFor(async () => (await h.rtpStats(bob)).some((r) => /in video pkts=[1-9]/.test(r)), "the camera flowing", 60000);
  await alice.locator("[data-call-share]").click();
  await alice.locator("[data-call-share-sheet]").waitFor({ timeout: 15000 });
  await alice.bringToFront();
  await alice.waitForTimeout(1000);
  const panel = await alice.evaluate(() => {
    const el = document.querySelector("[data-call-share-sheet]")?.closest(".m3-sheet");
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), height: innerHeight, transform: getComputedStyle(el).transform, opacity: getComputedStyle(el).opacity };
  });
  check("1:1: the share sheet slides onto the screen", panel !== null && panel.top < panel.height - 100 && panel.bottom > 0 && panel.opacity !== "0", JSON.stringify(panel));
  await shoot(alice, "e2e-sheet");
  const preview = await s.pick(alice, { source: "monitor", preset: "1080p30", hint: "text" });
  check("1:1: the picked screen shows in our own preview first", preview > 0, `videoWidth ${preview}`);
  await shoot(alice, "e2e-preview");
  // (a) Nothing leaves before Start.
  await s.previewSendsNothing("1:1", alice);
  check("1:1: the viewer has no screen tile before Start", (await bob.locator("[data-call-screen-tile]").count()) === 0);
  // Cancel drops the source and still sends nothing.
  const t0 = await s.start(alice);
  const first = await waitFor(() => bob.evaluate(() => document.querySelector("[data-call-screen-tile] video")?.videoWidth || 0), "the screen tile", 60000).then(() => Date.now() - t0, () => -1);
  const seen = await s.decodes(bob);
  check("1:1: the viewer decodes the shared screen", seen !== null, `${seen?.width}x${seen?.height} @${seen?.fps} fps, first picture ${first} ms after Start`);
  const asked = await alice.evaluate(() => window.__callProbe.displays.at(-1));
  check("1:1: the picker was asked for 1080p30 and the monitor first", asked?.video?.frameRate?.max === 30 && asked?.video?.height?.max === 1080 && asked?.video?.displaySurface === "monitor", JSON.stringify(asked));
  const sent = await senderStats(alice);
  check("1:1: the screen track carries the text hint", sent.contentHint === "detail", String(sent.contentHint));
  await shoot(bob, "e2e-viewer");
  await shoot(alice, "e2e-sharer");
  // (b) Ciphertext only through the relay.
  await alice.waitForTimeout(2000);
  await s.cipherChecks("1:1", alice, bob);

  // Switch the source while sharing: RTP keeps flowing, the track changes.
  const before = await senderStats(alice);
  // "More", then the switch, opens the browser's picker at once; the new source shows in the preview first.
  await alice.locator("[data-call-more]").click();
  await alice.locator("[data-call-share-switch]").click();
  const switched = await waitFor(() => alice.evaluate(() => document.querySelector("[data-call-share-preview]")?.videoWidth || 0), "the new source's preview", 30000).catch(() => 0);
  check("1:1: switching opens the preview of the new source", switched > 0, `videoWidth ${switched}`);
  const flow = [];
  const sampler = (async () => {
    for (let i = 0; i < 40; i++) {
      flow.push((await senderStats(alice)).packets);
      await alice.waitForTimeout(150);
    }
  })();
  const vBefore = await viewerStats(bob);
  await alice.locator("[data-call-share-start]").click();
  await sampler;
  const after = await senderStats(alice);
  const stalls = flow.slice(1).map((p, i) => p - flow[i]);
  let longestStill = 0;
  let run = 0;
  for (const d of stalls) {
    run = d === 0 ? run + 1 : 0;
    longestStill = Math.max(longestStill, run);
  }
  const vAfter = await viewerStats(bob);
  // After Apply the sheet shows its live step; Done closes it.
  await closeSheet(alice);
  check("1:1: the new source replaces the old one (another track)", after.trackId !== null && after.trackId !== before.trackId, `${before.trackId} -> ${after.trackId}`);
  check("1:1: screen RTP keeps flowing through the switch (no pause over 600 ms)", longestStill * 150 <= 600, `longest pause ~${longestStill * 150} ms; packets ${flow[0]} -> ${flow.at(-1)}`);
  check("1:1: the viewer keeps decoding through the switch", vAfter && vBefore && vAfter.decoded > vBefore.decoded + 20, `${vBefore?.decoded} -> ${vAfter?.decoded}`);

  // A preset changed live: the viewer sees another size or frame rate.
  const live = await liveChange(h, s, alice, bob);
  check("1:1: a live change to 720p30 lowers the height at the viewer", live.toHd.height > 0 && live.toHd.height <= 720 && live.start.height > 720, JSON.stringify(live));
  check("1:1: a live change to 1080p60 motion raises the frame rate at the viewer", live.to60.fps > live.toHd.fps + 10, JSON.stringify(live));

  // (e) Stop: the tile leaves and the viewer is told.
  await s.stop(alice);
  const gone = await bob.locator("[data-call-screen-tile]").waitFor({ state: "detached", timeout: 30000 }).then(() => true, () => false);
  const told = await bob.locator("[data-call-screen-ended]").waitFor({ timeout: 30000 }).then(() => true, () => false);
  check("1:1: after Stop the viewer's screen tile leaves and the end is shown", gone && told, `${gone} ${told}`);
  await shoot(bob, "e2e-ended");
  await alice.waitForTimeout(1500);
  const quiet = await senderStats(alice);
  await alice.waitForTimeout(2000);
  check("1:1: after Stop the screen line sends nothing", (await senderStats(alice)).packets === quiet.packets);
  // Cancel at the preview sends nothing either.
  await s.pick(alice, { preset: "720p30" });
  await alice.locator("[data-call-share-cancel]").click();
  await alice.waitForTimeout(2000);
  check("1:1: a cancelled preview sends nothing", (await senderStats(alice)).packets === quiet.packets && (await bob.locator("[data-call-screen-tile]").count()) === 0);
  await hangUpAll(h, [alice, bob]);

  if (!carol) return;
  // ---- group of three ----
  await h.makeGroup(alice, [[bob, "Bob"], [carol, "Carol"]]);
  // (c) Carol declines: Alice shares to Bob only; Carol receives nothing.
  await ringGroup(alice, [bob], [carol]);
  await s.pick(alice, { preset: "1080p30" });
  await s.start(alice);
  const bobSees = await s.decodes(bob);
  check("group: a member in the call decodes the screen", bobSees !== null);
  await alice.waitForTimeout(3000);
  const carolIn = await videoBytesIn(carol);
  check("group: a member who did not join receives no screen (no tile, no media connection, 0 video bytes)", (await carol.locator("[data-call-screen-tile]").count()) === 0 && carolIn.bytes === 0, JSON.stringify(carolIn));
  await s.cipherChecks("group (2 of 3)", alice, bob);
  await s.stop(alice);
  await hangUpAll(h, [alice, bob, carol]);
  await bob.waitForTimeout(3000);

  // All three in the call; Bob shares; Alice and Carol decode.
  await ringGroup(alice, [bob, carol], []);
  await s.pick(bob, { preset: "720p30", hint: "motion" });
  await s.previewSendsNothing("group", bob);
  await s.start(bob);
  const both = await Promise.all([alice, carol].map((p) => s.decodes(p)));
  check("group: both others decode the shared screen", both.every((x) => x !== null), both.map((x) => (x ? `${x.width}x${x.height}` : "none")).join(" "));
  await shoot(carol, "e2e-group-viewer");
  await s.cipherChecks("group (Alice)", bob, alice);
  await s.cipherChecks("group (Carol)", bob, carol);
  await s.stop(bob);
  const ended = await Promise.all([alice, carol].map((p) => p.locator("[data-call-screen-ended]").waitFor({ timeout: 30000 }).then(() => true, () => false)));
  const tiles = await Promise.all([alice, carol].map((p) => p.locator("[data-call-screen-tile]").count()));
  check("group: after Stop both others lose the tile and are told", ended.every(Boolean) && tiles.every((n) => n === 0), `${ended} ${tiles}`);
  await hangUpAll(h, [alice, bob, carol]);
}

/** 1080p30 text -> 720p30 text -> 1080p60 motion, live; the viewer's size and rate after each. */
async function liveChange(h, s, sharer, viewer) {
  const settle = async () => {
    await sharer.waitForTimeout(6000);
    const a = await viewerStats(viewer);
    const sent = await senderStats(sharer);
    const track = await sharer.evaluate(() => {
      const pc = window.__callProbe.connections.find((c) => c.connectionState !== "closed");
      const st = pc?.getTransceivers()[2]?.sender.track?.getSettings();
      return st ? { height: st.height, frameRate: st.frameRate } : null;
    });
    return { width: a?.width ?? 0, height: a?.height ?? 0, fps: Math.round(a?.fps ?? 0), sentFps: Math.round(sent.fps), limit: sent.limit, track };
  };
  const startState = await settle();
  const change = async (options) => {
    await sharer.locator("[data-call-more]").click();
    await sharer.locator("[data-call-share-settings]").click();
    await sharer.locator("[data-call-share-sheet]").waitFor({ timeout: 15000 });
    // The live step applies each choice at once; Done closes it.
    await s.setOptions(sharer, options);
    await closeSheet(sharer);
    return settle();
  };
  const toHd = await change({ preset: "720p30", hint: "text" });
  const to60 = await change({ preset: "1080p60", hint: "motion" });
  return { start: startState, toHd, to60 };
}

/** Measures every preset of QXP_E2E_PRESETS on a 1:1 call, sharer and viewer in their own browsers. */
export async function screenMetrics(h, { alice, bob, alicePid, bobPid, out, environment, textTab = null, shots = "" }) {
  const presets = (process.env.QXP_E2E_PRESETS || "720p30:text,1080p30:text,1080p60:motion,1440p60:motion,native:text").split(",").map((p) => {
    const [preset, hint] = p.split(":");
    return { preset, hint: hint || "text" };
  });
  const seconds = Number(process.env.QXP_E2E_SECONDS || 30);
  const s = screenHelpers(h);
  const hz = 100;
  await videoCall(h, alice, bob, true);
  await h.waitFor(async () => (await h.rtpStats(bob)).some((r) => /in video pkts=[1-9]/.test(r)), "the camera flowing", 60000);
  // The viewer's camera off: a shaped uplink then carries the sharer's media alone (the sharer keeps hers).
  await bob.locator("[data-call-camera]").click();
  const results = [];
  for (const { preset, hint } of presets) {
    const row = { preset, hint, samples: [] };
    try {
      // The sheet moves on animation frames: its page in front while it is used.
      await alice.bringToFront();
      await s.pick(alice, { source: textTab ? "browser" : "monitor", preset, hint });
      await watchFrames(bob);
      const t0 = await s.start(alice);
      // The shared tab in front: a page behind another one paints (and is captured) far less often.
      await textTab?.bringToFront();
      await h.waitFor(async () => (await readWatch(bob))?.first, "the first screen frame", 60000);
      row.firstFrameMs = (await readWatch(bob)).first - t0;
      let prevV = await viewerStats(bob);
      let prevS = await senderStats(alice);
      let prevCpu = [treeTicks(alicePid), treeTicks(bobPid)];
      let prevT = Date.now();
      const v0 = prevV;
      const w0 = await readWatch(bob);
      for (let i = 0; i < seconds; i++) {
        await bob.waitForTimeout(1000);
        const [v, snd] = await Promise.all([viewerStats(bob), senderStats(alice)]);
        const cpu = [treeTicks(alicePid), treeTicks(bobPid)];
        const dt = (Date.now() - prevT) / 1000;
        row.samples.push({
          t: i + 1,
          width: v?.width ?? 0,
          height: v?.height ?? 0,
          fps: v?.fps ?? 0,
          kbps: v && prevV ? Math.round(((v.bytes - prevV.bytes) * 8) / 1000 / dt) : 0,
          sendKbps: Math.round(((snd.bytes - prevS.bytes) * 8) / 1000 / dt),
          sendWidth: snd.width,
          sendHeight: snd.height,
          sendFps: snd.fps,
          limit: snd.limit,
          estimateKbps: Math.round(snd.estimate / 1000),
          rttMs: snd.rtt ?? null,
          targetKbps: Math.round(snd.target / 1000),
          lost: v?.lost ?? 0,
          freezes: v?.freezes ?? 0,
          cpuSharer: Math.round(((cpu[0] - prevCpu[0]) / hz / dt) * 100),
          cpuViewer: Math.round(((cpu[1] - prevCpu[1]) / hz / dt) * 100),
          // The machine's 1-minute load: a shared build server is not always idle.
          load: +loadavg()[0].toFixed(1)
        });
        prevV = v;
        prevS = snd;
        prevCpu = cpu;
        prevT = Date.now();
      }
      const w1 = await readWatch(bob);
      const sm = row.samples;
      if (textTab) row.readability = await readability(textTab, bob, shots ? `${shots}/text-${environment.profile}-${preset}` : "").catch((e) => ({ error: e.message }));
      row.summary = {
        resolution: `${median(sm.map((x) => x.width))}x${median(sm.map((x) => x.height))}`,
        sentResolution: `${median(sm.map((x) => x.sendWidth))}x${median(sm.map((x) => x.sendHeight))}`,
        fps: median(sm.map((x) => x.fps)),
        minFps: Math.min(...sm.slice(2).map((x) => x.fps)),
        kbps: Math.round(sm.reduce((a, x) => a + x.kbps, 0) / sm.length),
        freezeCount: (prevV?.freezes ?? 0) - (v0?.freezes ?? 0),
        freezeSeconds: +((prevV?.freezeSeconds ?? 0) - (v0?.freezeSeconds ?? 0)).toFixed(2),
        longestGapMs: w1?.maxGap ?? null,
        gapsOver2s: (w1?.gaps2s ?? 0) - (w0?.gaps2s ?? 0),
        lost: (prevV?.lost ?? 0) - (v0?.lost ?? 0),
        viewerNacks: (prevV?.nacks ?? 0) - (v0?.nacks ?? 0),
        viewerPlis: (prevV?.plis ?? 0) - (v0?.plis ?? 0),
        keyframesDecoded: (prevV?.keyframes ?? 0) - (v0?.keyframes ?? 0),
        senderNacksIn: prevS.nacks,
        senderPlisIn: prevS.plis,
        senderResent: prevS.resent,
        keyframesEncoded: prevS.keyframes,
        firstFrameMs: row.firstFrameMs,
        limits: [...new Set(sm.map((x) => x.limit))],
        lastLimitDurations: prevS.limitDurations,
        encoder: prevS.encoder,
        rttMs: median(sm.map((x) => x.rttMs)),
        minEstimateKbps: Math.min(...sm.map((x) => x.estimateKbps).filter((x) => x > 0)),
        lastTargetKbps: sm.at(-1)?.targetKbps,
        tiers: await alice.evaluate((t) => window.__callProbe.screenTiers.filter((x) => x.at >= t).map((x) => x.tier), t0),
        cpuSharer: median(sm.map((x) => x.cpuSharer)),
        cpuViewer: median(sm.map((x) => x.cpuViewer)),
        load: median(sm.map((x) => x.load)),
        psnr: row.readability?.psnr ?? null
      };
      console.log(`metrics ${preset} ${hint}: ${JSON.stringify(row.summary)}`);
      await alice.bringToFront();
      await s.stop(alice);
      await bob.locator("[data-call-screen-tile]").waitFor({ state: "detached", timeout: 30000 }).catch(() => {});
      await alice.waitForTimeout(2000);
    } catch (error) {
      row.error = error instanceof Error ? error.message : String(error);
      console.log(`metrics ${preset} ${hint}: FAILED ${row.error}`);
      if (await alice.locator("[data-call-sharing]").count()) await s.stop(alice).catch(() => {});
      if (await alice.locator("[data-call-share-cancel]").isVisible().catch(() => false)) await alice.locator("[data-call-share-cancel]").click().catch(() => {});
    }
    results.push(row);
    writeFileSync(out, JSON.stringify({ environment, results }, null, 2));
  }
  h.check("metrics: every preset measured", results.every((r) => r.summary), results.filter((r) => !r.summary).map((r) => `${r.preset}: ${r.error}`).join("; "));
  await hangUpAll(h, [alice, bob]);
}

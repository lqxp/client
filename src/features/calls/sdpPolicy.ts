/**
 * What our SDP may say about the media of a call, applied to
 * the offer sent to the relay and to the relay's answer before the browser
 * takes it (the answer's Opus parameters configure our encoder):
 * - Opus speech at a constant 24 kbit/s with DTX (`cbr=1;usedtx=1`, RFC 7587):
 *   frame sizes say nothing about speech content; the relay and network see
 *   when each anonymous connection speaks (RFC 6562 recommends CBR).
 *   Firefox ignores `cbr=1`: there the padding to `AUDIO_SLOT` alone keeps
 *   every packet the same size;
 * - no RFC 6464 audio level, which shows who speaks packet by packet;
 * - in our offer, relay candidates only, so no local address reaches the
 *   relay. The relay's answer names the relay's own address: kept.
 */

export const AUDIO_LEVEL_URIS = ["urn:ietf:params:rtp-hdrext:ssrc-audio-level", "urn:ietf:params:rtp-hdrext:csrc-audio-level"];
/**
 * Header extensions our offer keeps: the relay needs the mid and the
 * simulcast stream ids, and the bandwidth estimate needs the send time and
 * transport-wide feedback. The others only cost bytes in an offer that
 * must stay within the relay's 12 000 bytes (a group call repeats every
 * line on every receive slot), and say more about the sender than needed.
 */
export const KEPT_EXTENSIONS = [
  "urn:ietf:params:rtp-hdrext:sdes:mid",
  "urn:ietf:params:rtp-hdrext:sdes:rtp-stream-id",
  "urn:ietf:params:rtp-hdrext:sdes:repaired-rtp-stream-id",
  "http://www.webrtc.org/experiments/rtp-hdrext/abs-send-time",
  "http://www.ietf.org/id/draft-holmer-rmcat-transport-wide-cc-extensions-01"
];
/** Opus bit rate of calls (bit/s). */
export const OPUS_BITRATE = 24_000;
const OPUS_PARAMS: Readonly<Record<string, string>> = {
  cbr: "1",
  usedtx: "1",
  maxaveragebitrate: String(OPUS_BITRATE),
  stereo: "0",
  useinbandfec: "0"
};

function lines(sdp: string): string[] {
  return sdp.split(/\r\n|\n/).filter((l) => l !== "");
}

function opusPayloadTypes(all: readonly string[]): Set<string> {
  const types = new Set<string>();
  for (const l of all) {
    const m = /^a=rtpmap:(\d+) opus\/48000/i.exec(l);
    if (m?.[1]) types.add(m[1]);
  }
  return types;
}

function withOpusParams(line: string): string {
  const space = line.indexOf(" ");
  const params = new Map<string, string>();
  for (const part of line.slice(space + 1).split(";")) {
    const [key, value] = part.split("=");
    if (key) params.set(key.trim(), (value ?? "").trim());
  }
  for (const [key, value] of Object.entries(OPUS_PARAMS)) params.set(key, value);
  return `${line.slice(0, space)} ${[...params].map(([k, v]) => `${k}=${v}`).join(";")}`;
}

function isRelayCandidate(line: string): boolean {
  const words = line.split(" ");
  return words[words.indexOf("typ") + 1] === "relay";
}

/** The SDP with the policy applied; in an offer, candidate lines that are not relay are removed. */
export function applyPolicy(sdp: string, kind: "offer" | "answer"): string {
  const all = lines(sdp);
  const opus = opusPayloadTypes(all);
  const out: string[] = [];
  for (const line of all) {
    if (line.startsWith("a=extmap:") && AUDIO_LEVEL_URIS.some((u) => line.includes(u))) continue;
    if (kind === "offer" && line.startsWith("a=candidate:") && !isRelayCandidate(line)) continue;
    if (kind === "offer" && line.startsWith("a=extmap:") && !KEPT_EXTENSIONS.some((u) => line.endsWith(` ${u}`))) continue;
    if (kind === "offer" && (line.startsWith("a=rtcp:") || / goog-remb$/.test(line))) continue;
    const fmtp = /^a=fmtp:(\d+) /.exec(line);
    out.push(fmtp?.[1] && opus.has(fmtp[1]) ? withOpusParams(line) : line);
  }
  // An Opus payload type without an fmtp line gets one.
  for (const pt of opus) {
    if (out.some((l) => l.startsWith(`a=fmtp:${pt} `))) continue;
    const at = out.findIndex((l) => l.startsWith(`a=rtpmap:${pt} `));
    out.splice(at + 1, 0, withOpusParams(`a=fmtp:${pt} minptime=10`));
  }
  return `${out.join("\r\n")}\r\n`;
}

/** What breaks the policy in `sdp` (empty when it holds). */
export function policyProblems(sdp: string): string[] {
  const all = lines(sdp);
  const problems: string[] = [];
  if (all.some((l) => l.startsWith("a=extmap:") && AUDIO_LEVEL_URIS.some((u) => l.includes(u)))) problems.push("audio level extension");
  if (all.some((l) => l.startsWith("a=candidate:") && !isRelayCandidate(l))) problems.push("non-relay candidate");
  for (const pt of opusPayloadTypes(all)) {
    const fmtp = all.find((l) => l.startsWith(`a=fmtp:${pt} `)) ?? "";
    if (!/[ ;]cbr=1(;|$)/.test(fmtp)) problems.push(`opus ${pt} without cbr=1`);
    if (!/[ ;]usedtx=1(;|$)/.test(fmtp)) problems.push(`opus ${pt} without usedtx=1`);
  }
  return problems;
}

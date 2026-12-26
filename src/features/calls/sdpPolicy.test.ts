import { describe, expect, test } from "bun:test";
import { applyPolicy, policyProblems } from "./sdpPolicy";

// Trimmed from a Chromium offer: Opus with in-band FEC, the audio-level
// extension, and one candidate of each type.
const OFFER = [
  "v=0",
  "m=audio 9 UDP/TLS/RTP/SAVPF 111 63",
  "a=extmap:1 urn:ietf:params:rtp-hdrext:ssrc-audio-level",
  "a=extmap:4 urn:ietf:params:rtp-hdrext:sdes:mid",
  "a=rtpmap:111 opus/48000/2",
  "a=fmtp:111 minptime=10;useinbandfec=1;usedtx=1",
  "a=rtpmap:63 red/48000/2",
  "a=candidate:1 1 udp 2113937151 192.0.2.10 50000 typ host",
  "a=candidate:2 1 udp 1677729535 198.51.100.7 50001 typ srflx raddr 0.0.0.0 rport 0",
  "a=candidate:3 1 udp 33562623 203.0.113.5 3478 typ relay raddr 0.0.0.0 rport 0",
  "m=video 9 UDP/TLS/RTP/SAVPF 98",
  "a=rtpmap:98 VP9/90000",
  "a=extmap:9 urn:ietf:params:rtp-hdrext:csrc-audio-level",
  ""
].join("\r\n");

describe("SDP policy", () => {
  test("an offer without CBR or relay-only candidates breaks the rules", () => {
    expect(policyProblems(OFFER).sort()).toEqual(["audio level extension", "non-relay candidate", "opus 111 without cbr=1"].sort());
  });

  test("an offer that turns DTX off breaks the rules until the policy is applied", () => {
    const offer = OFFER.replace("usedtx=1", "usedtx=0");
    expect(policyProblems(offer)).toContain("opus 111 without usedtx=1");
    expect(policyProblems(applyPolicy(offer, "offer"))).toEqual([]);
  });

  test("the policy leaves CBR Opus with DTX, no audio level and relay candidates only", () => {
    const sdp = applyPolicy(OFFER, "offer");
    expect(policyProblems(sdp)).toEqual([]);
    expect(sdp).toContain("a=fmtp:111 minptime=10;useinbandfec=0;usedtx=1;cbr=1;maxaveragebitrate=24000;stereo=0\r\n");
    expect(sdp).not.toContain("audio-level");
    expect(sdp).not.toContain("typ host");
    expect(sdp).not.toContain("typ srflx");
    expect(sdp).toContain("typ relay");
    expect(sdp).toContain("a=extmap:4 urn:ietf:params:rtp-hdrext:sdes:mid");
    expect(sdp).toContain("a=rtpmap:98 VP9/90000");
    expect(applyPolicy(sdp, "offer")).toBe(sdp);
  });

  test("the relay's own address in its answer is kept", () => {
    const answer = applyPolicy(OFFER.replace(/a=candidate:[^\r]*typ (srflx|relay)[^\r]*\r\n/g, ""), "answer");
    expect(answer).toContain("a=candidate:1 1 udp 2113937151 192.0.2.10 50000 typ host");
    expect(answer).not.toContain("audio-level");
  });

  test("an Opus payload type without fmtp gets one right after its rtpmap", () => {
    const sdp = applyPolicy("v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 109\r\na=rtpmap:109 opus/48000/2\r\na=sendonly\r\n", "answer");
    expect(sdp.split("\r\n").slice(2, 4)).toEqual(["a=rtpmap:109 opus/48000/2", "a=fmtp:109 minptime=10;cbr=1;usedtx=1;maxaveragebitrate=24000;stereo=0;useinbandfec=0"]);
    expect(policyProblems(sdp)).toEqual([]);
  });

  test("an offer keeps only the header extensions the relay and the estimate use", () => {
    const offer = [
      "m=video 9 UDP/TLS/RTP/SAVPF 98",
      "a=rtcp:9 IN IP4 0.0.0.0",
      "a=extmap:14 urn:ietf:params:rtp-hdrext:toffset",
      "a=extmap:4 urn:ietf:params:rtp-hdrext:sdes:mid",
      "a=extmap:3 http://www.ietf.org/id/draft-holmer-rmcat-transport-wide-cc-extensions-01",
      "a=extmap:8 http://www.webrtc.org/experiments/rtp-hdrext/color-space",
      "a=rtcp-fb:98 goog-remb",
      "a=rtcp-fb:98 transport-cc"
    ].join("\r\n");
    const out = applyPolicy(offer, "offer");
    expect(out).toContain("sdes:mid");
    expect(out).toContain("transport-wide-cc");
    expect(out).toContain("a=rtcp-fb:98 transport-cc");
    for (const gone of ["toffset", "color-space", "goog-remb", "a=rtcp:9"]) expect(out).not.toContain(gone);
    // An answer is taken as the relay wrote it.
    expect(applyPolicy(offer, "answer")).toContain("toffset");
  });
});

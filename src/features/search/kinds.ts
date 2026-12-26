import { description, link, mic, photoLibrary } from "@/ui/icons/symbols";
import type { SharedMediaKind } from "@/qxp2/protocol";

export const KIND_ICONS = { media: photoLibrary, files: description, links: link, voice: mic } satisfies Record<SharedMediaKind, unknown>;

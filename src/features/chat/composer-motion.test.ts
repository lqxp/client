// The microphone and send share one slot, so they cross in place (motion-pop),
// and the lifting copy of sent text never renders before a send.
// Run: bun test src/features/chat/composer-motion.test.ts
import "../../test-shim";
import { renderComponent } from "../../test-vue";
import { expect, test } from "bun:test";

async function render(modelValue: string): Promise<string> {
  const { default: ComposerBar } = await import("./ComposerBar.vue");
  return renderComponent(ComposerBar, { modelValue, maxBytes: 4096, label: "Message", voice: true });
}

test("one slot for mic and send, no lifting text before a send", async () => {
  for (const html of [await render(""), await render("hi")]) {
    expect(html).toMatch(/class="composer__send-slot"><button[^>]*class="[^"]*composer__send/);
    expect(html).not.toContain("composer__leaving");
  }
});

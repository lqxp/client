// The typing line carries the dots' wave class (motion.css), hidden from screen readers.
// Run: bun test src/features/chat/typing-dots.test.ts
import "../../test-shim";
import { renderComponent } from "../../test-vue";
import { expect, test } from "bun:test";

test("the typing line's dots take the wave", async () => {
  const { default: MessageList } = await import("./MessageList.vue");
  const html = await renderComponent(MessageList, { messages: [], label: "Ana", typing: "Ana is typing" });
  expect(html).toMatch(/class="feed__dots motion-typing" aria-hidden="true"><i><\/i><i><\/i><i><\/i>/);
});

// chat-quote: the small "Answer" button a chat opens over a selection in an answer
// (chat/main.js selected), or another mod opens over a selection of its own (a file editor:
// props `from`, its file and lines, and `lang`, for a code block). A click hands the selection to that chat as a quote,
// through shared state (chat/quote.js QUOTES; mods can't import each other), and
// tells the shown chats to take it at once (`chat.quotes`). A click beside it,
// or Esc, closes it and nothing is quoted.

import { View, div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { closeOverlay, props, run, setShared, shared, theme } from "herdr";

const QUOTES = "herdr-chat.quotes";
const STALE_MS = 10 * 60 * 1000;

export default class ChatQuote extends View {
  answer() {
    const p = props() ?? {};
    if (p.text) {
      const now = Date.now();
      const list = (Array.isArray(shared(QUOTES)) ? shared(QUOTES) : []).filter((q) => now - (q?.at ?? 0) < STALE_MS);
      setShared(QUOTES, [...list, { id: `q${now.toString(36)}`, chat: p.chat ?? null, space: p.space ?? null, text: p.text, from: p.from ?? null, lang: p.lang ?? null, at: now }]);
      run("chat.quotes");
    }
    closeOverlay(p.overlay);
  }

  render() {
    const t = theme();
    return h_flex().id("chat-quote").size_full().items_center().justify_center()
      .child(h_flex().id("chat-quote-answer").h(28).px(10).gap(6).items_center().rounded(8)
        // The background stays opaque on hover (theme hover colors are translucent): the border and text light up.
        .bg(t.popover ?? t.surface).border_1().border_color(t.border).text_size(12.5).text_color(t.foreground)
        .cursor_pointer().hover((s) => s.border_color(t.accent).text_color(t.accent))
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click(() => this.answer())
        .child(svg("mods/chat/icons/quote.svg").size(12).flex_none().text_color(t.accent))
        .child(div().child("Answer")));
  }
}

// Quotes into the composer, handed over through shared state by other mods: the
// chat-quote button (a selection in an answer, for one chat) and chat-menu's Quote
// in chat (a terminal's selection, for the chats of its space).

import { setShared, shared } from "herdr";

/** Shared state: [{id, chat?, space, text, from?, lang?, at}], quotes waiting for chat `chat`, else for a chat in `space`.
 *  `lang`: the text is code (a file's), sent as a fenced block in that language. */
export const QUOTES = "herdr-chat.quotes";

/** A quote as Markdown: a "From …:" line when it says where it's from, then each line behind "> "
 *  (code: a fenced block, its indentation kept), and an empty line for the note. */
export function quoteMarkdown(text, from, lang = null) {
  const where = from ? `From \`${from.replace(/`/g, "")}\`:\n` : "";
  if (lang != null) {
    const code = String(text ?? "").replace(/\s+$/, "");
    const fence = "`".repeat(Math.max(3, ...[...code.matchAll(/`+/g)].map((m) => m[0].length + 1)));
    return `${where}${fence}${lang === "txt" ? "" : lang}\n${code}\n${fence}\n\n`;
  }
  const body = String(text ?? "").replace(/\s+$/, "").split("\n").map((l) => (l.trim() ? `> ${l}` : ">")).join("\n");
  return `${where}${body}\n\n`;
}

/**
 * The quotes waiting for this chat, taken out of shared state: those for it by id,
 * and those for its space. A space's quote goes to the chat the person sees at
 * once, to another chat in that space only after `wait` ms.
 */
export function takeQuotes(chat, space, shown, wait = 1200) {
  const list = shared(QUOTES);
  if (!Array.isArray(list) || !list.length) return [];
  const now = Date.now();
  const mine = list.filter((q) => (q?.chat ? q.chat === chat
    : Boolean(space) && q?.space === space && (shown || now - (q.at ?? 0) > wait)));
  if (mine.length) setShared(QUOTES, list.filter((q) => !mine.includes(q)));
  return mine;
}

// The composer's Vim keys (herdr-app/mods/chat/vim.js): the same file is herdr-powertools' file-editor's.
// `run(text, cursor, keys)` presses the keys one by one; in insert mode a key that types a
// character is typed into the text, as the field would.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as vim from "../../herdr-app/mods/chat/vim.js";

type Mode = "normal" | "insert" | "visual" | "visual-line";

function run(text: string, cursor: number, keys: string[], { mode = "normal" as Mode, scroll = false } = {}) {
  let s = vim.create(mode);
  s.cursor = cursor;
  s.shown = vim.selection(s, text);
  let sel = s.shown;
  let action: unknown = null;
  for (const k of keys) {
    const r = vim.press(s, text, sel, k, { scroll });
    ({ state: s, text, sel, action } = r);
    if (!r.handled && s.mode === "insert" && k.length === 1) {
      text = text.slice(0, sel.start) + k + text.slice(sel.end);
      sel = { start: sel.start + 1, end: sel.start + 1 };
    }
  }
  return { text, cursor: s.cursor, mode: s.mode, register: s.register.text, sel, action, label: vim.label(s) };
}

test("vim: motions", () => {
  assert.equal(run("foo bar baz", 0, ["w"]).cursor, 4);
  assert.equal(run("foo bar baz", 0, ["2", "w"]).cursor, 8);
  assert.equal(run("foo.bar baz", 0, ["w"]).cursor, 3, "punctuation is a word of its own");
  assert.equal(run("foo.bar baz", 0, ["W"]).cursor, 8);
  assert.equal(run("abc def", 0, ["e"]).cursor, 2);
  assert.equal(run("abc def", 6, ["b"]).cursor, 4);
  assert.equal(run("a.b c", 4, ["B"]).cursor, 0);
  assert.equal(run("a\n\nb", 0, ["w"]).cursor, 2, "an empty line is a word");
  assert.equal(run("  hello", 6, ["0"]).cursor, 0);
  assert.equal(run("  hello", 6, ["^"]).cursor, 2);
  assert.equal(run("hello world", 0, ["$"]).cursor, 10);
  assert.equal(run("abc\ndefgh\nij", 7, ["k"]).cursor, 2, "k keeps the column, or the line's last character");
  assert.equal(run("abcdef\nab\nabcdef", 4, ["j", "j"]).cursor, 14, "j keeps the column it began with");
  assert.equal(run("abc\ndefgh\nij", 1, ["G"]).cursor, 10);
  assert.equal(run("abc\ndefgh\nij", 11, ["g", "g"]).cursor, 0);
  assert.equal(run("a\nb\nc", 0, ["3", "G"]).cursor, 4);
  assert.equal(run("abc", 0, ["l", "l", "l", "l"]).cursor, 2, "l stops at the last character");
  assert.equal(run("abc\nd", 2, ["h", "h", "h"]).cursor, 0);
});

test("vim: f t F T and ; ,", () => {
  assert.equal(run("hello world", 0, ["f", "o"]).cursor, 4);
  assert.equal(run("hello world", 0, ["f", "o", ";"]).cursor, 7);
  assert.equal(run("hello world", 0, ["f", "o", ";", ","]).cursor, 4);
  assert.equal(run("hello world", 0, ["t", "o"]).cursor, 3);
  assert.equal(run("hello world", 0, ["t", "o", ";"]).cursor, 6, "; after t goes to the next one");
  assert.equal(run("hello world", 10, ["F", "o"]).cursor, 7);
  assert.equal(run("hello world", 10, ["T", "o"]).cursor, 8);
  assert.equal(run("hello\nworld", 0, ["f", "w"]).cursor, 0, "f stays on its line");
});

test("vim: operators with motions, doubled, and counts", () => {
  assert.equal(run("foo bar baz", 0, ["d", "w"]).text, "bar baz");
  assert.equal(run("foo bar baz", 0, ["d", "2", "w"]).text, "baz");
  assert.equal(run("foo bar baz", 0, ["2", "d", "w"]).text, "baz");
  assert.equal(run("foo bar\nbaz", 4, ["d", "w"]).text, "foo \nbaz", "dw keeps the line break");
  assert.equal(run("abc def", 4, ["d", "b"]).text, "def");
  assert.equal(run("abc def", 0, ["d", "e"]).text, " def");
  assert.equal(run("hello world", 2, ["d", "$"]).text, "he");
  assert.equal(run("hello world", 0, ["d", "t", "w"]).text, "world");
  assert.equal(run("hello world", 0, ["d", "f", "o"]).text, " world");
  const dd = run("a\nb\nc\nd", 2, ["d", "d"]);
  assert.deepEqual([dd.text, dd.cursor, dd.register], ["a\nc\nd", 2, "b\n"]);
  assert.equal(run("a\nb\nc\nd", 2, ["2", "d", "d"]).text, "a\nd");
  assert.equal(run("a\nb\nc\nd", 6, ["d", "d"]).text, "a\nb\nc", "the last line takes the line break before it");
  assert.equal(run("a\nb\nc", 0, ["d", "j"]).text, "c");
  assert.equal(run("a\nb\nc", 4, ["d", "k"]).text, "a");
  assert.equal(run("a\nb\nc", 0, ["d", "G"]).text, "");
  const cw = run("foo bar baz", 0, ["c", "w", "X", "esc"]);
  assert.deepEqual([cw.text, cw.mode], ["X bar baz", "normal"], "cw on a word is ce");
  assert.equal(run("  foo\nbar", 3, ["c", "c", "x", "esc"]).text, "  x\nbar", "cc keeps the indent");
  const yw = run("abc def", 0, ["y", "w"]);
  assert.deepEqual([yw.text, yw.register, yw.cursor], ["abc def", "abc ", 0]);
});

test("vim: text objects", () => {
  assert.equal(run("abc def", 5, ["d", "i", "w"]).text, "abc ");
  assert.equal(run("abc def ghi", 4, ["d", "a", "w"]).text, "abc ghi");
  assert.equal(run("x = (a, (b))", 6, ["c", "i", "(", "z", "esc"]).text, "x = (z)");
  assert.equal(run("x = (a, b)", 6, ["d", "a", "b"]).text, "x = ");
  assert.equal(run('say "hi there" ok', 1, ["d", "i", '"']).text, 'say "" ok', "the next quotes on the line");
  assert.equal(run('say "hi" ok', 6, ["d", "a", '"']).text, "say  ok");
  assert.equal(run("f() {\n  x\n}", 6, ["d", "i", "{"]).text, "f() {\n}", "a block's lines, not its brackets' line breaks");
});

test("vim: x X D C Y s S r J ~", () => {
  assert.equal(run("abc", 1, ["x"]).text, "ac");
  assert.equal(run("abc", 0, ["2", "x"]).text, "c");
  assert.equal(run("abc", 2, ["x"]).cursor, 1, "x at the end leaves the cursor on the new last character");
  assert.equal(run("abc", 2, ["X"]).text, "ac");
  assert.equal(run("abc def", 2, ["D"]).text, "ab");
  assert.deepEqual(run("abc def", 2, ["C"]).mode, "insert");
  assert.equal(run("a\nb", 0, ["Y", "p"]).text, "a\na\nb");
  assert.equal(run("abc", 1, ["s", "z", "esc"]).text, "azc");
  assert.equal(run("  abc\nd", 3, ["S", "z", "esc"]).text, "  z\nd");
  assert.equal(run("abc", 1, ["r", "z"]).text, "azc");
  assert.equal(run("abc", 0, ["2", "r", "z"]).text, "zzc");
  assert.equal(run("abc", 2, ["2", "r", "z"]).text, "abc", "r past the line's end does nothing");
  const j = run("a\n  b\nc", 0, ["J"]);
  assert.deepEqual([j.text, j.cursor], ["a b\nc", 1]);
  assert.equal(run("a\nb\nc\nd", 0, ["3", "J"]).text, "a b c\nd");
  assert.equal(run("f(\n)", 0, ["J"]).text, "f()", "no space before a )");
  assert.equal(run("abc", 0, ["~", "~"]).text, "ABc");
});

test("vim: p and P, charwise and linewise", () => {
  assert.equal(run("abc def", 0, ["y", "w", "P"]).text, "abc abc def");
  assert.equal(run("ab", 0, ["x", "p"]).text, "ba");
  assert.equal(run("ab", 0, ["x", "2", "p"]).text, "baa");
  assert.equal(run("a\nb\nc", 2, ["y", "y", "P"]).text, "a\nb\nb\nc");
  const p = run("a\nb", 2, ["y", "y", "p"]);
  assert.deepEqual([p.text, p.cursor], ["a\nb\nb", 4], "p after the last line");
});

test("vim: insert commands and Esc", () => {
  const i = run("abc", 1, ["i", "X", "esc"]);
  assert.deepEqual([i.text, i.cursor, i.mode], ["aXbc", 1, "normal"], "Esc steps back onto the last typed character");
  assert.equal(run("abc", 1, ["a", "X", "esc"]).text, "abXc");
  assert.equal(run("  abc", 4, ["I", "X", "esc"]).text, "  Xabc");
  assert.equal(run("abc", 0, ["A", "d", "esc"]).text, "abcd");
  assert.equal(run("  abc", 3, ["o", "x", "esc"]).text, "  abc\n  x", "o keeps the indent");
  assert.equal(run("  abc", 3, ["O", "x", "esc"]).text, "  x\n  abc");
  assert.equal(run("abc", 1, ["i", "ctrl-["]).mode, "normal", "Ctrl+[ is Esc");
  const esc = run("abc", 1, ["esc"]);
  assert.deepEqual([esc.action, esc.mode], ["escape", "normal"], "Esc in normal mode is the app's");
  assert.equal(run("abc", 1, ["d", "esc"]).action, null, "Esc with a command pending only drops it");
  assert.equal(run("abc", 1, ["d", "esc", "x"]).text, "ac");
});

test("vim: undo, redo and repeat", () => {
  assert.equal(run("one two", 0, ["x", "u"]).text, "one two");
  assert.equal(run("one two", 0, ["x", "x", "2", "u"]).text, "one two");
  assert.equal(run("one two", 0, ["x", "u", "ctrl-r"]).text, "ne two");
  assert.equal(run("one", 0, ["i", "a", "b", "esc", "u"]).text, "one", "an insert is one undo step");
  assert.equal(run("one", 0, ["i", "esc", "x", "u", "u"]).text, "one", "an insert that typed nothing is none");
  assert.equal(run("one two three", 0, ["d", "w", "."]).text, "three");
  assert.equal(run("a b c d e", 0, ["d", "w", "2", "."]).text, "d e", "a count replaces the change's");
  assert.equal(run("one two three", 0, ["c", "w", "1", "esc", "w", "."]).text, "1 1 three", "the typed text comes again");
  assert.equal(run("abc", 0, ["x", "y", "l", "."]).text, "c", "a yank is no change");
});

test("vim: visual and visual-line", () => {
  const v = run("abcdef", 1, ["v", "l", "l"]);
  assert.deepEqual([v.sel, v.label], [{ start: 1, end: 4 }, "VISUAL"]);
  assert.deepEqual(run("abcdef", 3, ["v", "h", "h"]).sel, { start: 1, end: 4 }, "the anchor stays in the selection");
  assert.equal(run("abc", 0, ["v", "l", "d"]).text, "c");
  const y = run("abc def", 4, ["v", "e", "y"]);
  assert.deepEqual([y.register, y.mode, y.cursor], ["def", "normal", 4]);
  assert.equal(run("abc def", 0, ["v", "e", "c", "X", "esc"]).text, "X def");
  assert.equal(run("abc", 0, ["v", "l", "~"]).text, "ABc");
  assert.equal(run("abc", 0, ["v", "l", "r", "x"]).text, "xxc");
  assert.equal(run("ab cd", 0, ["y", "w", "w", "v", "l", "p"]).text, "ab ab ");
  const line = run("a\nb\nc", 0, ["V", "j"]);
  assert.deepEqual([line.sel, line.label], [{ start: 0, end: 4 }, "VISUAL LINE"]);
  assert.equal(run("a\nb\nc", 0, ["V", "j", "d"]).text, "c");
  assert.equal(run("a\nb\nc", 0, ["V", "j", "J"]).text, "a b\nc");
  assert.equal(run("a\nb", 0, ["v", "esc"]).mode, "normal");
  assert.equal(run("abc", 0, ["v", "l", "o", "h"]).mode, "visual");
});

test("vim: a click or a drag in the field moves the cursor or selects", () => {
  let s = vim.create("normal");
  s.shown = vim.selection(s, "hello world");
  // A drag selected "world": visual mode; d deletes it.
  let r = vim.press(s, "hello world", { start: 6, end: 11 }, "d");
  assert.deepEqual([r.text, r.state.mode], ["hello ", "normal"]);
  // A click put the cursor at 4: x deletes there.
  s = vim.create("normal");
  s.shown = vim.selection(s, "hello");
  r = vim.press(s, "hello", { start: 4, end: 4 }, "x");
  assert.equal(r.text, "hell");
});

test("vim: normal mode takes every character; insert mode passes them", () => {
  const n = vim.press(vim.create("normal"), "abc", { start: 0, end: 1 }, "q");
  assert.deepEqual([n.handled, n.text], [true, "abc"]);
  const i = vim.press(vim.create("insert"), "abc", { start: 0, end: 0 }, "q");
  assert.equal(i.handled, false);
  assert.equal(vim.press(vim.create("normal"), "abc", { start: 0, end: 1 }, "home").handled, false, "a named key it doesn't know passes");
});

test("vim: an empty field's j k Ctrl+D Ctrl+U gg G scroll the view around it", () => {
  assert.deepEqual(run("", 0, ["j"], { scroll: true }).action, { scroll: "down", count: 1 });
  assert.deepEqual(run("", 0, ["3", "k"], { scroll: true }).action, { scroll: "up", count: 3 });
  assert.deepEqual(run(" ", 0, ["ctrl-d"], { scroll: true }).action, { scroll: "half-down", count: 1 });
  assert.deepEqual(run("", 0, ["g", "g"], { scroll: true }).action, { scroll: "top", count: 1 });
  assert.deepEqual(run("", 0, ["G"], { scroll: true }).action, { scroll: "bottom", count: 1 });
  assert.equal(run("a\nb", 0, ["j"], { scroll: true }).action, null, "with text they move in it");
  assert.equal(run("a\nb", 0, ["j"], { scroll: true }).cursor, 2);
});

test("vim: keyOf, insert and diff", () => {
  const key = (keystroke: string, key_char?: string, modifiers = {}) => vim.keyOf({ keystroke, key_char, modifiers });
  assert.equal(key("j", "j"), "j");
  assert.equal(key("shift-4", "$", { shift: true }), "$");
  assert.equal(key("escape"), "esc");
  assert.equal(key("ctrl-[", undefined, { control: true }), "esc");
  assert.equal(key("ctrl-r", undefined, { control: true }), "ctrl-r");
  assert.equal(key("ctrl-x", undefined, { control: true }), null);
  assert.equal(key("cmd-s", "s", { platform: true }), null, "Cmd chords are the app's");
  assert.equal(key("space", " "), " ");
  const s = vim.insert(vim.create("normal"), "ab", { start: 2, end: 2 });
  const typed = vim.press(s, "abcd", { start: 4, end: 4 }, "esc");
  assert.equal(vim.press(typed.state, typed.text, typed.sel, "u").text, "ab", "typing after insert() is one undo step");
  assert.deepEqual(vim.diff("hello world", "hello there world"), { start: 6, end: 6, insert: "there " });
  assert.deepEqual(vim.diff("abc", "abc"), { start: 3, end: 3, insert: "" });
  assert.deepEqual(vim.diff("a😀b", "a😃b"), { start: 1, end: 3, insert: "😃" }, "a surrogate pair stays whole");
});

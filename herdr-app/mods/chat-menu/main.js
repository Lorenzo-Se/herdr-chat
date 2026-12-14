// chat-menu: Herdr's right-click menu (menu-base.js, the shipped mods/menu/main.js
// copied at install time) with two items on top for a terminal that is a
// sub-agent's chat host (labeled herdr-chat.chat by bin/herdr-chat-subagent): Open
// as chat (the chat dialog, in place of the Rust peek that shows its
// transcript) and Open as a chat tab. For an agent's TUI (Pi, Claude Code,
// Codex or Antigravity, idle or done), a sub-agent or a top-level TUI in its own pane:
// Continue as chat, which hands it over to a chat on its session (new-chat's
// continueAsChat, run by the layout's always-shown new-chat copy, since this
// menu closes first); disabled, with "Wait for the run to end", while it works,
// and with "On <machine>" for another machine's agent.
// Every other menu is the shipped one, drawn by it. The layout's root
// terminal_menu points here (install.sh).

import Menu from "./menu-base.js";
import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { appHome, closeOverlay, focused, nextCommand, openOverlay, panes, props, readTextFile, run, setShared, shared, spaces, terminalRows, terminals, theme } from "herdr";
import * as fs from "fs/promises";
import os from "os";

function chatOf(p) {
  if (p?.tab !== "pane") return null;
  const t = terminals().find((x) => x.address === p.target?.terminal);
  const chat = t?.labels?.["herdr-chat.chat"];
  return chat && t.state === "live" ? { chat, address: t.address, provider: t.labels["herdr-chat.provider"] ?? null } : null;
}

// Windows (as new-chat's WIN).
const WIN = ["windows", "win32"].includes(os.platform());
const word = (s) => (typeof s === "string" ? s : s?.state ?? null);
// Herdr's names for the agents (its status reports Claude Code as claude-code, Antigravity as antigravity, omp as omp
// or oh-my-pi, Devin as devin) → ours.
// A copy of new-chat's.
const HERDR_AGENTS = { pi: "pi", claude: "claude", "claude-code": "claude", codex: "codex", agy: "agy", antigravity: "agy", omp: "omp", "oh-my-pi": "omp", devin: "devin" };
const agentOf = (t) => [t?.program?.key, t?.app, t?.status?.app, t?.report?.app, t?.agent].map((a) => HERDR_AGENTS[a]).find(Boolean) ?? null;

/** Why a terminal can't continue as a chat (null: it can; `note`: shown disabled with it). A copy of new-chat's. */
export function cantContinue(t) {
  if (!t || t.state !== "live") return { why: "not live" };
  if (t.labels?.["herdr-chat.chat"]) return { why: "already a chat" };
  if (!agentOf(t)) return { why: "not an agent's TUI" };
  // Antigravity's conversation is the file its TUI has open, which Windows doesn't list (host/providers/agy/tui.ts).
  if (agentOf(t) === "agy" && WIN) return { why: "Antigravity can't continue as a chat on Windows: use /resume in a new Antigravity chat.", note: "Not on Windows" };
  // Devin's sessions share one database, so which one its TUI has open can't be found (host/providers/devin/tui.ts).
  if (agentOf(t) === "devin") return { why: "Devin can't continue as a chat: use /resume in a new Devin chat.", note: "Not for Devin" };
  // Another machine's agent ("box/t7"): it runs there, and a chat's host would run here.
  const machine = machineOf(t.address);
  if (machine) return { why: `This agent runs on ${machine}: chats run on this computer only.`, note: `On ${machine}` };
  const st = word(t.status);
  if (st === "working" || st === "blocked") return { why: "Wait for the run to end, then Continue as chat.", note: "Wait for the run to end" };
  if (!["idle", "done"].includes(st)) return { why: `status ${st}` };
  return null;
}

/** The machine of another computer's terminal address ("box" for "box/t7"), null for one of this computer's
 *  (hc addresses this computer's terminals by bare ID). A copy of new-chat's. */
export function machineOf(address) {
  const s = String(address ?? ""), at = s.indexOf("/");
  return at > 0 ? s.slice(0, at) : null;
}

/** An agent's TUI (sub-agent or top-level) the menu shows Continue as chat for: {address, note}, else null.
 *  `note`: why it's disabled (null: enabled). */
export function tuiOf(p) {
  if (p?.tab !== "pane") return null;
  const t = terminals().find((x) => x.address === p.target?.terminal);
  const no = cantContinue(t);
  return !no ? { address: t.address, note: null } : no.note ? { address: t.address, note: no.note } : null;
}

// Quote in chat: a terminal's selection handed to the chats of its space through shared
// state, the shape the chat takes (chat/quote.js QUOTES; mods can't import each other).
const QUOTES = "herdr-chat.quotes";
const QUOTE_STALE_MS = 10 * 60 * 1000;

/** The terminal's selection: from terminals(), else from focused() when it's that terminal. */
function selectionOf(address) {
  const t = terminals().find((x) => x.address === address);
  if (t?.selection) return t.selection;
  const f = focused();
  return f?.terminal === address ? f.selection : null;
}

/** The selected text as the terminal shows it: wrapped rows joined, trailing blanks and the shared indent gone. */
export function selectionText(address, sel) {
  let [a, b] = [sel.start, sel.end];
  if (b.row < a.row || (b.row === a.row && b.col < a.col)) [a, b] = [b, a];
  const lines = [];
  let cur = "";
  for (let from = a.row; from <= b.row; from += 128) {
    const got = terminalRows(address, from, Math.min(128, b.row - from + 1));
    if (!got) return null;
    got.rows.forEach((row, i) => {
      const r = from + i;
      let col = 0;
      for (const cell of row.cells) {
        if ((r > a.row || col >= a.col) && (r < b.row || col <= b.col)) cur += cell.text || " ";
        col += cell.wide ? 2 : 1;
      }
      if (!row.wrapped || r === b.row) { lines.push(cur.replace(/\s+$/, "")); cur = ""; }
    });
  }
  if (cur) lines.push(cur.replace(/\s+$/, ""));
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length));
  return lines.map((l) => l.slice(Number.isFinite(indent) ? indent : 0)).join("\n");
}

/** The pane's terminal with a selection, as a quote: {address, text, space, from}, else null. */
export function quoteOf(p) {
  if (p?.tab !== "pane") return null;
  const address = p.target?.terminal;
  const sel = address && selectionOf(address);
  const text = sel && selectionText(address, sel);
  if (!text) return null;
  const pane = panes().find((x) => x.pane === p.target?.pane) ?? panes().find((x) => x.terminal === address);
  const space = spaces().find((s) => (s.tabs ?? []).some((tab) => (tab.id ?? tab) === pane?.tab))?.id ?? focused()?.space ?? null;
  if (!space) return null;
  const from = [pane?.name || pane?.title || null, pane?.cwd ? tilde(pane.cwd) : null].filter(Boolean).join(" · ");
  return { address, text, space, from: from ? `\`${from}\`` : null };
}

const tilde = (p) => { const h = os.homedir(); return p === h || p.startsWith(`${h}/`) ? `~${p.slice(h.length)}` : p; };

function offerQuote(q) {
  const now = Date.now();
  const list = (Array.isArray(shared(QUOTES)) ? shared(QUOTES) : []).filter((x) => now - (x?.at ?? 0) < QUOTE_STALE_MS);
  setShared(QUOTES, [...list, { id: `q${now.toString(36)}`, space: q.space, text: q.text, from: q.from, at: now }]);
  run("terminal.clear_selection", { terminal: q.address });
}

// With <appHome>/data/herdr-chat/debug/enabled (the E2E): the menu's terminal and why it isn't offered.
async function dumpDebug(p) {
  const dir = `${appHome()}/data/herdr-chat/debug`;
  if ((await readTextFile(`${dir}/enabled`)) === null) return;
  const t = terminals().find((x) => x.address === p?.target?.terminal) ?? null;
  await fs.writeFile(`${dir}/chat-menu.json`, JSON.stringify({ props: p, terminal: t, cantContinue: t && cantContinue(t) }, null, 1));
}

export default class ChatMenu extends Menu {
  init(p, cx) {
    super.init(p, cx);
    cx.spawn(async () => { try { await dumpDebug(props()); } catch {} });
    // `chat-menu.pick:<n>`: what a click on the n-th chat item runs (E2E).
    cx.spawn(async () => {
      for (;;) {
        const c = await nextCommand();
        const m = /^pick:(\d+)$/.exec(c);
        const it = m && this.items()[Number(m[1])];
        if (it?.[1]) this.pick(it[1]);
      }
    });
  }

  chatItems(c) {
    const base = { chat: c.chat, ...(c.provider ? { provider: c.provider } : {}) };
    return [
      ["Open as chat", () => openOverlay({ mod: "chat", kind: "dialog", width: 0.8, height: 0.8, props: { ...base, peek: c.address } })],
      // The chat opens as the peek dialog, whose header has ↗ Open as tab (the parent's space, the host left under its parent).
      ["Open as a chat tab", () => openOverlay({ mod: "chat", kind: "dialog", width: 0.8, height: 0.8, props: { ...base, peek: c.address, then: "tab" } })],
    ];
  }

  // The items drawn above the shipped menu, for the terminal it's open on.
  items() {
    const q = quoteOf(props());
    const quote = q ? [["Quote in chat", () => offerQuote(q)]] : [];
    const c = chatOf(props());
    if (c) return [...quote, ...this.chatItems(c)];
    const tui = tuiOf(props());
    if (!tui) return quote;
    // Another machine's agent, or while the agent works: shown, disabled (no action), with why.
    return [...quote, tui.note ? ["Continue as chat", null, tui.note] : ["Continue as chat", () => run(`new-chat.continue:${tui.address}`)]];
  }

  pick(fn) {
    closeOverlay(props()?.overlay);
    run("overlay.close", { id: "terminal-peek" });
    fn();
  }

  render(cx) {
    const base = super.render(cx);
    const items = this.items();
    if (!items.length) return base;
    const t = theme();
    return v_flex().w_full().min_h(0).bg(t.popover)
      .child(v_flex().px(5).pt(5).text_size(12.8).children(items.map(([label, fn, note], i) => h_flex()
        .id(`chat-mi-${i}`).h(31).px(8).gap(9).rounded(7).items_center().text_color(fn ? t.foreground : t.dim)
        .when(Boolean(fn), (e) => e.cursor_pointer().hover((s) => s.bg(t.hover)).on_click(() => this.pick(fn)))
        .child(svg("mods/workspace-chrome/terminal.svg").size(14).flex_none().text_color(t.muted))
        .child(div().flex_1().child(label))
        .when(Boolean(note), (e) => e.child(div().text_size(11).text_color(t.dim).child(note ?? "")))))
        .child(div().mx(7).mt(4).h(1).bg(t.border)))
      .child(base);
  }
}

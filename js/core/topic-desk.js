// Shared desktop topic terminal chrome: bottom prompt, tagline, F-keys,
// Help dialog, standard commands, tab completion, and `cd ..` roll-up hook.
//-----------------------------------------------------
import { KOFI, THEME_NAMES, THEMES } from "./retro.js";
import { promptHtml } from "./desk-frame.js";

const BASE_CMDS = ["help", "cd", "home", "font", "theme", "crt", "coffee", "clear", "ls", "pwd", "whoami"];

function isFormTarget(target) {
  if (!target || !target.tagName) return false;
  const tag = target.tagName.toLowerCase();
  return tag === "input" || tag === "select" || tag === "textarea";
}

export function mountTopicDesk(ctx, opts) {
  const {
    retro,
    signal,
    onCleanup,
    onBeforeLeave,
    navigate,
    deskFrame,
    animateBottom,
  } = ctx;

  const {
    slug,
    tagline,
    fkeys,
    help,
    promptEl,
    onAction: pageAction = null,
    commands = {},
    lsFiles = "..",
    extraKeys = null,
    onKeyBefore = null,
  } = opts;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const customCmdNames = Object.keys(commands);
  const allCmds = [...new Set([...customCmdNames, ...BASE_CMDS])];

  let input = "";
  let hideCursor = false;
  let feedback = "";
  let feedbackColor = "green";
  let feedbackTimer = 0;
  let typingAway = false;
  let userTypedHome = false;
  const timers = new Set();

  onCleanup(() => {
    if (feedbackTimer) clearTimeout(feedbackTimer);
    for (const id of timers) clearTimeout(id);
    timers.clear();
  });

  const renderPrompt = () => {
    if (!promptEl) return;
    if (feedback && !input) {
      promptEl.innerHTML =
        promptHtml(`~/${slug}`, "", { cursor: false }) +
        `<span class="f-${feedbackColor}">${feedback}</span>`;
    } else {
      promptEl.innerHTML = promptHtml(`~/${slug}`, input, { cursor: !hideCursor });
    }
  };

  const flash = (msg, color = "green") => {
    feedback = msg;
    feedbackColor = color;
    if (feedbackTimer) clearTimeout(feedbackTimer);
    renderPrompt();
    feedbackTimer = setTimeout(() => {
      feedback = "";
      if (!signal.aborted) renderPrompt();
    }, 2200);
  };

  const nap = ms => new Promise(resolve => {
    const id = setTimeout(() => {
      timers.delete(id);
      resolve();
    }, ms);
    timers.add(id);
  });

  const runAction = act => {
    if (typingAway) return;
    if (act === "help") {
      deskFrame.showDialog(`HELP — /${slug}/`, help);
    } else if (act === "theme") {
      retro.nextTheme();
      flash("theme: " + retro.theme, "green");
    } else if (act === "crt") {
      retro.applyCrt(!retro.crt);
      flash("crt effects " + (retro.crt ? "on" : "off"), "green");
    } else if (act === "coffee") {
      window.open(KOFI, "_blank", "noopener");
      flash("opening ko-fi.com/ylabz ...", "magenta");
    } else if (act === "home") {
      navigate("");
    } else if (pageAction) {
      pageAction(act, { flash });
    }
  };

  const exec = line => {
    const words = line.trim().split(/\s+/);
    const cmd = words[0].toLowerCase();
    const args = words.slice(1);
    const arg = (args[0] || "").toLowerCase();

    if (cmd === "cd" && (!arg || arg === ".." || arg === "~" || arg === "/" || arg === "home")) {
      userTypedHome = true;
      navigate("");
      return;
    }
    if (cmd === "home" || cmd === "back" || cmd === "exit" || cmd === "q" || cmd === "quit") {
      userTypedHome = true;
      navigate("");
      return;
    }
    if (cmd === "help" || cmd === "?" || cmd === "man") {
      runAction("help");
      return;
    }
    if (cmd === "theme" || cmd === "themes") {
      if (!arg) {
        runAction("theme");
      } else if (THEMES[arg]) {
        retro.applyTheme(arg);
        flash("theme: " + retro.theme, "green");
      } else {
        flash("theme: " + THEME_NAMES.join(" | "), "red");
      }
      return;
    }
    if (cmd === "font" || cmd === "fontsize" || cmd === "fs") {
      if (!arg) {
        const mode = retro.fontSize === null ? "auto" : "custom";
        flash(`font: ${deskFrame.fs}px (${mode}) — try 'font 14', '+', '-', or 'auto'`, "cyan");
      } else {
        const res = retro.setFontSize(arg);
        if (!res.ok) flash("font: use 10-32, +, -, or auto", "red");
        else flash(`font size: ${res.fs}px${res.mode === "auto" ? " (auto)" : ""}`, "green");
      }
      return;
    }
    if (cmd === "crt") {
      runAction("crt");
      return;
    }
    if (cmd === "coffee" || cmd === "kofi") {
      runAction("coffee");
      return;
    }
    if (cmd === "clear" || cmd === "cls") {
      feedback = "";
      renderPrompt();
      return;
    }
    if (cmd === "pwd") {
      flash(`/topics/${slug}`, "fg");
      return;
    }
    if (cmd === "ls") {
      flash(lsFiles, "cyan");
      return;
    }
    if (cmd === "whoami") {
      flash("guest", "fg");
      return;
    }
    if (Object.prototype.hasOwnProperty.call(commands, cmd)) {
      commands[cmd](args, { flash });
      return;
    }
    flash(`sh: ${words[0]}: command not found. try 'help' or 'cd ..'`, "red");
  };

  const complete = () => {
    if (!input) return;
    const lower = input.toLowerCase();
    const hits = allCmds.filter(c => c.startsWith(lower));
    if (hits.length === 1) {
      input = hits[0] + (hits[0] === "cd" || hits[0] === "theme" || hits[0] === "font" ? " " : "");
    } else if (hits.length > 1) {
      let common = hits[0];
      for (const h of hits) while (!h.startsWith(common)) common = common.slice(0, -1);
      input = common;
      flash(hits.join("  "), "dim");
    }
  };

  onBeforeLeave(async targetRoute => {
    if (!targetRoute || targetRoute.kind !== "home") return;
    typingAway = true;
    feedback = "";

    if (userTypedHome || reducedMotion) {
      input = input || "cd ..";
      hideCursor = true;
      renderPrompt();
      return;
    }

    const cmd = "cd ..";
    input = "";
    hideCursor = false;
    renderPrompt();
    for (let k = 1; k <= cmd.length; k++) {
      if (signal.aborted) return;
      input = cmd.slice(0, k);
      renderPrompt();
      await nap(32);
    }
    hideCursor = true;
    renderPrompt();
    await nap(70);
  });

  const onKey = e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (typingAway) { e.preventDefault(); return; }
    if (deskFrame.isDialogOpen()) {
      e.preventDefault();
      deskFrame.hideDialog({ notify: true });
      return;
    }
    const fkey = fkeys.find(f => f[0] === e.key);
    if (fkey) {
      e.preventDefault();
      runAction(fkey[2]);
      return;
    }
    if (isFormTarget(e.target)) {
      if (e.key === "Escape") {
        e.target.blur();
        e.preventDefault();
      }
      return;
    }
    if (onKeyBefore && onKeyBefore(e, { flash, input })) {
      return;
    }
    const k = e.key;
    if (extraKeys && !input && extraKeys(e, { flash })) {
      return;
    }
    if (k === "Enter") {
      const line = input.trim();
      input = "";
      feedback = "";
      if (line) exec(line);
      renderPrompt();
      e.preventDefault();
    } else if (k === "Backspace") {
      input = input.slice(0, -1);
      feedback = "";
      renderPrompt();
      e.preventDefault();
    } else if (k === "Escape") {
      input = "";
      feedback = "";
      renderPrompt();
      e.preventDefault();
    } else if (k === "Tab") {
      complete();
      renderPrompt();
      e.preventDefault();
    } else if (k.length === 1 && input.length < 70) {
      input += k;
      feedback = "";
      renderPrompt();
      e.preventDefault();
    }
  };

  document.addEventListener("keydown", onKey, { signal });

  deskFrame.setBottom({
    hintSegs: [[tagline, "dim"]],
    fkeys,
    onAction: runAction,
    animate: animateBottom,
  });
  renderPrompt();

  return { flash, runAction, exec };
}

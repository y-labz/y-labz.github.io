// DOM-scoped terminal logger with abortable sleep/typing so SPA views can
// run async intro/log sequences and cancel cleanly on route change.
//-----------------------------------------------------
export function isAbortError(err) {
  return Boolean(err && err.name === "AbortError");
}

export function ignoreAbort(err) {
  if (!isAbortError(err)) throw err;
}

export function sleep(ms, signal) {
  if (signal && signal.aborted) {
    return Promise.reject(new DOMException("Aborted", "AbortError"));
  }
  return new Promise((resolve, reject) => {
    let onAbort;
    const id = setTimeout(() => {
      if (signal && onAbort) signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    if (signal) {
      onAbort = () => {
        clearTimeout(id);
        reject(new DOMException("Aborted", "AbortError"));
      };
      signal.addEventListener("abort", onAbort, { once: true });
    }
  });
}

export class TerminalLog {
  constructor(el, { typeDelay = 40, cursorChar = "", maxLines = 0, signal = null } = {}) {
    this.el = el;
    this.typeDelay = typeDelay;
    this.cursorChar = cursorChar;
    this.maxLines = maxLines;
    this.signal = signal;
    this.queue = [];
    this.logging = false;
  }

  _checkAborted() {
    if (this.signal && this.signal.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
  }

  _makeCursor(className) {
    const cursor = document.createElement("div");
    cursor.className = className;
    cursor.textContent = this.cursorChar;
    return cursor;
  }

  _findCursor() {
    return this.el.querySelector(":scope > .term-cursor");
  }

  _trim() {
    if (this.maxLines <= 0) return;
    while (this.el.children.length > this.maxLines) {
      this.el.removeChild(this.el.firstChild);
    }
  }

  _insertAboveCursor(node) {
    const cursor = this._findCursor();
    if (cursor) this.el.insertBefore(node, cursor);
    else this.el.appendChild(node);
    this._trim();
    this.el.scrollTop = this.el.scrollHeight;
  }

  refreshCursor() {
    if (this.signal && this.signal.aborted) return;
    const old = this._findCursor();
    if (old) old.remove();
    this.el.appendChild(this._makeCursor("term-cursor"));
  }

  simlog(message) {
    if (this.signal && this.signal.aborted) return;
    const logLine = document.createElement("div");
    logLine.textContent = message;
    logLine.style.whiteSpace = "pre-wrap";
    this._insertAboveCursor(logLine);
  }

  simloga(message, url, { newTab = /^https?:/.test(url) } = {}) {
    if (this.signal && this.signal.aborted) return;
    const link = document.createElement("a");
    link.href = url;
    link.textContent = message;
    link.style.whiteSpace = "pre-wrap";
    if (newTab) {
      link.target = "_blank";
      link.rel = "noopener";
    }
    const wrap = document.createElement("div");
    wrap.appendChild(link);
    this._insertAboveCursor(wrap);
  }

  async _typeText(el, txt) {
    const speedCycle = [1, 0.5, 1.5, 2, 0.1, 3];
    let cycleIndex = 0;
    for (let i = 0; i < txt.length; i++) {
      this._checkAborted();
      el.textContent += txt[i];
      const delay = txt[i] === " " ? 10 : this.typeDelay * speedCycle[cycleIndex];
      cycleIndex = (cycleIndex + 1) % speedCycle.length;
      await sleep(delay, this.signal);
    }
  }

  async fancylog(message) {
    this._checkAborted();
    const cursorOld = this._findCursor();
    if (cursorOld) cursorOld.remove();

    const logLine = document.createElement("div");
    const logLead = this._makeCursor("term-cursor-solid");
    logLead.style.display = "inline-block";
    logLine.style.whiteSpace = "pre-wrap";
    logLine.style.display = "inline";
    this.el.append(logLine, logLead);

    try {
      await this._typeText(logLine, message);
    } finally {
      logLead.remove();
      logLine.style.removeProperty("display");
    }

    this._checkAborted();
    this.el.appendChild(this._makeCursor("term-cursor"));
    this._trim();
    this.el.scrollTop = this.el.scrollHeight;
  }

  queueLog(message) {
    if (this.signal && this.signal.aborted) {
      return Promise.reject(new DOMException("Aborted", "AbortError"));
    }
    const p = new Promise((resolve, reject) => {
      this.queue.push({ message, resolve, reject });
    });
    this._processQueue();
    return p;
  }

  async _processQueue() {
    if (this.logging) return;
    this.logging = true;
    try {
      while (this.queue.length > 0) {
        const item = this.queue.shift();
        try {
          await this.fancylog(item.message);
          item.resolve();
        } catch (err) {
          item.reject(err);
          while (this.queue.length > 0) this.queue.shift().reject(err);
          break;
        }
      }
    } finally {
      this.logging = false;
    }
  }
}

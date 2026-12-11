// Shared terminal-style log, used by the homepage, about, maze and numbers.
// Every page keeps its own look in CSS; this file only holds the behaviour.
//
// The log lives in the element with id "log" and ends with a blinking
// cursor (id "cursor"). Pages can tune it through the `terminal` object
// before logging, e.g. `terminal.typeDelay = 50;`.
//-----------------------------------------------------
const terminal = {
  typeDelay: 40,    // base delay per character for fancylog, in ms
  cursorChar: "",   // text inside the cursor; "" when CSS draws the block
  maxLines: 0,      // trim the oldest lines beyond this many (0 = keep all)
};

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function logElement() {
  return document.getElementById("log");
}

// put a line (or a wrapped link) just above the cursor
function insertAboveCursor(node) {
  const logWindow = logElement();
  const cursor = document.getElementById("cursor");
  if (cursor && logWindow.contains(cursor)) {
    logWindow.insertBefore(node, cursor);
  } else {
    logWindow.appendChild(node);
  }
  if (terminal.maxLines > 0) {
    while (logWindow.children.length > terminal.maxLines) {
      logWindow.removeChild(logWindow.firstChild);
    }
  }
  logWindow.scrollTop = logWindow.scrollHeight;
}

function makeCursor(id) {
  const cursor = document.createElement("div");
  cursor.id = id;
  cursor.textContent = terminal.cursorChar;
  return cursor;
}

// remove the blinking cursor and add a fresh one at the end of the log
function refreshCursor() {
  const cursorOld = document.getElementById("cursor");
  if (cursorOld) cursorOld.remove();
  logElement().appendChild(makeCursor("cursor"));
}

// print a line instantly
function simlog(message) {
  const logLine = document.createElement("div");
  logLine.textContent = message;
  logLine.style.whiteSpace = "pre-wrap";
  insertAboveCursor(logLine);
}

// print a link instantly, opening in a new tab
function simloga(message, url) {
  const link = document.createElement("a");
  link.href = url;
  link.textContent = message;
  link.style.whiteSpace = "pre-wrap";
  link.target = "_blank";
  const wrap = document.createElement("div");
  wrap.appendChild(link);
  insertAboveCursor(wrap);
}

// type text into an element with a slightly uneven rhythm
function typeText(baseSpeed, el, txt) {
  return new Promise(resolve => {
    const speedCycle = [1, 0.5, 1.5, 2, 0.1, 3];
    let cycleIndex = 0;
    function typeChar(i) {
      if (i >= txt.length) {
        resolve();
        return;
      }
      el.textContent += txt[i];
      const delay = txt[i] === " " ? 10 : baseSpeed * speedCycle[cycleIndex];
      cycleIndex = (cycleIndex + 1) % speedCycle.length;
      setTimeout(() => typeChar(i + 1), delay);
    }
    typeChar(0);
  });
}

// type a line out character by character, with a solid cursor leading it
async function fancylog(message) {
  const logWindow = logElement();
  const cursorOld = document.getElementById("cursor");
  if (cursorOld) cursorOld.remove();

  const logLine = document.createElement("div");
  const logLead = makeCursor("cursor1");
  logLead.style.display = "inline-block";
  logLine.style.whiteSpace = "pre-wrap";
  logLine.style.display = "inline";
  logWindow.append(logLine, logLead);

  await typeText(terminal.typeDelay, logLine, message);

  logLead.remove();
  logLine.style.removeProperty("display");
  logWindow.appendChild(makeCursor("cursor"));
  logWindow.scrollTop = logWindow.scrollHeight;
}

// queue fancylog calls so lines never type over each other
const logQueue = [];
let isLogging = false;

async function processLogQueue() {
  if (isLogging) return;
  isLogging = true;
  while (logQueue.length > 0) {
    await fancylog(logQueue.shift());
  }
  isLogging = false;
}

async function queueLog(message) {
  logQueue.push(message);
  await processLogQueue();
}

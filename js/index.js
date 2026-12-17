// Homepage: a terminal that greets the visitor and lists the demo pages.
// To list a new demo, add an entry to `pages` (newest first). Keep the
// title and description in step with that page's <title> and
// <meta name="description">.
//-----------------------------------------------------
const pages = [
  { path: "fluid", title: "Draw in a Fluid",
    desc: "Two lattice Boltzmann sandboxes in your browser: channel flow and Rayleigh-Bénard convection. Draw obstacles and watch the flow break them apart" },
  { path: "cube", title: "The Pocket Cube is a Graph",
    desc: "A 2x2 cube as two graphs: 24 stickers on 6 loops, and 3,674,160 states flooded by BFS (God's number 11)" },
  { path: "desk-sports", title: "Desk Sports",
    desc: "A webcam hand gesture game to move your arms and relax your shoulders at the desk" },
  { path: "ascii", title: "Chinese ASCII Art",
    desc: "Convert image to ASCII art with Chinese characters for basic elements" },
  { path: "numbers", title: "Complex Iteration: f(z) = z² + c",
    desc: "Interactive visualizer of complex iteration" },
  { path: "sunflower", title: "Seed Arrangement Explorer",
    desc: "An Interactive Visualizer for Seed Arrangement Patterns" },
  { path: "show-me-the-money", title: "Math & magic: show-me-the-money",
    desc: "Fourier circle drawing the Yen sign" },
  { path: "maze", title: "TRON Maze Generation",
    desc: "A TRON-style maze animation using Depth-First Search" },
  { path: "game-of-life", title: "GAME OF LIFE",
    desc: "A JS implementation of the Game of Life" },
  { path: "pendulum", title: "Another Double Pendulum on the Web",
    desc: "Double Pendulum Simulation with Sunset Inferno Theme" },
  { path: "reader-demo", title: "A Chinese Reader Demo",
    desc: "An elegant framework for rendering Chinese text the way it should be" },
  { path: "about", title: "About this lab:",
    desc: "Math, Coding & Magic | Warm-up sessions | Playground" },
];

const banner = `
░█░░█░░░░█░░█▀▀▄░█▀▀▄░▀▀█
░█▄▄█░▀▀░█░░█▄▄█░█▀▀▄░▄▀▒
░▄▄▄▀░░░░▀▀░▀░░▀░▀▀▀▀░▀▀▀
`;

terminal.cursorChar = "█";

//-----------------------------------------------------
let spinInterval;

function spin(bar) {
  const spinner = ['|', '/', '-', '\\'];
  let index = 0;
  bar.style.color = '#FF9E64';
  bar.style.backgroundColor = '#373640';
  spinInterval = setInterval(() => {
    bar.textContent = `[ listing contents ${spinner[index % spinner.length]} ]`;
    index++;
  }, 150);
}

async function main() {
  const logWindow = document.getElementById("log");

  const ban = document.createElement('div');
  ban.id = "banner";
  ban.textContent = banner;
  logWindow.appendChild(ban);
  refreshCursor();

  simlog("\n[ " + new Date().toLocaleString() + " ]");

  await sleep(1000);
  await queueLog(getQuote());
  simlog("\n");

  // status bar with a short spinner before the list appears
  const bar = document.createElement('span');
  bar.id = "statusbar";
  const barWrap = document.createElement('div');
  barWrap.appendChild(bar);
  logWindow.insertBefore(barWrap, document.getElementById("cursor"));
  spin(bar);
  await sleep(1200);

  clearInterval(spinInterval);
  bar.textContent = `[ listing contents done: ${pages.length} pages listed. ]`;
  bar.style.color = '#0DB9D7';
  bar.style.backgroundColor = '#22374B';

  for (const page of pages) {
    simlog("\n");
    simloga("🚀 " + page.title, page.path + "/");
    simlog("💭 " + page.desc);
    await sleep(200);
  }
}

main();

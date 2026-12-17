// Classic homepage: a terminal log that greets the visitor and lists the
// demo pages. The list itself lives in ../js/pages.js.
//-----------------------------------------------------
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
    simloga("🚀 " + page.title, "../" + page.path + "/");
    simlog("💭 " + page.desc);
    await sleep(200);
  }

  simlog("\n");
  simloga("☕ Enjoying the lab? Buy me a coffee: ko-fi.com/ylabz", "https://ko-fi.com/ylabz");
}

main();

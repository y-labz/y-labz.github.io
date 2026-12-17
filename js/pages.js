// The topics of the lab, shared by the homepage (js/home.js) and the classic
// homepage (classic/classic.js). To list a new demo, add an entry here,
// newest first. Keep the title and description in step with that page's
// <title> and <meta name="description">.
//   tag  : short type shown in the terminal list (phys, math, game, art, algo, text, info)
//   date : day the page was first added
//   img  : preview picture, when it is not <path>/preview.jpg
//-----------------------------------------------------
const pages = [
  { path: "fluid", tag: "phys", date: "2026-12-17", title: "Draw in a Fluid",
    desc: "Two lattice Boltzmann sandboxes in your browser: channel flow and Rayleigh-Bénard convection. Draw obstacles and watch the flow break them apart" },
  { path: "cube", tag: "math", date: "2026-12-11", title: "The Pocket Cube is a Graph",
    desc: "A 2x2 cube as two graphs: 24 stickers on 6 loops, and 3,674,160 states flooded by BFS (God's number 11)" },
  { path: "desk-sports", tag: "game", date: "2026-12-10", title: "Desk Sports",
    desc: "A webcam hand gesture game to move your arms and relax your shoulders at the desk" },
  { path: "ascii", tag: "art", date: "2025-08-26", title: "Chinese ASCII Art",
    desc: "Convert image to ASCII art with Chinese characters for basic elements" },
  { path: "numbers", tag: "math", date: "2025-06-12", title: "Complex Iteration: f(z) = z² + c",
    desc: "Interactive visualizer of complex iteration" },
  { path: "sunflower", tag: "math", date: "2025-06-20", title: "Seed Arrangement Explorer",
    desc: "An Interactive Visualizer for Seed Arrangement Patterns" },
  { path: "show-me-the-money", tag: "math", date: "2025-05-06", title: "Math & magic: show-me-the-money",
    desc: "Fourier circle drawing the Yen sign" },
  { path: "maze", tag: "algo", date: "2025-06-09", title: "TRON Maze Generation",
    desc: "A TRON-style maze animation using Depth-First Search" },
  { path: "game-of-life", tag: "algo", date: "2025-06-04", title: "GAME OF LIFE",
    desc: "A JS implementation of the Game of Life" },
  { path: "pendulum", tag: "phys", date: "2025-06-18", title: "Another Double Pendulum on the Web",
    desc: "Double Pendulum Simulation with Sunset Inferno Theme" },
  { path: "reader-demo", tag: "text", date: "2025-06-07", title: "A Chinese Reader Demo",
    desc: "An elegant framework for rendering Chinese text the way it should be" },
  { path: "about", tag: "info", date: "2025-06-15", img: "icon/preview.jpg", title: "About this lab:",
    desc: "Math, Coding & Magic | Warm-up sessions | Playground" },
];

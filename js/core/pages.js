// The topics of the lab for the SPA homepage and router.
// To list a new demo, add an entry here, newest first.
//   tag  : short type shown in the terminal list (phys, math, game, art, algo, text, info)
//   date : day the page was first added
//   img  : preview picture, when it is not <path>/preview.jpg
//-----------------------------------------------------
export const pages = [
  { path: "gann", tag: "math", date: "2026-12-22", title: "Gann's Square of Nine",
    desc: "A number spiral traders read price levels from. Pick a number, see its levels, then test the angles on random prices" },
  { path: "ant", tag: "algo", date: "2026-12-20", title: "Ant Colony Simulation",
    desc: "Emergent foraging with dual pheromone trails: draw walls or food and watch the swarm find the shortest path" },
  { path: "fluid", tag: "phys", date: "2026-12-17", title: "Draw in a Fluid",
    desc: "Two lattice Boltzmann sandboxes in your browser: channel flow and Rayleigh-Bénard convection. Draw obstacles and watch the flow break them apart" },
  { path: "cube", tag: "math", date: "2026-12-11", title: "The Pocket Cube is a Graph",
    desc: "A 2x2 cube as two graphs: 24 stickers on 6 loops, and 3,674,160 states flooded by BFS (God's number 11)" },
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
  { path: "about", tag: "info", date: "2025-06-15", img: "icon/ylabz-avatar-wordmark-1024.png", title: "About this lab",
    desc: "Math, Coding & Magic | Warm-up sessions | Playground" },
];

export function findPage(slug) {
  const clean = String(slug || "").trim().toLowerCase().replace(/^#?\/+|\/+$/g, "");
  return pages.find(p => p.path === clean) || null;
}

// Gentle snow behind every page, with a switch in the header. The choice is remembered on this device.
// Anyone who has asked for less motion starts with it off.

const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const remember = (value) => {
  try {
    localStorage.setItem("snow", value);
  } catch {
    // Private browsing: the switch still works, it just isn't remembered.
  }
};
const remembered = () => {
  try {
    return localStorage.getItem("snow");
  } catch {
    return null;
  }
};

const canvas = document.createElement("canvas");
canvas.className = "snow";
canvas.setAttribute("aria-hidden", "true");
const pen = canvas.getContext("2d");
let flakes = [];
let running = 0;
let before = 0;
let on = false;

function flake(y) {
  const size = 0.8 + Math.random() * 1.8;
  return {
    x: Math.random() * window.innerWidth,
    y,
    size,
    fall: 10 + size * 14, // bigger flakes look nearer, so they fall faster
    drift: Math.random() * Math.PI * 2,
    shine: 0.25 + Math.random() * 0.45,
  };
}

function fit() {
  const scale = window.devicePixelRatio || 1;
  canvas.width = window.innerWidth * scale;
  canvas.height = window.innerHeight * scale;
  pen.setTransform(scale, 0, 0, scale, 0, 0);
  // Keep the flakes already falling: phones resize whenever the address bar slides away.
  const wanted = Math.min(140, Math.round((window.innerWidth * window.innerHeight) / 9000));
  flakes.length = Math.min(flakes.length, wanted);
  while (flakes.length < wanted) flakes.push(flake(Math.random() * window.innerHeight));
}

function fall(now) {
  const seconds = Math.min((now - before) / 1000, 0.05);
  before = now;
  pen.clearRect(0, 0, window.innerWidth, window.innerHeight);
  pen.fillStyle = "#eef4ff";
  for (const f of flakes) {
    f.y += f.fall * seconds;
    f.drift += seconds * 0.8;
    if (f.y > window.innerHeight + 4) Object.assign(f, flake(-4));
    pen.globalAlpha = f.shine;
    pen.beginPath();
    pen.arc(f.x + Math.sin(f.drift) * 14, f.y, f.size, 0, Math.PI * 2);
    pen.fill();
  }
  running = requestAnimationFrame(fall);
}

const toggle = document.createElement("button");
toggle.type = "button";
toggle.className = "quiet snow-toggle";
toggle.textContent = "❄";
toggle.setAttribute("aria-label", "Snow");

function set(next) {
  on = next;
  toggle.setAttribute("aria-pressed", String(on));
  toggle.title = on ? "Turn the snow off" : "Let it snow";
  cancelAnimationFrame(running);
  if (!on) return canvas.remove();
  document.body.prepend(canvas);
  fit();
  before = performance.now();
  running = requestAnimationFrame(fall);
}

toggle.addEventListener("click", () => {
  set(!on);
  remember(on ? "on" : "off");
});
window.addEventListener("resize", () => on && fit());

const header = document.querySelector(".top");
if (header) {
  header.insertBefore(toggle, header.querySelector(".account"));
  set(remembered() ? remembered() === "on" : !calm);
}

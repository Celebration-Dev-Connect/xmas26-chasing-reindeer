// The 404 page's nonsense: Gary's eyes follow you, and the nose honks and jingles.

const gary = document.querySelector(".gary");
const chyron = document.querySelector(".chyron");
const button = document.querySelector("#boop");
const tally = document.querySelector("#boops");
const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const EXCUSES = [
  "Gary, when asked: “What page?”",
  "BREAKING: Local reindeer eats web page",
  "Gary swears it was here at rehearsal",
  "The graphics team denies everything",
  "Have you tried turning the reindeer off and on again?",
  "Director: “Camera 404, that is NOT the shot.”",
  "This is why we do a camera check",
  "Gary tried to gift-wrap the web page",
  "Page last seen under the Christmas tree",
  "Gary is on the nice list. Barely.",
];

let boops = 0;
let audio;

function honk() {
  audio ??= new AudioContext();
  const note = audio.createOscillator();
  const volume = audio.createGain();
  const now = audio.currentTime;
  note.type = "square";
  note.frequency.setValueAtTime(340, now);
  note.frequency.exponentialRampToValueAtTime(170, now + 0.22);
  volume.gain.setValueAtTime(0.08, now);
  volume.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
  note.connect(volume).connect(audio.destination);
  note.start(now);
  note.stop(now + 0.25);
}

/** Sleigh bells: a few quick, bright pings. */
function jingle() {
  for (let i = 0; i < 6; i++) {
    const bell = audio.createOscillator();
    const volume = audio.createGain();
    const start = audio.currentTime + 0.2 + i * 0.09;
    bell.frequency.value = [2093, 2637][i % 2];
    volume.gain.setValueAtTime(0.06, start);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.12);
    bell.connect(volume).connect(audio.destination);
    bell.start(start);
    bell.stop(start + 0.12);
  }
}

function snowSneeze() {
  for (let i = 0; i < 24; i++) {
    const flake = document.createElement("i");
    flake.className = "flurry";
    flake.style.left = `${Math.random() * 100}vw`;
    flake.style.background = ["#fff", "#fff", "#e5586b", "#4fd19b"][i % 4];
    flake.style.animationDuration = `${1.2 + Math.random() * 1.6}s`;
    flake.addEventListener("animationend", () => flake.remove());
    document.body.append(flake);
  }
}

/** Restart a CSS animation even if it is still running. */
function play(name) {
  gary.classList.remove("boing", "spin");
  void gary.getBoundingClientRect();
  gary.classList.add(name);
}

function boop() {
  boops++;
  const dizzy = boops % 7 === 0;
  honk();
  jingle();
  chyron.textContent = dizzy ? "Director: “Gary. GARY. GARY!”" : EXCUSES[(boops - 1) % EXCUSES.length];
  tally.textContent = `${boops} ${boops === 1 ? "boop" : "boops"}. Gary is keeping count too.`;
  if (calm) return;
  play(dizzy ? "spin" : "boing");
  if (boops % 3 === 0 || dizzy) snowSneeze();
}

button.hidden = false;
button.addEventListener("click", boop);
gary.querySelector(".nose").addEventListener("click", boop);

document.addEventListener("pointermove", (event) => {
  if (calm) return;
  const box = gary.getBoundingClientRect();
  const x = event.clientX - (box.left + box.width / 2);
  const y = event.clientY - (box.top + box.height / 2);
  const far = Math.hypot(x, y) || 1;
  const reach = Math.min(far / 20, 8);
  for (const pupil of gary.querySelectorAll(".pupil")) {
    pupil.style.translate = `${(x / far) * reach}px ${(y / far) * reach}px`;
  }
});

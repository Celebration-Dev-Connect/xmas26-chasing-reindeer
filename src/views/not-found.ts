// The 404 page: Gary, an original reindeer in a Santa hat, was meant to be filming this page and got
// far too close.

import { layout } from "./layout.ts";

const antler = `<path d="M70 62C52 52 42 36 44 12M50 40C38 40 28 32 24 22M47 27C54 22 60 16 60 8"/>`;

const COLOURS = ["#e5586b", "#f6c945", "#4fd19b", "#6fb7ff"];

// A string of fairy lights: swags of wire with a bulb at each dip and each peg.
const lights = `<svg class="lights" viewBox="0 0 360 30" aria-hidden="true">
  <path d="M0 5${Array.from({ length: 6 }, (_, i) => ` Q${i * 60 + 30} 23 ${i * 60 + 60} 5`).join("")}" fill="none" stroke="#3f8a5c" stroke-width="2"/>
  ${Array.from({ length: 11 }, (_, i) => `<ellipse class="bulb" cx="${(i + 1) * 30}" cy="${i % 2 ? 11 : 20}" rx="4.5" ry="7" fill="${COLOURS[i % COLOURS.length]}"/>`).join("")}
</svg>`;

/** A bauble on a thread, hung from an antler tip. */
const bauble = (x: number, y: number, fill: string) =>
  `<path d="M${x} ${y}v12" stroke="#f7f3e8" stroke-width="1.5"/>
   <circle cx="${x}" cy="${y + 20}" r="9" fill="${fill}" stroke="none"/>
   <circle cx="${x - 3}" cy="${y + 17}" r="2.5" fill="#fff" stroke="none" opacity=".7"/>`;

const gary = `<svg class="gary" viewBox="0 0 200 200" role="img" aria-label="Gary the reindeer in a Santa hat and headset, peering into the camera">
  <g class="antlers" fill="none" stroke="#e8cfa0" stroke-width="9" stroke-linecap="round">
    ${antler}
    <g transform="matrix(-1 0 0 1 200 0)">${antler}</g>
    ${bauble(24, 22, "#e5586b")}${bauble(176, 22, "#f6c945")}
  </g>
  <g fill="#8a5a34">
    <ellipse cx="45" cy="88" rx="26" ry="12" transform="rotate(24 45 88)"/>
    <ellipse cx="155" cy="88" rx="26" ry="12" transform="rotate(-24 155 88)"/>
    <path d="M100 50c38 0 56 30 52 70-2 28-10 80-10 80H58s-8-52-10-80c-4-40 14-70 52-70z"/>
  </g>
  <g fill="#fff">
    <circle cx="77" cy="94" r="19"/>
    <circle cx="125" cy="90" r="23"/>
  </g>
  <g fill="#10131c">
    <circle class="pupil" cx="81" cy="96" r="7"/>
    <circle class="pupil" cx="119" cy="92" r="9"/>
  </g>
  <ellipse cx="100" cy="150" rx="46" ry="34" fill="#d9ad7c"/>
  <path d="M74 162q26 22 52 0z" fill="#4a1f24"/>
  <path d="M90 164h9v11h-9zM101 164h9v11h-9z" fill="#fff"/>
  <path class="tongue" d="M108 172q4 24 17 16t-2-20z" fill="#e5788a"/>
  <ellipse class="nose" cx="100" cy="133" rx="21" ry="15" fill="#3d2418"/>
  <ellipse cx="92" cy="128" rx="6" ry="3.5" fill="#fff" opacity=".55"/>
  <g fill="none" stroke="#1b2848" stroke-width="8" stroke-linecap="round">
    <path d="M52 100C48 34 152 34 148 100"/>
    <path d="M150 112q-6 40-32 44" stroke-width="4"/>
  </g>
  <rect x="142" y="90" width="17" height="30" rx="8" fill="#f6c945"/>
  <circle cx="117" cy="156" r="5" fill="#10131c"/>
  <path d="M68 60C70 26 100 12 124 28c16 10 30 22 40 46-14-12-24-14-32-10z" fill="#c8303f"/>
  <path d="M66 62q34-18 68-1" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round"/>
  <circle cx="165" cy="77" r="10" fill="#fff"/>
</svg>`;

export function notFoundPage(): string {
  return layout({
    title: "Lost the shot",
    body: `
      <div class="lost">
        ${lights}
        <h1>All is calm, all is lost</h1>
        <div class="monitor">
          <div class="snowfall" aria-hidden="true"></div>
          <div class="drift" aria-hidden="true"></div>
          <p class="tally">On air</p>
          <p class="cam">CAM 404</p>
          ${gary}
          <p class="chyron" role="status">Page missing. Camera operator suspiciously close.</p>
        </div>
        <p>It's all Gary's fault.</p>
        <p class="actions">
          <button type="button" class="big" id="boop" hidden>Boop Gary's nose</button>
          <a class="button home" href="/">Sleigh back home</a>
        </p>
        <p class="muted small" id="boops"></p>
      </div>
      <script src="/lost.js" type="module"></script>`,
  });
}

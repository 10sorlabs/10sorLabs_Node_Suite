import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

const REVIEW = "TenSorLabsDatasetSlots";
const SAVE = "TenSorLabsDatasetSave";

const panels = new WeakMap();

const initial = () => ({
  mode: "all",
  picked: [],
  revision: "initial",
  rows: [],
});

const template = `
<style>

:host {
  display: block;
  color-scheme: dark;
  font: 13px/1.35 Inter, system-ui, sans-serif;
  color: #eef3ff;

  --mint: #86f4d0;
}

* {
  box-sizing: border-box;
}

[hidden] {
  display: none !important;
}

section {
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 9px;
  padding: 7px;
  background: #161b26;
}

header,
nav,
label {
  display: flex;
  align-items: center;
  gap: 7px;
}

header,
nav {
  flex-wrap: wrap;
}

strong {
  font-size: 16px;
  letter-spacing: -.7px;
}

b,
output,
small {
  color: var(--mint);
}

header span {
  font-size: 10px;
  letter-spacing: 1.4px;
  color: #b1bed2;
}

output,
#clear,
small {
  margin-left: auto;
}

button {
  color: inherit;
  background: #242d3e;
  border: 1px solid #354057;
  border-radius: 8px;
  cursor: pointer;
  padding: 7px 10px;
  font: inherit;
}

button:hover,
button[aria-pressed=true],
article.active {
  border-color: var(--mint);
  background: #213b3b;
  color: var(--mint);
}

button:disabled {
  opacity: .45;
  cursor: default;
}

/* =========================================
   ADAPTIVE GALLERY
========================================= */

.stage {
  position: relative;
  flex: 1;
  min-height: 0;
}

main {
  height: 100%;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  display: grid;
  gap: 8px;
}

article {
  min-width: 0;
  min-height: 0;

  background: #222b3b;
  border: 1px solid #374255;
  border-radius: 10px;

  overflow: hidden;

  display: grid;
  grid-template-rows: minmax(0, 1fr) 32px;
}

.thumb {
  padding: 0;
  border: 0;
  border-radius: 0;

  min-height: 0;

  cursor: zoom-in;
  background: #10151e;
}

img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

label {
  cursor: pointer;
  padding: 0 6px;
  font-weight: 600;
  font-size: 12px;
}

input {
  width: 16px;
  height: 16px;
  margin: 0;
  accent-color: var(--mint);
}

small {
  font-size: 9px;
}

footer,
.empty {
  color: #acbbd1;
  font-size: 12px;
}

.empty {
  display: grid;
  place-items: center;
  border: 1px dashed #46546b;
  border-radius: 10px;
}

/* =========================================
   CAROUSEL
========================================= */

#zoom {
  position: absolute;
  inset: 0;

  background: #10151e;
  border-radius: 10px;

  overflow: hidden;
  outline: none;
}

#photo {
  position: absolute;
  inset: 0 0 46px;

  cursor: zoom-out;
}

#zoom button {
  background: #121c2ee8;
}

#zoom button:hover,
#zoom button[aria-pressed=true] {
  background: #205146;
}

.arrow {
  position: absolute;
  top: 45%;

  transform: translateY(-50%);

  font-size: 30px;
  width: 42px;
  padding: 4px;
}

#prev {
  left: 9px;
}

#next {
  right: 9px;
}

#close {
  position: absolute;
  right: 9px;
  top: 9px;
  font-size: 18px;
}

.bar {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;

  height: 46px;

  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
}

#quality {
  font-size: 11px;
  color: #aebacf;
}

</style>

<section>

  <header>
    <strong><b>10</b>sorLabs</strong>
    <span>DATASET REVIEW</span>
    <output></output>
  </header>

  <nav>
    <button id="all">Full run</button>
    <button id="selected">Selected only</button>
    <button id="clear">Clear selection</button>
  </nav>

  <div class="stage">

    <main></main>

    <div id="zoom" hidden tabindex="-1">

      <div id="photo"></div>

      <button
        class="arrow"
        id="prev"
        aria-label="Previous"
      >‹</button>

      <button
        class="arrow"
        id="next"
        aria-label="Next"
      >›</button>

      <button
        id="close"
        aria-label="Close"
      >×</button>

      <div class="bar">

        <b id="count"></b>

        <span id="quality"></span>

        <button id="pick"></button>

      </div>

    </div>

  </div>

  <footer></footer>

</section>
`;

function create(node, name) {

  const host = document.createElement("div");

  const root = host.attachShadow({
    mode: "open",
  });

  root.innerHTML = template;

  const $ = (s) => root.querySelector(s);

  const grid = $("main");
  const zoom = $("#zoom");
  const photo = $("#photo");

  let state = initial();

  let latest = [];
  let index = -1;
  let timer;
  let ticket = 0;

  const cache = new Map();

  const number = (i) =>
    String(i + 1).padStart(2, "0");

  /* =========================================
     SMART GRID LAYOUT
  ========================================= */

  function fit() {

    const n = state.rows.length;

    const w = grid.clientWidth;
    const h = grid.clientHeight;

    if (!w || !h) return;

    const max = Math.min(
      n,
      Math.max(
        1,
        Math.floor((w + 8) / 110)
      )
    );

    let best = -1;
    let cols = Math.max(1, max);

    for (let c = 1; c <= max; c++) {

      const r = Math.ceil(n / c);

      const x = (w + 8) / c - 10;
      const y = (h + 8) / r - 42;

      if (y < 100) continue;

      // Maximize visible image size.
      // Penalize unnecessary empty slots.

      const score =
        Math.min(x, y * 2 / 3) *
        Math.sqrt(n / (c * r));

      if (score > best) {
        best = score;
        cols = c;
      }

    }

    grid.style.gridTemplateColumns =
      "repeat(" + cols + ", minmax(0, 1fr))";

    grid.style.gridAutoRows =
      best < 0 && n
        ? "190px"
        : "minmax(0, 1fr)";

  }

  new ResizeObserver(fit).observe(grid);

  /* =========================================
     INTERFACE STATE
  ========================================= */

  function refresh() {

    const all = state.mode === "all";

    const n = state.rows.length;
    const picked = state.picked;

    $("#all").setAttribute(
      "aria-pressed",
      String(all)
    );

    $("#selected").setAttribute(
      "aria-pressed",
      String(!all)
    );

    $("#selected").disabled = !picked.length;

    $("#clear").disabled = !picked.length;

    $("output").textContent = all
      ? "All prompts"
      : picked.length + " / " + n + " selected";

    $("footer").textContent =
      index >= 0
        ? "← → Navigate · Space Select · Esc Close"
        : all
          ? "Run generates the entire list."
          : picked.length
            ? "Run regenerates " +
              picked.length +
              " selected slots."
            : "Select slots or choose Full run before running.";

    for (const box of grid.querySelectorAll("input")) {

      box.checked = picked.includes(
        Number(box.value)
      );

      box.closest("article").classList.toggle(
        "active",
        box.checked
      );

    }

    const on = picked.includes(index + 1);

    $("#pick").textContent = on
      ? "✓ Selected"
      : "Select";

    $("#pick").setAttribute(
      "aria-pressed",
      String(on)
    );

  }

  function edit(mode, picked) {

    node.graph?.beforeChange?.();

    state.mode = picked.length ? "selected" : "all";

    state.picked = picked.sort(
      (a, b) => a - b
    );

    refresh();

    node.graph?.afterChange?.();

    node.setDirtyCanvas?.(true, true);

  }

  function toggle(i) {

    const ids = new Set(state.picked);

    if (!ids.delete(i + 1)) {
      ids.add(i + 1);
    }

    edit("selected", [...ids]);

  }

  $("#all").onclick = () =>
    edit("all", []);

  $("#selected").onclick = () =>
    edit("selected", state.picked);

  $("#clear").onclick = () =>
    edit("selected", []);

  /* =========================================
     IMAGE LOADING AND CACHE
  ========================================= */

  function url(i) {

    const f = state.rows[i].file;

    return api.apiURL(
      "/view?" +
        new URLSearchParams({
          filename: f.filename,
          subfolder: f.subfolder || "",
          type: "output",
        })
    );

  }

  function load(i, priority) {

    const key = url(i);

    let img = cache.get(key);

    if (!img) {

      img = new Image();

      img.decoding = "async";
      img.fetchPriority = priority;
      img.alt = "Slot " + number(i);
      img.src = key;

      cache.set(key, img);

    }

    if (priority === "high") {
      img.fetchPriority = "high";
    }

    return img;

  }

  /* =========================================
     CAROUSEL
  ========================================= */

  function show(i) {

    const n = state.rows.length;

    if (!n) return;

    // Circular navigation.

    index = (i + n) % n;

    const current = index;
    const id = ++ticket;

    clearTimeout(timer);

    zoom.hidden = false;

    zoom.focus({
      preventScroll: true,
    });

    $("#count").textContent =
      "#" + number(index) + " / " + n;

    $("#prev").disabled = n === 1;
    $("#next").disabled = n === 1;

    const neighbours = [
      (index + n - 1) % n,
      (index + 1) % n,
    ];

    // Keep only the current, previous
    // and next full-resolution images.

    const keep = new Set(
      [index, ...neighbours].map(url)
    );

    for (const key of cache.keys()) {

      if (!keep.has(key)) {
        cache.delete(key);
      }

    }

    // Display the existing thumbnail immediately.

    const preview = grid.children[index]
      .querySelector("img")
      .cloneNode();

    preview.loading = "eager";

    photo.replaceChildren(preview);

    $("#quality").textContent = "Preview";

    // Load the original image asynchronously.

    const full = load(index, "high");

    full.decode()
      .then(() => {

        // Prevent older requests from replacing
        // a newer image during fast navigation.

        if (ticket !== id) return;

        photo.replaceChildren(full);

        $("#quality").textContent = "Original";

      })
      .catch(() => {

        if (ticket !== id) return;

        cache.delete(url(current));

        $("#quality").textContent =
          "Preview only";

      });

    // Preload adjacent images after navigation settles.

    timer = setTimeout(() => {

      if (ticket === id) {

        for (const j of neighbours) {
          load(j, "low");
        }

      }

    }, 180);

    refresh();

  }

  function close() {

    ticket++;

    clearTimeout(timer);

    zoom.hidden = true;

    photo.replaceChildren();

    index = -1;

    refresh();

  }

  $("#prev").onclick = () =>
    show(index - 1);

  $("#next").onclick = () =>
    show(index + 1);

  $("#close").onclick = close;

  photo.onclick = close;

  $("#pick").onclick = () => {

    toggle(index);

    zoom.focus({
      preventScroll: true,
    });

  };

  /* =========================================
     KEYBOARD NAVIGATION
  ========================================= */

  function keys(e) {

    if (
      index < 0 ||
      !host.isConnected ||
      !host.matches(":focus-within")
    ) {
      return;
    }

    if (
      e.ctrlKey ||
      e.altKey ||
      e.metaKey
    ) {
      return;
    }

    if (
      ![
        "ArrowLeft",
        "ArrowRight",
        "Escape",
        " ",
      ].includes(e.key)
    ) {
      return;
    }

    e.preventDefault();
    e.stopImmediatePropagation();

    if (e.key === "Escape") {

      close();

    } else if (e.key === " ") {

      if (!e.repeat) {
        toggle(index);
      }

    } else {

      show(
        index +
        (e.key === "ArrowRight" ? 1 : -1)
      );

    }

  }

  host.addEventListener("focusin", () =>
    window.addEventListener(
      "keydown",
      keys,
      true
    )
  );

  host.addEventListener("focusout", () =>
    window.removeEventListener(
      "keydown",
      keys,
      true
    )
  );

  /* =========================================
     GALLERY RENDERING
  ========================================= */

  function draw() {

    const y = grid.scrollTop;

    close();

    cache.clear();

    if (!state.rows.length) {

      grid.innerHTML = `
        <div class="empty">
          Choose Full run to generate your dataset.
        </div>
      `;

    } else {

      grid.querySelector(".empty")?.remove();

      while (
        grid.children.length > state.rows.length
      ) {
        grid.lastElementChild.remove();
      }

      state.rows.forEach((row, i) => {

        let tile = grid.children[i];

        // Reuse existing tiles where possible.

        if (!tile) {

          tile = document.createElement("article");

          tile.innerHTML = `
            <button class="thumb">
              <img
                loading="lazy"
                decoding="async"
              >
            </button>

            <label>
              <input type="checkbox">
              <span></span>
              <small></small>
            </label>
          `;

          tile.querySelector("span").textContent =
            "#" + number(i);

          const box = tile.querySelector("input");

          box.value = i + 1;

          box.onchange = () => toggle(i);

          tile.querySelector("button").onclick =
            () => show(i);

          grid.append(tile);

        }

        const img = tile.querySelector("img");

        const src =
          url(i) + "&preview=webp;80";

        img.alt = "Slot " + number(i);

        // Only reload changed images.

        if (img.getAttribute("src") !== src) {
          img.src = src;
        }

        tile.querySelector("small").textContent =
          latest.includes(i + 1)
            ? "NEW"
            : "";

      });

    }

    refresh();

    fit();

    grid.scrollTop = y;

  }

  /* =========================================
     WORKFLOW SERIALIZATION
  ========================================= */

  const serialize = () =>
    JSON.stringify(state);

  function restore(raw) {

    if (raw === serialize()) return;

    try {

      const data = JSON.parse(raw);

      if (
        !["all", "selected"].includes(data.mode) ||
        !Array.isArray(data.picked) ||
        !data.rows.every(
          (r) =>
            typeof r.file.filename === "string"
        )
      ) {
        throw Error();
      }

      state = data;

      state.mode = state.picked.length
        ? "selected"
        : "all";

    } catch {

      state = {
        ...initial(),
        mode: "selected",
      };

    }

    latest = [];

    draw();

  }

  /* =========================================
     RECEIVE GENERATED IMAGES
  ========================================= */

  function accept(data) {

    if (
      !data?.rows?.length ||
      data.parent !== state.revision
    ) {
      return;
    }

    state = {
      mode: "all",
      picked: [],
      revision: data.revision,
      rows: data.rows,
    };

    latest = data.ids || [];

    draw();

    node.setDirtyCanvas?.(true, true);

    node.graph?.change?.();

  }

  /* =========================================
     COMFYUI EVENT HANDLING
  ========================================= */

  for (const ev of [
    "pointerdown",
    "mousedown",
    "click",
    "dblclick",
    "wheel",
    "keydown",
    "keyup",
  ]) {

    host.addEventListener(ev, (e) =>
      e.stopPropagation()
    );

  }

  const widget = node.addDOMWidget(
    name,
    "TENSORLABS_REVIEW",
    host,
    {
      serialize: true,
      hideOnZoom: false,

      getValue: serialize,
      setValue: restore,

      getMinHeight: () => 360,
      getHeight: () => "100%",
    }
  );

  widget.computeLayoutSize = () => ({
    minWidth: 320,
    minHeight: 360,
  });

  widget.serializeValue = serialize;

  panels.set(node, accept);

  draw();

  return { widget };

}

/* =========================================
   DATASET SAVE CONNECTION
========================================= */

function receive(save, output) {

  const data = output?.ten_sor_review?.[0];

  if (data) {

    panels.get(
      save.getInputNode?.(1)
    )?.(data);

  }

}

/* =========================================
   EXTENSION REGISTRATION
========================================= */

app.registerExtension({

  name: "10sorLabs.DatasetReview",

  getCustomWidgets() {

    return {
      TENSORLABS_REVIEW: create,
    };

  },

  beforeRegisterNodeDef(Node, data) {

    if (![SAVE, REVIEW].includes(data.name)) {
      return;
    }

    const proto = Node.prototype;

    const created = proto.onNodeCreated;

    proto.onNodeCreated = function (...args) {

      const result =
        created?.apply(this, args);

      this.color = "#2A2F3A";
      this.bgcolor = "#161B26";

      if (data.name === REVIEW) {

        this.setSize([
          Math.max(760, this.size[0]),
          710,
        ]);

      }

      return result;

    };

    if (data.name === SAVE) {

      const executed = proto.onExecuted;

      proto.onExecuted = function (
        output,
        ...args
      ) {

        const result = executed?.call(
          this,
          output,
          ...args
        );

        receive(this, output);

        return result;

      };

    }

  },

  setup() {

    api.addEventListener(
      "executed",
      ({ detail }) => {

        if (!detail?.output?.ten_sor_review) {
          return;
        }

        const save =
          app.graph?.getNodeById(detail.node) ??
          app.graph?.getNodeById(Number(detail.node));

        if (save?.type === SAVE) {

          receive(save, detail.output);

        }

      }
    );

  },

});

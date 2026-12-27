import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

const REVIEW = "TenSorLabsDatasetSlots",
  SAVE = "TenSorLabsDatasetSave";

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
  color: #f2f6ff;
  --mint: #86f4d0;
  --muted: #aebacf;
}

* {
  box-sizing: border-box;
}

section {
  padding: 5px 9px;
  background: #161b26;
  height: 100%;
  display: flex;
  flex-direction: column;
}

header, nav, footer, .line {
  display: flex;
  align-items: center;
  gap: 10px;
}

header, nav, footer {
  flex-shrink: 0;
}

header, nav {
  flex-wrap: wrap;
  height: auto;
  min-height: 36px;
}

strong {
  font-size: 16px;
  letter-spacing: -.7px;
}

b, output {
  color: var(--mint);
}

header span {
  font-size: 10px;
  letter-spacing: 1.55px;
  color: var(--muted);
}

output {
  margin-left: auto;
  font-weight: 650;
  font-size: 12px;
}

nav {
  margin: 6px 0 12px;
  gap: 6px;
}

button {
  color: #d8e2f1;
  background: #242d3e;
  border: 1px solid #354057;
  border-radius: 8px;
  cursor: pointer;
  padding: 7px 11px;
  font: inherit;
}

button:hover,
button:focus-visible,
button[aria-pressed=true] {
  border-color: #538b82;
  background: #213b3b;
  color: var(--mint);
}

button:disabled {
  opacity: .42;
  cursor: default;
}

#clear {
  margin-left: auto;
}

main {
  display: grid;
  grid-template-columns: repeat(
    auto-fill,
    minmax(min(122px, 100%), 1fr)
  );
  grid-auto-rows: max-content;
  align-content: start;
  gap: 9px;
  padding-right: 4px;
  flex: 1 1 0;
  min-height: 0;
  height: auto;
  overflow-y: auto;
  overflow-x: hidden;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-gutter: stable;
  scrollbar-color: #48566c #161b26;
}

article {
  border: 1px solid #354057;
  border-radius: 10px;
  background: #202736;
  overflow: hidden;
  min-width: 0;
  min-height: max-content;
}

article.picked {
  border-color: var(--mint);
  background: #213b3b;
}

label {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 6px;
  min-height: 36px;
  cursor: pointer;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}

input {
  accent-color: var(--mint);
  width: 16px;
  height: 16px;
  cursor: pointer;
  margin: 0;
  flex-shrink: 0;
}

small {
  font-size: 10px;
  font-weight: 550;
  color: var(--mint);
  margin-left: auto;
}

.thumb {
  position: relative;
  display: block;
  width: 100%;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: #111720;
  cursor: zoom-in;
}

img {
  display: block;
  width: 100%;
  object-fit: contain;
  aspect-ratio: 2/3;
  color: var(--muted);
  font: 12px system-ui;
}

.thumb:hover {
  background: #121c29;
}

.empty {
  grid-column: 1/-1;
  height: auto;
  min-height: 180px;
  border: 1px dashed #41566a;
  border-radius: 12px;
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 8px;
  color: var(--muted);
}

.empty b {
  font-size: 16px;
}

footer {
  padding-top: 10px;
  color: var(--muted);
  font-size: 12px;
}

#zoom {
  flex: 1 1 0;
  min-height: 0;
  height: auto;
  background: #111720;
  border-radius: 10px;
  position: relative;
}

#zoom img {
  height: 100%;
  width: 100%;
  object-fit: contain;
  cursor: zoom-out;
}

#close {
  position: absolute;
  top: 8px;
  right: 8px;
}

[hidden] {
  display: none !important;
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

  <main></main>

  <div id="zoom" hidden>
    <img alt="Full preview">
    <button id="close">Close ×</button>
  </div>

  <footer></footer>

</section>`;

function create(node, name) {
  const host = document.createElement("div"),
    root = host.attachShadow({ mode: "open" });

  root.innerHTML = template;

  const $ = (s) => root.querySelector(s),
    grid = $("main"),
    zoom = $("#zoom");

  let state = initial(),
    latest = [],
    broken = false;

  function close() {
    zoom.hidden = true;
    grid.hidden = false;
    $("#zoom img").removeAttribute("src");
  }

  $("#close").onclick = close;
  $("#zoom img").onclick = close;

  function refresh() {
    const all = state.mode === "all",
      count = state.picked.length,
      n = state.rows.length;

    $("#all").setAttribute("aria-pressed", String(all));

    $("#selected").setAttribute(
      "aria-pressed",
      String(!all)
    );

    $("#selected").disabled = !n;
    $("#clear").disabled = !count;

    $("output").textContent = all
      ? "All prompts"
      : count + " / " + n + " selected";

    $("footer").textContent = broken
      ? "Review data unavailable. Choose Full run to reset."
      : all
        ? "Run generates the entire incoming list. Previous files are kept."
        : count
          ? "Run regenerates slots " + state.picked.join(", ") + "."
          : "Tick slots to regenerate. Click a preview to enlarge.";

    for (const el of grid.querySelectorAll("input")) {
      el.checked = state.picked.includes(Number(el.value));

      el.closest("article").classList.toggle(
        "picked",
        el.checked
      );
    }
  }

  function edit(mode, picked) {
    node.graph?.beforeChange?.();

    state.mode = mode;
    state.picked = picked.sort((a, b) => a - b);

    if (mode === "all") broken = false;

    refresh();

    node.graph?.afterChange?.();
    node.setDirtyCanvas?.(true, true);
  }

  $("#all").onclick = () => edit("all", []);

  $("#selected").onclick = () =>
    edit("selected", state.picked);

  $("#clear").onclick = () =>
    edit("selected", []);

  function draw() {
    const y = grid.scrollTop;

    close();
    grid.replaceChildren();

    if (!state.rows.length) {
      grid.innerHTML = `
        <div class="empty">
          <b>Ready for your first run</b>
          <span>
            Generate the list, then tick individual slots.
          </span>
        </div>
      `;
    }

    for (const [index, row] of state.rows.entries()) {
      const id = index + 1,
        num = String(id).padStart(2, "0"),
        file = row.file;

      const tile = document.createElement("article");

      tile.innerHTML = `
        <button class="thumb">
          <img loading="lazy">
        </button>
        <label>
          <input type="checkbox">
          <span></span>
          <small></small>
        </label>
      `;

      const img = tile.querySelector("img"),
        box = tile.querySelector("input");

      const url = api.apiURL(
        "/view?" +
          new URLSearchParams({
            filename: file.filename,
            subfolder: file.subfolder || "",
            type: "output",
          })
      );

      img.alt = "Slot " + num;

      img.onerror = () => {
        img.alt = "File unavailable · " + num;
      };

      img.src = url + "&preview=webp;80";

      tile.querySelector("button").title =
        "Enlarge slot " + num;

      tile.querySelector("button").onclick = () => {
        grid.hidden = true;
        zoom.hidden = false;

        $("#zoom img").src = url;
        $("#close").textContent = "#" + num + "   ×";
      };

      tile.querySelector("span").textContent =
        "#" + num;

      if (latest.includes(id)) {
        tile.querySelector("small").textContent = "NEW";
      }

      box.value = id;

      box.onchange = () =>
        edit(
          "selected",
          box.checked
            ? [...state.picked, id]
            : state.picked.filter((v) => v !== id)
        );

      grid.append(tile);
    }

    refresh();
    grid.scrollTop = y;
  }

  const serialize = () => JSON.stringify(state);

  function restore(raw) {
    if (raw === serialize()) return;

    try {
      const saved = JSON.parse(raw);

      if (
        !["all", "selected"].includes(saved.mode) ||
        !Array.isArray(saved.picked) ||
        !saved.rows.every(
          (r) => typeof r.file.filename === "string"
        )
      ) {
        throw Error();
      }

      state = saved;
      broken = false;
    } catch {
      state = {
        ...initial(),
        mode: "selected",
      };

      broken = true;
    }

    latest = [];
    draw();
  }

  function accept(data) {
    if (
      !data ||
      data.parent !== state.revision ||
      !data.rows?.length
    ) {
      return;
    }

    state = {
      mode: "selected",
      picked: [],
      revision: data.revision,
      rows: data.rows,
    };

    latest = data.ids;
    broken = false;

    draw();

    node.setDirtyCanvas?.(true, true);
    node.graph?.change?.();
  }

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

function receive(save, output) {
  const data = output?.ten_sor_review?.[0];

  if (!data) return;

  const review = save.getInputNode?.(1);

  if (review) {
    panels.get(review)?.(data);
  }
}

app.registerExtension({
  name: "10sorLabs.DatasetReview",

  getCustomWidgets() {
    return {
      TENSORLABS_REVIEW: create,
    };
  },

  beforeRegisterNodeDef(Node, data) {
    if (![SAVE, REVIEW].includes(data.name)) return;

    const proto = Node.prototype,
      created = proto.onNodeCreated;

    proto.onNodeCreated = function (...args) {
      const result = created?.apply(this, args);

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

      proto.onExecuted = function (output, ...args) {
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
    api.addEventListener("executed", ({ detail }) => {
      if (!detail?.output?.ten_sor_review) return;

      const save =
        app.graph?.getNodeById(detail.node) ??
        app.graph?.getNodeById(Number(detail.node));

      if (save?.type === SAVE) {
        receive(save, detail.output);
      }
    });
  },
});

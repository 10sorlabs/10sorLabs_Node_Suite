import { app } from "../../scripts/app.js";

const template = `
<style>
:host {
  display:block;
  color-scheme:dark;
  font:13px/1.4 Inter,system-ui,sans-serif;
  color:#f2f6ff;

  clip-path:polygon(
    0 0,
    calc(100% - 108px) 0,
    calc(100% - 108px) 68px,
    100% 68px,
    100% 100%,
    0 100%
  );
}

* {
  box-sizing:border-box;
}

section {
  height:100%;
  display:flex;
  flex-direction:column;
  gap:6px;
  padding:4px 10px 8px;
  background:#161b26;
}

header,
.line,
nav {
  display:flex;
  align-items:center;
  gap:10px;
  flex-shrink:0;
}

header {
  height:34px;
}

header,
.top {
  margin-right:108px;
}

strong {
  font-size:16px;
  letter-spacing:-.7px;
}

b,
output {
  color:#86f4d0;
}

header span {
  font-size:10px;
  letter-spacing:1.5px;
  color:#aebacf;
}

output {
  margin-left:auto;
  font-size:12px;
  font-weight:600;
}

output.warn {
  color:#ffc19e;
}

label {
  font-size:12px;
  font-weight:550;
}

small {
  color:#aebacf;
  font-size:11px;
  font-weight:400;
}

.line {
  justify-content:space-between;
}

input,
textarea {
  display:block;
  width:100%;
  border:1px solid #354056;
  border-radius:8px;
  background:#202736;
  color:inherit;
  font:inherit;
  padding:8px 10px;
  outline:none;
  user-select:text;

  scrollbar-width:thin;
  scrollbar-color:#52617a #202736;
  overscroll-behavior:contain;
}

input:focus,
textarea:focus {
  border-color:#86f4d0;
}

::placeholder {
  color:#8f9cb4;
}

textarea {
  resize:none;
  overflow:auto;
}

#prefix {
  flex:0 0 64px;
}

#body {
  flex:1 1 0;
  min-height:100px;
  font-size:14px;
  line-height:1.6;
  padding:12px;
}

#suffix {
  flex:0 0 36px;
}

nav label {
  flex:1;
  min-width:0;
}

nav input {
  margin-top:4px;
  height:36px;
}
</style>

<section>

  <header>
    <strong><b>10</b>sorLabs</strong>
    <span>PROMPT LIST</span>
    <output></output>
  </header>

  <div class="line top">
    <label for="prefix">Prepend</label>
    <small>Optional</small>
  </div>

  <textarea
    id="prefix"
    placeholder="Shared instructions…"
    spellcheck="false"
  ></textarea>

  <div class="line">
    <label for="body">Prompts</label>
    <small>One per line · blank lines skipped</small>
  </div>

  <textarea
    id="body"
    placeholder="Enter one prompt per line…"
    spellcheck="false"
  ></textarea>

  <div class="line">
    <label for="suffix">Append</label>
    <small>Optional</small>
  </div>

  <input
    id="suffix"
    placeholder="Shared ending…"
    autocomplete="off"
  >

  <nav>

    <label>
      Start index
      <small>· first = 0</small>

      <input
        id="start"
        type="number"
        min="0"
        step="1"
        value="0"
      >
    </label>

    <label>
      Max rows
      <small>· all = 0</small>

      <input
        id="limit"
        type="number"
        min="0"
        step="1"
        value="0"
      >
    </label>

  </nav>

</section>`;

function create(node, name) {
  const host = document.createElement("div");

  const root = host.attachShadow({
    mode: "open"
  });

  root.innerHTML = template;

  const $ = (s) => root.querySelector(s);

  const fields = {
    prepend_text: $("#prefix"),
    multiline_text: $("#body"),
    append_text: $("#suffix"),
    start_index: $("#start"),
    max_rows: $("#limit")
  };

  function read() {
    return Object.fromEntries(
      Object.entries(fields).map(([key, el]) => [
        key,
        el.type === "number"
          ? Number(el.value)
          : el.value
      ])
    );
  }

  const serialize = () => JSON.stringify(read());

  function update() {
    const {
      multiline_text,
      start_index: start,
      max_rows: limit
    } = read();

    const total = multiline_text
      .split(/\r?\n/)
      .filter((s) => s.trim())
      .length;

    const valid = [start, limit].every(
      (x) => Number.isSafeInteger(x) && x >= 0
    );

    const count = valid
      ? Math.max(
          0,
          Math.min(total - start, limit || total)
        )
      : 0;

    $("output").textContent =
      count + " / " + total + " prompts";

    $("output").classList.toggle(
      "warn",
      !valid || (total > 0 && !count)
    );
  }

  function restore(value) {
    let data;

    try {
      data = JSON.parse(value || "{}");
    } catch {
      data = {};
    }

    for (const [key, el] of Object.entries(fields)) {
      el.value =
        data?.[key] ??
        (el.type === "number" ? 0 : "");
    }

    update();
  }

  let editing = false;

  for (const el of Object.values(fields)) {
    el.addEventListener("beforeinput", () => {
      if (!editing) {
        node.graph?.beforeChange?.();
        editing = true;
      }
    });

    el.addEventListener("input", () => {
      update();
      node.setDirtyCanvas?.(true, true);
    });

    el.addEventListener("blur", () => {
      if (el.type === "number" && !el.value) {
        el.value = "0";
      }

      if (editing) {
        node.graph?.afterChange?.();
      }

      editing = false;
      update();
    });
  }

  for (const event of [
    "pointerdown",
    "mousedown",
    "click",
    "dblclick",
    "keydown",
    "keyup",
    "paste",
    "copy",
    "cut",
    "wheel"
  ]) {
    host.addEventListener(event, (e) => {
      e.stopPropagation();
    });
  }

  const widget = node.addDOMWidget(
    name,
    "TENSORLABS_PROMPTS",
    host,
    {
      serialize: true,
      hideOnZoom: false,

      getValue: serialize,
      setValue: restore,

      getMinHeight: () => 440,
      getHeight: () => "100%"
    }
  );

  widget.computeLayoutSize = () => ({
    minWidth: 440,
    minHeight: 440
  });

  widget.serializeValue = serialize;

  update();

  return { widget };
}

app.registerExtension({
  name: "10sorLabs.PromptList",

  getCustomWidgets() {
    return {
      TENSORLABS_PROMPTS: create
    };
  },

  beforeRegisterNodeDef(Node, data) {
    if (data.name !== "TenSorLabsPromptList") {
      return;
    }

    const proto = Node.prototype;
    const created = proto.onNodeCreated;

    proto.onNodeCreated = function (...args) {
      const result = created?.apply(this, args);

      this.color = "#2A2F3A";
      this.bgcolor = "#161B26";

      this.widgets_start_y = 4;

      this.setSize([
        Math.max(620, this.size[0]),
        700
      ]);

      return result;
    };
  }
});

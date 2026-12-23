import { app } from "../../scripts/app.js";

const ID = "TenSorLabsPromptList";
const HEIGHT = 564;
const WIDTH = 490;
const template = `
<style>
:host{display:block;color-scheme:dark;font:13px/1.4 Inter,system-ui,sans-serif;color:#f2f6ff;--mint:#86f4d0;--muted:#aebacf}
*{box-sizing:border-box}
:host{clip-path:inset(0 108px 0 0)}section{margin-right:108px;padding:4px 10px 6px;min-width:0;background:#161b26}
header,.line,nav{display:flex;align-items:center;gap:8px}
header{height:36px;margin-bottom:9px}
strong{font-size:16px;letter-spacing:-.7px}
b,output{color:var(--mint)}
header span{font-size:10px;letter-spacing:1.55px;color:var(--muted)}
output{margin-left:auto;background:#203935;padding:4px 8px;border-radius:6px;white-space:nowrap;font-size:11px;font-weight:650}
label{display:block;font-weight:550;font-size:12px}
small{font-size:11px;font-weight:400;color:var(--muted)}
.line{justify-content:space-between;margin-bottom:5px}
input,textarea,button{font:inherit;color:inherit;background:#202736;border:1px solid #354056;border-radius:8px;outline:none}
input,textarea{display:block;width:100%;padding:8px 10px;height:36px;user-select:text;margin:0 0 11px}
textarea{height:160px;resize:none;line-height:1.6;overflow:auto;scrollbar-width:thin}
::placeholder{color:#8f9cb4}
input:focus,textarea:focus,button:focus-visible{border-color:var(--mint)}
nav{gap:12px}nav label{flex:1;min-width:0}nav input{margin-top:5px;font-weight:400;font-variant-numeric:tabular-nums}
button{cursor:pointer;height:24px;width:28px;line-height:1;padding:0;font-size:16px}
button:disabled{opacity:.35;cursor:default}
button:hover:enabled{color:var(--mint);border-color:#538b82}
.preview{margin-top:2px;background:#1a2932;border-radius:9px;padding:8px 10px;border:1px solid #30504f}
.preview .line{justify-content:flex-start}
.preview small{margin-left:auto}
.preview b{font-size:11px}
p{margin:0;height:52px;overflow:auto;overflow-wrap:anywhere;white-space:pre-wrap;scrollbar-width:thin;font-size:12px;line-height:17px}
.warn{color:#ffc19e}
</style>
<section>
<header><strong><b>10</b>sorLabs</strong><span>PROMPT LIST</span><output>0 prompts</output></header>
<div class="line"><label for="prefix">Prepend</label><small>Optional</small></div>
<input id="prefix" placeholder="Photograph of the same woman," autocomplete="off">
<div class="line"><label for="body">Prompts</label><small>One per line · blank lines skipped</small></div>
<textarea id="body" spellcheck="false" placeholder="facing the camera, neutral expression,&#10;three-quarter view, gentle smile,&#10;left profile, relaxed expression,"></textarea>
<div class="line"><label for="suffix">Append</label><small>Optional</small></div>
<input id="suffix" placeholder="soft studio light, white background." autocomplete="off">
<nav>
<label>Start index <small>· first = 0</small><input type="number" min="0" step="1" value="0" id="start"></label>
<label>Max rows <small>· all = 0</small><input type="number" min="0" step="1" value="0" id="limit"></label>
</nav>
<div class="preview"><div class="line"><b>Preview</b><small></small>
<button type="button" aria-label="Previous prompt">‹</button><button type="button" aria-label="Next prompt">›</button></div>
<p></p></div>
</section>`;

function create(node, name) {
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = template;
  const $ = (s) => root.querySelector(s);
  const fields = {
    prepend_text: $("#prefix"),
    multiline_text: $("#body"),
    append_text: $("#suffix"),
    start_index: $("#start"),
    max_rows: $("#limit"),
  };
  const [prev, next] = root.querySelectorAll("button");
  let cursor = 0,
    editing = false;
  function read() {
    return Object.fromEntries(
      Object.entries(fields).map(([k, el]) => [
        k,
        el.type === "number"
          ? el.value === "" && !el.validity.badInput
            ? 0
            : el.valueAsNumber
          : el.value,
      ]),
    );
  }
  const serialize = () => JSON.stringify(read());
  function render() {
    const {
      prepend_text,
      multiline_text,
      append_text,
      start_index: start,
      max_rows: limit,
    } = read();
    const rows = multiline_text
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter(Boolean);
    const valid = [start, limit].every(
      (x) => Number.isSafeInteger(x) && x >= 0,
    );
    const count = valid
      ? Math.max(0, Math.min(rows.length - start, limit || rows.length))
      : 0;
    cursor = Math.max(0, Math.min(cursor, count - 1));
    $("output").textContent = count + " / " + rows.length + " prompts";
    $(".preview small").textContent = count ? cursor + 1 + " of " + count : "";
    prev.disabled = cursor === 0;
    next.disabled = cursor + 1 >= count;
    const p = $("p");
    p.classList.toggle("warn", !count && !!rows.length);
    p.textContent = count
      ? [prepend_text.trim(), rows[start + cursor], append_text.trim()]
          .filter(Boolean)
          .join(" ")
      : !valid
        ? "Use non-negative whole numbers."
        : rows.length
          ? "Start index exceeds the list."
          : "Enter one prompt per line to preview the result.";
    p.scrollTop = 0;
  }
  function restore(value) {
    let data;
    try {
      data = JSON.parse(value || "{}");
    } catch {
      data = {};
    }
    for (const [key, el] of Object.entries(fields))
      el.value = data?.[key] ?? (el.type === "number" ? 0 : "");
    cursor = 0;
    render();
  }
  prev.onclick = () => {
    cursor--;
    render();
  };
  next.onclick = () => {
    cursor++;
    render();
  };
  for (const el of Object.values(fields)) {
    el.addEventListener("beforeinput", () => {
      if (!editing) {
        node.graph?.beforeChange?.();
        editing = true;
      }
    });
    el.addEventListener("input", () => {
      if (el.type === "number") cursor = 0;
      render();
      node.setDirtyCanvas?.(true, true);
    });
    el.addEventListener("blur", () => {
      if (el.type === "number" && !el.value) el.value = "0";
      if (editing) {
        editing = false;
        node.graph?.afterChange?.();
      }
      render();
    });
  }
  for (const type of [
    "pointerdown",
    "mousedown",
    "click",
    "dblclick",
    "keydown",
    "keyup",
    "paste",
    "copy",
    "cut",
    "wheel",
  ])
    host.addEventListener(type, (e) => e.stopPropagation());
  const widget = node.addDOMWidget(name, "TENSORLABS_PROMPTS", host, {
    serialize: true,
    hideOnZoom: false,
    getValue: serialize,
    setValue: restore,
    getMinHeight: () => HEIGHT,
    getHeight: () => HEIGHT,
  });
  widget.computeSize = (width) => [width || WIDTH, HEIGHT];
  widget.serializeValue = serialize;
  render();
  return { widget };
}

app.registerExtension({
  name: "10sorLabs.PromptList",
  getCustomWidgets() {
    return { TENSORLABS_PROMPTS: create };
  },
  beforeRegisterNodeDef(Node, data) {
    if (data.name !== ID) return;
    const proto = Node.prototype;
    const created = proto.onNodeCreated;
    proto.onNodeCreated = function (...args) {
      const result = created?.apply(this, args);
      this.color = "#2A2F3A";
      this.bgcolor = "#161B26";
      this.widgets_start_y = 4;
      this.setSize([Math.max(580, this.size[0]), HEIGHT + 22]);
      return result;
    };
    const resize = proto.onResize;
    proto.onResize = function (size, ...args) {
      const result = resize?.call(this, size, ...args);
      size[0] = Math.max(WIDTH, size[0]);
      size[1] = Math.max(HEIGHT + 22, size[1]);
      return result;
    };
  },
});

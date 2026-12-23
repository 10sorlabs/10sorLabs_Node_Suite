import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

const ID = "TenSorLabsReferenceLoader";
const LIMIT = 32;
const formats = {
  image: "png jpg jpeg webp bmp tif tiff".split(" "),
  video: "mp4 mov webm mkv m4v".split(" "),
  audio: "wav flac mp3 ogg m4a aac opus".split(" "),
};
const kindOf = name => Object.keys(formats).find(k =>
  name.includes(".") && formats[k].includes(name.split(".").pop().toLowerCase()));
const accept = list => list.map(s => "." + s).join(",");
const states = new WeakMap();

async function upload(file, kind) {
  const body = new FormData();
  body.append("image", file, file.name);
  body.append("type", "input");
  body.append("subfolder", "10sorLabs");
  const res = await api.fetchApi("/upload/image", {method:"POST", body});
  if (!res.ok) throw Error("Upload failed (" + res.status + ")");
  const data = await res.json();
  if (data.subfolder !== "10sorLabs" || kindOf(data.name) !== kind)
    throw Error("Unexpected upload response");
  return {kind, name:data.name};
}

function create(node, name) {
  const host = document.createElement("div");
  const root = host.attachShadow({mode:"open"});
  root.innerHTML = `
    <link rel="stylesheet" href="${new URL("./loader.css", import.meta.url)}">
    <section>
      <header><strong><b>10</b>sorLabs</strong><span>REFERENCES</span><output></output></header>
      <main></main>
      <button class="drop"><i>＋</i><span>Drop files or <b>browse</b><small>Images · Video · Audio</small></span></button>
      <footer role="status"></footer>
    </section>`;
  const $ = sel => root.querySelector(sel);
  const list = $("main"), drop = $(".drop"), status = $("footer");
  let items = [], busy = false, revision = 0;
  const height = () => 148 + Math.min(items.length, 3) * 84;
  function fit() {
    const min = node.computeSize?.() ?? [384, 220];
    node.setSize([Math.max(384, node.size[0], min[0]),
      Math.max(min[1], height() + 42 + items.length * 22)]);
    node.setDirtyCanvas(true, true);
  }
  function change(action) {
    node.graph?.beforeChange?.();
    try {
      action();
      render();
      fit();
    } finally { node.graph?.afterChange?.(); }
  }
  function remove(i) {
    if (busy) return;
    if (node.outputs[i]?.links?.length && !confirm("Remove this reference and disconnect its cables?")) return;
    change(() => {
      node.removeOutput(i);
      items.splice(i, 1);
    });
  }
  function choose(i = -1) {
    if (busy) return;
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = i < 0;
    input.accept = accept(i < 0 ? Object.values(formats).flat() : formats[items[i].kind]);
    input.onchange = () => add([...input.files], i);
    input.click();
  }
  async function add(files, index = -1) {
    if (busy || !files.length) return;
    const version = revision;
    busy = true;
    drop.disabled = true;
    const errors = [];
    const uploaded = [];
    try {
      for (const file of files) {
        if (index < 0 && items.length + uploaded.length >= LIMIT) {
          errors.push("Limit reached. Add another loader.");
          break;
        }
        status.textContent = "Uploading " + (files.indexOf(file)+1) + " / " + files.length;
        try {
          const kind = kindOf(file.name);
          if (!kind || (index >= 0 && kind !== items[index]?.kind)) throw Error("Unsupported format or wrong type");
          uploaded.push(await upload(file, kind));
          if (revision !== version) return;
        } catch (e) { errors.push(file.name + " · " + e.message); }
      }
      if (uploaded.length && revision === version) {
        change(() => {
          if (index < 0) items.push(...uploaded);
          else items[index] = uploaded[0];
        });
        if (index < 0) list.scrollTop = list.scrollHeight;
      }
    } finally {
      busy = false;
      drop.disabled = items.length >= LIMIT;
      status.textContent = status.title = errors.join(" • ");
    }
  }
  function render() {
    node.outputs ??= [];
    const counters = {image:0, video:0, audio:0};
    list.replaceChildren();
    $("output").textContent = items.length + " / " + LIMIT;
    drop.disabled = busy || items.length >= LIMIT;
    while (node.outputs.length > items.length) node.removeOutput(node.outputs.length - 1);
    items.forEach(({name, kind}, i) => {
      const label = kind + (++counters[kind]);
      const type = kind.toUpperCase();
      if (!node.outputs[i]) node.addOutput(label, type);
      Object.assign(node.outputs[i], {name:label, localized_name:label, type, slot_index:i});
      const row = document.createElement("article");
      row.innerHTML = '<div><b></b><small></small></div><button title="Replace">↻</button><button title="Remove">×</button>';
      row.querySelector("b").textContent = label;
      const filename = row.querySelector("small");
      filename.textContent = filename.title = name;
      const [replace, del] = row.querySelectorAll("button");
      replace.onclick = () => choose(i);
      del.onclick = () => remove(i);
      const media = document.createElement(kind === "image" ? "img" : kind);
      if (kind !== "image") {
        media.controls = true;
        media.preload = "metadata";
      }
      media.onerror = () => {
        filename.textContent = "Preview unavailable · " + name;
        filename.className = "error";
      };
      media.src = api.apiURL("/view?" + new URLSearchParams({filename:name, subfolder:"10sorLabs", type:"input"}));
      row.prepend(media);
      list.append(row);
    });
  }
  drop.onclick = () => choose();
  for (const type of ["pointerdown","mousedown","dblclick","wheel","click"])
    host.addEventListener(type, e => e.stopPropagation());
  for (const type of ["dragenter","dragover","dragleave","drop"])
    host.addEventListener(type, e => {
      e.preventDefault();
      e.stopPropagation();
      drop.classList.toggle("active", type === "dragover" || type === "dragenter");
      if (type === "drop") add([...e.dataTransfer.files]);
    });
  const widget = node.addDOMWidget(name, "TENSORLABS_MEDIA", host, {
    serialize:true, hideOnZoom:false,
    getValue: () => JSON.stringify(items),
    setValue(value) {
      try {
        const parsed = JSON.parse(value || "[]");
        if (!Array.isArray(parsed) || parsed.length > LIMIT || parsed.some(x =>
          typeof x?.name !== "string" || !x.kind || kindOf(x.name) !== x.kind || /[\\/:]/.test(x.name)))
          throw Error("Invalid references");
        revision++;
        items = parsed;
        queueMicrotask(render);
      } catch { status.textContent = "Invalid references. Reload workflow."; }
    },
    getMinHeight: height, getHeight: height,
  });
  widget.computeSize = width => [width || 360, height()];
  widget.serializeValue = () => JSON.stringify(items);
  states.set(node, {render, fit, add});
  return {widget};
}

app.registerExtension({
  name:"10sorLabs.ReferenceLoader",
  getCustomWidgets() { return {TENSORLABS_MEDIA:create}; },
  beforeRegisterNodeDef(Node, data) {
    if (data.name !== ID) return;
    // The server reserves 32 slots. Canvas sockets belong to the manifest.
    for (const key of ["output","output_name","output_is_list","output_tooltips"])
      if (Array.isArray(data[key])) data[key] = [];
    const proto = Node.prototype;
    const created = proto.onNodeCreated, configured = proto.onConfigure;
    proto.onNodeCreated = function(...args) {
      const result = created?.apply(this,args);
      this.color = "#2A2F3A";
      this.bgcolor = "#161B26";
      const state = states.get(this);
      state?.render();
      state?.fit();
      return result;
    };
    proto.onConfigure = function(...args) {
      const result = configured?.apply(this,args);
      queueMicrotask(() => states.get(this)?.render());
      return result;
    };
    proto.onDragOver = e => !!e.dataTransfer?.types?.includes("Files");
    proto.onDragDrop = function(e) {
      const files = [...(e.dataTransfer?.files || [])];
      if (!files.length) return false;
      states.get(this)?.add(files);
      return true;
    };
  }
});

"""Standalone browser checks with stubbed ComfyUI APIs. Run from repo root."""
from pathlib import Path
from playwright.sync_api import sync_playwright

APP = """
export const app = {registerExtension(ext) {
  class Node {
    outputs = [];
    size = [320,180];
    addDOMWidget(name,type,el,options) {
      document.body.append(el);
      return this.widget = {options};
    }
    addOutput(name,type){this.outputs.push({name,type})}
    removeOutput(i){this.outputs.splice(i,1)}
    setSize(size){this.size=size}
    setDirtyCanvas(){}
  }
  ext.beforeRegisterNodeDef(Node,{name:'TenSorLabsReferenceLoader',output:Array(32)});
  const n = window.n = new Node();
  ext.getCustomWidgets().TENSORLABS_MEDIA(n,'references');
  n.onNodeCreated();
}};
"""
API = """
export const api = {apiURL:x=>x,fetchApi:async (url,{body}) =>
  Response.json({name:body.get('image').name,subfolder:body.get('subfolder')})};
"""


def route(r):
    path = r.request.url.split("test.local/")[1]
    if path == "":
        r.fulfill(content_type="text/html", body='<body style="width:370px"><script type=module src="/web/loader.js"></script></body>')
    elif path in ("scripts/app.js","scripts/api.js"):
        r.fulfill(content_type="text/javascript", body=APP if "app.js" in path else API)
    elif path in ("web/loader.js", "web/loader.css"):
        r.fulfill(path=Path(path))
    else:
        r.fulfill(status=404)


with sync_playwright() as pw:
    import os
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"), args=["--no-sandbox"])
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/*",route)
    page.goto("http://test.local/")
    page.wait_for_function("window.n?.widget", timeout=4000)
    assert page.evaluate("n.outputs.length") == 0
    page.evaluate("""() => {
      const dt=new DataTransfer();
      for(const f of ['body.png','face.jpg','v.mp4','music.wav']) dt.items.add(new File(['x'],f));
      document.querySelector('div').dispatchEvent(new DragEvent('drop',{dataTransfer:dt}));
    }""")
    page.wait_for_function("n.outputs.length===4",timeout=3000)
    assert page.evaluate("n.outputs.map(o=>o.name)") == ["image1","image2","video1","audio1"]
    assert page.evaluate("n.outputs.map(o=>o.type)") == ["IMAGE","IMAGE","VIDEO","AUDIO"]
    page.evaluate("n.outputs[1].links=[42]")
    with page.expect_file_chooser() as picker:
        page.locator("button[title=Replace]").nth(1).click()
    picker.value.set_files({"name":"new.png","mimeType":"image/png","buffer":b"test"})
    page.wait_for_function("n.widget.serializeValue().includes('new.png')",timeout=3000)
    assert page.evaluate("n.outputs[1].links[0]") == 42
    page.locator("button[title=Remove]").first.click()
    assert page.evaluate("n.outputs[0].links[0]") == 42
    saved = page.evaluate("n.widget.serializeValue()")
    page.reload()
    page.evaluate("v=>{n.widget.options.setValue(v); n.onConfigure()}", saved)
    assert page.evaluate("n.outputs.map(o=>o.name)") == ["image1","video1","audio1"]
    assert not errors, errors
    browser.close()
    print("Browser smoke checks passed")

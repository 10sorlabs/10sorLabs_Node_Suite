import { app } from "../../scripts/app.js";

app.registerExtension({

  name: "10sorLabs.CanvasWheel",

  setup() {

    function routeWheel(e) {

      const canvas = app.canvas?.canvas;

      if (!canvas || e.defaultPrevented) return;

      const path = e.composedPath();

      // Prevent recursive wheel events.

      if (path.includes(canvas)) return;

      // Detect custom DOM-based nodes.

      const root = path.find(
        x => x instanceof ShadowRoot
      );

      if (!root) return;

      // Only affect 10sorLabs nodes.

      const brand = root.querySelector(
        "header strong"
      );

      if (
        brand?.textContent.trim() !== "10sorLabs"
      ) {
        return;
      }

      // ALT + scroll keeps native widget scrolling.

      if (e.altKey) return;

      // Forward normal wheel events to ComfyUI.

      e.preventDefault();
      e.stopPropagation();

      canvas.dispatchEvent(
        new WheelEvent("wheel", {

          bubbles: true,
          cancelable: true,
          composed: true,

          clientX: e.clientX,
          clientY: e.clientY,

          screenX: e.screenX,
          screenY: e.screenY,

          deltaX: e.deltaX,
          deltaY: e.deltaY,
          deltaZ: e.deltaZ,
          deltaMode: e.deltaMode,

          ctrlKey: e.ctrlKey,
          shiftKey: e.shiftKey,
          metaKey: e.metaKey,

          buttons: e.buttons,

        })
      );

    }

    window.addEventListener(
      "wheel",
      routeWheel,
      {
        capture: true,
        passive: false,
      }
    );

  },

});

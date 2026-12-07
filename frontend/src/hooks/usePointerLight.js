import { useEffect } from "react";

// Glass rims catch a light that follows the pointer: each .glass panel gets the pointer position in its own
// coordinates (--lx, --ly) once per frame, read by its CSS gradients, so nothing re-renders.
export default function usePointerLight() {
  useEffect(() => {
    let frame = 0;
    let x = 0;
    let y = 0;
    const paint = () => {
      frame = 0;
      const panels = [...document.querySelectorAll(".glass")];
      const boxes = panels.map((panel) => panel.getBoundingClientRect()); // read all, then write: no layout thrash
      panels.forEach((panel, index) => {
        panel.style.setProperty("--lx", `${x - boxes[index].left}px`);
        panel.style.setProperty("--ly", `${y - boxes[index].top}px`);
      });
    };
    const move = (event) => {
      x = event.clientX;
      y = event.clientY;
      frame ||= requestAnimationFrame(paint);
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
      cancelAnimationFrame(frame);
    };
  }, []);
}

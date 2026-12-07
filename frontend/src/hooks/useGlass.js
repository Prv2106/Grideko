import { useCallback, useRef } from "react";
import { lensMap } from "../utils/lens.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const BEZEL = 22; // px of rim that bends the backdrop
const REFRACTION = 34; // px the rim displaces at most
const MAP_SCALE = 0.5; // the map is smooth, so half resolution is enough

let host = null; // hidden <svg> holding one <filter> per glass panel
let nextId = 0;

// Glass: an SVG displacement filter sized to the panel bends whatever moves behind it at the rounded rim.
// The panel's CSS reads the filter from --glass-refract inside its backdrop-filter, and its border-radius shapes
// the rim. Returns a callback ref, so panels that mount later (leaving the shelf) still get their glass.
export default function useGlass() {
  const detach = useRef(null);
  return useCallback((element) => {
    detach.current?.();
    detach.current = element ? attachGlass(element) : null;
  }, []);
}

export function attachGlass(element) {
  if (!host) {
    host = document.createElementNS(SVG_NS, "svg");
    host.setAttribute("aria-hidden", "true");
    host.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
    document.body.append(host);
  }
  const id = `glass-${nextId++}`;
  const filter = document.createElementNS(SVG_NS, "filter");
  filter.id = id;
  filter.innerHTML = `<feImage x="0" y="0" preserveAspectRatio="none" result="lens"/>
    <feDisplacementMap in="SourceGraphic" in2="lens" scale="${REFRACTION}" xChannelSelector="R" yChannelSelector="G"/>`;
  for (const [name, value] of [["x", "0"], ["y", "0"], ["width", "100%"], ["height", "100%"], ["color-interpolation-filters", "sRGB"]]) {
    filter.setAttribute(name, value);
  }
  host.append(filter);
  const image = filter.querySelector("feImage");
  const canvas = document.createElement("canvas");

  const paint = () => {
    const { offsetWidth: width, offsetHeight: height } = element;
    if (!width || !height) return; // Not laid out (display: none): nothing to bend.
    const radius = parseFloat(getComputedStyle(element).borderTopLeftRadius);
    canvas.width = Math.ceil(width * MAP_SCALE);
    canvas.height = Math.ceil(height * MAP_SCALE);
    const context = canvas.getContext("2d");
    const pixels = context.createImageData(canvas.width, canvas.height);
    pixels.data.set(lensMap(canvas.width, canvas.height, radius * MAP_SCALE, BEZEL * MAP_SCALE));
    context.putImageData(pixels, 0, 0);
    image.setAttribute("href", canvas.toDataURL());
    image.setAttribute("width", String(width));
    image.setAttribute("height", String(height));
  };
  paint();
  const observer = new ResizeObserver(paint);
  observer.observe(element);
  element.style.setProperty("--glass-refract", `url(#${id})`);
  return () => {
    observer.disconnect();
    filter.remove();
    element.style.removeProperty("--glass-refract");
  };
}

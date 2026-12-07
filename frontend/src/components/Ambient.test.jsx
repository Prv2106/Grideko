import { describe, expect, it } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import Ambient from "./Ambient.jsx";

const urls = (n, prefix = "card") => Array.from({ length: n }, (_, i) => `/thumbs/${prefix}-${i}.png`);

describe("Ambient", () => {
  it("lights the room with up to five blurred cards and the cover color, hidden from screen readers", () => {
    const { container } = render(<Ambient urls={urls(7)} color="#cc241d" />);
    const room = container.querySelector(".ambient");
    expect(room.getAttribute("aria-hidden")).toBe("true");
    expect(room.style.getPropertyValue("--ambient-color")).toBe("#cc241d");
    const images = room.querySelectorAll("img");
    expect(images).toHaveLength(5);
    expect([...images].every((image) => image.getAttribute("alt") === "")).toBe(true);
  });

  it("is just the cover light on an empty spread", () => {
    const { container } = render(<Ambient urls={[]} color="#1e40af" />);
    expect(container.querySelectorAll(".ambient img")).toHaveLength(0);
    expect(container.querySelectorAll(".ambient-layer")).toHaveLength(1);
  });

  it("cross-fades to a new spread, then drops the old one", () => {
    const { container, rerender } = render(<Ambient urls={urls(2, "old")} color="#000" />);
    rerender(<Ambient urls={urls(3, "new")} color="#000" />);
    const layers = container.querySelectorAll(".ambient-layer");
    expect(layers).toHaveLength(2);
    // An image's own drift ending must not drop anything; the new layer's fade-in does.
    fireEvent.animationEnd(layers[1].querySelector("img"));
    expect(container.querySelectorAll(".ambient-layer")).toHaveLength(2);
    fireEvent.animationEnd(layers[1]);
    const left = container.querySelectorAll(".ambient-layer");
    expect(left).toHaveLength(1);
    expect([...left[0].querySelectorAll("img")].map((image) => image.getAttribute("src"))).toEqual(urls(3, "new"));
  });

  it("keeps the layers when the spread does not change", () => {
    const { container, rerender } = render(<Ambient urls={urls(2)} color="#000" />);
    rerender(<Ambient urls={urls(2)} color="#111" />);
    expect(container.querySelectorAll(".ambient-layer")).toHaveLength(1);
  });
});

import { describe, expect, it } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import Splash from "./Splash.jsx";

describe("Splash", () => {
  it("shows the logo and leaves when its own fade-out ends, not a child's", () => {
    const { container } = render(<Splash />);
    const splash = container.querySelector(".splash");
    fireEvent.animationEnd(container.querySelector(".splash-logo"));
    expect(container.querySelector(".splash")).toBeTruthy();
    fireEvent.animationEnd(splash);
    expect(container.querySelector(".splash")).toBeNull();
  });

  it("frays the logo through the smoke filter while puffs rise", () => {
    const { container } = render(<Splash />);
    expect(container.querySelector("filter#splash-smoke feDisplacementMap")).toBeTruthy();
    expect(container.querySelectorAll(".splash-puff")).toHaveLength(8);
  });

  it("is skipped when animations are off", () => {
    localStorage.setItem("grideko.animations", "false");
    const { container } = render(<Splash />);
    expect(container.querySelector(".splash")).toBeNull();
  });
});

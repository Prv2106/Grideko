import { describe, expect, it } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import Spotlights from "./Spotlights.jsx";

describe("Spotlights", () => {
  it("holds still lights over the wall and jumps to the aimed element", () => {
    const { container } = render(<div><button className="target" /><Spotlights aimAt=".target" live={false} /></div>);
    const night = container.querySelector(".spot-night");
    expect(container.querySelectorAll(".spot-beams polygon[points]")).toHaveLength(3);
    expect(container.querySelector("canvas")).toBeNull();
    expect(night.style.getPropertyValue("--m1")).toContain("ellipse 260px 300px");
    const target = container.querySelector(".target");
    target.getBoundingClientRect = () => ({ left: 100, top: 50, width: 100, height: 300 });
    fireEvent.pointerOver(target);
    expect(night.style.getPropertyValue("--m1")).toContain("ellipse 170px 315px at 136px 210px");
    fireEvent.pointerOver(night);
    expect(night.style.getPropertyValue("--m1")).toContain("ellipse 260px 300px");
  });

  it("lets go of an aimed element that left the page", () => {
    const { container } = render(<div><button className="target" /><Spotlights aimAt=".target" live={false} /></div>);
    const night = container.querySelector(".spot-night");
    const target = container.querySelector(".target");
    target.getBoundingClientRect = () => ({ left: 100, top: 50, width: 100, height: 300 });
    fireEvent.pointerOver(target);
    target.remove();
    fireEvent(window, new Event("resize"));
    expect(night.style.getPropertyValue("--m1")).toContain("ellipse 260px 300px");
  });
});

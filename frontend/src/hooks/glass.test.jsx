import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import useGlass from "./useGlass.js";
import usePointerLight from "./usePointerLight.js";

// jsdom does not expand the border-radius shorthand, so the panel sets the corner the hook reads.
function Panel() {
  const glass = useGlass();
  return <div ref={glass} className="glass" style={{ borderTopLeftRadius: "18px" }} data-testid="panel" />;
}

function Lit() {
  usePointerLight();
  return <div className="glass" data-testid="lit" />;
}

afterEach(() => vi.restoreAllMocks());

describe("useGlass", () => {
  it("gives the panel its own refraction filter and removes it with the panel", () => {
    const { getByTestId, unmount } = render(<Panel />);
    const value = getByTestId("panel").style.getPropertyValue("--glass-refract");
    const id = value.match(/^url\(#(glass-\d+)\)$/)[1];
    const filter = document.getElementById(id);
    expect(filter.querySelector("feDisplacementMap").getAttribute("in")).toBe("SourceGraphic");
    unmount();
    expect(document.getElementById(id)).toBeNull();
  });

  it("paints a lens map sized to the laid-out panel", () => {
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(200);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(100);
    const putImageData = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
      putImageData,
    });
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,lens");
    const { getByTestId } = render(<Panel />);
    const id = getByTestId("panel").style.getPropertyValue("--glass-refract").slice(5, -1);
    const image = document.getElementById(id).querySelector("feImage");
    expect(image.getAttribute("href")).toBe("data:image/png;base64,lens");
    expect([image.getAttribute("width"), image.getAttribute("height")]).toEqual(["200", "100"]);
    // Half-resolution map: 100x50 pixels.
    expect(putImageData.mock.calls[0][0].data).toHaveLength(100 * 50 * 4);
  });
});

describe("usePointerLight", () => {
  it("places the light in each glass panel's own coordinates", async () => {
    const { getByTestId } = render(<Lit />);
    const panel = getByTestId("lit");
    panel.getBoundingClientRect = () => ({ left: 100, top: 40, width: 200, height: 300 });
    window.dispatchEvent(new MouseEvent("pointermove", { clientX: 130, clientY: 90 }));
    await vi.waitFor(() => expect(panel.style.getPropertyValue("--lx")).toBe("30px"));
    expect(panel.style.getPropertyValue("--ly")).toBe("50px");
  });
});

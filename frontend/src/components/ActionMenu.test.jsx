import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import ActionMenu from "./ActionMenu.jsx";

function setup() {
  const rename = vi.fn();
  const remove = vi.fn();
  const onOuterKey = vi.fn();
  render(
    <div onKeyDown={onOuterKey}>
      <ActionMenu label="Azioni" actions={[{ label: "Rinomina", onClick: rename }, { label: "Elimina", danger: true, onClick: remove }]} />
    </div>
  );
  return { rename, remove, onOuterKey, button: screen.getByRole("button", { name: "Azioni" }) };
}

describe("ActionMenu", () => {
  it("focuses the first action on open and moves with the arrow keys, wrapping around", () => {
    const { button } = setup();
    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Rinomina" }));
    fireEvent.keyDown(document.activeElement, { key: "ArrowDown" });
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Elimina" }));
    fireEvent.keyDown(document.activeElement, { key: "ArrowDown" });
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Rinomina" }));
    fireEvent.keyDown(document.activeElement, { key: "ArrowUp" });
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Elimina" }));
  });

  it("closes on Escape without letting it reach what is behind, and returns focus to the button", () => {
    const { button, onOuterKey } = setup();
    fireEvent.click(button);
    fireEvent.keyDown(document.activeElement, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(button);
    expect(onOuterKey).not.toHaveBeenCalled();
  });

  it("runs an action and closes", () => {
    const { button, remove } = setup();
    fireEvent.click(button);
    fireEvent.click(screen.getByRole("menuitem", { name: "Elimina" }));
    expect(remove).toHaveBeenCalled();
    expect(screen.queryByRole("menu")).toBeNull();
  });
});

import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import BinderList from "./BinderList.jsx";

const shelves = [{ id: "s1", name: "Pokémon" }, { id: "s2", name: "Magic" }];
const binder = { id: "a", name: "Principale", color: "#cc241d", shelfId: "s1", pages: [{}, {}] };

function setup(binders = [binder]) {
  const handlers = { onOpen: vi.fn(), onDuplicate: vi.fn(), onRename: vi.fn(), onMove: vi.fn(), onDelete: vi.fn() };
  render(<BinderList binders={binders} shelves={shelves} activeId="a" {...handlers} />);
  return handlers;
}

describe("BinderList", () => {
  it("shows name and page count, and opens on click", () => {
    const handlers = setup();
    expect(screen.getByText("2 pag.")).toBeTruthy();
    fireEvent.click(screen.getByText("Principale"));
    expect(handlers.onOpen).toHaveBeenCalledWith("a");
  });

  it("keeps actions behind the menu, offering only other shelves", () => {
    const handlers = setup();
    expect(screen.queryByRole("menuitem", { name: "Duplica" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Azioni Principale" }));
    expect(screen.queryByRole("menuitem", { name: 'Sposta in "Pokémon"' })).toBeNull();
    fireEvent.click(screen.getByRole("menuitem", { name: 'Sposta in "Magic"' }));
    expect(handlers.onMove).toHaveBeenCalledWith("a", "s2");
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Azioni Principale" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Elimina" }));
    expect(handlers.onDelete).toHaveBeenCalledWith("a");
  });

  it("shows an empty state", () => {
    setup([]);
    expect(screen.getByText("Nessun raccoglitore")).toBeTruthy();
  });
});

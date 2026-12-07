import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import Shelf from "./Shelf.jsx";

const shelves = [{ id: "s1", name: "Pokémon" }, { id: "s2", name: "Yu-Gi-Oh!" }];
const binders = [
  { id: "a", name: "Principale", color: "#cc241d", cols: 3, rows: 3, shelfId: "s1", pages: [{ id: "p", slots: {} }] },
  { id: "b", name: "Scambi", color: "#1e40af", cols: 4, rows: 4, shelfId: "s2", pages: [] },
];

function setup(props) {
  const handlers = {
    onOpen: vi.fn(), onCreate: vi.fn(), onPrepare: vi.fn(), onAddShelf: vi.fn(), onRenameShelf: vi.fn(),
    onDeleteShelf: vi.fn(), onMoveBinder: vi.fn(), onOpenLibrary: vi.fn(), onOpenSettings: vi.fn(), onAbout: vi.fn(),
  };
  render(<Shelf shelves={shelves} binders={binders} animate={false} {...handlers} {...props} />);
  return handlers;
}

// jsdom has no DataTransfer: a minimal stand-in carrying data between drag events.
function dataTransfer() {
  const data = {};
  return { types: [], setData(type, value) { data[type] = value; this.types.push(type); }, getData: (type) => data[type] };
}

describe("Shelf", () => {
  it("shows the drifting dust only when animations are on", () => {
    setup();
    expect(screen.queryByTestId("shelf-dust")).toBeNull();
  });

  it("renders the dust layer, hidden from screen readers, when animations are on", () => {
    setup({ animate: true });
    const dust = screen.getByTestId("shelf-dust");
    expect(dust.getAttribute("aria-hidden")).toBe("true");
    expect(dust.children.length).toBe(18);
  });

  it("groups spines under titled shelves, each with its own new-binder slot", () => {
    const handlers = setup();
    const pokemon = screen.getByRole("region", { name: "Pokémon" });
    expect(within(pokemon).getByRole("heading", { name: "Pokémon" })).toBeTruthy();
    expect(within(pokemon).getByTitle('Apri "Principale"')).toBeTruthy();
    expect(within(pokemon).queryByTitle('Apri "Scambi"')).toBeNull();
    fireEvent.click(screen.getByTitle('Nuovo raccoglitore in "Yu-Gi-Oh!"'));
    expect(handlers.onCreate).toHaveBeenCalledWith("s2");
  });

  it("renames by double click or menu, and deletes only when more than one shelf exists", () => {
    const handlers = setup();
    fireEvent.doubleClick(screen.getByRole("heading", { name: "Pokémon" }));
    expect(handlers.onRenameShelf).toHaveBeenCalledWith(shelves[0]);
    fireEvent.click(screen.getByRole("button", { name: "Azioni ripiano Yu-Gi-Oh!" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Elimina" }));
    expect(handlers.onDeleteShelf).toHaveBeenCalledWith(shelves[1]);
  });

  it("hides delete on the last shelf", () => {
    setup({ shelves: [shelves[0]] });
    fireEvent.click(screen.getByRole("button", { name: "Azioni ripiano Pokémon" }));
    expect(screen.getByRole("menuitem", { name: "Rinomina" })).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: "Elimina" })).toBeNull();
  });

  it("moves a spine dropped on another shelf, and ignores drops on its own", () => {
    const handlers = setup();
    const transfer = dataTransfer();
    fireEvent.dragStart(screen.getByTitle('Apri "Principale"'), { dataTransfer: transfer });
    fireEvent.drop(screen.getByRole("region", { name: "Pokémon" }), { dataTransfer: transfer });
    expect(handlers.onMoveBinder).not.toHaveBeenCalled();
    fireEvent.drop(screen.getByRole("region", { name: "Yu-Gi-Oh!" }), { dataTransfer: transfer });
    expect(handlers.onMoveBinder).toHaveBeenCalledWith("a", "s2");
  });

  it("wires the top bar", () => {
    const handlers = setup();
    fireEvent.click(screen.getByRole("button", { name: /Libreria/ }));
    fireEvent.click(screen.getByRole("button", { name: /Ripiano/ }));
    fireEvent.click(screen.getByRole("button", { name: /Impostazioni/ }));
    expect(handlers.onOpenLibrary).toHaveBeenCalled();
    expect(handlers.onAddShelf).toHaveBeenCalled();
    expect(handlers.onOpenSettings).toHaveBeenCalled();
  });

  it("opens directly when animations are off", () => {
    const handlers = setup();
    fireEvent.click(screen.getByTitle('Apri "Scambi"'));
    expect(handlers.onOpen).toHaveBeenCalledWith("b");
    expect(handlers.onPrepare).not.toHaveBeenCalled();
  });

  it("plays the opening animation, then opens the binder", async () => {
    const animate = vi.fn(() => ({ finished: Promise.resolve() }));
    Element.prototype.animate = animate;
    try {
      const handlers = setup({ animate: true });
      fireEvent.click(screen.getByTitle('Apri "Principale"'));
      expect(handlers.onPrepare).toHaveBeenCalledWith(binders[0]);
      expect(handlers.onOpen).not.toHaveBeenCalled();
      await vi.waitFor(() => expect(handlers.onOpen).toHaveBeenCalledWith("a"));
      // Room fade, grow, spine fade, zipper and cover swing.
      expect(animate).toHaveBeenCalledTimes(5);
    } finally {
      delete Element.prototype.animate;
    }
  });
});

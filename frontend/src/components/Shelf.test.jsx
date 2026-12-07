import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import Shelf from "./Shelf.jsx";

const shelves = [{ id: "s1", name: "Pokémon" }, { id: "s2", name: "Yu-Gi-Oh!" }];
const binders = [
  {
    id: "a", name: "Principale", color: "#cc241d", pocketColor: "#e8625c", cols: 3, rows: 3, shelfId: "s1",
    pages: [{ id: "p1", slots: { 0: "c1", 4: { cardId: "c2", spanC: 2, spanR: 1, scale: 1.2 } } }, { id: "p2", slots: { 0: "c3" } }],
  },
  { id: "b", name: "Scambi", color: "#1e40af", pocketColor: "#0d0d0f", cols: 4, rows: 4, shelfId: "s2", pages: [{ id: "p3", slots: {} }] },
];
const libraryById = new Map(["c1", "c2", "c3"].map((id) => [id, { id, name: id, imagePath: `/media/${id}.png` }]));

function setup(props) {
  const handlers = {
    onOpen: vi.fn(), onCreate: vi.fn(), onPrepare: vi.fn(), onAddShelf: vi.fn(), onRenameShelf: vi.fn(),
    onDeleteShelf: vi.fn(), onMoveBinder: vi.fn(), onOpenLibrary: vi.fn(), onOpenSettings: vi.fn(), onAbout: vi.fn(), onToggleMusic: vi.fn(),
  };
  render(<Shelf shelves={shelves} binders={binders} libraryById={libraryById} animate={false} music={false} {...handlers} {...props} />);
  return handlers;
}

// jsdom has no DataTransfer: a minimal stand-in carrying data between drag events.
function dataTransfer() {
  const data = {};
  return { types: [], setData(type, value) { data[type] = value; this.types.push(type); }, getData: (type) => data[type] };
}

// jsdom has no 2D canvas: a context whose drawing calls do nothing.
const fakeContext = () => ({ setTransform() {}, clearRect() {}, beginPath() {}, arc() {}, fill() {} });

describe("Shelf", () => {
  beforeEach(() => { HTMLCanvasElement.prototype.getContext = fakeContext; });
  afterEach(() => { delete HTMLCanvasElement.prototype.getContext; });

  it("hangs three lamps over the wall, with drifting dust only when animations are on", () => {
    setup();
    expect(document.querySelectorAll(".spotlights[aria-hidden='true'] .spot-lamp")).toHaveLength(3);
    expect(screen.queryByTestId("spot-motes")).toBeNull();
    cleanup();
    setup({ animate: true });
    expect(screen.getByTestId("spot-motes")).toBeTruthy();
  });

  it("toggles the music from the top bar, showing whether it plays", () => {
    const handlers = setup({ music: true });
    const button = screen.getByRole("button", { name: "Spegni la musica" });
    expect(button.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(button);
    expect(handlers.onToggleMusic).toHaveBeenCalled();
  });

  it("groups binders under titled shelves, each with its own new-binder slot", () => {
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

  it("moves a binder dropped on another shelf, and ignores drops on its own", () => {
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

  it("plays the opening animation onto the real first page, then opens the binder", async () => {
    const animate = vi.fn(() => ({ finished: Promise.resolve() }));
    Element.prototype.animate = animate;
    try {
      const handlers = setup({ animate: true });
      fireEvent.click(screen.getByTitle('Apri "Principale"'));
      expect(handlers.onPrepare).toHaveBeenCalledWith(binders[0]);
      expect(handlers.onOpen).not.toHaveBeenCalled();
      // Page 1 only: nine cells minus the one under the wide card, two of them filled with their thumbnails.
      const page = document.querySelector(".shelf-opening-page");
      // Out of the pointer's reach: hovering a pocket would tilt its card through the closed cover.
      expect(document.querySelector(".shelf-opening-backdrop").hasAttribute("inert")).toBe(true);
      expect(document.querySelector(".shelf-opening").style.getPropertyValue("--pocket-color")).toBe("#e8625c");
      expect(page.querySelectorAll(".pocket")).toHaveLength(8);
      expect(page.querySelectorAll(".pocket.empty")).toHaveLength(6);
      const images = [...page.querySelectorAll(".pocket img")];
      expect(images.map((image) => image.getAttribute("src"))).toEqual(["/thumbs/c1.png", "/thumbs/c2.png"]);
      expect(images[1].style.transform).toContain("scale(1.2)");
      expect(images[1].parentElement.style.gridColumn).toBe("span 2");
      await vi.waitFor(() => expect(handlers.onOpen).toHaveBeenCalledWith("a"));
      // Room fade, flight to the middle, cover swing.
      expect(animate).toHaveBeenCalledTimes(3);
    } finally {
      delete Element.prototype.animate;
    }
  });
});

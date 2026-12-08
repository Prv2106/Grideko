import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { api } from "../api/client.js";
import PocketModal from "./PocketModal.jsx";

const binder = {
  id: "binder-1",
  rows: 2,
  cols: 2,
  pages: [{ id: "page-1", pageNumber: 1, slots: {} }],
};

const card = {
  id: "card-1",
  name: "Pikachu",
  imagePath: "/media/pikachu.png",
  language: "IT",
  lowPrice: 1.5,
  cardUrl: "https://example.com/pikachu",
  game: "pokemon",
  externalId: "sv1-1",
};

function setup(pageSlots = {}, pocketCard = card) {
  const props = {
    pocket: { pageId: "page-1", pageNum: 1, slotIdx: 0 },
    binder: { ...binder, pages: [{ ...binder.pages[0], slots: pageSlots }] },
    libraryById: new Map([[card.id, pocketCard]]),
    onClose: vi.fn(),
    onUpdateSlots: vi.fn(),
    onUploadFile: vi.fn(),
    onCardUpdated: vi.fn(),
    onError: vi.fn(),
  };
  const view = render(<PocketModal {...props} />);
  return { ...props, view };
}

describe("PocketModal", () => {
  it("shows an empty pocket", () => {
    setup();
    expect(screen.getByText("Tasca vuota")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Carica immagine" })).toBeTruthy();
  });

  it("renders card details and stored price", () => {
    setup({ 0: card.id });
    expect(screen.getByAltText("Pikachu")).toBeTruthy();
    expect(screen.getByText(/Prezzo salvato: 1,50 €/)).toBeTruthy();
    expect(screen.getByDisplayValue("https://example.com/pikachu")).toBeTruthy();
  });

  it("offers no crop controls, and still shows a crop saved earlier", () => {
    setup({ 0: { cardId: card.id, scale: 1.5, offsetX: 10 } });
    expect(screen.queryByRole("slider")).toBeNull();
    expect(screen.queryByRole("button", { name: /Ritaglia/ })).toBeNull();
    expect(screen.getByAltText("Pikachu").style.transform).toContain("scale(1.5)");
  });

  it("has no link or price fields for a local photo", () => {
    setup({ 0: card.id }, { id: card.id, name: "Foto", imagePath: card.imagePath });
    expect(screen.queryByText("Link carta")).toBeNull();
    expect(screen.queryByText(/Prezzo/)).toBeNull();
    // Regression: the hint promised a link and price that local photos never have.
    expect(screen.queryByText(/link e prezzo/)).toBeNull();
    expect(screen.getByText(/prende il posto dell'immagine/)).toBeTruthy();
  });

  it("disables formats that would cover other cards", () => {
    // Regression: "2×2" over full pockets hid the three cards below it.
    const props = setup({ 0: card.id, 3: "other" });
    expect(screen.getByRole("button", { name: /2×2/ }).disabled).toBe(true);
    expect(screen.getByRole("button", { name: /2×2/ }).title).toMatch(/Spazio insufficiente/);
    expect(screen.getByRole("button", { name: /2×1/ }).disabled).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: /2×1/ }));
    expect(props.onUpdateSlots).toHaveBeenCalledWith("page-1", { 0: expect.objectContaining({ cardId: card.id, spanC: 2, spanR: 1 }), 3: "other" });
  });

  it("puts a picked or pasted photo on the card in the pocket, which keeps its link and price", async () => {
    const replaced = { ...card, imagePath: "/media/photo.png" };
    const updateCardImage = vi.spyOn(api, "updateCardImage").mockResolvedValue(replaced);
    try {
      const props = setup({ 0: card.id });
      expect(screen.getByText(/link e prezzo restano/)).toBeTruthy();
      const photo = new File(["png"], "mew.png", { type: "image/png" });
      fireEvent.change(props.view.container.querySelector("input[type='file']"), { target: { files: [photo] } });
      await vi.waitFor(() => expect(props.onCardUpdated).toHaveBeenCalledWith(replaced));
      expect(updateCardImage).toHaveBeenCalledWith(card.id, photo);
      expect(props.onUploadFile).not.toHaveBeenCalled();
      expect(props.onUpdateSlots).not.toHaveBeenCalled();
      expect(props.onClose).toHaveBeenCalled();

      paste(photo);
      await vi.waitFor(() => expect(updateCardImage).toHaveBeenCalledTimes(2));
    } finally {
      updateCardImage.mockRestore();
    }
  });

  it("makes a pasted photo a new card in an empty pocket, and ignores pasted text", async () => {
    const props = setup();
    const created = { id: "card-2", name: "Foto", imagePath: "/media/photo.png" };
    props.onUploadFile.mockResolvedValue(created);
    const text = new Event("paste", { cancelable: true });
    text.clipboardData = { items: [{ type: "text/plain", getAsFile: () => null }] };
    window.dispatchEvent(text);
    expect(text.defaultPrevented).toBe(false);
    const event = paste(new File(["png"], "photo.png", { type: "image/png" }));
    expect(event.defaultPrevented).toBe(true);
    await vi.waitFor(() => expect(props.onUpdateSlots).toHaveBeenCalledWith("page-1", { 0: "card-2" }));
    expect(props.onCardUpdated).toHaveBeenCalledWith(created);
  });
});

function paste(file) {
  const event = new Event("paste", { cancelable: true });
  event.clipboardData = { items: [{ type: file.type, getAsFile: () => file }] };
  window.dispatchEvent(event);
  return event;
}

import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import EditCardModal from "./EditCardModal.jsx";

const editingCard = { id: "card-1", imagePath: "/media/pikachu.png" };
const form = {
  name: "Pikachu",
  language: "IT",
  cardUrl: "",
  lowPrice: 1.5,
  condition: "NM",
  description: "",
  folderId: null,
  imagePath: "/media/pikachu.png",
};

function setup(overrides = {}) {
  const props = {
    editingCard,
    form,
    setForm: vi.fn(),
    folders: [],
    isSaving: false,
    dragOver: false,
    fileInputRef: { current: { click: vi.fn() } },
    onClose: vi.fn(),
    onSave: vi.fn((event) => event.preventDefault()),
    onImageSelect: vi.fn(),
    onDragOver: vi.fn(),
    onDragLeave: vi.fn(),
    onDrop: vi.fn(),
    onDownloadImage: vi.fn(),
    ...overrides,
  };
  const view = render(<EditCardModal {...props} />);
  return { ...props, view };
}

describe("EditCardModal", () => {
  it("keeps a French or German card's language", () => {
    // Regression: FR and DE were missing, so a French Magic card showed an empty language.
    setup({ form: { ...form, language: "FR" } });
    expect(screen.getByLabelText("Lingua").value).toBe("FR");
    expect(screen.getByRole("option", { name: "Tedesco" })).toBeTruthy();
  });

  it("submits the form and closes", async () => {
    const user = userEvent.setup();
    const props = setup();
    await user.click(screen.getByRole("button", { name: "Salva" }));
    expect(props.onSave).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Annulla" }));
    expect(props.onClose).toHaveBeenCalled();
  });

  it("downloads the current image", async () => {
    const user = userEvent.setup();
    const props = setup();
    await user.click(screen.getByRole("button", { name: /Scarica immagine/ }));
    expect(props.onDownloadImage).toHaveBeenCalledWith("/media/pikachu.png", "Pikachu");
  });

  it("updates form fields", async () => {
    const user = userEvent.setup();
    const props = setup();
    await user.type(screen.getByLabelText("Nome carta"), "!");
    expect(props.setForm).toHaveBeenCalled();
  });

  it("hides link and price for local photos", () => {
    setup();
    expect(screen.queryByLabelText("Link carta")).toBeNull();
    expect(screen.queryByLabelText("Prezzo (€)")).toBeNull();
    expect(screen.queryByText(/Collega/)).toBeNull();
  });

  it("shows link and price for cards added from online search", () => {
    setup({ editingCard: { ...editingCard, game: "pokemon", externalId: "sv1-1" } });
    expect(screen.getByLabelText("Link carta")).toBeTruthy();
    expect(screen.getByLabelText("Prezzo (€)").value).toBe("1.5");
    expect(screen.getByText(/Trend Cardmarket del prodotto/)).toBeTruthy();
  });

  it("closes on backdrop click only when there are no unsaved edits", () => {
    const saved = { ...editingCard, ...form, imagePath: editingCard.imagePath };
    const clean = setup({ editingCard: saved });
    fireEvent.click(clean.view.container.querySelector(".glass-backdrop"));
    expect(clean.onClose).toHaveBeenCalledTimes(1);
    clean.view.unmount();

    const dirty = setup({ editingCard: saved, form: { ...form, name: "Raichu" } });
    fireEvent.click(dirty.view.container.querySelector(".glass-backdrop"));
    expect(dirty.onClose).not.toHaveBeenCalled();
  });
});

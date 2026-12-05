import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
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
    onLinkOnline: vi.fn(),
    ...overrides,
  };
  render(<EditCardModal {...props} />);
  return props;
}

describe("EditCardModal", () => {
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
    await user.click(screen.getByRole("button", { name: /Scarica Immagine/ }));
    expect(props.onDownloadImage).toHaveBeenCalledWith("/media/pikachu.png", "Pikachu");
  });

  it("updates form fields", async () => {
    const user = userEvent.setup();
    const props = setup();
    await user.type(screen.getByLabelText("Nome Carta"), "!");
    expect(props.setForm).toHaveBeenCalled();
  });

  it("offers linking an unlinked card and shows an existing link", async () => {
    const props = setup();
    expect(screen.getByText(/Non collegata/)).toBeTruthy();
    await userEvent.setup().click(screen.getByRole("button", { name: "Collega a carta online" }));
    expect(props.onLinkOnline).toHaveBeenCalled();
  });

  it("shows the provider link of a linked card", () => {
    setup({ editingCard: { ...editingCard, game: "pokemon", externalId: "sv1-1" } });
    expect(screen.getByText("Collegata: pokemon sv1-1")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cambia collegamento" })).toBeTruthy();
  });
});

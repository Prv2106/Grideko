import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import SettingsModal from "./SettingsModal.jsx";
import { getLanguage } from "../i18n/index.js";

const deleted = { id: "d", name: "Vecchio", cols: 3, rows: 3, deletedAt: "2024-05-01T10:00:00.000Z" };

function setup(props) {
  const handlers = {
    onClose: vi.fn(), onThemeChange: vi.fn(), onShelfOnStartChange: vi.fn(), onAnimationsChange: vi.fn(),
    onExport: vi.fn(), onImport: vi.fn(), onRestore: vi.fn(), onPermanentDelete: vi.fn(),
  };
  render(<SettingsModal theme="dark" shelfOnStart animations recentlyDeleted={[deleted]} {...handlers} {...props} />);
  return handlers;
}

describe("SettingsModal", () => {
  it("switches the interface language", () => {
    setup();
    fireEvent.change(screen.getByRole("combobox", { name: "Lingua" }), { target: { value: "en" } });
    expect(getLanguage()).toBe("en");
    expect(localStorage.getItem("grideko.language")).toBe("en");
  });

  it("toggles appearance settings", () => {
    const handlers = setup();
    fireEvent.change(screen.getByRole("combobox", { name: "Tema" }), { target: { value: "light" } });
    expect(handlers.onThemeChange).toHaveBeenCalledWith("light");
    fireEvent.click(screen.getByRole("switch", { name: "Animazioni" }));
    expect(handlers.onAnimationsChange).toHaveBeenCalledWith(false);
  });

  it("turns the update check on and off", () => {
    const onUpdateCheckChange = vi.fn();
    setup({ updateCheck: true, onUpdateCheckChange });
    fireEvent.click(screen.getByRole("switch", { name: "Controlla aggiornamenti" }));
    expect(onUpdateCheckChange).toHaveBeenCalledWith(false);
  });

  it("exports and imports backups", () => {
    const handlers = setup();
    fireEvent.click(screen.getByRole("button", { name: /Esporta/ }));
    expect(handlers.onExport).toHaveBeenCalled();
    const file = new File(["zip"], "backup.zip", { type: "application/zip" });
    fireEvent.change(screen.getByTestId("backup-input"), { target: { files: [file] } });
    expect(handlers.onImport).toHaveBeenCalled();
  });

  it("restores or permanently deletes recently deleted binders", () => {
    const handlers = setup();
    fireEvent.click(screen.getByRole("button", { name: "Ripristina Vecchio" }));
    expect(handlers.onRestore).toHaveBeenCalledWith("d");
    fireEvent.click(screen.getByRole("button", { name: "Elimina definitivamente Vecchio" }));
    expect(handlers.onPermanentDelete).toHaveBeenCalledWith("d");
  });

  it("closes from the backdrop but not from inside", () => {
    const handlers = setup();
    fireEvent.click(screen.getByRole("dialog"));
    expect(handlers.onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("dialog").parentElement);
    expect(handlers.onClose).toHaveBeenCalled();
  });
});

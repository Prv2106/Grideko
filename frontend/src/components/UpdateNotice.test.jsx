import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import UpdateNotice from "./UpdateNotice.jsx";

describe("UpdateNotice", () => {
  it("closes and keeps reminding by default", () => {
    const onClose = vi.fn();
    render(<UpdateNotice onClose={onClose} onOpenSettings={vi.fn()} />);
    expect(screen.getByRole("dialog", { name: "Controllo aggiornamenti" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Chiudi" }));
    expect(onClose).toHaveBeenCalledWith(false);
  });

  it("'don't remind me' is passed on, and Settings opens", () => {
    const onClose = vi.fn();
    const onOpenSettings = vi.fn();
    render(<UpdateNotice onClose={onClose} onOpenSettings={onOpenSettings} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Non ricordarmelo più" }));
    fireEvent.click(screen.getByRole("button", { name: "Impostazioni" }));
    expect(onClose).toHaveBeenCalledWith(true);
    expect(onOpenSettings).toHaveBeenCalled();
  });
});

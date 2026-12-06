import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CreateModal from "./CreateModal.jsx";

describe("CreateModal", () => {
  it("creates a binder with the selected preset", async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn();
    render(<CreateModal onClose={vi.fn()} onCreate={onCreate} />);

    await user.type(screen.getByPlaceholderText("es. Collezione principale"), "Charizard binder");
    await user.click(screen.getByRole("button", { name: "4x4" }));
    await user.click(screen.getByRole("button", { name: "Crea" }));

    expect(onCreate).toHaveBeenCalledWith("Charizard binder", 4, 4, "#0f0f11", "#0d0d0f");
  });

  it("supports custom rows and columns", async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn();
    render(<CreateModal onClose={vi.fn()} onCreate={onCreate} />);

    await user.type(screen.getByPlaceholderText("es. Collezione principale"), "Custom");
    await user.click(screen.getByRole("button", { name: "Personalizzato" }));
    fireEvent.change(screen.getByLabelText("Colonne"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("Righe"), { target: { value: "2" } });
    await user.click(screen.getByRole("button", { name: /Viola notte/ }));
    await user.click(screen.getByRole("button", { name: /Rosso$/ }));
    await user.click(screen.getByRole("button", { name: "Crea" }));

    expect(onCreate).toHaveBeenCalledWith("Custom", 2, 5, "#581c87", "#991b1b");
  });

  it("does not submit an empty name", async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn();
    render(<CreateModal onClose={vi.fn()} onCreate={onCreate} />);
    await user.click(screen.getByRole("button", { name: "Crea" }));
    expect(onCreate).not.toHaveBeenCalled();
  });

  it("ignores a second submit while the first is still saving", async () => {
    const user = userEvent.setup();
    let finish;
    const onCreate = vi.fn(() => new Promise((resolve) => { finish = resolve; }));
    render(<CreateModal onClose={vi.fn()} onCreate={onCreate} />);
    await user.type(screen.getByPlaceholderText("es. Collezione principale"), "Twice");
    await user.click(screen.getByRole("button", { name: "Crea" }));
    fireEvent.submit(screen.getByRole("button", { name: "Creazione..." }).closest("form"));
    expect(onCreate).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Creazione..." }).disabled).toBe(true);
    finish();
  });
});

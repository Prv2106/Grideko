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

    expect(onCreate).toHaveBeenCalledWith("Charizard binder", 4, 4, "#0f0f11");
  });

  it("supports custom rows and columns", async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn();
    render(<CreateModal onClose={vi.fn()} onCreate={onCreate} />);

    await user.type(screen.getByPlaceholderText("es. Collezione principale"), "Custom");
    await user.click(screen.getByRole("button", { name: "Custom" }));
    fireEvent.change(screen.getByLabelText("Colonne"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("Righe"), { target: { value: "2" } });
    await user.click(screen.getByRole("button", { name: /Viola Gengar/ }));
    await user.click(screen.getByRole("button", { name: "Crea" }));

    expect(onCreate).toHaveBeenCalledWith("Custom", 2, 5, "#581c87");
  });

  it("does not submit an empty name", async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn();
    render(<CreateModal onClose={vi.fn()} onCreate={onCreate} />);
    await user.click(screen.getByRole("button", { name: "Crea" }));
    expect(onCreate).not.toHaveBeenCalled();
  });
});

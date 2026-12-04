import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AboutModal from "./AboutModal.jsx";

describe("AboutModal", () => {
  it("shows the non-affiliation disclaimer and closes", async () => {
    const onClose = vi.fn();
    render(<AboutModal onClose={onClose} />);
    expect(screen.getByText(/non è affiliato/)).toBeTruthy();
    await userEvent.setup().click(screen.getByRole("button", { name: "Chiudi" }));
    expect(onClose).toHaveBeenCalled();
  });
});

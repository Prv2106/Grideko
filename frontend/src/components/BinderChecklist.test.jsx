import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import BinderChecklist from "./BinderChecklist.jsx";

const rows = [{ id: "a", name: "Principale", cards: 12 }, { id: "b", name: "Scambi", cards: 0 }];

describe("BinderChecklist", () => {
  it("toggles a binder through its checkbox and selects or clears all", () => {
    const onChange = vi.fn();
    render(<BinderChecklist title="2 raccoglitori" empty="Vuoto" rows={rows} selected={new Set(["a"])} onChange={onChange} />);
    expect(screen.getByRole("checkbox", { name: "Principale" }).checked).toBe(true);
    fireEvent.click(screen.getByRole("checkbox", { name: "Scambi" }));
    expect([...onChange.mock.calls[0][0]]).toEqual(["a", "b"]);
    fireEvent.click(screen.getByRole("checkbox", { name: "Principale" }));
    expect([...onChange.mock.calls[1][0]]).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Seleziona tutti" }));
    expect([...onChange.mock.calls[2][0]]).toEqual(["a", "b"]);
    fireEvent.click(screen.getByRole("button", { name: "Deseleziona tutti" }));
    expect(onChange.mock.calls[3][0].size).toBe(0);
  });

  it("shows the empty message when there are no binders", () => {
    render(<BinderChecklist title="0" empty="Nessun raccoglitore" rows={[]} selected={new Set()} onChange={vi.fn()} />);
    expect(screen.getByText("Nessun raccoglitore")).toBeTruthy();
  });
});

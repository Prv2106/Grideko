import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import LibraryCard from "./LibraryCard.jsx";

const card = { id: "c1", name: "Pikachu", imagePath: "/media/p.png", lowPrice: null, language: "IT" };

describe("LibraryCard", () => {
  it("can be deleted while picking a card for a pocket, without placing it", () => {
    const onPick = vi.fn();
    const onDelete = vi.fn();
    render(<LibraryCard card={card} onPick={onPick} onEdit={vi.fn()} onDelete={onDelete} />);
    fireEvent.click(screen.getByRole("button", { name: "Elimina Pikachu" }));
    expect(onDelete).toHaveBeenCalledWith("c1");
    expect(onPick).not.toHaveBeenCalled();
    expect(screen.queryByTitle("Dettagli")).toBeNull();
  });
});

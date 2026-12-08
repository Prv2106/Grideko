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

  it("places the card from the keyboard while picking", () => {
    const onPick = vi.fn();
    render(<LibraryCard card={card} onPick={onPick} onEdit={vi.fn()} onDelete={vi.fn()} />);
    const target = screen.getByTitle(/Pikachu/);
    expect(target.getAttribute("role")).toBe("button");
    expect(target.tabIndex).toBe(0);
    fireEvent.keyDown(target, { key: "Enter" });
    fireEvent.keyDown(target, { key: " " });
    expect(onPick).toHaveBeenCalledTimes(2);
    // Keys on the inner delete button do not place the card.
    fireEvent.keyDown(screen.getByRole("button", { name: "Elimina Pikachu" }), { key: "Enter" });
    expect(onPick).toHaveBeenCalledTimes(2);
  });

  it("shows price and language badges only for online cards", () => {
    const { rerender } = render(<LibraryCard card={card} pricingActive onEdit={vi.fn()} onDelete={vi.fn()} />);
    // Regression: local photos showed "n.d." although they can never have a price.
    expect(screen.queryByText("n.d.")).toBeNull();
    expect(screen.queryByText("IT")).toBeNull();
    rerender(<LibraryCard card={{ ...card, game: "pokemon", externalId: "base1-58" }} pricingActive onEdit={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByText("n.d.")).toBeTruthy();
    expect(screen.getByText("IT")).toBeTruthy();
  });
});

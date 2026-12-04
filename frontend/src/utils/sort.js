// Stable, side-effect-free card sorting used by both library panels.
export function sortCards(cards, mode = "recent") {
  const sorted = [...cards];
  switch (mode) {
    case "name":
      sorted.sort((left, right) =>
        (left.name || "").localeCompare(right.name || "", "it", { sensitivity: "base" })
      );
      break;
    case "priceDesc":
      sorted.sort((left, right) => (right.lowPrice || 0) - (left.lowPrice || 0));
      break;
    case "priceAsc":
      sorted.sort((left, right) => (left.lowPrice || 0) - (right.lowPrice || 0));
      break;
    case "recent":
    default:
      sorted.sort((left, right) => new Date(right.createdAt || 0) - new Date(left.createdAt || 0));
      break;
  }
  return sorted;
}

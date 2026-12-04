import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

// Ensure React Testing Library unmounts every tree between tests.
afterEach(() => cleanup());

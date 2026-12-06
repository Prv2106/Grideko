import { describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useStoredFlag } from "./useStoredFlag.js";

describe("useStoredFlag", () => {
  it("defaults when unset and persists changes", () => {
    const { result } = renderHook(() => useStoredFlag("test.flag", true));
    expect(result.current[0]).toBe(true);
    act(() => result.current[1](false));
    expect(result.current[0]).toBe(false);
    expect(localStorage.getItem("test.flag")).toBe("false");
  });

  it("reads a stored value", () => {
    localStorage.setItem("test.flag", "false");
    const { result } = renderHook(() => useStoredFlag("test.flag", true));
    expect(result.current[0]).toBe(false);
  });
});

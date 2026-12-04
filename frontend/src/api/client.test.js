import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ApiError } from "./client.js";

function jsonResponse(payload, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => "application/json" },
    json: async () => payload,
    text: async () => JSON.stringify(payload),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("api client", () => {
  it("returns parsed state", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ binders: [], library: [] })));
    await expect(api.getState()).resolves.toEqual({ binders: [], library: [] });
  });

  it("throws ApiError with the backend message", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ error: "Binder not found" }, 404)));
    await expect(api.deleteBinder("missing")).rejects.toMatchObject({
      name: "ApiError",
      status: 404,
      message: "Binder not found",
    });
    await expect(api.deleteBinder("missing")).rejects.toBeInstanceOf(ApiError);
  });

  it("sends JSON bodies for mutations", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ id: "card-1" }, 201));
    vi.stubGlobal("fetch", fetchMock);
    await api.addOnlineCard({ id: "sv1-1-it", name: "Card", imageUrl: "https://example.com/a.png" });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/library/add-online");
    expect(options.method).toBe("POST");
    expect(options.headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(options.body)).toMatchObject({ id: "sv1-1-it", name: "Card" });
  });

  it("uses the batch delete endpoint", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    await api.deleteCards(["a", "b"]);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/library/batch-delete");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ ids: ["a", "b"] });
  });

  it("builds selective export urls", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: { get: () => "application/zip" },
      blob: async () => new Blob(["zip"]),
    }));
    vi.stubGlobal("fetch", fetchMock);
    await api.exportBackup(["one", "two"]);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/backup/export?binderIds=one%2Ctwo");
  });
});

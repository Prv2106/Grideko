// Central HTTP client. Every non-2xx response becomes an exception so callers
// cannot accidentally treat an error payload as valid state.

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function errorMessage(response) {
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const payload = await response.json();
    return payload?.error || `Request failed with status ${response.status}`;
  }
  const text = await response.text();
  return text || `Request failed with status ${response.status}`;
}

async function request(path, { method = "GET", body, headers } = {}) {
  const response = await fetch(path, { method, body, headers });
  if (!response.ok) throw new ApiError(response.status, await errorMessage(response));
  if (response.status === 204) return null;
  const contentType = response.headers.get("content-type") ?? "";
  return contentType.includes("application/json") ? response.json() : response;
}

async function requestBlob(path, options) {
  const response = await fetch(path, options);
  if (!response.ok) throw new ApiError(response.status, await errorMessage(response));
  return response.blob();
}

function jsonOptions(method, payload) {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  };
}

export const api = {
  getState: () => request("/api/state"),

  createBinder: (name, rows, cols, color) =>
    request("/api/binders", jsonOptions("POST", { name, rows, cols, color })),
  deleteBinder: (id) => request(`/api/binders/${id}`, { method: "DELETE" }),
  restoreBinder: (id) => request(`/api/binders/${id}/restore`, { method: "POST" }),
  permanentlyDeleteBinder: (id) => request(`/api/binders/${id}/permanent`, { method: "DELETE" }),
  updateBinderColor: (id, color) =>
    request(`/api/binders/${id}/color`, jsonOptions("PUT", { color })),
  renameBinder: (id, name) => request(`/api/binders/${id}`, jsonOptions("PUT", { name })),
  duplicateBinder: (id) => request(`/api/binders/${id}/duplicate`, { method: "POST" }),

  addPage: (binderId) => request(`/api/binders/${binderId}/pages`, { method: "POST" }),
  deletePage: (binderId, pageId) =>
    request(`/api/binders/${binderId}/pages/${pageId}`, { method: "DELETE" }),
  restorePage: (binderId, page, originalIndex) =>
    request(`/api/binders/${binderId}/pages/restore`, jsonOptions("POST", { page, originalIndex })),
  updateSlots: (binderId, pageId, slots) =>
    request(`/api/binders/${binderId}/pages/${pageId}/slots`, jsonOptions("PUT", { slots })),
  updateSlotsBatch: (binderId, updates) =>
    request(`/api/binders/${binderId}/pages/slots`, jsonOptions("PUT", { updates })),

  uploadFile: (file, folderId) => {
    const form = new FormData();
    form.append("image", file);
    if (folderId) form.append("folderId", folderId);
    return request("/api/library/upload", { method: "POST", body: form });
  },
  uploadFiles: (files, folderId) => {
    const form = new FormData();
    for (const file of files) form.append("images", file);
    if (folderId) form.append("folderId", folderId);
    return request("/api/library/upload-multiple", { method: "POST", body: form });
  },
  pasteImage: (imageBase64, name, folderId) =>
    request("/api/library/paste", jsonOptions("POST", { imageBase64, name, folderId })),
  addOnlineCard: (card) =>
    request("/api/library/add-online", jsonOptions("POST", card)),
  updateCardImage: (id, file) => {
    const form = new FormData();
    form.append("image", file);
    return request(`/api/library/${id}/image`, { method: "POST", body: form });
  },
  replaceCardImage: (id, imageBase64) =>
    request(`/api/library/${id}/paste-image`, jsonOptions("POST", { imageBase64 })),
  deleteCard: (id) => request(`/api/library/${id}`, { method: "DELETE" }),
  deleteCards: (ids) => request("/api/library/batch-delete", jsonOptions("POST", { ids })),
  linkCard: (id, link) => request(`/api/library/${id}/link`, jsonOptions("PUT", link)),
  updateLibraryCard: (id, data) => request(`/api/library/${id}`, jsonOptions("PUT", data)),
  updateLibraryBatch: (updates) => request("/api/library/batch", jsonOptions("PUT", { updates })),

  createFolder: (name) => request("/api/folders", jsonOptions("POST", { name })),
  renameFolder: (id, name) => request(`/api/folders/${id}`, jsonOptions("PUT", { name })),
  deleteFolder: (id) => request(`/api/folders/${id}`, { method: "DELETE" }),

  searchCards: (game, query, language) =>
    request(`/api/cards/search?${new URLSearchParams({ game, q: query, lang: language })}`),
  refreshPrices: (binderId) => request(`/api/binders/${binderId}/refresh-prices`, { method: "POST" }),

  exportBackup: (binderIds) => {
    const query = binderIds ? `?binderIds=${encodeURIComponent(binderIds.join(","))}` : "";
    return requestBlob(`/api/backup/export${query}`);
  },
  previewBackup: (file) => {
    const form = new FormData();
    form.append("backup", file);
    return request("/api/backup/preview", { method: "POST", body: form });
  },
  importBackup: (payload) => request("/api/backup/import", jsonOptions("POST", payload)),
  undoImport: () => request("/api/backup/undo", { method: "POST" }),
  clearUndo: () => request("/api/backup/clear-undo", { method: "POST" }),

  downloadImage: (imagePath) => requestBlob(imagePath),
};

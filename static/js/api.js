// Cliente HTTP centralizado para la API REST local

async function request(url, options = {}) {
  const opts = {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  };
  if (opts.body && typeof opts.body !== "string") {
    opts.body = JSON.stringify(opts.body);
  }
  const resp = await fetch(url, opts);
  const contentType = resp.headers.get("Content-Type") || "";
  let data = null;
  if (contentType.includes("application/json")) {
    data = await resp.json();
  } else {
    data = await resp.text();
  }
  if (!resp.ok) {
    const msg = data && typeof data === "object" && data.error
      ? data.error
      : `Error HTTP ${resp.status}`;
    throw new Error(msg);
  }
  return data;
}

export const api = {
  // Crónicas
  listChronicles: () => request("/api/chronicles"),
  createChronicle: (payload) => request("/api/chronicles", { method: "POST", body: payload }),
  updateChronicle: (id, payload) => request(`/api/chronicles/${id}`, { method: "PUT", body: payload }),
  deleteChronicle: (id) => request(`/api/chronicles/${id}`, { method: "DELETE" }),
  getOverview: (id) => request(`/api/chronicles/${id}/overview`),
  importChronicle: (bundle) => request("/api/chronicles/import", { method: "POST", body: bundle }),
  exportChronicleUrl: (id) => `/api/chronicles/${id}/export`,

  // Personajes
  createCharacter: (cid, payload) => request(`/api/chronicles/${cid}/characters`, { method: "POST", body: payload }),
  updateCharacter: (id, payload) => request(`/api/characters/${id}`, { method: "PUT", body: payload }),
  patchTrackers: (id, payload) => request(`/api/characters/${id}/trackers`, { method: "PATCH", body: payload }),
  patchTraits: (id, payload) => request(`/api/characters/${id}/traits`, { method: "PATCH", body: payload }),
  patchPosition: (id, graph_x, graph_y) =>
    request(`/api/characters/${id}/position`, { method: "PATCH", body: { graph_x, graph_y } }),
  deleteCharacter: (id) => request(`/api/characters/${id}`, { method: "DELETE" }),

  // Escenas
  createScene: (cid, payload) => request(`/api/chronicles/${cid}/scenes`, { method: "POST", body: payload }),
  updateScene: (id, payload) => request(`/api/scenes/${id}`, { method: "PUT", body: payload }),
  deleteScene: (id) => request(`/api/scenes/${id}`, { method: "DELETE" }),

  // Puntos clave
  createKeyPoint: (cid, payload) => request(`/api/chronicles/${cid}/keypoints`, { method: "POST", body: payload }),
  updateKeyPoint: (id, payload) => request(`/api/keypoints/${id}`, { method: "PUT", body: payload }),
  deleteKeyPoint: (id) => request(`/api/keypoints/${id}`, { method: "DELETE" }),

  // Relojes
  createClock: (cid, payload) => request(`/api/chronicles/${cid}/clocks`, { method: "POST", body: payload }),
  updateClock: (id, payload) => request(`/api/clocks/${id}`, { method: "PUT", body: payload }),
  deleteClock: (id) => request(`/api/clocks/${id}`, { method: "DELETE" }),

  // Relaciones
  createRelationship: (cid, payload) =>
    request(`/api/chronicles/${cid}/relationships`, { method: "POST", body: payload }),
  updateRelationship: (id, payload) =>
    request(`/api/relationships/${id}`, { method: "PUT", body: payload }),
  deleteRelationship: (id) => request(`/api/relationships/${id}`, { method: "DELETE" }),

  // Dados
  listRolls: (cid) => request(`/api/chronicles/${cid}/rolls`),
  createRoll: (cid, payload) => request(`/api/chronicles/${cid}/rolls`, { method: "POST", body: payload }),
  rerollWillpower: (rollId, normalIndices) =>
    request(`/api/rolls/${rollId}/reroll`, {
      method: "POST",
      body: { normal_indices: normalIndices },
    }),
  deleteRoll: (rollId) => request(`/api/rolls/${rollId}`, { method: "DELETE" }),
};

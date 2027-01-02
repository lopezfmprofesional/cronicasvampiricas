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
  exportChronicleZipUrl: (id) => `/api/chronicles/${id}/export-zip`,
  importChronicleZip: async (arrayBuffer) => {
    const resp = await fetch("/api/chronicles/import-zip", {
      method: "POST",
      headers: { "Content-Type": "application/zip" },
      body: arrayBuffer,
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(data.error || `Error HTTP ${resp.status}`);
    return data;
  },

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
  patchScenePosition: (id, graph_x, graph_y) =>
    request(`/api/scenes/${id}/position`, { method: "PATCH", body: { graph_x, graph_y } }),
  deleteScene: (id) => request(`/api/scenes/${id}`, { method: "DELETE" }),

  // Conexiones entre escenas (Mapa de Escenas)
  createSceneLink: (cid, payload) =>
    request(`/api/chronicles/${cid}/scene-links`, { method: "POST", body: payload }),
  updateSceneLink: (id, payload) =>
    request(`/api/scene-links/${id}`, { method: "PUT", body: payload }),
  deleteSceneLink: (id) => request(`/api/scene-links/${id}`, { method: "DELETE" }),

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

  // Partidas (stories) — Crónica -> Partida -> Sesión -> Escenas
  createStory: (cid, payload) => request(`/api/chronicles/${cid}/stories`, { method: "POST", body: payload }),
  updateStory: (id, payload) => request(`/api/stories/${id}`, { method: "PUT", body: payload }),
  deleteStory: (id) => request(`/api/stories/${id}`, { method: "DELETE" }),

  // Diario de sesiones
  createSession: (cid, payload) => request(`/api/chronicles/${cid}/sessions`, { method: "POST", body: payload }),
  updateSession: (id, payload) => request(`/api/sessions/${id}`, { method: "PUT", body: payload }),
  deleteSession: (id) => request(`/api/sessions/${id}`, { method: "DELETE" }),

  // Dominios / Feudos
  createDomain: (cid, payload) => request(`/api/chronicles/${cid}/domains`, { method: "POST", body: payload }),
  updateDomain: (id, payload) => request(`/api/domains/${id}`, { method: "PUT", body: payload }),
  deleteDomain: (id) => request(`/api/domains/${id}`, { method: "DELETE" }),

  // Combate e Iniciativa
  createCombatEntry: (cid, payload) => request(`/api/chronicles/${cid}/combat`, { method: "POST", body: payload }),
  updateCombatEntry: (id, payload) => request(`/api/combat/${id}`, { method: "PUT", body: payload }),
  deleteCombatEntry: (id) => request(`/api/combat/${id}`, { method: "DELETE" }),
  clearCombat: (cid) => request(`/api/chronicles/${cid}/combat`, { method: "DELETE" }),
  patchCombatState: (cid, payload) => request(`/api/chronicles/${cid}/combat/state`, { method: "PATCH", body: payload }),
  rollAllCombat: (cid, apply_wounds = true) =>
    request(`/api/chronicles/${cid}/combat/roll-all`, { method: "POST", body: { apply_wounds } }),

  // Subida de imágenes locales (retratos y mapas)
  uploadImage: (filename, data_url) =>
    request("/api/uploads", { method: "POST", body: { filename, data_url } }),

  // Vista pública (/mesa)
  getPublicChronicles: () => request("/api/public/chronicles"),
  getPublicTable: (cid, characterId = "") =>
    request(characterId
      ? `/api/public/chronicles/${cid}/table?character_id=${encodeURIComponent(characterId)}`
      : `/api/public/chronicles/${cid}/table`),
  createPublicRoll: (cid, payload) =>
    request(`/api/public/chronicles/${cid}/rolls`, { method: "POST", body: payload }),
  patchPublicTrackers: (cid, charId, payload) =>
    request(`/api/public/chronicles/${cid}/characters/${charId}/trackers`, { method: "PATCH", body: payload }),

  // Códice / Wiki / Handouts
  createCodex: (cid, payload) => request(`/api/chronicles/${cid}/codex`, { method: "POST", body: payload }),
  updateCodex: (id, payload) => request(`/api/codex/${id}`, { method: "PUT", body: payload }),
  deleteCodex: (id) => request(`/api/codex/${id}`, { method: "DELETE" }),

  // Susurros privados
  createWhisper: (cid, payload) => request(`/api/chronicles/${cid}/whispers`, { method: "POST", body: payload }),
  deleteWhisper: (id) => request(`/api/whispers/${id}`, { method: "DELETE" }),

  // Vínculos de Sangre
  createBloodBond: (cid, payload) => request(`/api/chronicles/${cid}/blood-bonds`, { method: "POST", body: payload }),
  updateBloodBond: (id, payload) => request(`/api/blood-bonds/${id}`, { method: "PUT", body: payload }),
  deleteBloodBond: (id) => request(`/api/blood-bonds/${id}`, { method: "DELETE" }),

  // Audio local
  listAudio: () => request("/api/audio"),
  uploadAudio: (filename, data_url) =>
    request("/api/audio/upload", { method: "POST", body: { filename, data_url } }),

  // Cronómetro de la Noche / Alba y Astronomía
  patchChronicleClock: (cid, payload) =>
    request(`/api/chronicles/${cid}/clock`, { method: "PATCH", body: payload }),
  getAstronomy: ({ date, lat, lon, tz, twilight } = {}) => {
    const params = new URLSearchParams();
    if (date) params.set("date", String(date));
    if (lat !== undefined && lat !== null) params.set("lat", String(lat));
    if (lon !== undefined && lon !== null) params.set("lon", String(lon));
    if (tz !== undefined && tz !== null) params.set("tz", String(tz));
    if (twilight) params.set("twilight", String(twilight));
    const qs = params.toString();
    return request(qs ? `/api/astronomy?${qs}` : "/api/astronomy");
  },

  // Pines interactivos del mapa
  createMapPin: (cid, payload) =>
    request(`/api/chronicles/${cid}/pins`, { method: "POST", body: payload }),
  updateMapPin: (id, payload) =>
    request(`/api/pins/${id}`, { method: "PUT", body: payload }),
  deleteMapPin: (id) =>
    request(`/api/pins/${id}`, { method: "DELETE" }),

  // Plantillas propias de PNJ (globales)
  listTemplates: (edition = "") =>
    request(edition ? `/api/templates?edition=${encodeURIComponent(edition)}` : "/api/templates"),
  createTemplate: (payload) =>
    request("/api/templates", { method: "POST", body: payload }),
  deleteTemplate: (id) =>
    request(`/api/templates/${id}`, { method: "DELETE" }),

  // Red local y código QR para móviles (/mesa)
  getNetworkInfo: (chronicleId = "") =>
    request(chronicleId
      ? `/api/network-info?chronicle=${encodeURIComponent(chronicleId)}`
      : "/api/network-info"),
  qrSvgUrl: (text) => `/api/qr.svg?text=${encodeURIComponent(text)}`,

  // Copias de seguridad SQLite
  listBackups: () => request("/api/backups"),
  createBackup: () => request("/api/backups", { method: "POST" }),
  restoreBackup: (filename) => request("/api/backups/restore", { method: "POST", body: { filename } }),

  // Bloc de notas rápido, Ficha de Coterie, Temporizador, Spotlight, Facciones y Cazas
  patchScratchpad: (cid, scratchpad) =>
    request(`/api/chronicles/${cid}/scratchpad`, { method: "PATCH", body: { scratchpad } }),
  patchCoterie: (cid, payload) =>
    request(`/api/chronicles/${cid}/coterie`, { method: "PATCH", body: payload }),
  patchTimer: (cid, payload) =>
    request(`/api/chronicles/${cid}/timer`, { method: "PATCH", body: payload }),
  patchSpotlight: (cid, payload) =>
    request(`/api/chronicles/${cid}/spotlight`, { method: "PATCH", body: payload }),
  patchFactions: (cid, payload) =>
    request(`/api/chronicles/${cid}/factions`, { method: "PATCH", body: payload }),
  createHuntLog: (cid, payload) =>
    request(`/api/chronicles/${cid}/hunts`, { method: "POST", body: payload }),
  deleteHuntLog: (id) =>
    request(`/api/hunts/${id}`, { method: "DELETE" }),
  createRumor: (cid, payload) =>
    request(`/api/chronicles/${cid}/rumors`, { method: "POST", body: payload }),
  updateRumor: (id, payload) =>
    request(`/api/rumors/${id}`, { method: "PUT", body: payload }),
  deleteRumor: (id) =>
    request(`/api/rumors/${id}`, { method: "DELETE" }),
  createDowntime: (cid, payload) =>
    request(`/api/chronicles/${cid}/downtime`, { method: "POST", body: payload }),
  updateDowntime: (id, payload) =>
    request(`/api/downtime/${id}`, { method: "PUT", body: payload }),
  deleteDowntime: (id) =>
    request(`/api/downtime/${id}`, { method: "DELETE" }),

  // Alertas nocturnas
  createAlert: (cid, payload) =>
    request(`/api/chronicles/${cid}/alerts`, { method: "POST", body: payload }),
  updateAlert: (id, payload) =>
    request(`/api/alerts/${id}`, { method: "PUT", body: payload }),
  deleteAlert: (id) =>
    request(`/api/alerts/${id}`, { method: "DELETE" }),

  // Zonas de dominio en el mapa
  createMapZone: (cid, payload) =>
    request(`/api/chronicles/${cid}/zones`, { method: "POST", body: payload }),
  updateMapZone: (id, payload) =>
    request(`/api/zones/${id}`, { method: "PUT", body: payload }),
  deleteMapZone: (id) =>
    request(`/api/zones/${id}`, { method: "DELETE" }),

  // Objetos clave y reliquias
  createItem: (cid, payload) =>
    request(`/api/chronicles/${cid}/items`, { method: "POST", body: payload }),
  updateItem: (id, payload) =>
    request(`/api/items/${id}`, { method: "PUT", body: payload }),
  deleteItem: (id) =>
    request(`/api/items/${id}`, { method: "DELETE" }),

  // Lugares / Localizaciones
  createLocation: (cid, payload) =>
    request(`/api/chronicles/${cid}/locations`, { method: "POST", body: payload }),
  updateLocation: (id, payload) =>
    request(`/api/locations/${id}`, { method: "PUT", body: payload }),
  deleteLocation: (id) =>
    request(`/api/locations/${id}`, { method: "DELETE" }),

  // Papelera de reciclaje
  listTrash: (cid) =>
    request(`/api/chronicles/${cid}/trash`),
  restoreTrash: (id) =>
    request(`/api/trash/${id}/restore`, { method: "POST" }),
  deleteTrashItem: (id) =>
    request(`/api/trash/${id}`, { method: "DELETE" }),
  emptyTrash: (cid) =>
    request(`/api/chronicles/${cid}/trash`, { method: "DELETE" }),
};

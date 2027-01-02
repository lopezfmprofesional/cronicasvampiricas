// Estado global ligero de la aplicación

export const state = {
  chronicles: [],
  activeChronicleId: null,
  overview: null, // { chronicle, characters, scenes, key_points, clocks, relationships, rolls }
  activeView: "dashboard",
  hideSecrets: false,
  diceDrawerOpen: false,
  diceDraft: {
    mode: "",
    characterId: "",
    sceneId: "",
    label: "",
    pool: 5,
    hunger: 1,
    difficulty: 3,
    specialty: false,
    autoSuccesses: 0,
    explodeTens: false,
    rerollRouse: false,
    isSecret: false,
  },
  selectedRollId: null,
  selectedNormalIndices: [],
};

export function getEdition() {
  return state.overview?.chronicle?.edition || "V5";
}

export function getCharacters({ includeHidden = false } = {}) {
  const list = state.overview?.characters || [];
  if (includeHidden || !state.hideSecrets) return list;
  return list.filter((c) => !c.is_secret);
}

export function getScenes({ includeHidden = false } = {}) {
  const list = state.overview?.scenes || [];
  if (includeHidden || !state.hideSecrets) return list;
  return list.filter((s) => !s.is_secret);
}

export function getSceneLinks({ includeHidden = false } = {}) {
  const list = state.overview?.scene_links || [];
  if (includeHidden || !state.hideSecrets) return list;
  const visibleSceneIds = new Set(getScenes().map((s) => s.id));
  return list.filter(
    (l) => !l.is_secret && visibleSceneIds.has(l.source_id) && visibleSceneIds.has(l.target_id),
  );
}

export function getKeyPoints({ includeHidden = false } = {}) {
  const list = state.overview?.key_points || [];
  if (includeHidden || !state.hideSecrets) return list;
  return list.filter((k) => !k.is_secret && k.visibility !== "Oculto");
}

export function getClocks({ includeHidden = false } = {}) {
  const list = state.overview?.clocks || [];
  if (includeHidden || !state.hideSecrets) return list;
  return list.filter((c) => !c.is_secret);
}

export function getRelationships({ includeHidden = false } = {}) {
  const list = state.overview?.relationships || [];
  if (includeHidden || !state.hideSecrets) return list;
  const visibleCharIds = new Set(getCharacters().map((c) => c.id));
  return list.filter(
    (r) => !r.is_secret && visibleCharIds.has(r.source_id) && visibleCharIds.has(r.target_id),
  );
}

export function getRolls({ includeHidden = false } = {}) {
  const list = state.overview?.rolls || [];
  if (includeHidden || !state.hideSecrets) return list;
  return list.filter((r) => !r.is_secret);
}

export function getStories({ includeHidden = false } = {}) {
  const list = state.overview?.stories || [];
  if (includeHidden || !state.hideSecrets) return list;
  return list.filter((st) => !st.is_secret);
}

export function getSessions({ includeHidden = false } = {}) {
  const list = state.overview?.sessions || [];
  if (includeHidden || !state.hideSecrets) return list;
  return list.filter((s) => !s.is_secret);
}

export function getDomains({ includeHidden = false } = {}) {
  const list = state.overview?.domains || [];
  if (includeHidden || !state.hideSecrets) return list;
  return list.filter((d) => !d.is_secret);
}

export function getLocations({ includeHidden = false } = {}) {
  const list = state.overview?.locations || [];
  if (includeHidden || !state.hideSecrets) return list;
  return list.filter((l) => !l.is_secret);
}

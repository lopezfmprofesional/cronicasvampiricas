// Constantes de Vampiro: la Mascarada y utilidades de renderizado

export const CLANS = [
  "Brujah", "Gangrel", "Malkavian", "Nosferatu", "Toreador", "Tremere", "Ventrue",
  "Lasombra", "Banu Haqim", "Hecata", "El Ministerio", "Ravnos", "Salubri",
  "Tzimisce", "Sangre Débil", "Caitiff", "Ghoul", "Mortal / SI", "Desconocido",
];

export const SECTS = [
  "Camarilla", "Anarquista", "Sabbat", "Independiente", "Segunda Inquisición",
  "Autarca", "Mortal", "Desconocida",
];

export const THREAT_LEVELS = ["Baja", "Media", "Alta", "Extrema"];
export const CHARACTER_STATUSES = [
  "Activo", "Herido", "En Letargo", "Desaparecido", "Prisionero", "Muerte Definitiva",
];

export const SCENE_TYPES = [
  "Social", "Investigación", "Acción / Terror", "Sigilo", "Elíseo", "Caza", "Introspección", "Interludio",
];
export const STORY_STATUSES = ["Planeada", "En curso", "Completada", "Pausada"];
export const SCENE_STATUSES = ["Planeada", "En curso", "Completada", "Descartada"];

export const SCENE_LINK_TYPES = [
  "Secuencia",
  "Bifurcación / Condición",
  "Éxito",
  "Fallo / Consecuencia",
  "Pista / Investigación",
  "Paralela / Simultánea",
  "Flashback / Visión",
];

export const SCENE_LINK_COLORS = {
  "Secuencia": "#c8a055",
  "Bifurcación / Condición": "#38bdf8",
  "Éxito": "#34d399",
  "Fallo / Consecuencia": "#e11d48",
  "Pista / Investigación": "#a78bfa",
  "Paralela / Simultánea": "#f59e0b",
  "Flashback / Visión": "#f472b6",
};

// ---------------------------------------------------------------------------
// Helpers de edición (V5, V20, VDA20 = Edad Oscura 20.º Aniversario)
// ---------------------------------------------------------------------------

export function isClassicEdition(edition) {
  return edition === "V20" || edition === "VDA20";
}

export function editionLabel(edition) {
  if (edition === "VDA20") return "Edad Oscura V20";
  if (edition === "V20") return "V20";
  return "V5";
}

export function editionBadgeClass(edition) {
  if (edition === "VDA20") return "vda20";
  if (edition === "V20") return "v20";
  return "";
}

export const VDA20_CLANS = [
  "Assamita", "Brujah", "Capadocio", "Gangrel", "Lasombra", "Malkavian",
  "Nosferatu", "Ravnos", "Salubri", "Seguidores de Set", "Toreador",
  "Tremere", "Tzimisce", "Ventrue",
  "Baali", "Gárgola", "Kiasyd", "Lamia", "Lhiannan", "Nagaraja", "Verdadero Brujah",
  "Caitiff", "Ghoul", "Mortal / Inquisición",
];

export const VDA20_SECTS = [
  "Altos Clanes", "Bajos Clanes", "Guerra de los Príncipes", "Feudo Local",
  "Cortes del Amor", "Feudos de la Cruz Negra", "Herejía Cainita",
  "Inconnu", "Orden de la Rosa Amarga", "Inquisición / Iglesia",
  "Independiente", "Mortal",
];

export const VDA20_ROADS = [
  "Camino de la Humanidad",
  "Camino del Cielo",
  "Camino de los Reyes",
  "Camino de la Bestia",
  "Camino del Pecado",
  "Camino de los Huesos",
  "Camino de la Sangre",
  "Camino de la Noche",
  "Camino de la Paradoja",
  "Camino de la Metamorfosis",
  "Camino de la Serpiente",
  "Camino del Diablo",
];

export const V20_PATHS = [
  "Humanidad",
  "Senda de la Sangre",
  "Senda de los Huesos",
  "Senda de Caín",
  "Senda de los Cátaros",
  "Senda de la Muerte y el Alma",
  "Senda del Corazón Feral",
  "Senda de la Armonía",
  "Senda de los Honorables Acuerdos",
  "Senda de Lilith",
  "Senda de la Metamorfosis",
  "Senda de la Noche",
  "Senda de la Paradoja",
  "Senda del Poder y la Voz Interior",
  "Senda de Tifón",
  "Senda de las Revelaciones Perversas",
];

export function getPathsForEdition(edition) {
  if (edition === "VDA20") return VDA20_ROADS;
  if (edition === "V20") return V20_PATHS;
  return [];
}

export const ADVANTAGE_KINDS = ["Trasfondo", "Ventaja / Mérito", "Defecto"];

export const ADVANTAGE_CATALOG = {
  V5: {
    Trasfondo: [
      "Aliados", "Contactos", "Fama", "Influencia", "Máscara", "Mawla",
      "Rebaño", "Recursos", "Refugio", "Retenedores", "Estatus", "Lingüística",
      "Aspecto", "Física (Belleza / Presencia)", "Herrero de Sangre",
    ],
    "Ventaja / Mérito": [
      "Alta Tolerancia", "Bilingüe / Lingüística", "Bueno/a con los Animales",
      "Carisma Natural", "Comedor de Sangre", "Contacto Útil", "Deslumbrante",
      "Dotes de Mando", "Estómago de Hierro", "Hogar Seguro", "Lazos de Sangre Débil",
      "Mente Despejada", "Oído Agudo", "Refugio Blindado", "Resiliencia Nocturna",
      "Sabueso de Sangre", "Sentido Común", "Voz Cautivadora",
    ],
    Defecto: [
      "Adversario", "Alimento Exclusivo", "Aspecto Repulsivo", "Buscado",
      "Compulsión Persistente", "Conocido por los Cazadores", "Defecto de Refugio",
      "Despreciado", "Enemigo", "Exclusión de Presa", "Fobia", "Infamia",
      "Maldición Ancestral", "Mala Reputación", "Pobre / Sin Recursos",
      "Presa Difícil", "Secuela Física", "Secretos Oscuros", "Sospechoso", "Vigilado",
    ],
  },
  V20: {
    Trasfondo: [
      "Aliados", "Contactos", "Dominio", "Fama", "Generación", "Influencia",
      "Mentor", "Rebaño", "Recursos", "Refugio", "Retenedores", "Identidad Alternativa",
      "Estatus", "Edad", "Arsenal", "Manada", "Rituales", "Tierra Natal",
    ],
    "Ventaja / Mérito": [
      "Afortunado", "Ambidiestro", "Aura Inocente", "Bebedor de Comida",
      "Bueno con los Animales", "Calma", "Concentración", "Código de Honor",
      "Corazón de Hierro", "Deuda de Vida", "Digestión Rápida", "Dotes de Mando",
      "Eficacia Digestiva", "Equilibrio Perfecto", "Inofensivo", "Lazo Roto",
      "Lenguaje Corporal", "Memoria Eidética", "Oído Agudo", "Paciencia",
      "Protección de la Torre", "Rubor de Salud", "Sentido Común", "Voluntad de Hierro",
    ],
    Defecto: [
      "Adicción", "Alimento Exclusivo", "Alergia", "Amnesia", "Aura Perturbadora",
      "Ciego / Tuerto", "Cojera", "Conocido por el Sabbat", "Corazón Blando",
      "Cursed / Maldito", "Cuerpo Seco", "Despreciado", "Enemigo", "Enfermedad Contagiosa",
      "Exclusión de Presa", "Fobia", "Garganta Estrecha", "Herida Permanente",
      "Huesos Frágiles", "Infamia", "Mala Reputación", "Maldición de Sangre",
      "Marca del Depredador", "Mudo", "Pesadillas", "Presa Difícil",
      "Rechazo a la Cruz", "Secreto Oscuro", "Sire Cruel", "Sordo",
      "Toque del Frío", "Venganza", "Vigilado por la Inquisición",
    ],
  },
  VDA20: {
    Trasfondo: [
      "Aliados", "Contactos", "Dominio / Feudo", "Fama", "Generación", "Influencia",
      "Mentor", "Rebaño", "Recursos", "Refugio / Fortaleza", "Retenedores / Vasallos",
      "Estatus en la Corte", "Rango Nobiliario", "Edad", "Biblioteca", "Manada",
    ],
    "Ventaja / Mérito": [
      "Afortunado", "Ambidiestro", "Amor Verdadero", "Aura Inocente",
      "Bendición de la Iglesia", "Caballero Ungido", "Concentración", "Código de Caballería",
      "Corazón de Hierro", "Dotes de Mando", "Equilibrio Perfecto", "Fe Verdadera",
      "Favor del Señor", "Hospitalidad Sagrada", "Idiomas", "Inofensivo",
      "Memoria Eidética", "Oído Agudo", "Rubor de Salud", "Sentido Común",
      "Vínculo con la Tierra", "Voluntad de Hierro",
    ],
    Defecto: [
      "Adicción", "Alimento Exclusivo", "Analfabeto", "Aura Perturbadora",
      "Buscado por la Inquisición", "Ciego / Tuerto", "Cojera", "Corazón Blando",
      "Cuerpo Seco", "Deuda Feudal", "Enemigo Jurado", "Excomulgado",
      "Exclusión de Presa", "Fobia", "Herejía Sospechada", "Herida de Guerra",
      "Infamia", "Lepra / Aspecto Monstruoso", "Mala Reputación", "Maldición de Sangre",
      "Mudo", "Pesadillas", "Presa Difícil", "Rechazo a la Cruz", "Repulsión al Ajo",
      "Secreto Oscuro", "Sire Tiránico", "Sordo", "Venganza de Sangre", "Voto Incumplido",
    ],
  },
};

export function getAdvantageCatalog(edition, kind) {
  const ed = edition === "VDA20" ? "VDA20" : edition === "V20" ? "V20" : "V5";
  return ADVANTAGE_CATALOG[ed]?.[kind] || [];
}

export const TWILIGHT_LABELS = {
  solar: "Solar (−0,8°)",
  civil: "Civil (−6°)",
  nautical: "Náutico (−12°)",
  astronomical: "Astronómico (−18°)",
};

export const MONTHS_ES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

const MONTHS_SHORT_ES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export function formatSpanishDate(isoDate, { short = false } = {}) {
  const m = String(isoDate || "").trim().match(/^(\d{1,4})-(\d{1,2})-(\d{1,2})$/);
  if (!m) return String(isoDate || "");
  const year = Number(m[1]);
  const monthIdx = Math.max(0, Math.min(11, Number(m[2]) - 1));
  const day = Number(m[3]);
  if (short) return `${day} ${MONTHS_SHORT_ES[monthIdx]} ${year}`;
  return `${day} de ${MONTHS_ES[monthIdx].toLowerCase()} de ${year}`;
}

export const THEMES = [
  { id: "crimson", label: "Carmesí" },
  { id: "parchment", label: "Pergamino" },
  { id: "light", label: "Claro" },
];

export function getSavedTheme() {
  try {
    const val = localStorage.getItem("vtm_theme") || "crimson";
    return THEMES.some((t) => t.id === val) ? val : "crimson";
  } catch {
    return "crimson";
  }
}

export function applyTheme(themeId) {
  const valid = THEMES.some((t) => t.id === themeId) ? themeId : "crimson";
  document.documentElement.dataset.theme = valid;
  try {
    localStorage.setItem("vtm_theme", valid);
  } catch {
    // ignorar cuota
  }
  return valid;
}

export function renderWikiLinksHtml(rawText, overview, hideSecrets = false) {
  if (!rawText) return "";
  const chars = (overview?.characters || []).filter((c) => !hideSecrets || !c.is_secret);
  const codex = (overview?.codex_entries || []).filter((e) => !hideSecrets || !e.is_secret);
  const domains = (overview?.domains || []).filter((d) => !hideSecrets || !d.is_secret);
  const locations = (overview?.locations || []).filter((l) => !hideSecrets || !l.is_secret);

  let html = escapeHtml(String(rawText));
  html = html.replace(/\[\[([^\]]+)\]\]/g, (_, target) => {
    const clean = target.trim();
    const lc = clean.toLowerCase();
    const ch = chars.find((c) => c.name.toLowerCase() === lc);
    if (ch) {
      return `<button type="button" class="wiki-link" data-wiki-char="${ch.id}" title="Abrir hoja de ${escapeHtml(ch.name)}">${escapeHtml(clean)}</button>`;
    }
    const loc = locations.find((l) => l.name.toLowerCase() === lc);
    if (loc) {
      return `<button type="button" class="wiki-link" data-wiki-location="${loc.id}" title="Ver lugar: ${escapeHtml(loc.name)}">📍 ${escapeHtml(clean)}</button>`;
    }
    const en = codex.find((e) => e.title.toLowerCase() === lc);
    if (en) {
      return `<button type="button" class="wiki-link" data-wiki-codex="${en.id}" title="Leer entrada del Códice: ${escapeHtml(en.title)}">${escapeHtml(clean)}</button>`;
    }
    const dm = domains.find((d) => d.name.toLowerCase() === lc);
    if (dm) {
      return `<button type="button" class="wiki-link" data-wiki-domain="${dm.id}" title="Ir al dominio: ${escapeHtml(dm.name)}">${escapeHtml(clean)}</button>`;
    }
    return `<span class="wiki-link unresolved" title="No encontrado en personajes, lugares, códice o dominios">${escapeHtml(clean)}</span>`;
  });
  return html.replace(/\n/g, "<br/>");
}

export function formatDurationMinutes(mins) {
  if (mins === null || mins === undefined || Number.isNaN(Number(mins))) return "—";
  const m = Math.max(0, Math.round(Number(mins)));
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}

export function getClansForEdition(edition) {
  return edition === "VDA20" ? VDA20_CLANS : CLANS;
}

export function getSectsForEdition(edition) {
  return edition === "VDA20" ? VDA20_SECTS : SECTS;
}

export const KP_CATEGORIES = [
  "Punto Clave", "Pista", "Secreto", "Ruptura de Mascarada", "Silencio de la Sangre", "Prestación", "Profecía / Visión", "Objeto",
];
export const KP_VISIBILITY = ["Oculto", "Sospechado", "Revelado"];
export const KP_IMPORTANCE = ["Baja", "Media", "Alta", "Crítica"];
export const BOON_TYPES = ["Trivial", "Menor", "Mayor", "de Vida"];
export const BOON_STATUSES = ["Pendiente", "Saldada", "En disputa", "Anulada"];
export const PIN_TYPES = ["Dominio", "Refugio", "Elíseo", "Escena", "Peligro", "Caza", "Otro"];

export const LOCATION_TYPES = [
  "Refugio",
  "Elíseo",
  "Club / Local nocturno",
  "Iglesia / Abadía",
  "Guarida / Subterráneo",
  "Mansión / Palacio",
  "Institución mortal",
  "Calle / Distrito",
  "Otro",
];

export function parseTimeToMinutes(hhmm) {
  const m = String(hhmm || "22:00").match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return 22 * 60;
  return (Number(m[1]) % 24) * 60 + (Number(m[2]) % 60);
}

export function formatMinutesToTime(totalMin) {
  const norm = ((Math.round(totalMin) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(norm / 60)).padStart(2, "0");
  const mm = String(norm % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function minutesUntilDawn(nightTime, dawnTime) {
  const cur = parseTimeToMinutes(nightTime);
  const dawn = parseTimeToMinutes(dawnTime || "06:00");
  // Calcula distancia hacia delante en el reloj de 24 h
  let diff = dawn - cur;
  if (diff < -180) diff += 1440;
  return diff;
}

export function calculateXpCost(edition, itemType, currentLevel, targetLevel) {
  const from = Math.max(0, Number(currentLevel) || 0);
  const to = Math.max(from + 1, Number(targetLevel) || (from + 1));
  let total = 0;

  for (let lvl = from + 1; lvl <= to; lvl++) {
    const prev = lvl - 1;
    if (edition === "V5") {
      switch (itemType) {
        case "attribute": total += lvl * 5; break;
        case "skill": total += lvl * 3; break;
        case "specialty": total += 3; break;
        case "disc_clan": total += lvl * 5; break;
        case "disc_out": total += lvl * 7; break;
        case "disc_caitiff": total += lvl * 6; break;
        case "blood_potency": total += lvl * 10; break;
        case "ritual": total += lvl * 3; break;
        case "advantage": total += 3; break;
        default: total += lvl * 3; break;
      }
    } else {
      // V20 y VDA20: tabla clásica
      switch (itemType) {
        case "attribute": total += prev === 0 ? 4 : prev * 4; break;
        case "skill": total += prev === 0 ? 3 : prev * 2; break;
        case "specialty": total += 3; break;
        case "disc_clan": total += prev === 0 ? 10 : prev * 5; break;
        case "disc_out": total += prev === 0 ? 10 : prev * 7; break;
        case "disc_caitiff": total += prev === 0 ? 10 : prev * 6; break;
        case "willpower": total += prev; break;
        case "humanity": total += prev * 2; break;
        case "virtue": total += prev * 2; break;
        default: total += prev * 2; break;
      }
    }
  }
  return total;
}

export const CLOCK_TYPES = ["Amenaza", "Intriga", "Proyecto", "Cronómetro"];

export const RELATION_TYPES = [
  "Coterie", "Sire / Chiquillo", "Vínculo de Sangre", "Aliado", "Prestación",
  "Piedra de Toque", "Rival", "Enemigo", "Sospecha", "Amor / Pasión",
];

export const RELATION_COLORS = {
  "Coterie": "#38bdf8",
  "Sire / Chiquillo": "#c8a055",
  "Vínculo de Sangre": "#e11d48",
  "Aliado": "#34d399",
  "Prestación": "#f59e0b",
  "Piedra de Toque": "#f472b6",
  "Rival": "#fb923c",
  "Enemigo": "#ef4444",
  "Sospecha": "#a78bfa",
  "Amor / Pasión": "#fda4af",
};

export const V20_BLOOD_BY_GEN = {
  "15.ª": 10, "14.ª": 10, "13.ª": 10, "12.ª": 11, "11.ª": 12,
  "10.ª": 13, "9.ª": 14, "8.ª": 15, "7.ª": 20, "6.ª": 30,
  "5.ª": 40, "4.ª": 50,
};

export const V20_HEALTH_LABELS = [
  "Magullado", "Lastimado", "Lesionado", "Herido", "Malherido", "Tullido", "Incapacitado",
];

export const DOMAIN_TYPES = [
  "Distrito / Dominio", "Feudo / Comarca", "Elíseo", "Refugio",
  "Coto de Caza", "Rebaño", "Barrio Disputado", "Tierra Sagrada / Abadía",
];

export const MASQUERADE_STATUSES = [
  "Segura", "Bajo presión", "Inestable", "Comprometida", "Caza de Sangre",
];

export function getCharacterAlerts(ch, edition = "V5") {
  if (!ch) return { woundPenalty: 0, woundLabel: "", incapacitated: false, alerts: [] };
  const hMax = Math.max(1, Number(ch.health_max) || 7);
  const wMax = Math.max(1, Number(ch.willpower_max) || 6);
  const hAgg = Number(ch.health_aggravated) || 0;
  const hSup = Number(ch.health_superficial) || 0;
  const hBash = Number(ch.health_bashing) || 0;
  const wAgg = Number(ch.willpower_aggravated) || 0;
  const wSup = Number(ch.willpower_superficial) || 0;
  const alerts = [];

  if (edition === "V5") {
    let woundPenalty = 0;
    const hTotal = hAgg + hSup;
    const wTotal = wAgg + wSup;
    const incapacitated = hAgg >= hMax;
    if (incapacitated) {
      alerts.push({ level: "crimson", text: "Incapacitado / Letargo" });
    } else if (hTotal >= hMax) {
      woundPenalty -= 2;
      alerts.push({ level: "crimson", text: "Deterioro Salud (−2)" });
    }
    if (wTotal >= wMax) {
      woundPenalty -= 2;
      alerts.push({ level: "amber", text: "Deterioro Voluntad (−2)" });
    }
    const hunger = Number(ch.hunger) || 0;
    if (hunger >= 5) {
      alerts.push({ level: "crimson", text: "Ansia 5 (riesgo Frenesí)" });
    } else if (hunger === 4) {
      alerts.push({ level: "amber", text: "Ansia alta (4)" });
    }
    return {
      woundPenalty,
      woundLabel: incapacitated ? "Letargo" : woundPenalty < 0 ? `Deterioro (${woundPenalty})` : "",
      incapacitated,
      alerts,
    };
  }

  // V20 y VDA20: tabla clásica de heridas
  const occ = hAgg + hSup + hBash;
  let woundPenalty = 0;
  let woundLabel = "";
  let incapacitated = false;
  if (occ >= hMax) {
    woundPenalty = -5;
    woundLabel = "Incapacitado";
    incapacitated = true;
    alerts.push({ level: "crimson", text: "Incapacitado / Letargo" });
  } else if (occ >= 6) {
    woundPenalty = -5;
    woundLabel = "Tullido (−5)";
    alerts.push({ level: "crimson", text: "Tullido (−5)" });
  } else if (occ >= 4) {
    woundPenalty = -2;
    woundLabel = occ === 5 ? "Malherido (−2)" : "Herido (−2)";
    alerts.push({ level: "amber", text: woundLabel });
  } else if (occ >= 2) {
    woundPenalty = -1;
    woundLabel = occ === 3 ? "Lesionado (−1)" : "Lastimado (−1)";
    alerts.push({ level: "gold", text: woundLabel });
  } else if (occ === 1) {
    woundLabel = "Magullado (0)";
  }
  return { woundPenalty, woundLabel, incapacitated, alerts };
}

export function readImageAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error("No se seleccionó ningún archivo."));
      return;
    }
    if (!file.type.startsWith("image/")) {
      reject(new Error("El archivo debe ser una imagen (PNG, JPG, WEBP o GIF)."));
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      reject(new Error("La imagen no puede superar los 4 MB."));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("No se pudo leer la imagen."));
    reader.readAsDataURL(file);
  });
}

// ---------------------------------------------------------------------------
// Definiciones oficiales de Atributos, Habilidades y Virtudes (V5 y V20)
// ---------------------------------------------------------------------------

export const V5_ATTRIBUTES = [
  { group: "Físicos", items: ["Fuerza", "Destreza", "Resistencia"] },
  { group: "Sociales", items: ["Carisma", "Manipulación", "Compostura"] },
  { group: "Mentales", items: ["Inteligencia", "Astucia", "Resolución"] },
];

export const V20_ATTRIBUTES = [
  { group: "Físicos", items: ["Fuerza", "Destreza", "Resistencia"] },
  { group: "Sociales", items: ["Carisma", "Manipulación", "Apariencia"] },
  { group: "Mentales", items: ["Percepción", "Inteligencia", "Astucia"] },
];

export const V5_SKILLS = [
  {
    group: "Físicas",
    items: [
      "Armas Cuerpo a Cuerpo", "Armas de Fuego", "Artesanía", "Atletismo",
      "Conducir", "Latrocinio", "Pelea", "Sigilo", "Supervivencia",
    ],
  },
  {
    group: "Sociales",
    items: [
      "Callejeo", "Etiqueta", "Interpretación", "Intimidación",
      "Liderazgo", "Perspicacia", "Persuasión", "Subterfugio", "Trato con Animales",
    ],
  },
  {
    group: "Mentales",
    items: [
      "Academicismo", "Ciencia", "Consciencia", "Finanzas",
      "Investigación", "Medicina", "Ocultismo", "Política", "Tecnología",
    ],
  },
];

export const V20_SKILLS = [
  {
    group: "Talentos",
    items: [
      "Alerta", "Atletismo", "Callejeo", "Consciencia", "Empatía",
      "Expresión", "Intimidación", "Liderazgo", "Pelea", "Subterfugio",
    ],
  },
  {
    group: "Técnicas",
    items: [
      "Armas Cuerpo a Cuerpo", "Armas de Fuego", "Artesanía", "Conducir",
      "Etiqueta", "Interpretación", "Latrocinio", "Sigilo", "Supervivencia", "Trato con Animales",
    ],
  },
  {
    group: "Conocimientos",
    items: [
      "Academicismo", "Ciencia", "Finanzas", "Informática",
      "Investigación", "Leyes", "Medicina", "Ocultismo", "Política", "Tecnología",
    ],
  },
];

export const VDA20_SKILLS = [
  {
    group: "Talentos",
    items: [
      "Alerta", "Atletismo", "Consciencia", "Empatía", "Expresión",
      "Intimidación", "Latrocinio", "Liderazgo", "Pelea", "Subterfugio",
    ],
  },
  {
    group: "Técnicas",
    items: [
      "Armas Cuerpo a Cuerpo", "Arquería", "Artesanía", "Comercio", "Etiqueta",
      "Interpretación", "Montar", "Sigilo", "Supervivencia", "Trato con Animales",
    ],
  },
  {
    group: "Conocimientos",
    items: [
      "Academicismo", "Enigmas", "Investigación", "Leyes", "Medicina",
      "Ocultismo", "Política", "Sabiduría Popular", "Senescal", "Teología",
    ],
  },
];

export function getAttributesForEdition(edition) {
  return isClassicEdition(edition) ? V20_ATTRIBUTES : V5_ATTRIBUTES;
}

export function getSkillsForEdition(edition) {
  if (edition === "VDA20") return VDA20_SKILLS;
  if (edition === "V20") return V20_SKILLS;
  return V5_SKILLS;
}

export const V20_VIRTUES = ["Conciencia / Convicción", "Autocontrol / Instinto", "Coraje"];

function _normKey(str) {
  return String(str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export function normalizeTraits(rawTraits, edition = "V5") {
  const src = rawTraits && typeof rawTraits === "object" ? rawTraits : {};
  let attributes = {};
  let skills = {};
  let virtues = {};
  let specialties = [];
  let merits_flaws = "";
  let advantages = [];
  let road_name = edition === "VDA20" ? "Camino de la Humanidad" : edition === "V20" ? "Humanidad" : "";
  let court_title = "";
  let gear = [];
  let retainers = [];
  let xp_total = 0;
  let xp_spent = 0;
  let xp_log = [];
  let powers = [];
  let rituals = [];

  // Retrocompatibilidad con formato plano antiguo { "Fuerza": 2, ... }
  const isStructured = ("attributes" in src) || ("skills" in src) || ("virtues" in src) || ("specialties" in src) || ("merits_flaws" in src) || ("advantages" in src) || ("road_name" in src) || ("court_title" in src) || ("gear" in src) || ("retainers" in src) || ("xp_total" in src) || ("powers" in src) || ("rituals" in src);
  if (isStructured) {
    attributes = { ...(src.attributes || {}) };
    skills = { ...(src.skills || {}) };
    virtues = { ...(src.virtues || {}) };
    specialties = Array.isArray(src.specialties) ? src.specialties.map((s) => ({ skill: s.skill || "", name: s.name || "" })) : [];
    merits_flaws = String(src.merits_flaws || "");
    advantages = Array.isArray(src.advantages)
      ? src.advantages
          .filter((a) => a && typeof a === "object" && String(a.name || "").trim())
          .map((a) => ({
            name: String(a.name || "").trim(),
            kind: String(a.kind || "Trasfondo").trim() || "Trasfondo",
            rating: Math.max(1, Math.min(5, Number(a.rating) || 1)),
            notes: String(a.notes || "").trim(),
          }))
      : [];
    if (src.road_name) road_name = String(src.road_name);
    if (src.court_title) court_title = String(src.court_title);
    gear = Array.isArray(src.gear) ? src.gear.map((g) => ({ ...g })) : [];
    retainers = Array.isArray(src.retainers) ? src.retainers.map((r) => ({ ...r })) : [];
    xp_total = Number(src.xp_total) || 0;
    xp_spent = Number(src.xp_spent) || 0;
    xp_log = Array.isArray(src.xp_log) ? src.xp_log.map((x) => ({ ...x })) : [];
    powers = Array.isArray(src.powers)
      ? src.powers.filter((p) => p && typeof p === "object" && String(p.name || "").trim()).map((p) => ({
          discipline: String(p.discipline || "").trim(),
          level: Math.max(1, Math.min(10, Number(p.level) || 1)),
          name: String(p.name || "").trim(),
          roll: String(p.roll || "").trim(),
          attr: String(p.attr || "").trim(),
          trait: String(p.trait || "").trim(),
          notes: String(p.notes || "").trim(),
        }))
      : [];
    rituals = Array.isArray(src.rituals)
      ? src.rituals.filter((r) => r && typeof r === "object" && String(r.name || "").trim()).map((r) => ({
          tradition: String(r.tradition || "").trim(),
          level: Math.max(1, Math.min(10, Number(r.level) || 1)),
          name: String(r.name || "").trim(),
          roll: String(r.roll || "").trim(),
          attr: String(r.attr || "").trim(),
          trait: String(r.trait || "").trim(),
          notes: String(r.notes || "").trim(),
        }))
      : [];
  } else {
    for (const [k, v] of Object.entries(src)) {
      if (typeof v === "number") attributes[k] = v;
    }
  }

  // Asegurar que todos los atributos base existan (valor por defecto 1 si no están definidos)
  const attrDefs = getAttributesForEdition(edition);
  for (const col of attrDefs) {
    for (const name of col.items) {
      if (attributes[name] === undefined) attributes[name] = 1;
    }
  }
  const skillDefs = getSkillsForEdition(edition);
  for (const col of skillDefs) {
    for (const name of col.items) {
      if (skills[name] === undefined) skills[name] = 0;
    }
  }
  if (isClassicEdition(edition)) {
    for (const v of V20_VIRTUES) {
      if (virtues[v] === undefined) virtues[v] = 1;
    }
  }

  return { attributes, skills, virtues, specialties, merits_flaws, advantages, road_name, court_title, gear, retainers, xp_total, xp_spent, xp_log, powers, rituals };
}

export function getTraitValue(character, traitName, edition = "V5") {
  if (!character || !traitName) return 0;
  const target = _normKey(traitName);

  // Casos especiales derivados
  if (target === "voluntad") return Number(character.willpower_max) || 0;
  if (target === "humanidad" || target === "senda" || target === "camino") return Number(character.humanity) || 0;
  if (target === "potencia de sangre") return Number(character.blood_potency) || 0;
  if (target === "ansia") return Number(character.hunger) || 0;

  const traits = normalizeTraits(character.traits, edition);

  // Buscar en atributos, habilidades y virtudes (tolerante a tildes/mayúsculas)
  for (const map of [traits.attributes, traits.skills, traits.virtues]) {
    for (const [k, val] of Object.entries(map)) {
      if (_normKey(k) === target) return Number(val) || 0;
    }
  }

  // Buscar en disciplinas del personaje
  if (Array.isArray(character.disciplines)) {
    for (const d of character.disciplines) {
      if (_normKey(d.name) === target || _normKey(d.name).startsWith(target)) {
        return Number(d.level) || 0;
      }
    }
  }

  return 0;
}

export function formatCompactAttributes(character, edition = "V5") {
  const traits = normalizeTraits(character.traits, edition);
  const defs = getAttributesForEdition(edition);
  const abbr = {
    "Fuerza": "FUE", "Destreza": "DES", "Resistencia": "RES",
    "Carisma": "CAR", "Manipulación": "MAN", "Compostura": "COM", "Apariencia": "APA",
    "Percepción": "PER", "Inteligencia": "INT", "Astucia": "AST", "Resolución": "RSL",
  };
  const all = defs.flatMap((g) => g.items);
  // Solo mostrar la franja si al menos un atributo difiere de 1 o hay habilidades registradas
  const hasAnySkill = Object.values(traits.skills).some((v) => Number(v) > 0);
  const hasCustomAttr = all.some((n) => Number(traits.attributes[n]) > 1);
  if (!hasAnySkill && !hasCustomAttr) return "";
  return all.map((name) => `${abbr[name] || name.slice(0, 3).toUpperCase()} ${traits.attributes[name] ?? 1}`).join(" · ");
}

export function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function slugClass(text) {
  return String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function formatTimeShort(iso) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

export function formatDots(level, max = 5) {
  const n = Math.max(0, Math.min(max, Number(level) || 0));
  return "●".repeat(n) + "○".repeat(Math.max(0, max - n));
}

export function roleLabel(role) {
  if (role === "pc") return "PJ";
  if (role === "antagonist") return "Antagonista";
  return "PNJ";
}

export function threatBadgeClass(threat) {
  if (threat === "Extrema") return "badge-crimson";
  if (threat === "Alta") return "badge-amber";
  if (threat === "Media") return "badge-gold";
  return "badge";
}

export function statusBadgeClass(status) {
  if (status === "En curso" || status === "Activo") return "badge-emerald";
  if (status === "Completada" || status === "Completado" || status === "Revelado") return "badge-gold";
  if (status === "Herido" || status === "Muerte Definitiva" || status === "Ruptura de Mascarada") return "badge-crimson";
  if (status === "Desaparecido" || status === "Sospechado" || status === "En Letargo") return "badge-violet";
  return "badge";
}

export function renderCharacterTrackers(ch, edition, { compact = false } = {}) {
  const classic = isClassicEdition(edition);
  const hMax = Math.max(1, ch.health_max || 7);
  const wMax = Math.max(1, ch.willpower_max || 6);

  // Salud: V5 = Agravado (X) + Superficial (/); V20/VDA20 = Agravado (*) + Letal (X) + Contundente (/)
  const hAgg = Math.min(hMax, ch.health_aggravated || 0);
  const hSup = Math.min(hMax - hAgg, ch.health_superficial || 0);
  const hBash = classic ? Math.min(hMax - hAgg - hSup, ch.health_bashing || 0) : 0;

  let healthBoxes = "";
  for (let i = 0; i < hMax; i++) {
    let cls = "";
    let sym = "";
    if (i < hAgg) {
      cls = "agg";
      sym = classic ? "*" : "X";
    } else if (i < hAgg + hSup) {
      cls = "sup";
      sym = classic ? "X" : "/";
    } else if (classic && i < hAgg + hSup + hBash) {
      cls = "bash";
      sym = "/";
    }
    healthBoxes += `<span class="tbox ${cls}" data-tracker-box="health" data-char-id="${ch.id}" title="Clic para ciclar daño de Salud (${classic ? "Vacío → / Contundente → X Letal → * Agravado" : "Vacío → / Superficial → X Agravado"})">${sym}</span>`;
  }

  // Voluntad (casillas de gasto/daño + fila permanente 1–10 editable cuando !compact)
  const wpPermMax = Math.max(10, wMax);
  const wAgg = Math.min(wMax, ch.willpower_aggravated || 0);
  const wSup = Math.min(wMax - wAgg, ch.willpower_superficial || 0);
  let wpBoxes = "";
  for (let i = 0; i < wMax; i++) {
    let cls = "";
    let sym = "";
    if (i < wAgg) {
      cls = "agg";
      sym = "X";
    } else if (i < wAgg + wSup) {
      cls = "sup";
      sym = "/";
    }
    wpBoxes += `<span class="tbox ${cls}" data-tracker-box="willpower" data-char-id="${ch.id}" title="Clic para ciclar gasto/daño de Voluntad">${sym}</span>`;
  }

  let wpSectionHtml = "";
  if (!compact) {
    let wpDots = "";
    for (let i = 1; i <= wpPermMax; i++) {
      wpDots += `<span class="tbox circle ${i <= wMax ? "filled-wp" : ""}" data-tracker-set="willpower_max" data-value="${i}" data-char-id="${ch.id}" title="Fijar Voluntad permanente en ${i}">${i <= wMax ? "●" : ""}</span>`;
    }
    wpSectionHtml = `
      <div class="tracker-row tracker-row-wp">
        <div class="wp-header-row">
          <span class="tracker-label">Voluntad</span>
          <div class="wp-perm-controls">
            <span class="wp-perm-label">Perm. (${wMax}/${wpPermMax})</span>
            <button class="btn btn-xs" data-tracker-delta="willpower_max" data-delta="-1" data-char-id="${ch.id}" title="Reducir Voluntad permanente">−</button>
            <button class="btn btn-xs" data-tracker-delta="willpower_max" data-delta="1" data-char-id="${ch.id}" title="Subir Voluntad permanente (hasta 10+)">+</button>
          </div>
        </div>
        <div class="tracker-boxes wp-dots-row">${wpDots}</div>
        <div class="tracker-boxes wp-boxes-row">${wpBoxes}
          <button class="btn btn-xs" data-tracker-reset="willpower" data-char-id="${ch.id}" title="Limpiar gasto/daño de Voluntad">↺</button>
        </div>
      </div>`;
  } else {
    wpSectionHtml = `
      <div class="tracker-row">
        <span class="tracker-label">Voluntad</span>
        <div class="tracker-boxes">${wpBoxes}
          <button class="btn btn-xs" data-tracker-reset="willpower" data-char-id="${ch.id}" title="Limpiar gasto/daño de Voluntad">↺</button>
        </div>
      </div>`;
  }

  // Recurso de sangre según edición
  let bloodRow = "";
  if (edition === "V5") {
    const hunger = Math.max(0, Math.min(5, ch.hunger || 0));
    let hDots = "";
    for (let i = 1; i <= 5; i++) {
      hDots += `<span class="tbox circle ${i <= hunger ? "hunger-on" : ""}" data-tracker-set="hunger" data-value="${i === hunger ? i - 1 : i}" data-char-id="${ch.id}" title="Ansia ${i}">${i <= hunger ? "♦" : ""}</span>`;
    }
    bloodRow = `
      <div class="tracker-row">
        <span class="tracker-label">Ansia (${hunger})</span>
        <div class="tracker-boxes">${hDots}</div>
      </div>`;
  } else {
    const bpMax = Math.max(0, ch.blood_pool_max || 0);
    const bp = Math.max(0, Math.min(bpMax, ch.blood_pool || 0));
    const pct = bpMax > 0 ? Math.round((bp / bpMax) * 100) : 0;
    bloodRow = `
      <div class="tracker-row">
        <span class="tracker-label">Sangre</span>
        <div class="blood-bar-wrap">
          <div class="blood-bar"><div class="blood-bar-fill" style="width:${pct}%"></div></div>
          <span class="mono" style="font-size:0.78rem;min-width:44px">${bp}/${bpMax}</span>
          <button class="btn btn-xs" data-tracker-delta="blood_pool" data-delta="-1" data-char-id="${ch.id}" title="Gastar 1 punto de sangre">−</button>
          <button class="btn btn-xs" data-tracker-delta="blood_pool" data-delta="1" data-char-id="${ch.id}" title="Beber 1 punto de sangre">+</button>
        </div>
      </div>`;
  }

  // Humanidad / Senda / Camino / Manchas
  let humanityRow = "";
  if (!compact) {
    const hum = Math.max(0, Math.min(10, ch.humanity ?? 7));
    const stains = edition === "V5" ? Math.max(0, Math.min(10 - hum, ch.stains || 0)) : 0;
    const roadName = classic ? (normalizeTraits(ch.traits, edition).road_name || "") : "";
    const isCustomPath = edition === "V20" && roadName && roadName !== "Humanidad";
    const humLabel = edition === "VDA20" ? "Camino" : isCustomPath ? "Senda" : "Humanidad";
    const humTitle = roadName ? `${humLabel}: ${roadName}` : humLabel;
    let humBoxes = "";
    for (let i = 0; i < 10; i++) {
      let cls = "circle";
      let sym = "";
      if (i < hum) {
        cls += " filled-gold";
      } else if (i >= 10 - stains) {
        cls += " stain";
        sym = "/";
      }
      humBoxes += `<span class="tbox ${cls}" data-tracker-set="humanity" data-value="${i + 1}" data-char-id="${ch.id}" title="${escapeHtml(humTitle)} ${i + 1}">${sym}</span>`;
    }
    const stainsCtrl = edition === "V5"
      ? `<span class="tracker-mini-controls" style="margin-left:4px">
           <span class="muted" style="font-size:0.72rem">Manchas:${ch.stains || 0}</span>
           <button class="btn btn-xs" data-tracker-delta="stains" data-delta="-1" data-char-id="${ch.id}">−</button>
           <button class="btn btn-xs" data-tracker-delta="stains" data-delta="1" data-char-id="${ch.id}">+</button>
         </span>`
      : "";
    humanityRow = `
      <div class="tracker-row">
        <span class="tracker-label" title="${escapeHtml(humTitle)}">${humLabel}</span>
        <div class="tracker-boxes">${humBoxes}${stainsCtrl}</div>
      </div>`;
  }

  return `
    <div class="trackers-grid">
      <div class="tracker-row">
        <span class="tracker-label">Salud</span>
        <div class="tracker-boxes">${healthBoxes}
          <button class="btn btn-xs" data-tracker-reset="health" data-char-id="${ch.id}" title="Limpiar daño de Salud">↺</button>
        </div>
      </div>
      ${wpSectionHtml}
      ${bloodRow}
      ${humanityRow}
    </div>`;
}

export function renderClockSvg(clock, size = 76) {
  const total = Math.max(2, Math.min(12, clock.segments_total || 6));
  const filled = Math.max(0, Math.min(total, clock.segments_filled || 0));
  const r = size / 2 - 4;
  const cx = size / 2;
  const cy = size / 2;
  const typeClassMap = {
    "Amenaza": "filled-threat",
    "Intriga": "filled-intriga",
    "Proyecto": "filled-proyecto",
    "Cronómetro": "filled-cronómetro",
  };
  const fillClass = typeClassMap[clock.clock_type] || "filled-threat";

  let paths = "";
  for (let i = 0; i < total; i++) {
    const a0 = ((i / total) * 2 * Math.PI) - Math.PI / 2;
    const a1 = (((i + 1) / total) * 2 * Math.PI) - Math.PI / 2;
    const x0 = cx + r * Math.cos(a0);
    const y0 = cy + r * Math.sin(a0);
    const x1 = cx + r * Math.cos(a1);
    const y1 = cy + r * Math.sin(a1);
    const largeArc = (a1 - a0) > Math.PI ? 1 : 0;
    const d = `M ${cx} ${cy} L ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z`;
    const cls = i < filled ? fillClass : "empty";
    paths += `<path class="clock-seg ${cls}" d="${d}" />`;
  }

  return `
    <svg class="clock-svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"
         data-clock-advance="${clock.id}" title="Clic para avanzar el reloj (+1)">
      ${paths}
      <circle cx="${cx}" cy="${cy}" r="${(r * 0.24).toFixed(1)}" fill="#0d0b12" stroke="#c8a055" stroke-width="1.2"/>
    </svg>`;
}

export function renderDiceChips(roll, { small = false, interactiveRollId = null, selectedIndices = [] } = {}) {
  const res = roll.result || {};
  const sizeCls = small ? "small" : "";

  if (res.mode === "v5_pool") {
    const normal = res.normal_dice || [];
    const hunger = res.hunger_dice || [];
    const rerolled = new Set(res.rerolled_indices || []);
    const canReroll = interactiveRollId && !res.willpower_rerolled;

    const normalHtml = normal.map((d, idx) => {
      const cls = [
        "die-chip",
        sizeCls,
        d === 10 ? "crit-ten" : d >= 6 ? "success" : "",
        canReroll ? "rerollable" : "",
        selectedIndices.includes(idx) ? "selected-reroll" : "",
        rerolled.has(idx) ? "was-rerolled" : "",
      ].filter(Boolean).join(" ");
      const attrs = canReroll ? `data-reroll-idx="${idx}" data-roll-id="${interactiveRollId}" title="Clic para marcar para repetir con Voluntad"` : `title="Dado normal: ${d}"`;
      return `<span class="${cls}" ${attrs}>${d}</span>`;
    }).join("");

    const hungerHtml = hunger.map((d) => {
      const cls = [
        "die-chip",
        "hunger",
        sizeCls,
        d === 10 ? "crit-ten" : d >= 6 ? "success" : d === 1 ? "bestial-one" : "",
      ].filter(Boolean).join(" ");
      return `<span class="${cls}" title="Dado de Ansia: ${d} (no repetible con Voluntad)">${d}</span>`;
    }).join("");

    return `<div class="dice-tray">${normalHtml}${hungerHtml}</div>`;
  }

  if (res.mode === "v5_rouse" || res.mode === "v5_remorse" || res.mode === "v5_frenzy") {
    const dice = res.dice || [];
    return `<div class="dice-tray">${dice.map((d) => {
      const cls = ["die-chip", sizeCls, d >= 6 ? "success" : ""].filter(Boolean).join(" ");
      return `<span class="${cls}">${d}</span>`;
    }).join("")}</div>`;
  }

  if (res.mode === "v20_pool" || res.mode === "v20_virtue") {
    const diff = res.difficulty || 6;
    const dice = res.dice || [];
    const exploded = res.exploded_dice || [];
    const makeChip = (d, extra = false) => {
      const cls = [
        "die-chip",
        sizeCls,
        d === 10 && d >= diff ? "crit-ten" : d >= diff ? "success" : d === 1 && !extra ? "botch-one" : "",
      ].filter(Boolean).join(" ");
      return `<span class="${cls}" title="${extra ? "Explosión de 10: " : "Dado: "}${d}${extra ? "✦" : ""}">${d}${extra ? "⁺" : ""}</span>`;
    };
    return `<div class="dice-tray">${dice.map((d) => makeChip(d, false)).join("")}${exploded.map((d) => makeChip(d, true)).join("")}</div>`;
  }

  return "";
}

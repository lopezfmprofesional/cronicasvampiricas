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
export const SCENE_STATUSES = ["Planeada", "En curso", "Completada", "Descartada"];

export const KP_CATEGORIES = [
  "Punto Clave", "Pista", "Secreto", "Ruptura de Mascarada", "Prestación", "Profecía / Visión", "Objeto",
];
export const KP_VISIBILITY = ["Oculto", "Sospechado", "Revelado"];
export const KP_IMPORTANCE = ["Baja", "Media", "Alta", "Crítica"];
export const BOON_TYPES = ["Trivial", "Menor", "Mayor", "de Vida"];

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

  // Retrocompatibilidad con formato plano antiguo { "Fuerza": 2, ... }
  const isStructured = ("attributes" in src) || ("skills" in src) || ("virtues" in src) || ("specialties" in src) || ("merits_flaws" in src);
  if (isStructured) {
    attributes = { ...(src.attributes || {}) };
    skills = { ...(src.skills || {}) };
    virtues = { ...(src.virtues || {}) };
    specialties = Array.isArray(src.specialties) ? src.specialties.map((s) => ({ skill: s.skill || "", name: s.name || "" })) : [];
    merits_flaws = String(src.merits_flaws || "");
  } else {
    for (const [k, v] of Object.entries(src)) {
      if (typeof v === "number") attributes[k] = v;
    }
  }

  // Asegurar que todos los atributos base existan (valor por defecto 1 si no están definidos)
  const attrDefs = edition === "V20" ? V20_ATTRIBUTES : V5_ATTRIBUTES;
  for (const col of attrDefs) {
    for (const name of col.items) {
      if (attributes[name] === undefined) attributes[name] = 1;
    }
  }
  const skillDefs = edition === "V20" ? V20_SKILLS : V5_SKILLS;
  for (const col of skillDefs) {
    for (const name of col.items) {
      if (skills[name] === undefined) skills[name] = 0;
    }
  }
  if (edition === "V20") {
    for (const v of V20_VIRTUES) {
      if (virtues[v] === undefined) virtues[v] = 1;
    }
  }

  return { attributes, skills, virtues, specialties, merits_flaws };
}

export function getTraitValue(character, traitName, edition = "V5") {
  if (!character || !traitName) return 0;
  const target = _normKey(traitName);

  // Casos especiales derivados
  if (target === "voluntad") return Number(character.willpower_max) || 0;
  if (target === "humanidad" || target === "senda") return Number(character.humanity) || 0;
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
  const defs = edition === "V20" ? V20_ATTRIBUTES : V5_ATTRIBUTES;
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
  const hMax = Math.max(1, ch.health_max || 7);
  const wMax = Math.max(1, ch.willpower_max || 6);

  // Salud: V5 = Agravado (X) + Superficial (/); V20 = Agravado (*) + Letal (X) + Contundente (/)
  const hAgg = Math.min(hMax, ch.health_aggravated || 0);
  const hSup = Math.min(hMax - hAgg, ch.health_superficial || 0);
  const hBash = edition === "V20" ? Math.min(hMax - hAgg - hSup, ch.health_bashing || 0) : 0;

  let healthBoxes = "";
  for (let i = 0; i < hMax; i++) {
    let cls = "";
    let sym = "";
    if (i < hAgg) {
      cls = "agg";
      sym = edition === "V20" ? "*" : "X";
    } else if (i < hAgg + hSup) {
      cls = "sup";
      sym = edition === "V20" ? "X" : "/";
    } else if (edition === "V20" && i < hAgg + hSup + hBash) {
      cls = "bash";
      sym = "/";
    }
    healthBoxes += `<span class="tbox ${cls}" data-tracker-box="health" data-char-id="${ch.id}" title="Clic para ciclar daño de Salud (${edition === "V20" ? "Vacío → / Contundente → X Letal → * Agravado" : "Vacío → / Superficial → X Agravado"})">${sym}</span>`;
  }

  // Voluntad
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
    wpBoxes += `<span class="tbox ${cls}" data-tracker-box="willpower" data-char-id="${ch.id}" title="Clic para ciclar daño de Voluntad">${sym}</span>`;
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

  // Humanidad / Manchas
  let humanityRow = "";
  if (!compact) {
    const hum = Math.max(0, Math.min(10, ch.humanity ?? 7));
    const stains = edition === "V5" ? Math.max(0, Math.min(10 - hum, ch.stains || 0)) : 0;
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
      humBoxes += `<span class="tbox ${cls}" data-tracker-set="humanity" data-value="${i + 1}" data-char-id="${ch.id}" title="Humanidad ${i + 1}">${sym}</span>`;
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
        <span class="tracker-label">Humanidad</span>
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
      <div class="tracker-row">
        <span class="tracker-label">Voluntad</span>
        <div class="tracker-boxes">${wpBoxes}
          <button class="btn btn-xs" data-tracker-reset="willpower" data-char-id="${ch.id}" title="Limpiar daño de Voluntad">↺</button>
        </div>
      </div>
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

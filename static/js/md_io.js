// Importación y exportación en formato Markdown (.md) para PNJs/Personajes y Escenas

import { getEdition, getCharacters, getStories, getSessions } from "./state.js";
import {
  escapeHtml,
  editionLabel,
  isClassicEdition,
  roleLabel,
  normalizeTraits,
  getAttributesForEdition,
  getSkillsForEdition,
  V20_VIRTUES,
  SCENE_TYPES,
  SCENE_STATUSES,
  THREAT_LEVELS,
  CHARACTER_STATUSES,
  statusBadgeClass,
  threatBadgeClass,
} from "./utils.js";
import { downloadTextFile, slugFilename } from "./export_md.js";

// ---------------------------------------------------------------------------
// Helpers internos de normalización y parseo
// ---------------------------------------------------------------------------

function normKey(str) {
  return String(str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripHtmlComments(text) {
  return String(text || "").replace(/<!--[\s\S]*?-->/g, "");
}

function parseBoolEs(val, fallback = false) {
  const n = normKey(val);
  if (!n) return fallback;
  if (["si", "yes", "true", "1", "oculto", "oculta", "secreto", "secreta"].includes(n)) return true;
  if (["no", "false", "0", "visible", "publico", "publica"].includes(n)) return false;
  return fallback;
}

function parseRoleEs(val, fallback = "npc") {
  const n = normKey(val);
  if (!n) return fallback;
  if (n.includes("antag")) return "antagonist";
  if (/^(pc|pj)\b/.test(n) || n.includes("jugador")) return "pc";
  if (/^(npc|pnj)\b/.test(n) || n.includes("no jugador") || n.includes("masilla")) return "npc";
  return fallback;
}

function roleExportLabel(role) {
  if (role === "pc") return "PJ";
  if (role === "antagonist") return "Antagonista";
  return "PNJ";
}

function splitMarkdownEntries(mdText) {
  const cleaned = stripHtmlComments(String(mdText || "")).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = cleaned.split("\n");
  const blocks = [];
  let current = null;
  let inFence = false;

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      if (current) current.lines.push(line);
      continue;
    }
    if (!inFence && /^#\s+(.+)$/.test(line)) {
      if (current) blocks.push(current);
      const rawTitle = line.replace(/^#\s+/, "").trim();
      current = { title: rawTitle, lines: [] };
      continue;
    }
    if (!inFence && /^\s*---+\s*$/.test(line)) {
      // Separador horizontal entre fichas/escenas: lo ignoramos dentro de un bloque
      continue;
    }
    if (current) {
      current.lines.push(line);
    }
  }
  if (current) blocks.push(current);
  return blocks;
}

function parseBlockSections(lines) {
  const metaLines = [];
  const sections = [];
  let active = null;
  let inFence = false;

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      if (active) active.lines.push(line);
      continue;
    }
    const hMatch = !inFence ? line.match(/^##\s+(.+)$/) : null;
    if (hMatch) {
      active = { heading: hMatch[1].trim(), key: normKey(hMatch[1]), lines: [] };
      sections.push(active);
      continue;
    }
    if (active) active.lines.push(line);
    else metaLines.push(line);
  }
  return { metaLines, sections };
}

function extractMetaPairs(metaLines) {
  const pairs = [];
  for (const rawLine of metaLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const withoutBullet = trimmed.replace(/^[-*+]\s+/, "");
    // Separar por "|" respetando segmentos con "clave: valor"
    const parts = withoutBullet.includes("|") ? withoutBullet.split("|") : [withoutBullet];
    for (const part of parts) {
      const seg = part.trim();
      if (!seg) continue;
      // Soportar **Clave:** valor  o  **Clave**: valor  o  Clave: valor
      const m = seg.match(/^\*\*([^*]+?)(?::)?\*\*\s*:?\s*(.*)$/) || seg.match(/^([^:]{1,48}):\s*(.*)$/);
      if (m) {
        const rawKey = m[1].replace(/:$/, "").trim();
        const val = m[2].trim();
        pairs.push({ rawKey, key: normKey(rawKey), value: val });
      }
    }
  }
  return pairs;
}

function matchCanonical(map, rawName) {
  const target = normKey(rawName);
  if (!target) return null;
  for (const k of Object.keys(map)) {
    if (normKey(k) === target) return k;
  }
  return null;
}

function parseTitleAndAlias(rawTitle) {
  const m = String(rawTitle || "").match(/^(.+?)\s+[—–-]\s+[«"“](.+?)[»"”]\s*$/);
  if (m) return { name: m[1].trim(), alias: m[2].trim() };
  return { name: String(rawTitle || "").trim(), alias: "" };
}

function clampInt(val, min, max, fallback) {
  const n = Number.parseInt(val, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function parseTrackerWithMax(raw, fallbackMax, { isClassic = false } = {}) {
  const text = String(raw || "").trim();
  const out = { max: fallbackMax, sup: 0, agr: 0, bash: 0 };
  if (!text) return out;
  const maxM = text.match(/(?:max|máx\.?)?\s*(\d+)/i);
  if (maxM) out.max = clampInt(maxM[1], 1, 20, fallbackMax);
  const supM = text.match(/sup(?:\/let)?\s*[:=]?\s*(\d+)/i);
  if (supM) out.sup = clampInt(supM[1], 0, out.max, 0);
  const agrM = text.match(/agr\s*[:=]?\s*(\d+)/i);
  if (agrM) out.agr = clampInt(agrM[1], 0, out.max, 0);
  if (isClassic) {
    const bashM = text.match(/cont\s*[:=]?\s*(\d+)/i);
    if (bashM) out.bash = clampInt(bashM[1], 0, out.max, 0);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Plantillas de ejemplo (.md) por edición
// ---------------------------------------------------------------------------

export function getNpcMarkdownTemplate(edition = "V5") {
  if (edition === "VDA20") {
    return `<!-- Plantilla de PNJs / Antagonistas para Noctis Codex (Edad Oscura V20) -->
<!-- Puedes incluir varios personajes en un mismo archivo separándolos con "---" y un título "# Nombre". -->
<!-- Elimina o edita libremente las secciones que no necesites. -->

# Fray Rodrigo de Valdivia — «El Confesor»

- **Rol:** Antagonista
- **Clan:** Lasombra | **Corte:** Altos Clanes | **Generación:** 9.ª
- **Amenaza:** Alta | **Estado:** Activo | **Secreto:** No
- **Concepto:** Inquisidor eclesiástico convertido en secreto
- **Sire:** Doña Mayor de Toledo
- **Naturaleza / Conducta:** Fanático / Penitente
- **Salud:** max 7 (sup/let: 0, agr: 0, cont: 0)
- **Voluntad:** max 8 (sup: 0, agr: 0)
- **Reserva de Sangre:** 12/14
- **Camino (Camino de la Noche):** 6
- **Reserva rápida:** 7

## Atributos
- **Físicos:** Fuerza 2 · Destreza 3 · Resistencia 3
- **Sociales:** Carisma 3 · Manipulación 4 · Apariencia 2
- **Mentales:** Percepción 3 · Inteligencia 4 · Astucia 3

## Habilidades
- **Talentos:** Alerta 2 · Empatía 2 · Intimidación 4 · Liderazgo 3 · Subterfugio 3
- **Técnicas:** Armas Cuerpo a Cuerpo 2 · Etiqueta 3 · Montar 2 · Sigilo 2
- **Conocimientos:** Academicismo 4 · Leyes 3 · Ocultismo 4 · Política 3 · Teología 5

## Virtudes
- **Conciencia / Convicción:** 4
- **Autocontrol / Instinto:** 3
- **Coraje:** 4

## Disciplinas
- **Obtenebración:** 3
- **Dominación:** 2
- **Potencia:** 1

## Especialidades
- **Teología:** Herejías cainitas
- **Intimidación:** Confesión bajo presión

## Ventajas, Trasfondos y Defectos
- **[Trasfondo] Influencia** (3/5) — Acceso al obispado local
- **[Trasfondo] Refugio / Fortaleza** (2/5) — Cripta bajo el monasterio
- **[Defecto] Secreto Oscuro** (2/5) — Mantiene pactos con un baali

## Equipo
- **Daga ritual** (Arma, +1) — Acero toledano grabado
- **Sello del Priorato** (Equipo) — Abre puertas de la abadía

## Retenedores
- **Hermenegildo** (Ghoul 2/5) — Acólito mudo y guardián de la cripta

## Motivaciones
Proteger su feudo espiritual y silenciar cualquier investigación sobre el convento.

## Ambición / Deseo
Convertirse en el verdadero poder tras el obispo.

## Piedras de Toque
El relicario de su hermana y los votos monásticos rotos.

## Notas
Habla con calma gélida y rara vez alza la voz en presencia de la corte.

## Notas secretas del Narrador
Sospecha que uno de los PJs porta una marca de sangre enemiga.

---

# Guardia del Alcázar

- **Rol:** PNJ
- **Clan:** Mortal / Inquisición | **Corte:** Feudo Local
- **Amenaza:** Baja | **Estado:** Activo | **Secreto:** No
- **Concepto:** Soldado veterano de guardia nocturna
- **Salud:** max 7
- **Voluntad:** max 4
- **Reserva rápida:** 5

## Atributos
- **Físicos:** Fuerza 3 · Destreza 2 · Resistencia 3
- **Sociales:** Carisma 2 · Manipulación 2 · Apariencia 2
- **Mentales:** Percepción 3 · Inteligencia 2 · Astucia 2

## Habilidades
- **Talentos:** Alerta 3 · Pelea 2 · Intimidación 2
- **Técnicas:** Armas Cuerpo a Cuerpo 3 · Arquería 2

## Equipo
- **Alabarda** (Arma, +3)
- **Cota de malla** (Armadura, +2)

## Notas
Patrulla en parejas con farol de aceite.
`;
  }

  if (edition === "V20") {
    return `<!-- Plantilla de PNJs / Antagonistas para Noctis Codex (V20) -->
<!-- Puedes incluir varios personajes en un mismo archivo separándolos con "---" y un título "# Nombre". -->
<!-- Elimina o edita libremente las secciones que no necesites. -->

# Sofía Valdés — «La Contadora»

- **Rol:** PNJ
- **Clan:** Ventrue | **Secta:** Camarilla | **Generación:** 10.ª
- **Amenaza:** Media | **Estado:** Activo | **Secreto:** No
- **Concepto:** Banquera nocturna y gestora de deudas del Elíseo
- **Sire:** Arturo Mendoza
- **Naturaleza / Conducta:** Arquitecto / Director
- **Salud:** max 7 (sup/let: 0, agr: 0, cont: 0)
- **Voluntad:** max 8 (sup: 0, agr: 0)
- **Reserva de Sangre:** 11/13
- **Senda (Humanidad):** 6
- **Reserva rápida:** 6

## Atributos
- **Físicos:** Fuerza 2 · Destreza 2 · Resistencia 3
- **Sociales:** Carisma 3 · Manipulación 4 · Apariencia 3
- **Mentales:** Percepción 3 · Inteligencia 4 · Astucia 3

## Habilidades
- **Talentos:** Alerta 2 · Empatía 2 · Intimidación 3 · Liderazgo 3 · Subterfugio 4
- **Técnicas:** Conducir 2 · Etiqueta 4 · Armas de Fuego 1
- **Conocimientos:** Academicismo 3 · Finanzas 5 · Informática 2 · Leyes 3 · Política 3

## Virtudes
- **Conciencia / Convicción:** 3
- **Autocontrol / Instinto:** 4
- **Coraje:** 3

## Disciplinas
- **Dominación:** 3
- **Presencia:** 2
- **Fortaleza:** 2

## Especialidades
- **Finanzas:** Blanqueo de capitales
- **Etiqueta:** Protocolo de Elíseo

## Ventajas, Trasfondos y Defectos
- **[Trasfondo] Recursos** (4/5) — Fondos offshore y despachos
- **[Trasfondo] Contactos** (3/5) — Red de notarios y abogados
- **[Defecto] Exclusión de Presa** (1/5) — Solo ejecutivos con poder

## Equipo
- **Pistola compacta** (Arma, +2) — Guardada en el maletín
- **Libro mayor cifrado** (Objeto) — Registro de prestaciones

## Retenedores
- **Javier** (Ghoul 2/5) — Chófer y guardaespaldas discreto

## Motivaciones
Cobrar los favores pendientes sin abrir una guerra abierta entre clanes.

## Ambición / Deseo
Controlar el consejo económico del Príncipe.

## Piedras de Toque
Su antigua fundación benéfica en el centro.

## Notas
Siempre exige una garantía antes de revelar nombres.

## Notas secretas del Narrador
Mantiene una deuda oculta con el Sabbat desde 1994.

---

# Matón del Puerto

- **Rol:** Antagonista
- **Clan:** Mortal / SI | **Secta:** Independiente
- **Amenaza:** Baja | **Estado:** Activo | **Secreto:** No
- **Concepto:** Guardia privado contratado para vigilar almacenes
- **Salud:** max 7
- **Voluntad:** max 4
- **Reserva rápida:** 5

## Atributos
- **Físicos:** Fuerza 3 · Destreza 3 · Resistencia 3
- **Sociales:** Carisma 2 · Manipulación 2 · Apariencia 2
- **Mentales:** Percepción 2 · Inteligencia 2 · Astucia 2

## Habilidades
- **Talentos:** Alerta 2 · Intimidación 2 · Pelea 3
- **Técnicas:** Armas de Fuego 2 · Conducir 2

## Equipo
- **Porra telescópica** (Arma, +2)
- **Radio de canal privado** (Equipo)

## Notas
Huye si ve poderes sobrenaturales evidentes.
`;
  }

  // V5 por defecto
  return `<!-- Plantilla de PNJs / Antagonistas para Noctis Codex (V5) -->
<!-- Puedes incluir varios personajes en un mismo archivo separándolos con "---" y un título "# Nombre". -->
<!-- Elimina o edita libremente las secciones que no necesites. -->

# Valeria Morales — «La Archivera»

- **Rol:** PNJ
- **Clan:** Tremere | **Secta:** Camarilla | **Generación:** 11.ª
- **Amenaza:** Media | **Estado:** Activo | **Secreto:** No
- **Concepto:** Conservadora nocturna y traficante de expedientes prohibidos
- **Sire:** Dr. Héctor Luján
- **Tipo de Depredador:** Escena
- **Salud:** max 6 (sup/let: 0, agr: 0)
- **Voluntad:** max 7 (sup: 0, agr: 0)
- **Ansia:** 2 | **Potencia de Sangre:** 2
- **Humanidad:** 6 | **Manchas:** 0
- **Reserva rápida:** 6 | **Dificultad general:** 3

## Atributos
- **Físicos:** Fuerza 2 · Destreza 2 · Resistencia 3
- **Sociales:** Carisma 2 · Manipulación 4 · Compostura 3
- **Mentales:** Inteligencia 4 · Astucia 3 · Resolución 4

## Habilidades
- **Físicas:** Sigilo 2 · Latrocinio 1
- **Sociales:** Etiqueta 3 · Persuasión 2 · Subterfugio 3
- **Mentales:** Academicismo 4 · Consciencia 2 · Investigación 4 · Ocultismo 4 · Política 2

## Disciplinas
- **Hechicería de Sangre:** 3
- **Auspex:** 2
- **Dominación:** 1

## Especialidades
- **Ocultismo:** Grimoires modernos
- **Investigación:** Falsificación documental

## Ventajas, Trasfondos y Defectos
- **[Trasfondo] Contactos** (2/5) — Bibliotecarios y archiveros municipales
- **[Trasfondo] Refugio** (3/5) — Sótano climatizado con cámara acorazada
- **[Defecto] Vigilado** (2/5) — Sospecha de la Segunda Inquisición

## Equipo
- **Tableta cifrada** (Equipo) — Contiene índices de la red oculta
- **Daga de plata** (Arma, +1) — Uso ritual

## Retenedores
- **Nuria** (Ghoul 2/5) — Restauradora de libros antiguos

## Motivaciones
Recuperar un códice robado antes de que llegue al Elíseo.

## Ambición / Deseo
Reemplazar al Regente de la capilla.

## Piedras de Toque
Su sobrino, estudiante de Historia en la universidad.

## Notas
Prefiere intercambiar información en museos cerrados o galerías vacías.

## Notas secretas del Narrador
Filtró deliberadamente una pista falsa para incriminar a los Nosferatu.

---

# Agente de la Segunda Inquisición

- **Rol:** Antagonista
- **Clan:** Mortal / SI | **Secta:** Segunda Inquisición
- **Amenaza:** Alta | **Estado:** Activo | **Secreto:** No
- **Concepto:** Especialista táctico en incursiones nocturnas
- **Salud:** max 7
- **Voluntad:** max 6
- **Reserva rápida:** 7 | **Dificultad general:** 4

## Atributos
- **Físicos:** Fuerza 3 · Destreza 3 · Resistencia 3
- **Sociales:** Carisma 2 · Manipulación 2 · Compostura 3
- **Mentales:** Inteligencia 3 · Astucia 3 · Resolución 3

## Habilidades
- **Físicas:** Armas de Fuego 4 · Atletismo 3 · Pelea 3 · Sigilo 2
- **Mentales:** Consciencia 3 · Investigación 2 · Tecnología 2

## Equipo
- **Escopeta con munición incendiaria** (Arma, +4)
- **Gafas térmicas** (Equipo)

## Notas
Actúa en escuadras coordinadas de cuatro miembros.
`;
}

export function getSceneMarkdownTemplate(edition = "V5") {
  if (edition === "VDA20") {
    return `<!-- Plantilla de Escenas para Noctis Codex (Edad Oscura V20) -->
<!-- Puedes incluir varias escenas separándolas con "---" y un título "# Título de la escena". -->
<!-- Si los nombres en "Personajes" coinciden con fichas existentes, se vincularán automáticamente. -->

# Audiencia en la Torre del Homenaje

- **Tipo:** Elíseo | **Estado:** Planeada | **Orden:** 1 | **Secreto:** No
- **Localización:** Salón del Trono, Alcázar
- **Personajes:** Fray Rodrigo de Valdivia

## Ambiente sensorial
Antorchas chispeantes contra tapices húmedos, olor a cera de abeja, incienso viejo y hierro frío.

## Objetivos
Conseguir salvoconducto para investigar el monasterio antes del alba.

## Complicaciones
El Senescal exige un juramento público o una prestación menor como garantía.

## Desarrollo
Los vástagos son recibidos en riguroso silencio. Cada palabra mal medida puede interpretarse como desafío feudal.

## Resolución
Si convencen a la corte, obtienen escolta y una llave sellada; si fracasan, el Príncipe envía observadores hostiles.

## Conexiones
- **[Secuencia] Emboscada en el Puente de Piedra** — Al salir del Alcázar

## Notas secretas del Narrador
El copero es un espía de los Altos Clanes que memoriza cada rostro.

---

# Emboscada en el Puente de Piedra

- **Tipo:** Acción / Terror | **Estado:** Planeada | **Orden:** 2 | **Secreto:** No
- **Localización:** Puente viejo sobre el río
- **Personajes:** Guardia del Alcázar

## Ambiente sensorial
Niebla espesa sobre el agua negra y el resonar metálico de las alabardas en la calzada.

## Objetivos
Cruzar el río sin exponer el linaje ni dejar testigos vivos.

## Complicaciones
Un carro volcado bloquea el paso y los guardias sospechan de los viajeros nocturnos.

## Desarrollo
Los soldados exigen ver los papeles y acercan los faroles a los rostros de la coterie.

## Resolución
El paso se abre por soborno, engaño, fuga o combate rápido.

## Notas secretas del Narrador
El sargento lleva una reliquia bendita escondida bajo el jubón.
`;
  }

  return `<!-- Plantilla de Escenas para Noctis Codex (${editionLabel(edition)}) -->
<!-- Puedes incluir varias escenas separándolas con "---" y un título "# Título de la escena". -->
<!-- Si los nombres en "Personajes" coinciden con fichas existentes, se vincularán automáticamente. -->

# Encuentro en la galería cerrada

- **Tipo:** Investigación | **Estado:** Planeada | **Orden:** 1 | **Secreto:** No
- **Localización:** Galería de Arte Contemporáneo, ala norte
- **Personajes:** ${edition === "V20" ? "Sofía Valdés" : "Valeria Morales"}

## Ambiente sensorial
Silencio absoluto roto solo por el zumbido del aire acondicionado y el destello rojo de las cámaras de seguridad.

## Objetivos
Intercambiar información sobre el robo del dossier y confirmar quién vigila el edificio.

## Complicaciones
Las cámaras del pasillo siguen grabando en un servidor externo que la coterie desconoce.

## Desarrollo
El contacto exige discreción total y entrega un sobre con tres fotografías nocturnas antes de responder preguntas.

## Resolución
La coterie obtiene una pista hacia el almacén portuario, pero queda marcada por un observador.

## Conexiones
- **[Pista / Investigación] Persecución en los muelles** — Si rastrean el sobre hasta el puerto

## Notas secretas del Narrador
El sobre contiene un microtransmisor oculto en el doble fondo del papel.

---

# Persecución en los muelles

- **Tipo:** Acción / Terror | **Estado:** Planeada | **Orden:** 2 | **Secreto:** No
- **Localización:** Zona industrial, muelle 4
- **Personajes:** ${edition === "V20" ? "Matón del Puerto" : "Agente de la Segunda Inquisición"}

## Ambiente sensorial
Lluvia fina sobre contenedores oxidados, olor a gasóleo y haces de linterna barriendo la niebla.

## Objetivos
Recuperar la maleta y escapar antes de que llegue apoyo armado.

## Complicaciones
La sirena de una patrulla corta la salida principal; solo queda el acceso por los túneles.

## Desarrollo
Una emboscada sorpresa obliga a decidir entre proteger la Mascarada o responder con fuerza letal.

## Resolución
El grupo logra huir dejando atrás una posible brecha que habrá que cubrir antes del amanecer.

## Notas secretas del Narrador
El enemigo intenta capturar un espécimen vivo, no necesariamente destruirlo.
`;
}

// ---------------------------------------------------------------------------
// Exportadores round-trip a Markdown
// ---------------------------------------------------------------------------

function formatSingleCharacterMd(ch, edition = "V5", hideSecrets = true) {
  const classic = isClassicEdition(edition);
  const traits = normalizeTraits(ch.traits, edition);
  const attrDefs = getAttributesForEdition(edition);
  const skillDefs = getSkillsForEdition(edition);

  const lines = [];
  lines.push(`# ${ch.name}${ch.alias ? ` — «${ch.alias}»` : ""}`);
  lines.push("");
  lines.push(`- **Rol:** ${roleExportLabel(ch.role)}`);
  lines.push(`- **Clan:** ${ch.clan || "Sin clan"} | **${edition === "VDA20" ? "Corte" : "Secta"}:** ${ch.sect || "—"} | **Generación:** ${ch.generation || "—"}`);
  const metaExtra = [];
  if (ch.role !== "pc") metaExtra.push(`**Amenaza:** ${ch.threat_level || "Media"}`);
  metaExtra.push(`**Estado:** ${ch.status || "Activo"}`);
  if (!hideSecrets) metaExtra.push(`**Secreto:** ${ch.is_secret ? "Sí" : "No"}`);
  lines.push(`- ${metaExtra.join(" | ")}`);
  if (ch.player_name) lines.push(`- **Jugador:** ${ch.player_name}`);
  if (ch.concept) lines.push(`- **Concepto:** ${ch.concept}`);
  if (ch.sire) lines.push(`- **Sire:** ${ch.sire}`);
  if (edition === "V5" && ch.predator_type) lines.push(`- **Tipo de Depredador:** ${ch.predator_type}`);
  if (classic && ch.nature_demeanor) lines.push(`- **Naturaleza / Conducta:** ${ch.nature_demeanor}`);
  lines.push(`- **Salud:** max ${ch.health_max ?? 7} (sup/let: ${ch.health_superficial || 0}, agr: ${ch.health_aggravated || 0}${classic ? `, cont: ${ch.health_bashing || 0}` : ""})`);
  lines.push(`- **Voluntad:** max ${ch.willpower_max ?? 6} (sup: ${ch.willpower_superficial || 0}, agr: ${ch.willpower_aggravated || 0})`);
  if (edition === "V5") {
    lines.push(`- **Ansia:** ${ch.hunger ?? 0} | **Potencia de Sangre:** ${ch.blood_potency ?? 1}`);
    lines.push(`- **Humanidad:** ${ch.humanity ?? 7} | **Manchas:** ${ch.stains || 0}`);
    lines.push(`- **Reserva rápida:** ${ch.quick_pool || 5} | **Dificultad general:** ${ch.general_difficulty || 3}`);
  } else {
    lines.push(`- **Reserva de Sangre:** ${ch.blood_pool ?? 0}/${ch.blood_pool_max ?? 10}`);
    const pName = traits.road_name || (edition === "VDA20" ? "Camino de la Humanidad" : "Humanidad");
    lines.push(`- **${edition === "VDA20" ? `Camino (${pName})` : pName === "Humanidad" ? "Humanidad" : `Senda (${pName})`}:** ${ch.humanity ?? 7}`);
    lines.push(`- **Reserva rápida:** ${ch.quick_pool || 5}`);
  }
  lines.push("");

  lines.push("## Atributos");
  for (const col of attrDefs) {
    lines.push(`- **${col.group}:** ${col.items.map((n) => `${n} ${traits.attributes[n] ?? 1}`).join(" · ")}`);
  }
  lines.push("");

  const hasAnySkill = skillDefs.some((col) => col.items.some((n) => Number(traits.skills[n] || 0) > 0));
  if (hasAnySkill) {
    lines.push("## Habilidades");
    for (const col of skillDefs) {
      const active = col.items.filter((n) => Number(traits.skills[n] || 0) > 0);
      if (active.length) {
        lines.push(`- **${col.group}:** ${active.map((n) => `${n} ${traits.skills[n]}`).join(" · ")}`);
      }
    }
    lines.push("");
  }

  if (classic) {
    lines.push("## Virtudes");
    for (const v of V20_VIRTUES) {
      lines.push(`- **${v}:** ${traits.virtues[v] ?? 1}`);
    }
    lines.push("");
  }

  if (Array.isArray(ch.disciplines) && ch.disciplines.length) {
    lines.push("## Disciplinas");
    for (const d of ch.disciplines) {
      lines.push(`- **${d.name}:** ${d.level}`);
    }
    lines.push("");
  }

  if (traits.specialties.length) {
    lines.push("## Especialidades");
    for (const s of traits.specialties) {
      lines.push(`- ${s.skill ? `**${s.skill}:** ` : ""}${s.name}`);
    }
    lines.push("");
  }

  if (traits.advantages.length || traits.merits_flaws) {
    lines.push("## Ventajas, Trasfondos y Defectos");
    for (const a of traits.advantages) {
      lines.push(`- **[${a.kind}] ${a.name}** (${a.rating}/5)${a.notes ? ` — ${a.notes}` : ""}`);
    }
    if (traits.merits_flaws) {
      lines.push(traits.merits_flaws);
    }
    lines.push("");
  }

  if (traits.gear.length) {
    lines.push("## Equipo");
    for (const g of traits.gear) {
      const details = [g.kind || "Equipo", g.rating].filter(Boolean).join(", ");
      lines.push(`- **${g.name}**${details ? ` (${details})` : ""}${g.notes ? ` — ${g.notes}` : ""}`);
    }
    lines.push("");
  }

  if (traits.retainers.length) {
    lines.push("## Retenedores");
    for (const r of traits.retainers) {
      lines.push(`- **${r.name}** (${r.role || "Aliado"} ${r.rating || 1}/5)${r.notes ? ` — ${r.notes}` : ""}`);
    }
    lines.push("");
  }

  if (ch.motivations) {
    lines.push("## Motivaciones");
    lines.push(ch.motivations);
    lines.push("");
  }
  if (ch.ambition_desire) {
    lines.push("## Ambición / Deseo");
    lines.push(ch.ambition_desire);
    lines.push("");
  }
  if (ch.touchstones) {
    lines.push("## Piedras de Toque");
    lines.push(ch.touchstones);
    lines.push("");
  }
  if (ch.notes) {
    lines.push("## Notas");
    lines.push(ch.notes);
    lines.push("");
  }
  if (!hideSecrets && ch.secret_notes) {
    lines.push("## Notas secretas del Narrador");
    lines.push(ch.secret_notes);
    lines.push("");
  }

  return lines.join("\n").trimEnd();
}

export function exportCharactersMarkdown(chars = [], edition = "V5", hideSecrets = true) {
  const list = Array.isArray(chars) ? chars : [];
  return list.map((ch) => formatSingleCharacterMd(ch, edition, hideSecrets)).join("\n\n---\n\n");
}

export function exportSceneMarkdown(sc, charMap = new Map(), hideSecrets = true, { sceneLinks = [], sceneMap = new Map() } = {}) {
  const lines = [];
  lines.push(`# ${sc.title}`);
  lines.push("");
  const metaParts = [
    `**Tipo:** ${sc.scene_type || "Investigación"}`,
    `**Estado:** ${sc.status || "Planeada"}`,
    `**Orden:** ${sc.scene_order || 1}`,
  ];
  if (!hideSecrets) metaParts.push(`**Secreto:** ${sc.is_secret ? "Sí" : "No"}`);
  lines.push(`- ${metaParts.join(" | ")}`);
  if (sc.location) lines.push(`- **Localización:** ${sc.location}`);
  const charNames = (sc.character_ids || [])
    .map((id) => charMap.get(id))
    .filter((c) => c && (!hideSecrets || !c.is_secret))
    .map((c) => c.name);
  if (charNames.length) {
    lines.push(`- **Personajes:** ${charNames.join(", ")}`);
  }
  lines.push("");

  if (sc.mood_sensory) {
    lines.push("## Ambiente sensorial");
    lines.push(sc.mood_sensory);
    lines.push("");
  }
  if (sc.objectives) {
    lines.push("## Objetivos");
    lines.push(sc.objectives);
    lines.push("");
  }
  if (sc.complications) {
    lines.push("## Complicaciones");
    lines.push(sc.complications);
    lines.push("");
  }
  if (sc.summary) {
    lines.push("## Desarrollo");
    lines.push(sc.summary);
    lines.push("");
  }
  if (sc.resolution) {
    lines.push("## Resolución");
    lines.push(sc.resolution);
    lines.push("");
  }
  const outLinks = (sceneLinks || []).filter(
    (l) => l.source_id === sc.id && (!hideSecrets || !l.is_secret) && sceneMap.has(l.target_id),
  );
  if (outLinks.length) {
    lines.push("## Conexiones");
    for (const l of outLinks) {
      const tgt = sceneMap.get(l.target_id);
      if (hideSecrets && tgt.is_secret) continue;
      const bi = l.bidirectional ? " <-> " : " ";
      const extra = [l.label, l.condition_text ? `Si: ${l.condition_text}` : ""].filter(Boolean).join(" · ");
      lines.push(`- **[${l.link_type || "Secuencia"}]**${bi}${tgt.title}${extra ? ` — ${extra}` : ""}`);
    }
    lines.push("");
  }
  if (!hideSecrets && sc.secret_notes) {
    lines.push("## Notas secretas del Narrador");
    lines.push(sc.secret_notes);
    lines.push("");
  }

  return lines.join("\n").trimEnd();
}

export function exportScenesMarkdown(scenes = [], charMap = new Map(), hideSecrets = true, sceneLinks = []) {
  const list = Array.isArray(scenes) ? scenes : [];
  const sceneMap = new Map(list.map((s) => [s.id, s]));
  return list
    .map((sc) => exportSceneMarkdown(sc, charMap, hideSecrets, { sceneLinks, sceneMap }))
    .join("\n\n---\n\n");
}

export function exportScenesMermaid(scenes = [], sceneLinks = [], hideSecrets = true) {
  const visible = (scenes || []).filter((s) => !hideSecrets || !s.is_secret);
  const visMap = new Map(visible.map((s) => [s.id, s]));
  const esc = (t) => String(t || "").replace(/"/g, "'").replace(/[\r\n]+/g, " ");
  const lines = ["flowchart LR"];
  for (const sc of visible) {
    lines.push(`  S${sc.id}["S${sc.session_number || 1} #${sc.scene_order || 1}: ${esc(sc.title)}"]`);
  }
  for (const l of sceneLinks || []) {
    if (hideSecrets && l.is_secret) continue;
    if (!visMap.has(l.source_id) || !visMap.has(l.target_id)) continue;
    const lbl = esc([l.link_type, l.label || l.condition_text].filter(Boolean).join(" — "));
    const arrow = l.is_secret ? "-.->" : l.bidirectional ? "<-->" : "-->";
    if (lbl) {
      lines.push(`  S${l.source_id} ${arrow}|"${lbl}"| S${l.target_id}`);
    } else {
      lines.push(`  S${l.source_id} ${arrow} S${l.target_id}`);
    }
  }
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Parsers tolerantes desde Markdown
// ---------------------------------------------------------------------------

const CLASSIC_SKILL_ALIASES = {
  actuar: { targets: ["Interpretación"], implicitSpec: "" },
  musica: { targets: ["Interpretación"], implicitSpec: "Música" },
  seguridad: { targets: ["Latrocinio"], implicitSpec: "" },
  reparar: { targets: ["Artesanía"], implicitSpec: "" },
  esquivar: { targets: ["Atletismo"], implicitSpec: "Esquivar" },
  conducir: { targets: ["Conducir", "Montar"], implicitSpec: "" },
  "armas de fuego": { targets: ["Armas de Fuego", "Arquería"], implicitSpec: "" },
  informatica: { targets: ["Informática", "Tecnología"], implicitSpec: "" },
  empatia: { targets: ["Empatía", "Perspicacia"], implicitSpec: "" },
  alerta: { targets: ["Alerta", "Consciencia"], implicitSpec: "" },
  expresion: { targets: ["Expresión", "Interpretación", "Persuasión"], implicitSpec: "" },
};

function pushSpecialtyUnique(list, skill, name) {
  const s = String(skill || "").trim();
  const n = String(name || "").trim();
  if (!n) return;
  const ks = normKey(s);
  const kn = normKey(n);
  if (list.some((sp) => normKey(sp.skill) === ks && normKey(sp.name) === kn)) return;
  list.push({ skill: s, name: n });
}

function parseRatedTraitList(lines, targetMap, maxVal = 5, options = {}) {
  const { specialtiesOut = null, aliases = null, unmatchedOut = null } = options;
  for (const raw of lines) {
    let body = raw.trim().replace(/^[-*+]\s+/, "");
    if (!body || /^\(ninguna\)$/i.test(body)) continue;
    // Quitar prefijo de grupo tipo "**Físicos:** Fuerza 3 · ..." sin romper "**Coraje:** 4"
    const groupMatch = body.match(/^\*\*[^*]+?:?\*\*\s*:?\s*(.+)$/);
    if (groupMatch && !/^\d+(?:\s*\/\s*\d+)?$/.test(groupMatch[1].trim())) {
      body = groupMatch[1].trim();
    }
    // Dividir por "·", ",", ";" o "|"
    const tokens = body.split(/[·,;|]/).map((t) => t.trim()).filter(Boolean);
    for (const tok of tokens) {
      if (/^\(ninguna\)$/i.test(tok)) continue;
      // Soportar "Fuerza 3", "Manipulación (Retorcido) 4", "**Conciencia / Convicción:** 4"
      const cleanedTok = tok.replace(/\*\*/g, "").trim();
      const m = cleanedTok.match(/^(.+?)\s*[:=]?\s*(\d+)\s*(?:\/\s*\d+)?$/);
      if (!m) continue;
      const rawName = m[1].replace(/[:*]+$/g, "").trim();
      const val = clampInt(m[2], 0, maxVal, 0);
      const specM = rawName.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
      const baseName = specM ? specM[1].trim() : rawName;
      const inlineSpec = specM ? specM[2].trim() : "";

      const canon = matchCanonical(targetMap, baseName);
      if (canon) {
        targetMap[canon] = val;
        if (inlineSpec && specialtiesOut) {
          pushSpecialtyUnique(specialtiesOut, canon, inlineSpec);
        }
        continue;
      }

      if (aliases) {
        const aliasEntry = aliases[normKey(baseName)];
        let aliasTarget = null;
        if (aliasEntry && Array.isArray(aliasEntry.targets)) {
          for (const candidate of aliasEntry.targets) {
            const hit = matchCanonical(targetMap, candidate);
            if (hit) {
              aliasTarget = hit;
              break;
            }
          }
        }
        if (aliasTarget) {
          targetMap[aliasTarget] = Math.max(Number(targetMap[aliasTarget] || 0), val);
          if (specialtiesOut) {
            if (inlineSpec) {
              const combined = aliasEntry.implicitSpec
                ? `${aliasEntry.implicitSpec}: ${inlineSpec}`
                : inlineSpec;
              pushSpecialtyUnique(specialtiesOut, aliasTarget, combined);
            } else if (aliasEntry.implicitSpec) {
              pushSpecialtyUnique(specialtiesOut, aliasTarget, aliasEntry.implicitSpec);
            }
          }
          continue;
        }
      }

      if (unmatchedOut) {
        unmatchedOut.push({ name: baseName, rating: val, spec: inlineSpec });
      } else if (baseName) {
        targetMap[baseName] = val;
      }
    }
  }
}

export function parseCharactersMarkdown(mdText, edition = "V5", { defaultRole = "npc" } = {}) {
  const classic = isClassicEdition(edition);
  const blocks = splitMarkdownEntries(mdText);
  const results = [];

  for (const block of blocks) {
    const { name, alias: titleAlias } = parseTitleAndAlias(block.title);
    if (!name) continue;

    const { metaLines, sections } = parseBlockSections(block.lines);
    const meta = extractMetaPairs(metaLines);

    const ch = {
      role: defaultRole,
      name,
      alias: titleAlias,
      player_name: "",
      clan: "",
      sect: "",
      generation: "",
      predator_type: "",
      nature_demeanor: "",
      concept: "",
      sire: "",
      threat_level: defaultRole === "antagonist" ? "Alta" : "Media",
      status: "Activo",
      is_secret: false,
      health_max: 7,
      health_superficial: 0,
      health_aggravated: 0,
      health_bashing: 0,
      willpower_max: 6,
      willpower_superficial: 0,
      willpower_aggravated: 0,
      hunger: 1,
      blood_potency: 1,
      blood_pool: classic ? 10 : 0,
      blood_pool_max: classic ? 10 : 0,
      humanity: 7,
      stains: 0,
      quick_pool: defaultRole === "antagonist" ? 7 : 5,
      general_difficulty: defaultRole === "antagonist" ? 4 : 3,
      disciplines: [],
      traits: normalizeTraits({}, edition),
      ambition_desire: "",
      touchstones: "",
      motivations: "",
      notes: "",
      secret_notes: "",
    };

    for (const pair of meta) {
      const { rawKey, key, value } = pair;
      const cleanVal = value === "—" ? "" : value;

      if (key === "rol" || key === "role") {
        ch.role = parseRoleEs(cleanVal, defaultRole);
      } else if (key === "alias" || key === "titulo") {
        if (cleanVal) ch.alias = cleanVal.replace(/^[«"“]|[»"”]$/g, "");
      } else if (key === "jugador" || key === "player") {
        ch.player_name = cleanVal;
      } else if (key.startsWith("clan")) {
        ch.clan = cleanVal === "Sin clan" ? "" : cleanVal;
      } else if (key === "secta" || key === "corte" || key === "corte / faccion" || key === "faccion") {
        ch.sect = cleanVal;
      } else if (key === "generacion" || key === "gen") {
        ch.generation = cleanVal;
      } else if (key === "amenaza" || key === "nivel de amenaza") {
        const hit = THREAT_LEVELS.find((t) => normKey(t) === normKey(cleanVal));
        if (hit) ch.threat_level = hit;
      } else if (key === "estado" || key === "status") {
        const hit = CHARACTER_STATUSES.find((s) => normKey(s) === normKey(cleanVal));
        ch.status = hit || cleanVal || "Activo";
      } else if (key === "secreto" || key === "oculto" || key === "oculta") {
        ch.is_secret = parseBoolEs(cleanVal, false);
      } else if (key === "concepto") {
        ch.concept = cleanVal;
      } else if (key === "sire") {
        ch.sire = cleanVal;
      } else if (key.includes("depredador")) {
        ch.predator_type = cleanVal;
      } else if (key.includes("naturaleza") || key.includes("conducta")) {
        ch.nature_demeanor = cleanVal;
      } else if (key === "salud") {
        const h = parseTrackerWithMax(cleanVal, 7, { isClassic: classic });
        ch.health_max = h.max;
        ch.health_superficial = h.sup;
        ch.health_aggravated = h.agr;
        ch.health_bashing = h.bash;
      } else if (key === "voluntad" || key === "fuerza de voluntad") {
        const w = parseTrackerWithMax(cleanVal, 6, { isClassic: false });
        ch.willpower_max = clampInt(w.max, 1, 10, 6);
        ch.willpower_superficial = Math.min(ch.willpower_max, w.sup);
        ch.willpower_aggravated = Math.min(ch.willpower_max - ch.willpower_superficial, w.agr);
      } else if (key === "ansia") {
        ch.hunger = clampInt(cleanVal, 0, 5, 1);
      } else if (key.includes("potencia de sangre")) {
        ch.blood_potency = clampInt(cleanVal, 0, 10, 1);
      } else if (key.includes("reserva de sangre")) {
        const bm = cleanVal.match(/(\d+)\s*\/\s*(\d+)/);
        if (bm) {
          ch.blood_pool = clampInt(bm[1], 0, 50, 10);
          ch.blood_pool_max = clampInt(bm[2], 0, 50, 10);
        } else {
          const single = clampInt(cleanVal, 0, 50, 10);
          ch.blood_pool = single;
          ch.blood_pool_max = Math.max(single, ch.blood_pool_max);
        }
      } else if (key === "manchas") {
        ch.stains = clampInt(cleanVal, 0, 10, 0);
      } else if (key.startsWith("humanidad") || key.startsWith("senda") || key.startsWith("camino")) {
        ch.humanity = clampInt(cleanVal, 0, 10, 7);
        const pm = rawKey.match(/\(([^)]+)\)/);
        if (pm && classic) {
          ch.traits.road_name = pm[1].trim();
        } else if (key === "humanidad" && edition === "V20") {
          ch.traits.road_name = "Humanidad";
        }
      } else if (key.includes("reserva rapida") || key === "reserva") {
        ch.quick_pool = clampInt(cleanVal, 1, 30, 5);
      } else if (key.includes("dificultad general") || key === "dif gral") {
        ch.general_difficulty = clampInt(cleanVal, 1, 10, 3);
      }
    }

    const freeMerits = [];
    const unmatchedSkills = [];
    for (const sec of sections) {
      const k = sec.key;
      const bodyText = sec.lines.join("\n").trim();

      if (k === "marcadores") {
        // Compatibilidad con exportCharacterMarkdown clásico de export_md.js
        const subMeta = extractMetaPairs(sec.lines);
        for (const pair of subMeta) {
          const pk = pair.key;
          const pv = pair.value === "—" ? "" : pair.value;
          if (pk === "salud") {
            const h = parseTrackerWithMax(pv, ch.health_max, { isClassic: classic });
            ch.health_max = h.max;
            ch.health_superficial = h.sup;
            ch.health_aggravated = h.agr;
            ch.health_bashing = h.bash;
          } else if (pk === "voluntad") {
            const w = parseTrackerWithMax(pv, ch.willpower_max, { isClassic: false });
            ch.willpower_max = clampInt(w.max, 1, 10, 6);
            ch.willpower_superficial = Math.min(ch.willpower_max, w.sup);
            ch.willpower_aggravated = Math.min(ch.willpower_max - ch.willpower_superficial, w.agr);
          } else if (pk === "ansia") {
            ch.hunger = clampInt(pv, 0, 5, 1);
          } else if (pk.includes("potencia de sangre")) {
            ch.blood_potency = clampInt(pv, 0, 10, 1);
          } else if (pk.includes("reserva de sangre")) {
            const bm = pv.match(/(\d+)\s*\/\s*(\d+)/);
            if (bm) {
              ch.blood_pool = clampInt(bm[1], 0, 50, 10);
              ch.blood_pool_max = clampInt(bm[2], 0, 50, 10);
            }
          } else if (pk === "manchas") {
            ch.stains = clampInt(pv, 0, 10, 0);
          } else if (pk.startsWith("humanidad") || pk.startsWith("senda") || pk.startsWith("camino")) {
            ch.humanity = clampInt(pv, 0, 10, 7);
            const pm = pair.rawKey.match(/\(([^)]+)\)/);
            if (pm && classic) ch.traits.road_name = pm[1].trim();
          }
        }
      } else if (k === "atributos") {
        parseRatedTraitList(sec.lines, ch.traits.attributes, 5, {
          specialtiesOut: ch.traits.specialties,
        });
      } else if (k === "habilidades") {
        parseRatedTraitList(sec.lines, ch.traits.skills, 5, {
          specialtiesOut: ch.traits.specialties,
          aliases: CLASSIC_SKILL_ALIASES,
          unmatchedOut: unmatchedSkills,
        });
      } else if (k === "virtudes") {
        parseRatedTraitList(sec.lines, ch.traits.virtues, 5);
      } else if (k === "disciplinas" || k.startsWith("disciplinas y poderes")) {
        for (const raw of sec.lines) {
          const item = raw.trim().replace(/^[-*+]\s+/, "");
          if (!item) continue;
          const m = item.match(/^\*\*([^*]+?)(?::)?\*\*\s*:?\s*(\d+)/)
            || item.match(/^([^:]+?)\s*[:=]\s*(\d+)/)
            || item.match(/^(.+?)\s+(\d+)$/);
          if (m) {
            const dName = m[1].replace(/:$/, "").trim();
            const level = clampInt(m[2], 1, 10, 1);
            if (dName) ch.disciplines.push({ name: dName, level });
          }
        }
      } else if (k === "especialidades") {
        for (const raw of sec.lines) {
          const item = raw.trim().replace(/^[-*+]\s+/, "");
          if (!item) continue;
          const m = item.match(/^\*\*([^*]+?)(?::)?\*\*\s*:?\s*(.+)$/) || item.match(/^([^:]{1,40}):\s*(.+)$/);
          if (m) pushSpecialtyUnique(ch.traits.specialties, m[1].replace(/:$/, "").trim(), m[2].trim());
          else pushSpecialtyUnique(ch.traits.specialties, "", item);
        }
      } else if (k.includes("ventajas") || k.includes("trasfondos") || k.includes("defectos") || k.includes("meritos")) {
        for (const raw of sec.lines) {
          const item = raw.trim().replace(/^[-*+]\s+/, "");
          if (!item) continue;
          const fullM = item.match(/^(?:\*\*)?\[([^\]]+)\]\s*(.+?)(?:\*\*)?\s*\((\d+)(?:\s*\/\s*\d+)?\)\s*(?:[—–:-]\s*(.*))?$/);
          if (fullM) {
            ch.traits.advantages.push({
              kind: fullM[1].trim() || "Trasfondo",
              name: fullM[2].trim(),
              rating: clampInt(fullM[3], 1, 5, 1),
              notes: (fullM[4] || "").trim(),
            });
            continue;
          }
          const simpleM = item.match(/^(?:\*\*)?(.+?)(?:\*\*)?\s*\(?(\d+)\s*\/\s*5\)?\s*(?:[—–:-]\s*(.*))?$/)
            || item.match(/^([^:]+?)\s+(\d+)$/);
          if (simpleM && simpleM[1].trim()) {
            ch.traits.advantages.push({
              kind: "Trasfondo",
              name: simpleM[1].replace(/\*\*/g, "").trim(),
              rating: clampInt(simpleM[2], 1, 5, 1),
              notes: (simpleM[3] || "").trim(),
            });
          } else {
            freeMerits.push(item);
          }
        }
      } else if (k === "equipo" || k.startsWith("equipo y armas")) {
        for (const raw of sec.lines) {
          const item = raw.trim().replace(/^[-*+]\s+/, "");
          if (!item) continue;
          const m = item.match(/^\*\*([^*]+?)\*\*\s*(?:\(([^)]+)\))?\s*(?:[—–-]\s*(.*))?$/);
          if (m) {
            const parts = (m[2] || "").split(",").map((s) => s.trim()).filter(Boolean);
            ch.traits.gear.push({
              name: m[1].trim(),
              kind: parts[0] || "Equipo",
              rating: parts.slice(1).join(", "),
              notes: (m[3] || "").trim(),
            });
          } else {
            ch.traits.gear.push({ name: item, kind: "Equipo", rating: "", notes: "" });
          }
        }
      } else if (k === "retenedores" || k.includes("refugios") || k.includes("ghouls")) {
        for (const raw of sec.lines) {
          const item = raw.trim().replace(/^[-*+]\s+/, "");
          if (!item) continue;
          const m = item.match(/^\*\*([^*]+?)\*\*\s*(?:\(([^)]+)\))?\s*(?:[—–-]\s*(.*))?$/);
          if (m) {
            const rm = (m[2] || "").match(/^(.*?)\s+(\d+)(?:\s*\/\s*\d+)?$/);
            ch.traits.retainers.push({
              name: m[1].trim(),
              role: rm ? rm[1].trim() || "Aliado" : ((m[2] || "").trim() || "Aliado"),
              rating: rm ? clampInt(rm[2], 1, 5, 1) : 1,
              notes: (m[3] || "").trim(),
            });
          } else {
            ch.traits.retainers.push({ name: item, role: "Aliado", rating: 1, notes: "" });
          }
        }
      } else if (k.includes("motivacion")) {
        ch.motivations = bodyText;
      } else if (k.includes("ambicion") || k.includes("deseo")) {
        ch.ambition_desire = bodyText;
      } else if (k.includes("piedras de toque") || k.includes("convicciones")) {
        ch.touchstones = bodyText;
      } else if (k.includes("notas secretas") || k.includes("secreto")) {
        ch.secret_notes = bodyText;
      } else if (k === "notas" || k.includes("notas publicas")) {
        ch.notes = bodyText;
      }
    }

    for (const u of unmatchedSkills) {
      if (u.rating > 0) {
        ch.traits.advantages.push({
          kind: "Habilidad",
          name: u.name,
          rating: clampInt(u.rating, 1, 5, 1),
          notes: u.spec ? `Especialidad: ${u.spec}` : "Habilidad secundaria",
        });
        if (u.spec) {
          pushSpecialtyUnique(ch.traits.specialties, u.name, u.spec);
        }
      }
    }

    if (freeMerits.length) {
      ch.traits.merits_flaws = freeMerits.join("\n");
    }

    // Normalizar rangos de atributos y habilidades tras el parseo
    for (const key of Object.keys(ch.traits.attributes)) {
      ch.traits.attributes[key] = clampInt(ch.traits.attributes[key], 0, 5, 1);
    }
    for (const key of Object.keys(ch.traits.skills)) {
      ch.traits.skills[key] = clampInt(ch.traits.skills[key], 0, 5, 0);
    }
    if (classic) {
      for (const key of Object.keys(ch.traits.virtues)) {
        ch.traits.virtues[key] = clampInt(ch.traits.virtues[key], 0, 5, 1);
      }
    }

    results.push(ch);
  }

  return results;
}

export function parseScenesMarkdown(mdText, characters = []) {
  const blocks = splitMarkdownEntries(mdText);
  const charLookup = new Map();
  for (const c of characters || []) {
    charLookup.set(normKey(c.name), c);
  }

  const results = [];
  for (let idx = 0; idx < blocks.length; idx++) {
    const block = blocks[idx];
    const title = String(block.title || "").trim();
    if (!title) continue;

    const { metaLines, sections } = parseBlockSections(block.lines);
    const meta = extractMetaPairs(metaLines);

    const sc = {
      title,
      scene_type: "Investigación",
      status: "Planeada",
      scene_order: idx + 1,
      location: "",
      mood_sensory: "",
      objectives: "",
      complications: "",
      summary: "",
      resolution: "",
      is_secret: false,
      secret_notes: "",
      character_ids: [],
      _links: [],
      _resolved_names: [],
      _unresolved_names: [],
    };

    for (const pair of meta) {
      const { key, value } = pair;
      const cleanVal = value === "—" ? "" : value;
      if (key === "tipo" || key === "tipo de escena") {
        const hit = SCENE_TYPES.find((t) => normKey(t) === normKey(cleanVal));
        sc.scene_type = hit || cleanVal || "Investigación";
      } else if (key === "estado" || key === "status") {
        const hit = SCENE_STATUSES.find((s) => normKey(s) === normKey(cleanVal));
        sc.status = hit || cleanVal || "Planeada";
      } else if (key === "orden") {
        sc.scene_order = clampInt(cleanVal, 1, 999, idx + 1);
      } else if (key === "localizacion" || key === "lugar" || key === "location") {
        sc.location = cleanVal;
      } else if (key === "secreto" || key === "oculta" || key === "oculto") {
        sc.is_secret = parseBoolEs(cleanVal, false);
      } else if (key === "personajes" || key === "personajes implicados" || key === "pnjs") {
        const rawNames = cleanVal.split(/[,;]/).map((n) => n.trim()).filter(Boolean);
        for (const rn of rawNames) {
          const hit = charLookup.get(normKey(rn));
          if (hit) {
            if (!sc.character_ids.includes(hit.id)) {
              sc.character_ids.push(hit.id);
              sc._resolved_names.push(hit.name);
            }
          } else {
            sc._unresolved_names.push(rn);
          }
        }
      }
    }

    for (const sec of sections) {
      const k = sec.key;
      const bodyText = sec.lines.join("\n").trim();
      if (k.includes("ambiente") || k.includes("sensorial")) {
        sc.mood_sensory = bodyText;
      } else if (k.includes("objetivo")) {
        sc.objectives = bodyText;
      } else if (k.includes("complicacion") || k.includes("giro")) {
        sc.complications = bodyText;
      } else if (k.includes("desarrollo") || k.includes("resumen")) {
        sc.summary = bodyText;
      } else if (k.includes("resolucion")) {
        sc.resolution = bodyText;
      } else if (k.includes("conexion") || k.includes("transicion") || k.includes("salidas")) {
        for (const raw of sec.lines) {
          const item = raw.trim().replace(/^[-*+]\s+/, "");
          if (!item) continue;
          const m = item.match(/^(?:\*\*)?\[([^\]]+)\](?:\*\*)?\s*(<->|↔|->|→)?\s*(.+)$/);
          let linkType = "Secuencia";
          let bidirectional = false;
          let rest = item;
          if (m) {
            linkType = m[1].trim() || "Secuencia";
            bidirectional = m[2] === "<->" || m[2] === "↔";
            rest = m[3].trim();
          } else {
            const am = item.match(/^(<->|↔|->|→)\s*(.+)$/);
            if (am) {
              bidirectional = am[1] === "<->" || am[1] === "↔";
              rest = am[2].trim();
            }
          }
          const parts = rest.split(/\s+[—–-]\s+/);
          let targetTitle = parts[0].trim();
          const extra = parts.slice(1).join(" — ").trim();
          let label = extra;
          let conditionText = "";
          if (/^si\s*:/i.test(extra)) {
            conditionText = extra.replace(/^si\s*:\s*/i, "").trim();
            label = "";
          } else {
            const cm = targetTitle.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
            if (cm && !extra) {
              targetTitle = cm[1].trim();
              conditionText = cm[2].trim();
            }
          }
          if (targetTitle) {
            sc._links.push({ link_type: linkType, target_title: targetTitle, label, condition_text: conditionText, bidirectional });
          }
        }
      } else if (k.includes("nota secreta") || k.includes("notas secretas") || k.includes("secreto")) {
        sc.secret_notes = bodyText;
      }
    }

    results.push(sc);
  }

  return results;
}

// ---------------------------------------------------------------------------
// Modales interactivos de importación con plantilla y vista previa
// ---------------------------------------------------------------------------

function readTextFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("No se pudo leer el archivo seleccionado."));
    reader.readAsText(file, "utf-8");
  });
}

export function openImportCharactersMdModal(ctx, { defaultRole = "npc" } = {}) {
  const edition = getEdition();
  const tplFilename = `plantilla-pnjs-${edition.toLowerCase()}.md`;

  ctx.openModal(
    "Importar PNJs / Personajes desde Markdown",
    `
    <div style="display:flex;flex-direction:column;gap:12px">
      <p class="muted" style="font-size:0.84rem;margin:0">
        Pega un texto en formato Markdown o sube un archivo <code>.md</code> / <code>.txt</code>.
        Puedes importar varios personajes a la vez separándolos con <code>---</code> y un título <code># Nombre</code>.
      </p>

      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <button type="button" class="btn btn-sm btn-gold" id="md-char-dl-tpl" data-no-dirty>⬇ Descargar plantilla .md</button>
        <button type="button" class="btn btn-sm" id="md-char-insert-tpl" data-no-dirty>📋 Insertar ejemplo (${escapeHtml(edition)})</button>
        <button type="button" class="btn btn-sm" id="md-char-pick-file" data-no-dirty>📂 Subir archivo .md</button>
        <input type="file" id="md-char-file" accept=".md,.txt,text/markdown,text/plain" hidden data-no-dirty />
        <label style="margin-left:auto;display:flex;align-items:center;gap:6px;font-size:0.8rem">
          <span class="muted">Rol por defecto:</span>
          <select id="md-char-default-role" data-no-dirty style="background:var(--bg-input);border:1px solid var(--border-strong);color:var(--text);border-radius:6px;padding:4px 8px;font-size:0.8rem">
            <option value="npc" ${defaultRole === "npc" ? "selected" : ""}>PNJ</option>
            <option value="antagonist" ${defaultRole === "antagonist" ? "selected" : ""}>Antagonista</option>
            <option value="pc" ${defaultRole === "pc" ? "selected" : ""}>PJ</option>
          </select>
        </label>
      </div>

      <div class="field">
        <label for="md-char-input">Contenido Markdown</label>
        <textarea id="md-char-input" rows="11" class="mono" style="font-size:0.8rem;line-height:1.4" placeholder="# Nombre del personaje&#10;- **Rol:** PNJ&#10;- **Clan:** Brujah&#10;..."></textarea>
      </div>

      <div id="md-char-preview" style="border:1px solid var(--border);border-radius:8px;padding:10px 12px;background:var(--bg-soft);max-height:220px;overflow-y:auto">
        <div class="muted" style="font-size:0.82rem">Pega Markdown o inserta el ejemplo para ver la vista previa antes de importar.</div>
      </div>

      <div class="form-footer" style="margin-top:4px">
        <button type="button" class="btn" id="md-char-cancel" data-no-dirty>Cancelar</button>
        <button type="button" class="btn btn-crimson" id="md-char-submit" disabled data-no-dirty>Importar 0 personaje(s)</button>
      </div>
    </div>`,
    {
      onMount: (root) => {
        const inputEl = root.querySelector("#md-char-input");
        const previewEl = root.querySelector("#md-char-preview");
        const submitBtn = root.querySelector("#md-char-submit");
        const fileEl = root.querySelector("#md-char-file");
        const roleEl = root.querySelector("#md-char-default-role");
        let parsed = [];

        const refreshPreview = () => {
          const text = inputEl.value.trim();
          if (!text) {
            parsed = [];
            previewEl.innerHTML = `<div class="muted" style="font-size:0.82rem">Pega Markdown o inserta el ejemplo para ver la vista previa antes de importar.</div>`;
            submitBtn.disabled = true;
            submitBtn.textContent = "Importar 0 personaje(s)";
            return;
          }
          parsed = parseCharactersMarkdown(text, edition, { defaultRole: roleEl.value });
          if (!parsed.length) {
            previewEl.innerHTML = `<div class="text-amber" style="font-size:0.82rem">No se detectó ningún personaje. Asegúrate de iniciar cada ficha con <code># Nombre</code>.</div>`;
            submitBtn.disabled = true;
            submitBtn.textContent = "Importar 0 personaje(s)";
            return;
          }
          previewEl.innerHTML = `
            <div style="font-size:0.8rem;margin-bottom:8px"><strong class="text-gold">${parsed.length} ficha(s) detectada(s)</strong> (${escapeHtml(editionLabel(edition))}):</div>
            <div style="display:flex;flex-direction:column;gap:6px">
              ${parsed.map((c) => `
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:6px 8px;border:1px solid var(--border);border-radius:6px;background:var(--bg-card)">
                  <div>
                    <strong>${escapeHtml(c.name)}</strong>${c.alias ? ` <span class="muted">«${escapeHtml(c.alias)}»</span>` : ""}
                    <span class="muted" style="font-size:0.76rem"> · ${escapeHtml(c.clan || "Sin clan")}${c.sect ? ` · ${escapeHtml(c.sect)}` : ""}</span>
                  </div>
                  <div class="badges">
                    <span class="badge ${c.role === "pc" ? "badge-gold" : c.role === "antagonist" ? "badge-crimson" : "badge-violet"}">${roleLabel(c.role)}</span>
                    ${c.role !== "pc" ? `<span class="badge ${threatBadgeClass(c.threat_level)}">${escapeHtml(c.threat_level)}</span>` : ""}
                    ${c.disciplines.length ? `<span class="badge mono">${c.disciplines.length} disc.</span>` : ""}
                    ${c.traits.specialties.length ? `<span class="badge mono">${c.traits.specialties.length} esp.</span>` : ""}
                    ${c.traits.advantages.length ? `<span class="badge mono">${c.traits.advantages.length} vent.</span>` : ""}
                    ${c.is_secret ? `<span class="badge badge-secret">Oculto</span>` : ""}
                  </div>
                </div>`).join("")}
            </div>`;
          submitBtn.disabled = false;
          submitBtn.textContent = `Importar ${parsed.length} personaje(s)`;
        };

        inputEl.addEventListener("input", refreshPreview);
        roleEl.addEventListener("change", refreshPreview);

        root.querySelector("#md-char-dl-tpl").addEventListener("click", () => {
          downloadTextFile(tplFilename, getNpcMarkdownTemplate(edition));
          ctx.showToast(`Plantilla ${tplFilename} descargada.`, "success");
        });

        root.querySelector("#md-char-insert-tpl").addEventListener("click", () => {
          inputEl.value = getNpcMarkdownTemplate(edition);
          inputEl.dispatchEvent(new Event("input", { bubbles: true }));
        });

        root.querySelector("#md-char-pick-file").addEventListener("click", () => fileEl.click());
        fileEl.addEventListener("change", async () => {
          const file = fileEl.files?.[0];
          if (!file) return;
          try {
            inputEl.value = await readTextFile(file);
            inputEl.dispatchEvent(new Event("input", { bubbles: true }));
            ctx.showToast(`Archivo «${file.name}» cargado.`, "success");
          } catch (err) {
            ctx.showToast(err.message, "error");
          } finally {
            fileEl.value = "";
          }
        });

        root.querySelector("#md-char-cancel").addEventListener("click", ctx.closeModal);

        submitBtn.addEventListener("click", async () => {
          if (!parsed.length) return;
          submitBtn.disabled = true;
          let created = 0;
          const errors = [];
          for (const item of parsed) {
            try {
              await ctx.api.createCharacter(ctx.state.activeChronicleId, item);
              created += 1;
            } catch (err) {
              errors.push(`${item.name}: ${err.message}`);
            }
          }
          ctx.closeModal();
          await ctx.reloadOverview();
          ctx.renderActiveView();
          if (errors.length) {
            ctx.showToast(`Importados ${created}/${parsed.length}. Error: ${errors[0]}`, "error");
          } else {
            ctx.showToast(`Importado(s) ${created} personaje(s) desde Markdown.`, "success");
          }
        });
      },
    },
  );
}

export function openImportScenesMdModal(ctx, { defaultSessionId = null } = {}) {
  const edition = getEdition();
  const tplFilename = `plantilla-escenas-${edition.toLowerCase()}.md`;
  const allStories = getStories({ includeHidden: true });
  const storyMap = new Map(allStories.map((st) => [st.id, st]));
  const allSessions = getSessions({ includeHidden: true });
  const existingChars = getCharacters({ includeHidden: true });

  ctx.openModal(
    "Importar Escenas desde Markdown",
    `
    <div style="display:flex;flex-direction:column;gap:12px">
      <p class="muted" style="font-size:0.84rem;margin:0">
        Pega un texto Markdown o sube un archivo <code>.md</code> / <code>.txt</code>.
        Separa varias escenas con <code>---</code> y un título <code># Título</code>.
        Los nombres de <strong>Personajes</strong> que coincidan con fichas existentes se vincularán automáticamente.
      </p>

      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <button type="button" class="btn btn-sm btn-gold" id="md-sc-dl-tpl" data-no-dirty>⬇ Descargar plantilla .md</button>
        <button type="button" class="btn btn-sm" id="md-sc-insert-tpl" data-no-dirty>📋 Insertar ejemplo (${escapeHtml(edition)})</button>
        <button type="button" class="btn btn-sm" id="md-sc-pick-file" data-no-dirty>📂 Subir archivo .md</button>
        <input type="file" id="md-sc-file" accept=".md,.txt,text/markdown,text/plain" hidden data-no-dirty />
      </div>

      <div class="field">
        <label for="md-sc-session">Sesión de destino</label>
        <select id="md-sc-session" data-no-dirty>
          <option value="">Sin sesión asignada</option>
          ${allSessions.map((sess) => {
            const st = sess.story_id ? storyMap.get(sess.story_id) : null;
            const prefix = st ? `Partida ${st.story_number} · ` : "";
            return `<option value="${sess.id}" data-snum="${sess.session_number}" ${String(defaultSessionId ?? "") === String(sess.id) ? "selected" : ""}>${prefix}Sesión ${sess.session_number}: ${escapeHtml(sess.title)}</option>`;
          }).join("")}
        </select>
      </div>

      <div class="field">
        <label for="md-sc-input">Contenido Markdown</label>
        <textarea id="md-sc-input" rows="11" class="mono" style="font-size:0.8rem;line-height:1.4" placeholder="# Título de la escena&#10;- **Tipo:** Investigación | **Estado:** Planeada | **Orden:** 1&#10;- **Localización:** Elíseo&#10;..."></textarea>
      </div>

      <div id="md-sc-preview" style="border:1px solid var(--border);border-radius:8px;padding:10px 12px;background:var(--bg-soft);max-height:220px;overflow-y:auto">
        <div class="muted" style="font-size:0.82rem">Pega Markdown o inserta el ejemplo para ver la vista previa antes de importar.</div>
      </div>

      <div class="form-footer" style="margin-top:4px">
        <button type="button" class="btn" id="md-sc-cancel" data-no-dirty>Cancelar</button>
        <button type="button" class="btn btn-crimson" id="md-sc-submit" disabled data-no-dirty>Importar 0 escena(s)</button>
      </div>
    </div>`,
    {
      onMount: (root) => {
        const inputEl = root.querySelector("#md-sc-input");
        const previewEl = root.querySelector("#md-sc-preview");
        const submitBtn = root.querySelector("#md-sc-submit");
        const fileEl = root.querySelector("#md-sc-file");
        const sessSel = root.querySelector("#md-sc-session");
        let parsed = [];

        const refreshPreview = () => {
          const text = inputEl.value.trim();
          if (!text) {
            parsed = [];
            previewEl.innerHTML = `<div class="muted" style="font-size:0.82rem">Pega Markdown o inserta el ejemplo para ver la vista previa antes de importar.</div>`;
            submitBtn.disabled = true;
            submitBtn.textContent = "Importar 0 escena(s)";
            return;
          }
          parsed = parseScenesMarkdown(text, existingChars);
          if (!parsed.length) {
            previewEl.innerHTML = `<div class="text-amber" style="font-size:0.82rem">No se detectó ninguna escena. Asegúrate de iniciar cada escena con <code># Título</code>.</div>`;
            submitBtn.disabled = true;
            submitBtn.textContent = "Importar 0 escena(s)";
            return;
          }
          previewEl.innerHTML = `
            <div style="font-size:0.8rem;margin-bottom:8px"><strong class="text-gold">${parsed.length} escena(s) detectada(s)</strong>:</div>
            <div style="display:flex;flex-direction:column;gap:6px">
              ${parsed.map((sc) => `
                <div style="padding:6px 8px;border:1px solid var(--border);border-radius:6px;background:var(--bg-card)">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                    <div>
                      <span class="badge mono">#${sc.scene_order}</span>
                      <strong style="margin-left:4px">${escapeHtml(sc.title)}</strong>
                      ${sc.location ? `<span class="muted" style="font-size:0.76rem"> · ⌖ ${escapeHtml(sc.location)}</span>` : ""}
                    </div>
                    <div class="badges">
                      <span class="badge ${statusBadgeClass(sc.status)}">${escapeHtml(sc.status)}</span>
                      <span class="badge">${escapeHtml(sc.scene_type)}</span>
                      ${sc.is_secret ? `<span class="badge badge-secret">Oculta</span>` : ""}
                      ${sc._links?.length ? `<span class="badge badge-gold mono">${sc._links.length} conex.</span>` : ""}
                    </div>
                  </div>
                  ${(sc._resolved_names.length || sc._unresolved_names.length) ? `
                    <div class="badges" style="margin-top:5px">
                      ${sc._resolved_names.map((n) => `<span class="badge badge-emerald">✓ ${escapeHtml(n)}</span>`).join("")}
                      ${sc._unresolved_names.map((n) => `<span class="badge" title="No coincide con ninguna ficha existente">? ${escapeHtml(n)}</span>`).join("")}
                    </div>` : ""}
                  ${sc._links?.length ? `
                    <div class="muted" style="font-size:0.74rem;margin-top:4px">
                      ${sc._links.map((lk) => `→ [${escapeHtml(lk.link_type)}] ${escapeHtml(lk.target_title)}`).join(" · ")}
                    </div>` : ""}
                </div>`).join("")}
            </div>`;
          submitBtn.disabled = false;
          submitBtn.textContent = `Importar ${parsed.length} escena(s)`;
        };

        inputEl.addEventListener("input", refreshPreview);

        root.querySelector("#md-sc-dl-tpl").addEventListener("click", () => {
          downloadTextFile(tplFilename, getSceneMarkdownTemplate(edition));
          ctx.showToast(`Plantilla ${tplFilename} descargada.`, "success");
        });

        root.querySelector("#md-sc-insert-tpl").addEventListener("click", () => {
          inputEl.value = getSceneMarkdownTemplate(edition);
          inputEl.dispatchEvent(new Event("input", { bubbles: true }));
        });

        root.querySelector("#md-sc-pick-file").addEventListener("click", () => fileEl.click());
        fileEl.addEventListener("change", async () => {
          const file = fileEl.files?.[0];
          if (!file) return;
          try {
            inputEl.value = await readTextFile(file);
            inputEl.dispatchEvent(new Event("input", { bubbles: true }));
            ctx.showToast(`Archivo «${file.name}» cargado.`, "success");
          } catch (err) {
            ctx.showToast(err.message, "error");
          } finally {
            fileEl.value = "";
          }
        });

        root.querySelector("#md-sc-cancel").addEventListener("click", ctx.closeModal);

        submitBtn.addEventListener("click", async () => {
          if (!parsed.length) return;
          submitBtn.disabled = true;
          const sessIdVal = sessSel.value ? Number(sessSel.value) : null;
          const opt = sessSel.options[sessSel.selectedIndex];
          const sessNum = opt?.dataset?.snum
            ? Number(opt.dataset.snum)
            : (ctx.state.overview?.chronicle?.current_session || 1);

          let created = 0;
          let linksCreated = 0;
          const errors = [];
          const titleToId = new Map();
          for (const ex of ctx.state.overview?.scenes || []) {
            titleToId.set(normKey(ex.title), ex.id);
          }
          const createdPairs = [];
          for (const item of parsed) {
            const payload = {
              title: item.title,
              session_id: sessIdVal,
              session_number: sessNum,
              scene_order: item.scene_order,
              scene_type: item.scene_type,
              status: item.status,
              location: item.location,
              mood_sensory: item.mood_sensory,
              objectives: item.objectives,
              complications: item.complications,
              summary: item.summary,
              resolution: item.resolution,
              is_secret: item.is_secret,
              secret_notes: item.secret_notes,
              character_ids: item.character_ids,
            };
            try {
              const saved = await ctx.api.createScene(ctx.state.activeChronicleId, payload);
              created += 1;
              titleToId.set(normKey(saved.title), saved.id);
              createdPairs.push({ id: saved.id, links: item._links || [] });
            } catch (err) {
              errors.push(`${item.title}: ${err.message}`);
            }
          }
          for (const pair of createdPairs) {
            for (const lk of pair.links) {
              const tgtId = titleToId.get(normKey(lk.target_title));
              if (!tgtId || tgtId === pair.id) continue;
              try {
                await ctx.api.createSceneLink(ctx.state.activeChronicleId, {
                  source_id: pair.id,
                  target_id: tgtId,
                  link_type: lk.link_type || "Secuencia",
                  label: lk.label || "",
                  condition_text: lk.condition_text || "",
                  bidirectional: Boolean(lk.bidirectional),
                });
                linksCreated += 1;
              } catch {
                // ignorar conexión duplicada o fallida puntual
              }
            }
          }
          ctx.closeModal();
          await ctx.reloadOverview();
          ctx.renderActiveView();
          if (errors.length) {
            ctx.showToast(`Importadas ${created}/${parsed.length}. Error: ${errors[0]}`, "error");
          } else {
            ctx.showToast(`Importada(s) ${created} escena(s)${linksCreated ? ` y ${linksCreated} conexión(es)` : ""}.`, "success");
          }
        });
      },
    },
  );
}

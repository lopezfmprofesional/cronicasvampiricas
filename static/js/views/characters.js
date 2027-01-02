// Vista unificada: Personajes (PJs) y Antagonistas / PNJs

import { getEdition, getCharacters } from "../state.js";
import {
  THREAT_LEVELS,
  CHARACTER_STATUSES,
  V20_BLOOD_BY_GEN,
  isClassicEdition,
  getPathsForEdition,
  getClansForEdition,
  getSectsForEdition,
  normalizeTraits,
  escapeHtml,
  formatDots,
  roleLabel,
  threatBadgeClass,
  statusBadgeClass,
  renderCharacterTrackers,
  formatCompactAttributes,
  getCharacterAlerts,
  readImageAsDataUrl,
} from "../utils.js";
import { openCharacterSheetModal } from "./sheet.js";
import { openQuickNpcModal, saveCharacterAsTemplate } from "../npc_templates.js";
import { openCharacterWizardModal } from "./wizard.js";
import { exportCharactersMarkdown, openImportCharactersMdModal } from "../md_io.js";
import { downloadTextFile, slugFilename } from "../export_md.js";
import { renderTagChips } from "../tags.js";

const filters = {
  pc: { search: "", clan: "", status: "" },
  npc_antagonist: { search: "", role: "", sect: "", threat: "", status: "" },
};

export function renderCharactersView(container, ctx, mode = "pc") {
  const edition = getEdition();
  const isPcView = mode === "pc";
  const allChars = getCharacters();
  const baseList = isPcView
    ? allChars.filter((c) => c.role === "pc")
    : allChars.filter((c) => c.role !== "pc");

  const f = filters[mode];
  const filtered = baseList.filter((c) => {
    if (f.search) {
      const hay = `${c.name} ${c.alias} ${c.clan} ${c.sect} ${c.concept} ${c.player_name} ${c.notes}`.toLowerCase();
      if (!hay.includes(f.search.toLowerCase())) return false;
    }
    if (isPcView && f.clan && c.clan !== f.clan) return false;
    if (!isPcView && f.role && c.role !== f.role) return false;
    if (!isPcView && f.sect && c.sect !== f.sect) return false;
    if (!isPcView && f.threat && c.threat_level !== f.threat) return false;
    if (f.status && c.status !== f.status) return false;
    return true;
  });

  const clanOpts = [...new Set(baseList.map((c) => c.clan).filter(Boolean))].sort();
  const sectOpts = [...new Set(baseList.map((c) => c.sect).filter(Boolean))].sort();

  const cardsHtml = filtered.length
    ? filtered.map((ch) => renderCharCard(ch, edition, ctx.state.hideSecrets)).join("")
    : `<div class="empty-state" style="grid-column:1/-1">
         <h3>${isPcView ? "No hay personajes jugadores que coincidan" : "No hay PNJs ni antagonistas que coincidan"}</h3>
         <p>Prueba a limpiar los filtros o crea una nueva ficha.</p>
       </div>`;

  container.innerHTML = `
    <div class="view-header">
      <div>
        <h1>${isPcView ? "Personajes Jugadores (Coterie)" : "Antagonistas y PNJs"}</h1>
        <div class="view-header-sub">
          ${isPcView
            ? `Seguimiento directo de marcadores (${edition}), disciplinas, piedras de toque y notas secretas.`
            : `Fuerzas en la ciudad, amenazas, sectas, reservas rápidas y tramas ocultas.`}
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-sm" id="btn-export-chars-md" title="Exportar la lista visible a Markdown">📤 Exportar MD</button>
        <button class="btn btn-sm" id="btn-import-chars-md" title="Importar desde archivo o plantilla Markdown">📥 Importar MD</button>
        ${isPcView
          ? `<button class="btn btn-gold" id="btn-wizard-char">✨ Asistente PJ</button>
             <button class="btn btn-crimson" id="btn-new-char">+ Nuevo PJ</button>`
          : `<button class="btn btn-gold" id="btn-quick-npc">⚡ Masillas / PNJ rápido</button>
             <button class="btn" id="btn-new-npc">+ Nuevo PNJ</button>
             <button class="btn btn-crimson" id="btn-new-antag">+ Nuevo Antagonista</button>`}
      </div>
    </div>

    <div class="toolbar">
      <input type="search" id="cf-search" placeholder="Filtrar por nombre, clan, concepto..." value="${escapeHtml(f.search)}" style="min-width:220px" />
      ${isPcView ? `
        <select id="cf-clan">
          <option value="">Todos los clanes</option>
          ${clanOpts.map((c) => `<option value="${escapeHtml(c)}" ${f.clan === c ? "selected" : ""}>${escapeHtml(c)}</option>`).join("")}
        </select>
      ` : `
        <select id="cf-role">
          <option value="">PNJs y Antagonistas</option>
          <option value="npc" ${f.role === "npc" ? "selected" : ""}>Solo PNJs</option>
          <option value="antagonist" ${f.role === "antagonist" ? "selected" : ""}>Solo Antagonistas</option>
        </select>
        <select id="cf-sect">
          <option value="">Todas las sectas</option>
          ${sectOpts.map((s) => `<option value="${escapeHtml(s)}" ${f.sect === s ? "selected" : ""}>${escapeHtml(s)}</option>`).join("")}
        </select>
        <select id="cf-threat">
          <option value="">Cualquier amenaza</option>
          ${THREAT_LEVELS.map((t) => `<option value="${t}" ${f.threat === t ? "selected" : ""}>Amenaza: ${t}</option>`).join("")}
        </select>
      `}
      <select id="cf-status">
        <option value="">Todos los estados</option>
        ${CHARACTER_STATUSES.map((s) => `<option value="${s}" ${f.status === s ? "selected" : ""}>${s}</option>`).join("")}
      </select>
      <button class="btn btn-sm btn-ghost" id="cf-clear">Limpiar</button>
    </div>

    <div class="grid-cards">${cardsHtml}</div>
  `;

  // Eventos de filtro
  container.querySelector("#cf-search").addEventListener("input", (e) => {
    f.search = e.target.value;
    renderCharactersView(container, ctx, mode);
    const inp = container.querySelector("#cf-search");
    inp.focus();
    inp.setSelectionRange(inp.value.length, inp.value.length);
  });
  container.querySelector("#cf-clan")?.addEventListener("change", (e) => {
    f.clan = e.target.value;
    renderCharactersView(container, ctx, mode);
  });
  container.querySelector("#cf-role")?.addEventListener("change", (e) => {
    f.role = e.target.value;
    renderCharactersView(container, ctx, mode);
  });
  container.querySelector("#cf-sect")?.addEventListener("change", (e) => {
    f.sect = e.target.value;
    renderCharactersView(container, ctx, mode);
  });
  container.querySelector("#cf-threat")?.addEventListener("change", (e) => {
    f.threat = e.target.value;
    renderCharactersView(container, ctx, mode);
  });
  container.querySelector("#cf-status").addEventListener("change", (e) => {
    f.status = e.target.value;
    renderCharactersView(container, ctx, mode);
  });
  container.querySelector("#cf-clear").addEventListener("click", () => {
    Object.keys(f).forEach((k) => { f[k] = ""; });
    renderCharactersView(container, ctx, mode);
  });

  // Crear e importar/exportar MD
  container.querySelector("#btn-export-chars-md")?.addEventListener("click", () => {
    if (!filtered.length) {
      ctx.showToast("No hay fichas visibles para exportar.", "error");
      return;
    }
    const md = exportCharactersMarkdown(filtered, edition, ctx.state.hideSecrets);
    const chronSlug = slugFilename(ctx.state.overview?.chronicle?.title, "cronica");
    const kind = isPcView ? "pjs" : "pnjs";
    downloadTextFile(`${kind}-${chronSlug}.md`, md);
    ctx.showToast(`${filtered.length} ficha(s) exportada(s) a Markdown.`, "success");
  });
  container.querySelector("#btn-import-chars-md")?.addEventListener("click", () =>
    openImportCharactersMdModal(ctx, { defaultRole: isPcView ? "pc" : "npc" }));
  container.querySelector("#btn-wizard-char")?.addEventListener("click", () =>
    openCharacterWizardModal(ctx));
  container.querySelector("#btn-new-char")?.addEventListener("click", () =>
    openCharacterModal(ctx, null, "pc"));
  container.querySelector("#btn-new-npc")?.addEventListener("click", () =>
    openCharacterModal(ctx, null, "npc"));
  container.querySelector("#btn-new-antag")?.addEventListener("click", () =>
    openCharacterModal(ctx, null, "antagonist"));
  container.querySelector("#btn-quick-npc")?.addEventListener("click", () =>
    openQuickNpcModal(ctx));

  // Acciones por tarjeta
  container.querySelectorAll("[data-sheet-char]").forEach((btn) => {
    btn.addEventListener("click", () => {
      openCharacterSheetModal(ctx, Number(btn.dataset.sheetChar));
    });
  });

  container.querySelectorAll("[data-tpl-char]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const ch = ctx.state.overview.characters.find((c) => c.id === Number(btn.dataset.tplChar));
      if (ch) saveCharacterAsTemplate(ctx, ch);
    });
  });

  container.querySelectorAll("[data-spot-char]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const ch = ctx.state.overview.characters.find((c) => c.id === Number(btn.dataset.spotChar));
      if (!ch) return;
      try {
        const up = await ctx.api.patchSpotlight(ctx.state.activeChronicleId, {
          kind: "character",
          title: ch.name,
          subtitle: [ch.clan || roleLabel(ch.role), ch.alias ? `«${ch.alias}»` : ""].filter(Boolean).join(" · "),
          caption: ch.concept || "",
          image_url: ch.portrait_url || "",
        });
        ctx.state.overview.chronicle = { ...ctx.state.overview.chronicle, ...up };
        ctx.updateSpotlightPill();
        ctx.showToast(`${ch.name} proyectado en /mesa.`, "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });

  container.querySelectorAll("[data-edit-char]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const ch = ctx.state.overview.characters.find((c) => c.id === Number(btn.dataset.editChar));
      if (ch) openCharacterModal(ctx, ch, ch.role);
    });
  });

  container.querySelectorAll("[data-roll-char]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const ch = ctx.state.overview.characters.find((c) => c.id === Number(btn.dataset.rollChar));
      if (!ch) return;
      ctx.openDiceDrawer({
        characterId: String(ch.id),
        pool: ch.quick_pool || 5,
        hunger: edition === "V5" ? (ch.hunger || 0) : 0,
        difficulty: edition === "V5" ? 3 : 6,
        label: ch.role === "antagonist" ? "Reserva rápida" : "",
      });
    });
  });

  container.querySelectorAll("[data-del-char]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const ch = ctx.state.overview.characters.find((c) => c.id === Number(btn.dataset.delChar));
      if (!ch) return;
      if (!confirm(`¿Eliminar a “${ch.name}” y sus relaciones asociadas?`)) return;
      try {
        await ctx.api.deleteCharacter(ch.id);
        await ctx.reloadOverview();
        ctx.renderActiveView();
        ctx.showToast("Personaje eliminado.", "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });
}

function renderCharCard(ch, edition, hideSecrets) {
  const discs = Array.isArray(ch.disciplines) ? ch.disciplines : [];
  const discsHtml = discs.length
    ? `<div class="badges" style="margin-top:8px">${discs.map((d) =>
        `<span class="discipline-chip">${escapeHtml(d.name)} <span class="dots-text">${formatDots(d.level, 5)}</span></span>`
      ).join("")}</div>`
    : "";

  const isAntag = ch.role === "antagonist";
  const attrStrip = formatCompactAttributes(ch, edition);
  const rawRoad = isClassicEdition(edition) ? normalizeTraits(ch.traits, edition).road_name : "";
  const roadName = edition === "VDA20" ? rawRoad : (edition === "V20" && rawRoad && rawRoad !== "Humanidad" ? rawRoad : "");
  const alerts = getCharacterAlerts(ch, edition).alerts;

  return `
    <article class="card ${isAntag ? "card-crimson" : ""}">
      <div class="card-header">
        <div style="display:flex;gap:11px;min-width:0;align-items:flex-start">
          ${ch.portrait_url
            ? `<img src="${escapeHtml(ch.portrait_url)}" alt="${escapeHtml(ch.name)}" class="avatar-md" />`
            : ""}
          <div style="min-width:0">
          <div class="badges" style="margin-bottom:4px">
            <span class="badge ${ch.role === "pc" ? "badge-gold" : ch.role === "antagonist" ? "badge-crimson" : "badge-violet"}">${roleLabel(ch.role)}</span>
            ${ch.status ? `<span class="badge ${statusBadgeClass(ch.status)}">${escapeHtml(ch.status)}</span>` : ""}
            ${ch.role !== "pc" ? `<span class="badge ${threatBadgeClass(ch.threat_level)}">Amenaza: ${escapeHtml(ch.threat_level || "Media")}</span>` : ""}
            ${ch.is_secret ? `<span class="badge badge-secret">Oculto</span>` : ""}
            ${alerts.map((a) => `<span class="badge badge-${a.level}">${escapeHtml(a.text)}</span>`).join("")}
          </div>
          <h3>${escapeHtml(ch.name)}</h3>
          <div class="muted" style="font-size:0.8rem">
            ${ch.alias ? `“${escapeHtml(ch.alias)}” · ` : ""}
            ${escapeHtml(ch.clan || "Sin clan")}
            ${ch.sect ? ` · ${escapeHtml(ch.sect)}` : ""}
            ${ch.generation ? ` · Gen. ${escapeHtml(ch.generation)}` : ""}
          </div>
          ${ch.player_name ? `<div class="text-gold" style="font-size:0.76rem;margin-top:2px">Jugador: ${escapeHtml(ch.player_name)}</div>` : ""}
          </div>
        </div>
        <div class="card-actions">
          <button class="btn btn-xs btn-gold" data-sheet-char="${ch.id}" title="Abrir hoja completa de atributos y habilidades">📋 Hoja</button>
          <button class="btn btn-xs btn-crimson" data-roll-char="${ch.id}" title="Abrir lanzador de dados con este personaje">⚄</button>
          <button class="icon-btn" data-spot-char="${ch.id}" title="Proyectar personaje hablante en /mesa">📺</button>
          <button class="icon-btn" data-tpl-char="${ch.id}" title="Guardar como plantilla reutilizable">★</button>
          <button class="icon-btn" data-edit-char="${ch.id}" title="Editar">✎</button>
          <button class="icon-btn" data-del-char="${ch.id}" title="Eliminar">🗑</button>
        </div>
      </div>

      ${ch.concept ? `<p class="soft" style="font-size:0.84rem;margin-bottom:6px">${escapeHtml(ch.concept)}</p>` : ""}

      <div class="badges" style="margin-bottom:4px">
        ${edition === "V5"
          ? `<span class="badge mono">PS: ${ch.blood_potency ?? 1}</span>
             ${ch.predator_type ? `<span class="badge">${escapeHtml(ch.predator_type)}</span>` : ""}`
          : `${ch.nature_demeanor ? `<span class="badge">${escapeHtml(ch.nature_demeanor)}</span>` : ""}`}
        ${roadName ? `<span class="badge badge-gold">${escapeHtml(roadName)}</span>` : ""}
        <span class="badge mono">Reserva: ${ch.quick_pool || 5}d10</span>
        ${edition === "V5" && ch.role !== "pc" ? `<span class="badge mono">Dif. gral: ${ch.general_difficulty || 3}</span>` : ""}
      </div>

      ${attrStrip ? `<div class="attr-strip mono">${escapeHtml(attrStrip)}</div>` : ""}

      ${renderCharacterTrackers(ch, edition)}
      ${discsHtml}

      ${ch.touchstones ? `<div style="font-size:0.8rem;margin-top:8px"><strong class="text-gold">Piedras de Toque / Convicciones:</strong> ${escapeHtml(ch.touchstones)}</div>` : ""}
      ${ch.motivations ? `<div style="font-size:0.8rem;margin-top:5px"><strong class="text-gold">Motivaciones / Esquemas:</strong> ${escapeHtml(ch.motivations)}</div>` : ""}
      ${ch.ambition_desire ? `<div style="font-size:0.8rem;margin-top:5px"><strong class="text-gold">Ambición / Deseo:</strong> ${escapeHtml(ch.ambition_desire)}</div>` : ""}
      ${ch.notes ? `<div class="muted" style="font-size:0.8rem;margin-top:6px;white-space:pre-line">${escapeHtml(ch.notes)}</div>` : ""}
      ${renderTagChips(ch.tags)}

      ${!hideSecrets && ch.secret_notes ? `
        <div class="secret-box">
          <div class="secret-box-title">Notas secretas del Narrador</div>
          <div style="white-space:pre-line">${escapeHtml(ch.secret_notes)}</div>
        </div>` : ""}
    </article>`;
}

export function openCharacterModal(ctx, existing = null, defaultRole = "pc") {
  const edition = getEdition();
  const classic = isClassicEdition(edition);
  const clansList = getClansForEdition(edition);
  const sectsList = getSectsForEdition(edition);
  const isEdit = Boolean(existing);
  const ch = existing || {
    role: defaultRole,
    name: "",
    alias: "",
    player_name: "",
    clan: "",
    sect: edition === "VDA20" ? "Altos Clanes" : "Camarilla",
    generation: edition === "V5" ? "13.ª" : "12.ª",
    predator_type: "",
    concept: "",
    sire: "",
    nature_demeanor: "",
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
    blood_pool: classic ? 11 : 10,
    blood_pool_max: classic ? 11 : 10,
    humanity: 7,
    stains: 0,
    disciplines: [],
    traits: edition === "VDA20" ? { road_name: "Camino de la Humanidad" } : edition === "V20" ? { road_name: "Humanidad" } : {},
    ambition_desire: "",
    touchstones: "",
    quick_pool: defaultRole === "antagonist" ? 7 : 5,
    general_difficulty: defaultRole === "antagonist" ? 4 : 3,
    motivations: "",
    notes: "",
    secret_notes: "",
  };
  const currentRoad = classic ? normalizeTraits(ch.traits, edition).road_name : "";
  const pathsList = getPathsForEdition(edition);

  let discRows = Array.isArray(ch.disciplines) ? ch.disciplines.map((d) => ({ ...d })) : [];
  let portraitUrl = ch.portrait_url || "";

  const renderDiscEditor = (container) => {
    const listEl = container.querySelector("#disc-editor-list");
    listEl.innerHTML = discRows.map((d, i) => `
      <div class="discipline-editor-row" data-di="${i}">
        <input type="text" data-dk="name" value="${escapeHtml(d.name || "")}" placeholder="Disciplina o Poder (ej: Dominación)" />
        <input type="number" data-dk="level" min="1" max="10" value="${Number(d.level) || 1}" title="Nivel" />
        <button type="button" class="icon-btn" data-dremove="${i}" title="Quitar">✕</button>
      </div>`).join("");
    listEl.querySelectorAll("[data-dk]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const idx = Number(inp.closest("[data-di]").dataset.di);
        discRows[idx][inp.dataset.dk] = inp.dataset.dk === "level" ? Number(inp.value) || 1 : inp.value;
      });
    });
    listEl.querySelectorAll("[data-dremove]").forEach((btn) => {
      btn.addEventListener("click", () => {
        discRows.splice(Number(btn.dataset.dremove), 1);
        renderDiscEditor(container);
      });
    });
  };

  ctx.openModal(
    isEdit ? `Editar ficha: ${ch.name}` : `Nueva ficha (${roleLabel(ch.role)})`,
    `
    <form id="char-form" class="form-grid">
      <div class="form-section-title">Retrato local (opcional)</div>
      <div class="field form-full" style="flex-direction:row;align-items:center;gap:12px;flex-wrap:wrap">
        <div id="portrait-preview-wrap">
          ${portraitUrl
            ? `<img src="${escapeHtml(portraitUrl)}" alt="Retrato" class="avatar-md" />`
            : `<div class="avatar-md avatar-placeholder">☽</div>`}
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <button type="button" class="btn btn-sm" id="btn-upload-portrait">🖼 Subir imagen</button>
          <button type="button" class="btn btn-sm btn-ghost ${portraitUrl ? "" : "hidden"}" id="btn-clear-portrait">Quitar</button>
          <input type="file" id="f-portrait-file" accept="image/*" hidden />
          <span class="muted" style="font-size:0.75rem">PNG/JPG/WEBP/GIF máx. 4 MB (se guarda localmente en data/uploads/)</span>
        </div>
      </div>

      <div class="form-section-title">Identidad</div>
      <div class="field">
        <label for="f-name">Nombre *</label>
        <input id="f-name" required value="${escapeHtml(ch.name)}" />
      </div>
      <div class="field">
        <label for="f-role">Rol</label>
        <select id="f-role">
          <option value="pc" ${ch.role === "pc" ? "selected" : ""}>Personaje Jugador (PJ)</option>
          <option value="npc" ${ch.role === "npc" ? "selected" : ""}>PNJ</option>
          <option value="antagonist" ${ch.role === "antagonist" ? "selected" : ""}>Antagonista</option>
        </select>
      </div>
      <div class="field">
        <label for="f-alias">Alias / Título en la ciudad</label>
        <input id="f-alias" value="${escapeHtml(ch.alias)}" placeholder="Ej: El Azote, La Harpía..." />
      </div>
      <div class="field">
        <label for="f-player">Nombre del jugador (si es PJ)</label>
        <input id="f-player" value="${escapeHtml(ch.player_name)}" />
      </div>
      <div class="field">
        <label for="f-clan">Clan / Facción</label>
        <input id="f-clan" list="clans-dl" value="${escapeHtml(ch.clan)}" />
        <datalist id="clans-dl">${clansList.map((c) => `<option value="${c}">`).join("")}</datalist>
      </div>
      <div class="field">
        <label for="f-sect">${edition === "VDA20" ? "Corte / Facción" : "Secta"}</label>
        <input id="f-sect" list="sects-dl" value="${escapeHtml(ch.sect)}" />
        <datalist id="sects-dl">${sectsList.map((s) => `<option value="${s}">`).join("")}</datalist>
      </div>
      <div class="field">
        <label for="f-gen">Generación</label>
        <input id="f-gen" list="gens-dl" value="${escapeHtml(ch.generation)}" placeholder="Ej: 12.ª" />
        <datalist id="gens-dl">${Object.keys(V20_BLOOD_BY_GEN).map((g) => `<option value="${g}">`).join("")}</datalist>
      </div>
      <div class="field">
        <label for="f-sire">Sire</label>
        <input id="f-sire" value="${escapeHtml(ch.sire)}" />
      </div>
      <div class="field">
        <label for="f-status">Estado</label>
        <select id="f-status">
          ${CHARACTER_STATUSES.map((s) => `<option value="${s}" ${ch.status === s ? "selected" : ""}>${s}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="f-threat">Nivel de amenaza (PNJ / Antag.)</label>
        <select id="f-threat">
          ${THREAT_LEVELS.map((t) => `<option value="${t}" ${ch.threat_level === t ? "selected" : ""}>${t}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="f-pred">${edition === "V5" ? "Tipo de Depredador" : "Naturaleza / Conducta"}</label>
        <input id="f-pred" value="${escapeHtml(edition === "V5" ? ch.predator_type : ch.nature_demeanor)}" />
      </div>
      <div class="field" style="justify-content:flex-end">
        <label class="checkbox-row" style="margin-top:18px">
          <input type="checkbox" id="f-secret" ${ch.is_secret ? "checked" : ""} />
          <span>Ocultar en Modo Pantalla (secreto del Narrador)</span>
        </label>
      </div>
      <div class="field form-full">
        <label for="f-concept">Concepto breve</label>
        <input id="f-concept" value="${escapeHtml(ch.concept)}" />
      </div>

      <div class="form-section-title">Marcadores y estadísticas (${edition})</div>
      <div class="field">
        <label for="f-hmax">Salud máxima</label>
        <input id="f-hmax" type="number" min="1" max="20" value="${ch.health_max || 7}" />
      </div>
      <div class="field">
        <label for="f-wmax">Voluntad máxima (1–10)</label>
        <input id="f-wmax" type="number" min="1" max="${Math.max(10, ch.willpower_max || 6)}" value="${ch.willpower_max || 6}" />
      </div>
      ${edition === "V5" ? `
        <div class="field">
          <label for="f-hunger">Ansia inicial (0–5)</label>
          <input id="f-hunger" type="number" min="0" max="5" value="${ch.hunger ?? 1}" />
        </div>
        <div class="field">
          <label for="f-bp">Potencia de Sangre</label>
          <input id="f-bp" type="number" min="0" max="10" value="${ch.blood_potency ?? 1}" />
        </div>
      ` : `
        <div class="field">
          <label for="f-bpool">Reserva de Sangre actual</label>
          <input id="f-bpool" type="number" min="0" max="50" value="${ch.blood_pool ?? 10}" />
        </div>
        <div class="field">
          <label for="f-bpoolmax">Reserva de Sangre máxima</label>
          <input id="f-bpoolmax" type="number" min="0" max="50" value="${ch.blood_pool_max ?? 10}" />
        </div>
      `}
      <div class="field">
        <label for="f-hum">${edition === "VDA20" ? "Puntuación de Camino (0–10)" : edition === "V20" ? "Humanidad / Senda (0–10)" : "Humanidad (0–10)"}</label>
        <input id="f-hum" type="number" min="0" max="10" value="${ch.humanity ?? 7}" />
      </div>
      ${classic ? `
        <div class="field">
          <label for="f-road">${edition === "VDA20" ? "Camino (Edad Oscura)" : "Senda de Iluminación / Humanidad"}</label>
          <input id="f-road" list="roads-dl" value="${escapeHtml(currentRoad)}" placeholder="${edition === "VDA20" ? "Camino de la Humanidad..." : "Humanidad o Senda..."}" />
          <datalist id="roads-dl">${pathsList.map((r) => `<option value="${escapeHtml(r)}">`).join("")}</datalist>
        </div>` : ""}
      <div class="field">
        <label for="f-qpool">Reserva rápida de dados (d10)</label>
        <input id="f-qpool" type="number" min="1" max="30" value="${ch.quick_pool || 5}" />
      </div>
      ${edition === "V5" ? `
        <div class="field">
          <label for="f-gdiff">Dificultad general (PNJs V5)</label>
          <input id="f-gdiff" type="number" min="1" max="10" value="${ch.general_difficulty || 3}" />
        </div>
        <div class="field">
          <label for="f-stains">Manchas actuales</label>
          <input id="f-stains" type="number" min="0" max="10" value="${ch.stains || 0}" />
        </div>
      ` : ""}

      <div class="form-section-title">Disciplinas y poderes</div>
      <div class="form-full">
        <div id="disc-editor-list"></div>
        <button type="button" class="btn btn-sm" id="btn-add-disc">+ Añadir disciplina</button>
      </div>

      <div class="form-section-title">Trasfondo, ganchos y notas</div>
      <div class="field form-full">
        <label for="f-amb">Ambición / Deseo</label>
        <input id="f-amb" value="${escapeHtml(ch.ambition_desire)}" />
      </div>
      <div class="field form-full">
        <label for="f-touch">Piedras de Toque / Convicciones</label>
        <textarea id="f-touch" rows="2">${escapeHtml(ch.touchstones)}</textarea>
      </div>
      <div class="field form-full">
        <label for="f-motiv">Motivaciones / Esquemas / Tácticas</label>
        <textarea id="f-motiv" rows="2">${escapeHtml(ch.motivations)}</textarea>
      </div>
      <div class="field form-full">
        <label for="f-notes">Notas públicas</label>
        <textarea id="f-notes" rows="2">${escapeHtml(ch.notes)}</textarea>
      </div>
      <div class="field form-full">
        <label for="f-tags">Etiquetas (#tags separadas por comas)</label>
        <input id="f-tags" value="${escapeHtml(ch.tags || "")}" placeholder="Ej: eliseo, flashback-1969, trama-sheriff" />
      </div>
      <div class="field form-full">
        <label for="f-snotes">Notas secretas del Narrador</label>
        <textarea id="f-snotes" rows="3" placeholder="Información oculta a los jugadores...">${escapeHtml(ch.secret_notes)}</textarea>
      </div>

      <div class="form-footer form-full">
        <button type="button" class="btn" id="btn-cancel-char">Cancelar</button>
        <button type="submit" class="btn btn-crimson">${isEdit ? "Guardar cambios" : "Crear ficha"}</button>
      </div>
    </form>`,
    {
      onMount: (root) => {
        renderDiscEditor(root);
        const portraitFile = root.querySelector("#f-portrait-file");
        const prevWrap = root.querySelector("#portrait-preview-wrap");
        const clearBtn = root.querySelector("#btn-clear-portrait");
        root.querySelector("#btn-upload-portrait").addEventListener("click", () => portraitFile.click());
        portraitFile.addEventListener("change", async () => {
          const file = portraitFile.files?.[0];
          if (!file) return;
          try {
            const dataUrl = await readImageAsDataUrl(file);
            const up = await ctx.api.uploadImage(file.name, dataUrl);
            portraitUrl = up.url;
            prevWrap.innerHTML = `<img src="${escapeHtml(portraitUrl)}" alt="Retrato" class="avatar-md" />`;
            clearBtn.classList.remove("hidden");
            ctx.showToast("Retrato cargado.", "success");
          } catch (err) {
            ctx.showToast(err.message, "error");
          } finally {
            portraitFile.value = "";
          }
        });
        clearBtn.addEventListener("click", () => {
          portraitUrl = "";
          prevWrap.innerHTML = `<div class="avatar-md avatar-placeholder">☽</div>`;
          clearBtn.classList.add("hidden");
        });
        root.querySelector("#btn-add-disc").addEventListener("click", () => {
          discRows.push({ name: "", level: 1 });
          renderDiscEditor(root);
        });
        root.querySelector("#btn-cancel-char").addEventListener("click", ctx.closeModal);

        // Sugerir reserva máxima V20/VDA20 al cambiar generación
        if (classic) {
          root.querySelector("#f-gen").addEventListener("change", (e) => {
            const suggested = V20_BLOOD_BY_GEN[e.target.value];
            if (suggested) root.querySelector("#f-bpoolmax").value = suggested;
          });
        }

        root.querySelector("#char-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const cleanDiscs = discRows
            .map((d) => ({ name: String(d.name || "").trim(), level: Math.max(1, Number(d.level) || 1) }))
            .filter((d) => d.name);

          const payload = {
            name: root.querySelector("#f-name").value.trim(),
            role: root.querySelector("#f-role").value,
            alias: root.querySelector("#f-alias").value.trim(),
            player_name: root.querySelector("#f-player").value.trim(),
            clan: root.querySelector("#f-clan").value.trim(),
            sect: root.querySelector("#f-sect").value.trim(),
            generation: root.querySelector("#f-gen").value.trim(),
            sire: root.querySelector("#f-sire").value.trim(),
            status: root.querySelector("#f-status").value,
            threat_level: root.querySelector("#f-threat").value,
            is_secret: root.querySelector("#f-secret").checked,
            concept: root.querySelector("#f-concept").value.trim(),
            health_max: Number(root.querySelector("#f-hmax").value) || 7,
            willpower_max: Number(root.querySelector("#f-wmax").value) || 6,
            humanity: Number(root.querySelector("#f-hum").value) || 7,
            quick_pool: Number(root.querySelector("#f-qpool").value) || 5,
            disciplines: cleanDiscs,
            ambition_desire: root.querySelector("#f-amb").value.trim(),
            touchstones: root.querySelector("#f-touch").value.trim(),
            motivations: root.querySelector("#f-motiv").value.trim(),
            notes: root.querySelector("#f-notes").value.trim(),
            secret_notes: root.querySelector("#f-snotes").value.trim(),
            tags: root.querySelector("#f-tags").value.trim(),
            portrait_url: portraitUrl,
          };
          if (edition === "V5") {
            payload.predator_type = root.querySelector("#f-pred").value.trim();
            payload.hunger = Number(root.querySelector("#f-hunger").value);
            payload.blood_potency = Number(root.querySelector("#f-bp").value);
            payload.general_difficulty = Number(root.querySelector("#f-gdiff").value) || 3;
            payload.stains = Number(root.querySelector("#f-stains").value) || 0;
          } else {
            payload.nature_demeanor = root.querySelector("#f-pred").value.trim();
            payload.blood_pool = Number(root.querySelector("#f-bpool").value) || 0;
            payload.blood_pool_max = Number(root.querySelector("#f-bpoolmax").value) || 10;
          }

          try {
            let savedChar = null;
            if (isEdit) {
              savedChar = await ctx.api.updateCharacter(ch.id, payload);
              ctx.showToast("Ficha actualizada.", "success");
            } else {
              savedChar = await ctx.api.createCharacter(ctx.state.activeChronicleId, payload);
              ctx.showToast("Ficha creada.", "success");
            }
            if (classic && savedChar) {
              const roadVal = root.querySelector("#f-road")?.value.trim();
              if (roadVal) {
                await ctx.api.patchTraits(savedChar.id, { road_name: roadVal });
              }
            }
            ctx.closeModal();
            await ctx.reloadOverview();
            ctx.renderActiveView();
          } catch (err) {
            ctx.showToast(err.message, "error");
          }
        });
      },
    },
  );
}

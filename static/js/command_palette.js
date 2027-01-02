// Paleta de comandos rápida (Ctrl + K)

import { getCharacters, getScenes, getKeyPoints, getDomains, getLocations } from "./state.js";
import { escapeHtml, roleLabel, parseTimeToMinutes, formatMinutesToTime } from "./utils.js";
import { openCharacterSheetModal } from "./views/sheet.js";
import { openKeyPointModal } from "./views/keypoints.js";
import { openLocationDetailModal } from "./views/locations.js";
import { openHuntingModal } from "./hunting.js";
import { openBeastCheckModal } from "./beast_checks.js";
import { openSurvivalModal } from "./survival_guide.js";
import { collectAllTags, openTagExplorerModal } from "./tags.js";
import { printPlayerDossier, printStorytellerScript } from "./export_md.js";
import { openItemsModal, openTrashModal, openChronicleStatsModal } from "./trash_stats.js";
import { openQuickNpcModal } from "./npc_templates.js";

let activePaletteEl = null;

export function closeCommandPalette() {
  if (activePaletteEl) {
    activePaletteEl.remove();
    activePaletteEl = null;
  }
}

export function isCommandPaletteOpen() {
  return Boolean(activePaletteEl);
}

function norm(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function openCommandPalette(ctx) {
  if (activePaletteEl) {
    closeCommandPalette();
    return;
  }
  const ov = ctx.state.overview;
  if (!ov) {
    ctx.showToast("Abre o crea una crónica primero.", "info");
    return;
  }

  const items = [];

  // Acciones rápidas
  items.push(
    { group: "Acciones", icon: "🎬", title: "Abrir Director de Escena (en vivo)", sub: "Vista compacta de mesa", keywords: "live activa dirigir", run: () => ctx.navigate("live_scene") },
    { group: "Acciones", icon: "🗺", title: "Ir al Mapa de Escenas", sub: "Diagrama no lineal de secuencia", keywords: "grafo flujo ramas", run: () => ctx.navigate("scene_map") },
    { group: "Acciones", icon: "☍", title: "Ir al Mapa de Relaciones", sub: "Linajes, vínculos y corte", keywords: "grafo", run: () => ctx.navigate("relations") },
    { group: "Acciones", icon: "⚄", title: "Abrir cajón de dados", sub: "Tirada rápida", keywords: "roll d10", run: () => ctx.openDiceDrawer() },
    { group: "Acciones", icon: "🩸", title: "Cazar y Resonancia", sub: "Tirada conectada a dominios", keywords: "sangre ansia presa", run: () => openHuntingModal(ctx) },
    { group: "Acciones", icon: "🩹", title: "Supervivencia, Curación y Diablerie", sub: "Despertar, fuego/sol, vitae (V)", keywords: "vitae curar fuego sol diablerie", run: () => openSurvivalModal(ctx) },
    { group: "Acciones", icon: "📰", title: "Rumores y Downtime", sub: "Habladurías y proyectos entre sesiones", keywords: "rumores noticias proyectos", run: () => ctx.navigate("rumors_downtime") },
    { group: "Acciones", icon: "🔥", title: "Frenesí / Rötschreck / Remordimiento", sub: "Tirada de la Bestia", keywords: "degeneracion bestia manchas", run: () => openBeastCheckModal(ctx) },
    { group: "Acciones", icon: "⚔", title: "Ir a Combate y Turnos", sub: "Iniciativa y rondas", keywords: "pelea", run: () => ctx.navigate("combat") },
    { group: "Acciones", icon: "📖", title: "Referencia y Disciplinas", sub: "Reglas rápidas y tiradas", keywords: "manual", run: () => ctx.navigate("reference") },
    { group: "Acciones", icon: "⏱", title: "Avanzar reloj +1 hora", sub: `Actual: ${ov.chronicle.night_time || "22:00"}`, keywords: "tiempo alba noche", run: async () => {
      const next = formatMinutesToTime(parseTimeToMinutes(ov.chronicle.night_time || "22:00") + 60);
      try {
        const up = await ctx.api.patchChronicleClock(ov.chronicle.id, { night_time: next });
        ctx.state.overview.chronicle = { ...ctx.state.overview.chronicle, ...up };
        ctx.updateNightClock();
        ctx.showToast(`Hora en juego: ${next}`, "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    }},
    { group: "Acciones", icon: "👁", title: ctx.state.hideSecrets ? "Mostrar secretos del Narrador" : "Ocultar secretos (Modo Pantalla)", sub: "Atajo: S", keywords: "pantalla spoilers", run: () => document.getElementById("btn-hide-secrets")?.click() },
    { group: "Acciones", icon: "📝", title: "Abrir Bloc de notas rápido", sub: "Atajo: N", keywords: "scratchpad apuntes", run: () => document.getElementById("btn-toggle-scratchpad")?.click() },
    { group: "Acciones", icon: "📕", title: "Generar Dossier PDF para jugadores", sub: "Sin spoilers ni secretos", keywords: "imprimir pdf resumen", run: () => {
      const ok = printPlayerDossier(ctx.state.overview);
      if (!ok) ctx.showToast("El navegador bloqueó la ventana de impresión.", "error");
    }},
    { group: "Acciones", icon: "📜", title: "Guion imprimible del Narrador (con secretos)", sub: "Todas las partidas, escenas y fichas PNJ", keywords: "guion st pdf imprimir secretos", run: () => {
      const ok = printStorytellerScript(ctx.state.overview);
      if (!ok) ctx.showToast("El navegador bloqueó la ventana de impresión.", "error");
    }},
    { group: "Acciones", icon: "🗝", title: "Objetos Clave y Reliquias", sub: "Registro con traspaso de portador", keywords: "reliquia artefacto item inventario", run: () => openItemsModal(ctx) },
    { group: "Acciones", icon: "🗑", title: "Papelera / Restaurar borrados", sub: "Deshacer eliminaciones accidentales", keywords: "deshacer recuperar papelera trash", run: () => openTrashModal(ctx) },
    { group: "Acciones", icon: "📊", title: "Estadísticas de la Crónica", sub: "Gráficos SVG de tiradas, clanes y PX", keywords: "stats graficos resumen metricas", run: () => openChronicleStatsModal(ctx) },
    { group: "Acciones", icon: "⏰", title: "Alertas nocturnas programadas", sub: "Configurar eventos en el reloj", keywords: "reloj alarma evento hora", run: () => document.getElementById("btn-night-clock")?.click() },
    { group: "Acciones", icon: "👥", title: "Generar grupo / escuadra entera", sub: "Varios PNJs relacionados en 1 clic", keywords: "escuadra coterie manada faccion masillas", run: () => openQuickNpcModal(ctx, { initialMode: "group" }) },
    { group: "Acciones", icon: "📍", title: "Ir a Lugares y Localizaciones", sub: "Fotos, sucesos, vampiros y escenas enlazadas", keywords: "lugares sitios refugios eliseo mapas", run: () => ctx.navigate("locations") },
  );

  if (ov.chronicle.spotlight?.active) {
    items.push({
      group: "Acciones",
      icon: "📺",
      title: "Quitar proyección activa de /mesa",
      sub: ov.chronicle.spotlight.title || "",
      keywords: "spotlight limpiar ocultar",
      run: async () => {
        try {
          const up = await ctx.api.patchSpotlight(ov.chronicle.id, { action: "clear" });
          ctx.state.overview.chronicle = { ...ctx.state.overview.chronicle, ...up };
          ctx.updateSpotlightPill();
          ctx.showToast("Proyección retirada de /mesa.", "info");
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      },
    });
  }

  for (const ch of getCharacters({ includeHidden: true })) {
    items.push({
      group: "Personajes",
      icon: ch.role === "pc" ? "☽" : ch.role === "antagonist" ? "⚔" : "👤",
      title: ch.name,
      sub: `${roleLabel(ch.role)} · ${ch.clan || "Sin clan"}${ch.is_secret ? " · Oculto" : ""}`,
      keywords: `${ch.alias || ""} ${ch.sect || ""} ${ch.concept || ""}`,
      run: () => openCharacterSheetModal(ctx, ch.id),
    });
  }

  for (const sc of getScenes({ includeHidden: true })) {
    items.push({
      group: "Escenas",
      icon: "❖",
      title: sc.title,
      sub: `Sesión ${sc.session_number} #${sc.scene_order || 1} · ${sc.status}${sc.location ? ` · ${sc.location}` : ""}`,
      keywords: `${sc.scene_type || ""} ${sc.summary || ""}`,
      run: () => ctx.openLiveScene(sc.id),
    });
  }

  for (const kp of getKeyPoints({ includeHidden: true })) {
    items.push({
      group: "Puntos Clave",
      icon: "✦",
      title: kp.title,
      sub: `${kp.category} · ${kp.visibility}`,
      keywords: kp.description || "",
      run: () => openKeyPointModal(ctx, kp),
    });
  }

  for (const dm of getDomains({ includeHidden: true })) {
    items.push({
      group: "Dominios",
      icon: "🏰",
      title: dm.name,
      sub: `${dm.domain_type} · Dif. Caza ${dm.hunting_difficulty}`,
      keywords: dm.controller_name || "",
      run: () => ctx.navigate("domains"),
    });
  }

  for (const loc of getLocations({ includeHidden: true })) {
    items.push({
      group: "Lugares",
      icon: "📍",
      title: loc.name,
      sub: `${loc.location_type || "Lugar"}${loc.address_area ? ` · ${loc.address_area}` : ""}`,
      keywords: `${loc.description || ""} ${loc.notable_events || ""} ${loc.tags || ""}`,
      run: () => openLocationDetailModal(ctx, loc.id),
    });
  }

  for (const en of ov.codex_entries || []) {
    items.push({
      group: "Códice",
      icon: "📚",
      title: en.title,
      sub: en.category,
      keywords: en.tags || "",
      run: () => ctx.navigate("codex"),
    });
  }

  for (const tg of collectAllTags(ov, ctx.state.hideSecrets)) {
    items.push({
      group: "Etiquetas",
      icon: "🏷",
      title: `#${tg.tag}`,
      sub: `${tg.count} elemento(s) etiquetado(s)`,
      keywords: `tag etiqueta ${tg.tag}`,
      run: () => openTagExplorerModal(ctx, tg.tag),
    });
  }

  const backdrop = document.createElement("div");
  backdrop.id = "cmd-palette-backdrop";
  backdrop.className = "cmd-palette-backdrop";
  backdrop.innerHTML = `
    <div class="cmd-palette-card" role="dialog" aria-modal="true" aria-label="Paleta de comandos">
      <input type="text" id="cmd-palette-input" class="cmd-palette-input" placeholder="Buscar PJ, PNJ, escena, punto clave o acción… (Esc para cerrar)" autocomplete="off" />
      <div id="cmd-palette-list" class="cmd-palette-list"></div>
      <div class="cmd-palette-foot">
        <span><kbd>↑</kbd><kbd>↓</kbd> mover · <kbd>Enter</kbd> ejecutar · <kbd>Esc</kbd> cerrar</span>
      </div>
    </div>`;
  document.body.appendChild(backdrop);
  activePaletteEl = backdrop;

  const inputEl = backdrop.querySelector("#cmd-palette-input");
  const listEl = backdrop.querySelector("#cmd-palette-list");
  let filtered = items.slice(0, 20);
  let activeIdx = 0;

  const renderList = () => {
    if (!filtered.length) {
      listEl.innerHTML = `<div class="muted" style="padding:18px;text-align:center;font-size:0.86rem">Sin resultados para «${escapeHtml(inputEl.value)}».</div>`;
      return;
    }
    listEl.innerHTML = filtered.map((it, i) => `
      <button type="button" class="cmd-palette-item ${i === activeIdx ? "active" : ""}" data-cmd-idx="${i}">
        <span class="cmd-item-icon">${it.icon}</span>
        <span class="cmd-item-main">
          <strong>${escapeHtml(it.title)}</strong>
          <span class="muted">${escapeHtml(it.sub || "")}</span>
        </span>
        <span class="badge">${escapeHtml(it.group)}</span>
      </button>`).join("");

    listEl.querySelectorAll("[data-cmd-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const chosen = filtered[Number(btn.dataset.cmdIdx)];
        closeCommandPalette();
        chosen?.run();
      });
    });

    const actBtn = listEl.querySelector(".cmd-palette-item.active");
    actBtn?.scrollIntoView({ block: "nearest" });
  };

  const applyFilter = () => {
    const q = norm(inputEl.value.trim());
    if (!q) {
      filtered = items.slice(0, 18);
    } else {
      filtered = items.filter((it) => norm(`${it.title} ${it.sub} ${it.group} ${it.keywords}`).includes(q)).slice(0, 24);
    }
    activeIdx = 0;
    renderList();
  };

  inputEl.addEventListener("input", applyFilter);
  inputEl.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      closeCommandPalette();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (filtered.length) {
        activeIdx = (activeIdx + 1) % filtered.length;
        renderList();
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (filtered.length) {
        activeIdx = (activeIdx - 1 + filtered.length) % filtered.length;
        renderList();
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      const chosen = filtered[activeIdx];
      if (chosen) {
        closeCommandPalette();
        chosen.run();
      }
    }
  });

  backdrop.addEventListener("mousedown", (e) => {
    if (e.target === backdrop) closeCommandPalette();
  });

  renderList();
  inputEl.focus();
}

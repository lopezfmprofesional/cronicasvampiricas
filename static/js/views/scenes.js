// Vista unificada jerárquica: Crónica -> Partida -> Sesión -> Escenas

import { getStories, getSessions, getScenes, getCharacters, getKeyPoints } from "../state.js";
import {
  STORY_STATUSES,
  SCENE_TYPES,
  SCENE_STATUSES,
  escapeHtml,
  slugClass,
  statusBadgeClass,
  renderWikiLinksHtml,
  readImageAsDataUrl,
} from "../utils.js";
import { openCharacterSheetModal } from "./sheet.js";
import { openSessionModal } from "./sessions.js";
import { openKeyPointModal } from "./keypoints.js";
import { openLocationDetailModal } from "./locations.js";
import {
  downloadTextFile,
  slugFilename,
  exportSessionMarkdown,
  exportChronicleMarkdown,
  printMarkdownPreview,
  printPlayerDossier,
  printStorytellerScript,
} from "../export_md.js";
import { openDistributeXpModal } from "../trash_stats.js";
import { exportSceneMarkdown, exportScenesMarkdown, openImportScenesMdModal } from "../md_io.js";
import { renderTagChips } from "../tags.js";

const viewFilter = { storyId: "", sessionId: "", status: "" };

function loadCollapsedSet(key) {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || "[]");
    return new Set(Array.isArray(raw) ? raw.map(Number) : []);
  } catch {
    return new Set();
  }
}

function saveCollapsedSet(key, set) {
  try {
    localStorage.setItem(key, JSON.stringify([...set]));
  } catch {
    // ignorar cuota
  }
}

const collapsedStories = loadCollapsedSet("vtm_collapsed_stories");
const collapsedSessions = loadCollapsedSet("vtm_collapsed_sessions");

function scenesForSession(sess, allScenes) {
  return allScenes
    .filter((sc) => (sc.session_id ? sc.session_id === sess.id : sc.session_number === sess.session_number))
    .sort((a, b) => (a.scene_order || 1) - (b.scene_order || 1));
}

function sessionsForStory(story, allSessions) {
  return allSessions
    .filter((sess) => sess.story_id === story.id)
    .sort((a, b) => (b.session_number || 1) - (a.session_number || 1) || b.id - a.id);
}

export function renderScenesView(container, ctx) {
  const allStories = getStories();
  const allSessions = getSessions();
  const allScenes = getScenes();
  const allKeyPoints = getKeyPoints();
  const kpsByScene = new Map();
  for (const kp of allKeyPoints) {
    if (!kp.scene_id) continue;
    if (!kpsByScene.has(kp.scene_id)) kpsByScene.set(kp.scene_id, []);
    kpsByScene.get(kp.scene_id).push(kp);
  }
  const storyMap = new Map(allStories.map((st) => [st.id, st]));
  const charMap = new Map(ctx.state.overview.characters.map((c) => [c.id, c]));
  const totalXp = (ctx.state.overview.sessions || []).reduce((sum, s) => sum + (Number(s.xp_awarded) || 0), 0);

  const visibleStories = allStories.filter((st) => {
    if (viewFilter.storyId && String(st.id) !== viewFilter.storyId) return false;
    return true;
  });

  const assignedSessionIds = new Set();
  const assignedSceneIds = new Set();
  for (const st of allStories) {
    for (const sess of sessionsForStory(st, allSessions)) {
      assignedSessionIds.add(sess.id);
    }
  }
  for (const sess of allSessions) {
    for (const sc of scenesForSession(sess, allScenes)) {
      assignedSceneIds.add(sc.id);
    }
  }

  const orphanSessions = allSessions
    .filter((sess) => !assignedSessionIds.has(sess.id))
    .filter(() => !viewFilter.storyId)
    .filter((sess) => !viewFilter.sessionId || String(sess.id) === viewFilter.sessionId);

  const orphanScenes = allScenes
    .filter((sc) => !assignedSceneIds.has(sc.id))
    .filter(() => !viewFilter.storyId && !viewFilter.sessionId)
    .filter((sc) => !viewFilter.status || sc.status === viewFilter.status)
    .sort((a, b) => (b.session_number || 1) - (a.session_number || 1) || (a.scene_order || 1) - (b.scene_order || 1));

  const renderSessionBlock = (sess) => {
    const linked = scenesForSession(sess, allScenes);
    const filteredScenes = viewFilter.status
      ? linked.filter((sc) => sc.status === viewFilter.status)
      : linked;
    const isCollapsed = collapsedSessions.has(sess.id);

    return `
      <article class="card session-card ${isCollapsed ? "is-collapsed" : ""}">
        <div class="session-card-header">
          <div style="min-width:0">
            <div class="badges" style="margin-bottom:4px">
              <button type="button" class="collapse-btn" data-toggle-session="${sess.id}" title="${isCollapsed ? "Desplegar sesión" : "Plegar sesión"}">${isCollapsed ? "▸" : "▾"}</button>
              <span class="badge badge-gold mono">Sesión ${sess.session_number}</span>
              <span class="badge">${linked.length} escena(s)</span>
              ${sess.xp_awarded ? `<span class="badge badge-emerald">+${sess.xp_awarded} PX</span>` : ""}
              ${sess.play_date ? `<span class="badge">📅 ${escapeHtml(sess.play_date)}</span>` : ""}
              ${sess.in_game_date ? `<span class="badge">☽ ${escapeHtml(sess.in_game_date)}</span>` : ""}
              ${sess.is_secret ? `<span class="badge badge-secret">Oculta</span>` : ""}
            </div>
            <h3 class="session-card-title">${escapeHtml(sess.title)}</h3>
          </div>
          <div class="card-actions" style="flex-wrap:wrap">
            <button class="btn btn-xs btn-crimson" data-add-scene-to="${sess.id}" title="Añadir escena a esta sesión">+ Escena</button>
            <button class="btn btn-xs btn-gold" data-dist-xp="${sess.id}" title="Repartir PX a la coterie desde esta sesión">⚡ Repartir PX</button>
            <button class="btn btn-xs" data-sess-md="${sess.id}" title="Exportar sesión a Markdown">📄 MD</button>
            <button class="icon-btn" data-edit-sess="${sess.id}" title="Editar sesión">✎</button>
            <button class="icon-btn" data-del-sess="${sess.id}" title="Eliminar sesión">🗑</button>
          </div>
        </div>

        ${isCollapsed ? "" : `
          ${sess.recap ? `<div class="scene-block" style="margin-top:8px"><div class="scene-block-label">En la noche anterior…</div><div>${renderWikiLinksHtml(sess.recap, ctx.state.overview, ctx.state.hideSecrets)}</div></div>` : ""}
          ${(sess.highlights || sess.next_hooks) ? `
            <div class="scene-sections" style="margin-top:8px">
              ${sess.highlights ? `<div class="scene-block"><div class="scene-block-label">Decisiones y momentos clave</div><div>${renderWikiLinksHtml(sess.highlights, ctx.state.overview, ctx.state.hideSecrets)}</div></div>` : ""}
              ${sess.next_hooks ? `<div class="scene-block"><div class="scene-block-label">Ganchos próxima sesión</div><div>${renderWikiLinksHtml(sess.next_hooks, ctx.state.overview, ctx.state.hideSecrets)}</div></div>` : ""}
            </div>` : ""}
          ${sess.xp_notes ? `<div class="muted" style="font-size:0.76rem;margin-top:6px"><strong>Detalle PX:</strong> ${escapeHtml(sess.xp_notes)}</div>` : ""}

          ${!ctx.state.hideSecrets && sess.secret_notes ? `
            <div class="secret-box">
              <div class="secret-box-title">Notas secretas de la sesión</div>
              <div>${renderWikiLinksHtml(sess.secret_notes, ctx.state.overview, ctx.state.hideSecrets)}</div>
            </div>` : ""}

          <div class="session-scenes">
            <div class="partida-scenes-label">
              <span>Escenas de la Sesión ${sess.session_number}</span>
              <span class="muted">${filteredScenes.length}${viewFilter.status ? ` de ${linked.length}` : ""}</span>
            </div>
            ${filteredScenes.length
              ? `<div class="scene-list">${filteredScenes.map((sc, idx) => renderSceneCard(sc, charMap, ctx.state.hideSecrets, {
                  canMoveUp: !viewFilter.status && idx > 0,
                  canMoveDown: !viewFilter.status && idx < filteredScenes.length - 1,
                  sessionId: sess.id,
                }, kpsByScene.get(sc.id) || [], ctx.state.overview)).join("")}</div>`
              : `<div class="partida-scenes-empty">
                   <span>${viewFilter.status ? "Ninguna escena coincide con el filtro de estado." : "Esta sesión todavía no tiene escenas."}</span>
                   <button class="btn btn-xs btn-gold" data-add-scene-to="${sess.id}">+ Añadir primera escena</button>
                 </div>`}
          </div>
        `}
      </article>`;
  };

  let bodyHtml = "";
  if (visibleStories.length === 0 && orphanSessions.length === 0 && orphanScenes.length === 0) {
    bodyHtml = `
      <div class="empty-state">
        <h3>Aún no hay partidas, sesiones ni escenas</h3>
        <p>La estructura es: <strong>Crónica → Partida → Sesión → Escenas</strong>.</p>
        <div style="display:flex;gap:8px;justify-content:center;margin-top:12px;flex-wrap:wrap">
          <button class="btn btn-crimson" id="empty-new-story">+ Primera partida</button>
          <button class="btn btn-gold" id="empty-new-session">+ Nueva sesión</button>
          <button class="btn" id="empty-new-scene">+ Nueva escena</button>
        </div>
      </div>`;
  } else {
    bodyHtml = visibleStories.map((st) => {
      const stSessions = sessionsForStory(st, allSessions);
      const filteredSessions = viewFilter.sessionId
        ? stSessions.filter((s) => String(s.id) === viewFilter.sessionId)
        : stSessions;
      const stSceneCount = stSessions.reduce((acc, s) => acc + scenesForSession(s, allScenes).length, 0);
      const stXp = stSessions.reduce((acc, s) => acc + (Number(s.xp_awarded) || 0), 0);
      const isStCollapsed = collapsedStories.has(st.id);

      return `
        <section class="card story-card ${isStCollapsed ? "is-collapsed" : ""}">
          <div class="story-header">
            <div style="min-width:0">
              <div class="badges" style="margin-bottom:5px">
                <button type="button" class="collapse-btn" data-toggle-story="${st.id}" title="${isStCollapsed ? "Desplegar partida" : "Plegar partida"}">${isStCollapsed ? "▸" : "▾"}</button>
                <span class="badge badge-crimson mono">Partida ${st.story_number}</span>
                <span class="badge ${statusBadgeClass(st.status)}">${escapeHtml(st.status || "En curso")}</span>
                <span class="badge">${stSessions.length} sesión(es)</span>
                <span class="badge">${stSceneCount} escena(s)</span>
                ${stXp ? `<span class="badge badge-emerald">${stXp} PX</span>` : ""}
                ${st.is_secret ? `<span class="badge badge-secret">Oculta</span>` : ""}
              </div>
              <h2 class="story-title">${escapeHtml(st.title)}</h2>
            </div>
            <div class="card-actions" style="flex-wrap:wrap">
              <button class="btn btn-xs btn-gold" data-add-session-to="${st.id}" title="Añadir sesión dentro de esta partida">+ Sesión</button>
              <button class="btn btn-xs" data-story-script="${st.id}" title="Imprimir Guion del Narrador (con secretos) de esta partida">📜 Guion ST</button>
              <button class="icon-btn" data-edit-story="${st.id}" title="Editar partida">✎</button>
              <button class="icon-btn" data-del-story="${st.id}" title="Eliminar partida">🗑</button>
            </div>
          </div>

          ${isStCollapsed ? "" : `
            ${st.synopsis ? `<p class="soft" style="font-size:0.88rem;margin:8px 0 0">${escapeHtml(st.synopsis)}</p>` : ""}
            ${st.themes ? `<div class="muted" style="font-size:0.78rem;margin-top:5px"><strong>Temas:</strong> ${escapeHtml(st.themes)}</div>` : ""}
            ${st.notes ? `<div class="muted" style="font-size:0.78rem;margin-top:4px;white-space:pre-line">${escapeHtml(st.notes)}</div>` : ""}
            ${!ctx.state.hideSecrets && st.secret_notes ? `
              <div class="secret-box">
                <div class="secret-box-title">Notas secretas de la partida</div>
                <div style="white-space:pre-line">${escapeHtml(st.secret_notes)}</div>
              </div>` : ""}

            <div class="story-sessions">
              <div class="partida-scenes-label">
                <span>Sesiones de la Partida ${st.story_number}</span>
                <span class="muted">${filteredSessions.length}${viewFilter.sessionId ? ` de ${stSessions.length}` : ""}</span>
              </div>
              ${filteredSessions.length
                ? `<div style="display:flex;flex-direction:column;gap:14px">${filteredSessions.map(renderSessionBlock).join("")}</div>`
                : `<div class="partida-scenes-empty">
                     <span>${viewFilter.sessionId ? "La sesión filtrada no pertenece a esta partida." : "Esta partida todavía no tiene sesiones."}</span>
                     <button class="btn btn-xs btn-gold" data-add-session-to="${st.id}">+ Añadir primera sesión</button>
                   </div>`}
            </div>
          `}
        </section>`;
    }).join("");

    if (orphanSessions.length > 0) {
      bodyHtml += `
        <section class="session-group" style="margin-top:16px">
          <div class="session-title">
            <span>Sesiones sin partida asignada</span>
            <span class="badge badge-amber">${orphanSessions.length}</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:14px">
            ${orphanSessions.map(renderSessionBlock).join("")}
          </div>
        </section>`;
    }

    if (orphanScenes.length > 0) {
      bodyHtml += `
        <section class="session-group" style="margin-top:16px">
          <div class="session-title">
            <span>Escenas sin sesión asignada</span>
            <span class="badge badge-amber">${orphanScenes.length}</span>
          </div>
          <div class="scene-list">
            ${orphanScenes.map((sc) => renderSceneCard(sc, charMap, ctx.state.hideSecrets, null, kpsByScene.get(sc.id) || [], ctx.state.overview)).join("")}
          </div>
        </section>`;
    }
  }

  container.innerHTML = `
    <div class="view-header">
      <div>
        <h1>Partidas, Sesiones y Escenas</h1>
        <div class="view-header-sub">
          Crónica → <strong>${allStories.length} partida(s)</strong> → <strong>${allSessions.length} sesión(es)</strong> → <strong>${allScenes.length} escena(s)</strong> · <strong class="text-gold">${totalXp} PX</strong> otorgados.
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-sm" id="btn-open-scene-map" title="Ver diagrama de flujo no lineal de escenas">🗺 Mapa de Escenas</button>
        <button class="btn btn-sm" id="btn-export-scenes-md" title="Exportar escenas visibles a Markdown">📤 Escenas MD</button>
        <button class="btn btn-sm" id="btn-import-scenes-md" title="Importar escenas desde archivo o plantilla Markdown">📥 Importar Escenas MD</button>
        <button class="btn btn-sm" id="btn-dossier-pj" title="Generar dossier PDF para jugadores (sin secretos)">📕 Dossier PJ</button>
        <button class="btn btn-sm" id="btn-storyteller-script" title="Imprimir Guion completo del Narrador (con secretos)">📜 Guion ST</button>
        <button class="btn btn-sm" id="btn-export-chron-md" title="Exportar resumen completo en Markdown">📄 Crónica MD</button>
        <button class="btn btn-sm" id="btn-print-chron" title="Vista imprimible / PDF">🖨 Imprimir</button>
        <button class="btn btn-crimson" id="btn-new-story">+ Nueva partida</button>
        <button class="btn btn-gold" id="btn-new-session">+ Nueva sesión</button>
        <button class="btn" id="btn-new-scene">+ Nueva escena</button>
      </div>
    </div>

    <div class="toolbar">
      <select id="sf-story">
        <option value="">Todas las partidas</option>
        ${allStories.map((st) => `<option value="${st.id}" ${viewFilter.storyId === String(st.id) ? "selected" : ""}>Partida ${st.story_number}: ${escapeHtml(st.title)}</option>`).join("")}
      </select>
      <select id="sf-session">
        <option value="">Todas las sesiones</option>
        ${allSessions.map((sess) => {
          const st = sess.story_id ? storyMap.get(sess.story_id) : null;
          const prefix = st ? `P${st.story_number} · ` : "";
          return `<option value="${sess.id}" ${viewFilter.sessionId === String(sess.id) ? "selected" : ""}>${prefix}Sesión ${sess.session_number}: ${escapeHtml(sess.title)}</option>`;
        }).join("")}
      </select>
      <select id="sf-status">
        <option value="">Todos los estados de escena</option>
        ${SCENE_STATUSES.map((st) => `<option value="${st}" ${viewFilter.status === st ? "selected" : ""}>${st}</option>`).join("")}
      </select>
      <button class="btn btn-sm btn-ghost" id="sf-clear">Limpiar</button>
      <button class="btn btn-sm btn-ghost" id="sf-toggle-all" title="Plegar o desplegar todas las partidas y sesiones">⇕ Plegar / Desplegar todo</button>
    </div>

    <div style="display:flex;flex-direction:column;gap:20px">${bodyHtml}</div>
  `;

  container.querySelector("#btn-new-story")?.addEventListener("click", () => openStoryModal(ctx, null));
  container.querySelector("#empty-new-story")?.addEventListener("click", () => openStoryModal(ctx, null));
  container.querySelector("#btn-new-session")?.addEventListener("click", () => openSessionModal(ctx, null, viewFilter.storyId ? Number(viewFilter.storyId) : null));
  container.querySelector("#empty-new-session")?.addEventListener("click", () => openSessionModal(ctx, null, null));
  container.querySelector("#btn-new-scene")?.addEventListener("click", () => openSceneModal(ctx, null, viewFilter.sessionId ? Number(viewFilter.sessionId) : null));
  container.querySelector("#empty-new-scene")?.addEventListener("click", () => openSceneModal(ctx, null, null));

  container.querySelector("#btn-open-scene-map")?.addEventListener("click", () => ctx.navigate("scene_map"));
  container.querySelector("#btn-export-scenes-md")?.addEventListener("click", () => {
    const scenesToExport = allScenes.filter((sc) => {
      if (ctx.state.hideSecrets && sc.is_secret) return false;
      if (viewFilter.sessionId) {
        const targetSess = allSessions.find((s) => String(s.id) === viewFilter.sessionId);
        const matches = targetSess
          ? (sc.session_id ? sc.session_id === targetSess.id : sc.session_number === targetSess.session_number)
          : String(sc.session_id) === viewFilter.sessionId;
        if (!matches) return false;
      }
      if (viewFilter.storyId) {
        const inStory = allSessions.some(
          (s) => String(s.story_id) === viewFilter.storyId
            && (sc.session_id ? sc.session_id === s.id : sc.session_number === s.session_number),
        );
        if (!inStory) return false;
      }
      if (viewFilter.status && sc.status !== viewFilter.status) return false;
      return true;
    });
    if (!scenesToExport.length) {
      ctx.showToast("No hay escenas visibles para exportar.", "error");
      return;
    }
    const md = exportScenesMarkdown(scenesToExport, charMap, ctx.state.hideSecrets, ctx.state.overview?.scene_links || []);
    const chronSlug = slugFilename(ctx.state.overview?.chronicle?.title, "cronica");
    downloadTextFile(`escenas-${chronSlug}.md`, md);
    ctx.showToast(`${scenesToExport.length} escena(s) exportada(s) a Markdown.`, "success");
  });

  container.querySelector("#btn-dossier-pj")?.addEventListener("click", () => {
    const ok = printPlayerDossier(ctx.state.overview);
    if (!ok) ctx.showToast("El navegador bloqueó la ventana de impresión.", "error");
  });

  container.querySelector("#btn-storyteller-script")?.addEventListener("click", () => {
    const ok = printStorytellerScript(ctx.state.overview, viewFilter.storyId ? Number(viewFilter.storyId) : null);
    if (!ok) ctx.showToast("El navegador bloqueó la ventana de impresión.", "error");
  });

  container.querySelector("#btn-import-scenes-md")?.addEventListener("click", () => {
    let defaultSess = viewFilter.sessionId ? Number(viewFilter.sessionId) : null;
    if (!defaultSess && viewFilter.storyId) {
      const firstInStory = allSessions.find((s) => String(s.story_id) === viewFilter.storyId);
      if (firstInStory) defaultSess = firstInStory.id;
    }
    openImportScenesMdModal(ctx, { defaultSessionId: defaultSess });
  });

  container.querySelector("#btn-export-chron-md")?.addEventListener("click", () => {
    const md = exportChronicleMarkdown(ctx.state.overview, ctx.state.hideSecrets);
    const fname = `${slugFilename(ctx.state.overview.chronicle.title, "cronica")}.md`;
    downloadTextFile(fname, md);
    ctx.showToast("Resumen de crónica exportado a Markdown.", "success");
  });

  container.querySelector("#btn-print-chron")?.addEventListener("click", () => {
    const md = exportChronicleMarkdown(ctx.state.overview, ctx.state.hideSecrets);
    const ok = printMarkdownPreview(ctx.state.overview.chronicle.title, md);
    if (!ok) ctx.showToast("El navegador bloqueó la ventana de impresión.", "error");
  });

  container.querySelector("#sf-story").addEventListener("change", (e) => {
    viewFilter.storyId = e.target.value;
    renderScenesView(container, ctx);
  });
  container.querySelector("#sf-session").addEventListener("change", (e) => {
    viewFilter.sessionId = e.target.value;
    renderScenesView(container, ctx);
  });
  container.querySelector("#sf-status").addEventListener("change", (e) => {
    viewFilter.status = e.target.value;
    renderScenesView(container, ctx);
  });
  container.querySelector("#sf-clear").addEventListener("click", () => {
    viewFilter.storyId = "";
    viewFilter.sessionId = "";
    viewFilter.status = "";
    renderScenesView(container, ctx);
  });

  container.querySelector("#sf-toggle-all")?.addEventListener("click", () => {
    const anyExpanded = allStories.some((st) => !collapsedStories.has(st.id))
      || allSessions.some((s) => !collapsedSessions.has(s.id));
    if (anyExpanded) {
      allStories.forEach((st) => collapsedStories.add(st.id));
      allSessions.forEach((s) => collapsedSessions.add(s.id));
    } else {
      allStories.forEach((st) => collapsedStories.delete(st.id));
      allSessions.forEach((s) => collapsedSessions.delete(s.id));
    }
    saveCollapsedSet("vtm_collapsed_stories", collapsedStories);
    saveCollapsedSet("vtm_collapsed_sessions", collapsedSessions);
    renderScenesView(container, ctx);
  });

  container.querySelectorAll("[data-toggle-story]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = Number(btn.dataset.toggleStory);
      if (collapsedStories.has(id)) collapsedStories.delete(id);
      else collapsedStories.add(id);
      saveCollapsedSet("vtm_collapsed_stories", collapsedStories);
      renderScenesView(container, ctx);
    });
  });

  container.querySelectorAll("[data-toggle-session]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = Number(btn.dataset.toggleSession);
      if (collapsedSessions.has(id)) collapsedSessions.delete(id);
      else collapsedSessions.add(id);
      saveCollapsedSet("vtm_collapsed_sessions", collapsedSessions);
      renderScenesView(container, ctx);
    });
  });

  const moveSceneInSession = async (sceneId, sessionId, direction) => {
    const sess = allSessions.find((s) => s.id === sessionId);
    if (!sess) return;
    const ordered = scenesForSession(sess, ctx.state.overview.scenes || []);
    const idx = ordered.findIndex((s) => s.id === sceneId);
    const swapIdx = idx + direction;
    if (idx < 0 || swapIdx < 0 || swapIdx >= ordered.length) return;
    const tmp = ordered[idx];
    ordered[idx] = ordered[swapIdx];
    ordered[swapIdx] = tmp;
    try {
      for (let i = 0; i < ordered.length; i++) {
        const desiredOrder = i + 1;
        if ((ordered[i].scene_order || 1) !== desiredOrder) {
          await ctx.api.updateScene(ordered[i].id, { scene_order: desiredOrder });
        }
      }
      await ctx.reloadOverview();
      renderScenesView(container, ctx);
    } catch (err) {
      ctx.showToast(err.message, "error");
    }
  };
  container.querySelectorAll("[data-move-scene-up]").forEach((btn) => {
    btn.addEventListener("click", () =>
      moveSceneInSession(Number(btn.dataset.moveSceneUp), Number(btn.dataset.sessId), -1));
  });
  container.querySelectorAll("[data-move-scene-down]").forEach((btn) => {
    btn.addEventListener("click", () =>
      moveSceneInSession(Number(btn.dataset.moveSceneDown), Number(btn.dataset.sessId), 1));
  });

  // Acciones de Partida (stories)
  container.querySelectorAll("[data-add-session-to]").forEach((btn) => {
    btn.addEventListener("click", () => openSessionModal(ctx, null, Number(btn.dataset.addSessionTo)));
  });
  container.querySelectorAll("[data-story-script]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const ok = printStorytellerScript(ctx.state.overview, Number(btn.dataset.storyScript));
      if (!ok) ctx.showToast("El navegador bloqueó la ventana de impresión.", "error");
    });
  });
  container.querySelectorAll("[data-edit-story]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const st = ctx.state.overview.stories.find((x) => x.id === Number(btn.dataset.editStory));
      if (st) openStoryModal(ctx, st);
    });
  });
  container.querySelectorAll("[data-del-story]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const st = ctx.state.overview.stories.find((x) => x.id === Number(btn.dataset.delStory));
      if (!st) return;
      if (!confirm(`¿Eliminar la Partida ${st.story_number} («${st.title}»)? Sus sesiones quedarán sin partida asignada.`)) return;
      try {
        await ctx.api.deleteStory(st.id);
        if (viewFilter.storyId === String(st.id)) viewFilter.storyId = "";
        await ctx.reloadOverview();
        ctx.renderActiveView();
        ctx.showToast("Partida eliminada.", "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });

  // Acciones de Sesión (sessions)
  container.querySelectorAll("[data-add-scene-to]").forEach((btn) => {
    btn.addEventListener("click", () => openSceneModal(ctx, null, Number(btn.dataset.addSceneTo)));
  });
  container.querySelectorAll("[data-dist-xp]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sess = ctx.state.overview.sessions.find((s) => s.id === Number(btn.dataset.distXp));
      if (sess) openDistributeXpModal(ctx, sess);
    });
  });
  container.querySelectorAll("[data-sess-md]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sess = ctx.state.overview.sessions.find((s) => s.id === Number(btn.dataset.sessMd));
      if (!sess) return;
      const st = sess.story_id ? storyMap.get(sess.story_id) : null;
      const md = exportSessionMarkdown(sess, ctx.state.overview.scenes, ctx.state.hideSecrets, st);
      downloadTextFile(`sesion-${sess.session_number}-${slugFilename(sess.title)}.md`, md);
      ctx.showToast(`Sesión ${sess.session_number} exportada.`, "success");
    });
  });
  container.querySelectorAll("[data-edit-sess]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sess = ctx.state.overview.sessions.find((s) => s.id === Number(btn.dataset.editSess));
      if (sess) openSessionModal(ctx, sess);
    });
  });
  container.querySelectorAll("[data-del-sess]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const sess = ctx.state.overview.sessions.find((s) => s.id === Number(btn.dataset.delSess));
      if (!sess) return;
      if (!confirm(`¿Eliminar la Sesión ${sess.session_number} («${sess.title}»)? Sus escenas quedarán sin sesión asignada.`)) return;
      try {
        await ctx.api.deleteSession(sess.id);
        if (viewFilter.sessionId === String(sess.id)) viewFilter.sessionId = "";
        await ctx.reloadOverview();
        ctx.renderActiveView();
        ctx.showToast("Sesión eliminada.", "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });

  // Acciones de Escena (scenes)
  container.querySelectorAll("[data-live-scene]").forEach((btn) => {
    btn.addEventListener("click", () => ctx.openLiveScene(Number(btn.dataset.liveScene)));
  });
  container.querySelectorAll("[data-spot-scene]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const sc = ctx.state.overview.scenes.find((s) => s.id === Number(btn.dataset.spotScene));
      if (!sc) return;
      try {
        const up = await ctx.api.patchSpotlight(ctx.state.activeChronicleId, {
          kind: "scene",
          title: sc.title,
          subtitle: sc.location || `Sesión ${sc.session_number}`,
          caption: sc.mood_sensory || "",
          image_url: sc.image_url || "",
        });
        ctx.state.overview.chronicle = { ...ctx.state.overview.chronicle, ...up };
        ctx.updateSpotlightPill();
        ctx.showToast(`Escena «${sc.title}» proyectada en /mesa.`, "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });
  container.querySelectorAll("[data-export-scene-md]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sc = ctx.state.overview.scenes.find((s) => s.id === Number(btn.dataset.exportSceneMd));
      if (!sc) return;
      const allMap = new Map((ctx.state.overview.scenes || []).map((s) => [s.id, s]));
      const md = exportSceneMarkdown(sc, charMap, ctx.state.hideSecrets, {
        sceneLinks: ctx.state.overview.scene_links || [],
        sceneMap: allMap,
      });
      downloadTextFile(`escena-${sc.scene_order || 1}-${slugFilename(sc.title)}.md`, md);
      ctx.showToast(`Escena «${sc.title}» exportada a Markdown.`, "success");
    });
  });
  container.querySelectorAll("[data-edit-scene]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sc = ctx.state.overview.scenes.find((s) => s.id === Number(btn.dataset.editScene));
      if (sc) openSceneModal(ctx, sc);
    });
  });
  container.querySelectorAll("[data-scene-status]").forEach((sel) => {
    sel.addEventListener("change", async () => {
      const id = Number(sel.dataset.sceneStatus);
      try {
        await ctx.api.updateScene(id, { status: sel.value });
        await ctx.reloadOverview();
        ctx.renderActiveView();
        ctx.showToast(`Estado actualizado a “${sel.value}”.`, "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });
  container.querySelectorAll("[data-roll-scene]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sc = ctx.state.overview.scenes.find((s) => s.id === Number(btn.dataset.rollScene));
      if (!sc) return;
      ctx.openDiceDrawer({ sceneId: String(sc.id), label: `Escena: ${sc.title}` });
    });
  });
  container.querySelectorAll("[data-open-sheet]").forEach((btn) => {
    btn.addEventListener("click", () => openCharacterSheetModal(ctx, Number(btn.dataset.openSheet)));
  });
  container.querySelectorAll("[data-wiki-char]").forEach((btn) => {
    btn.addEventListener("click", () => openCharacterSheetModal(ctx, Number(btn.dataset.wikiChar)));
  });
  container.querySelectorAll("[data-wiki-codex]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const en = (ctx.state.overview.codex_entries || []).find((e) => e.id === Number(btn.dataset.wikiCodex));
      if (!en) return;
      ctx.openModal(en.title, `
        <div class="badges" style="margin-bottom:8px">
          <span class="badge badge-gold">${escapeHtml(en.category)}</span>
          ${en.tags ? `<span class="badge">${escapeHtml(en.tags)}</span>` : ""}
        </div>
        ${en.image_url ? `<img src="${escapeHtml(en.image_url)}" alt="${escapeHtml(en.title)}" style="max-width:100%;max-height:260px;object-fit:contain;border-radius:6px;margin-bottom:10px" />` : ""}
        <div style="white-space:pre-line;font-size:0.9rem">${escapeHtml(en.content || "")}</div>`);
    });
  });
  container.querySelectorAll("[data-wiki-domain]").forEach((btn) => {
    btn.addEventListener("click", () => ctx.navigate("domains"));
  });
  container.querySelectorAll("[data-open-location], [data-wiki-location]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = Number(btn.dataset.openLocation || btn.dataset.wikiLocation);
      if (id) openLocationDetailModal(ctx, id);
    });
  });
  container.querySelectorAll("[data-open-kp]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const kp = (ctx.state.overview.key_points || []).find((k) => k.id === Number(btn.dataset.openKp));
      if (kp) openKeyPointModal(ctx, kp);
    });
  });
  container.querySelectorAll("[data-add-kp-scene]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sc = (ctx.state.overview.scenes || []).find((s) => s.id === Number(btn.dataset.addKpScene));
      if (!sc) return;
      openKeyPointModal(ctx, {
        scene_id: sc.id,
        category: "Pista",
        visibility: "Oculto",
        importance: "Media",
        title: "",
        description: "",
        character_ids: [...(sc.character_ids || [])],
        boon_type: "Menor",
        boon_status: "Pendiente",
        boon_debtor: "",
        boon_creditor: "",
      });
    });
  });
  container.querySelectorAll("[data-del-scene]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const sc = ctx.state.overview.scenes.find((s) => s.id === Number(btn.dataset.delScene));
      if (!sc) return;
      if (!confirm(`¿Eliminar la escena “${sc.title}”?`)) return;
      try {
        await ctx.api.deleteScene(sc.id);
        await ctx.reloadOverview();
        ctx.renderActiveView();
        ctx.showToast("Escena eliminada.", "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });
}

export function openStoryModal(ctx, existing = null) {
  const isEdit = Boolean(existing);
  const allStories = ctx.state.overview?.stories || [];
  const nextNum = allStories.reduce((m, s) => Math.max(m, s.story_number || 0), 0) + 1;
  const st = existing || {
    story_number: nextNum,
    title: "",
    status: "En curso",
    synopsis: "",
    themes: "",
    notes: "",
    is_secret: false,
    secret_notes: "",
  };

  ctx.openModal(isEdit ? `Editar Partida ${st.story_number}` : "Nueva Partida", `
    <form id="story-form" class="form-grid">
      <div class="field">
        <label for="st-num">Número de partida</label>
        <input id="st-num" type="number" min="1" value="${st.story_number || 1}" />
      </div>
      <div class="field">
        <label for="st-status">Estado</label>
        <select id="st-status">
          ${STORY_STATUSES.map((s) => `<option value="${s}" ${st.status === s ? "selected" : ""}>${s}</option>`).join("")}
        </select>
      </div>
      <div class="field form-full">
        <label for="st-title">Título de la partida *</label>
        <input id="st-title" required value="${escapeHtml(st.title)}" placeholder="Ej: Sangre en el Retiro" />
      </div>
      <div class="field form-full">
        <label for="st-synopsis">Sinopsis / Arco principal</label>
        <textarea id="st-synopsis" rows="3" placeholder="Objetivo central y antagonistas de esta partida...">${escapeHtml(st.synopsis)}</textarea>
      </div>
      <div class="field form-full">
        <label for="st-themes">Temas / Tono</label>
        <input id="st-themes" value="${escapeHtml(st.themes)}" placeholder="Ej: Intriga de corte, traición, horror personal" />
      </div>
      <div class="field form-full">
        <label for="st-notes">Notas públicas</label>
        <textarea id="st-notes" rows="2">${escapeHtml(st.notes)}</textarea>
      </div>
      <div class="field form-full">
        <label class="checkbox-row">
          <input type="checkbox" id="st-secret" ${st.is_secret ? "checked" : ""} />
          <span>Ocultar partida en Modo Pantalla</span>
        </label>
      </div>
      <div class="field form-full">
        <label for="st-snotes">Notas secretas del Narrador</label>
        <textarea id="st-snotes" rows="2">${escapeHtml(st.secret_notes)}</textarea>
      </div>
      <div class="form-footer form-full">
        <button type="button" class="btn" id="st-cancel">Cancelar</button>
        <button type="submit" class="btn btn-crimson">${isEdit ? "Guardar cambios" : "Crear partida"}</button>
      </div>
    </form>`, {
    onMount: (root) => {
      root.querySelector("#st-cancel").addEventListener("click", ctx.closeModal);
      root.querySelector("#story-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = {
          story_number: Number(root.querySelector("#st-num").value) || 1,
          status: root.querySelector("#st-status").value,
          title: root.querySelector("#st-title").value.trim(),
          synopsis: root.querySelector("#st-synopsis").value.trim(),
          themes: root.querySelector("#st-themes").value.trim(),
          notes: root.querySelector("#st-notes").value.trim(),
          is_secret: root.querySelector("#st-secret").checked,
          secret_notes: root.querySelector("#st-snotes").value.trim(),
        };
        try {
          if (isEdit) {
            await ctx.api.updateStory(st.id, payload);
            ctx.showToast("Partida actualizada.", "success");
          } else {
            await ctx.api.createStory(ctx.state.activeChronicleId, payload);
            ctx.showToast("Partida creada.", "success");
          }
          ctx.closeModal();
          await ctx.reloadOverview();
          ctx.renderActiveView();
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    },
  });
}

function renderSceneCard(sc, charMap, hideSecrets, reorder = null, linkedKps = [], overview = null) {
  const tags = (sc.character_ids || [])
    .map((id) => charMap.get(id))
    .filter((c) => c && (!hideSecrets || !c.is_secret))
    .map((c) => `<button type="button" class="badge badge-click ${c.role === "pc" ? "badge-gold" : c.role === "antagonist" ? "badge-crimson" : "badge-violet"}" data-open-sheet="${c.id}" title="Abrir hoja de ${escapeHtml(c.name)}">${escapeHtml(c.name)}</button>`)
    .join("");

  const kpChipClass = (kp) => {
    if (kp.is_secret || kp.category === "Ruptura de Mascarada") return "badge-crimson";
    if (kp.visibility === "Revelado") return "badge-gold";
    if (kp.visibility === "Sospechado") return "badge-violet";
    return "";
  };

  const kpsHtml = `
    <div class="scene-kps-strip">
      <span class="scene-kps-label">✦ Puntos clave:</span>
      ${linkedKps.map((kp) => `
        <button type="button" class="badge badge-click kp-link-chip ${kpChipClass(kp)}" data-open-kp="${kp.id}" title="${escapeHtml(kp.category)} · ${escapeHtml(kp.visibility)}${kp.description ? ` — ${escapeHtml(kp.description.slice(0, 120))}` : ""}">
          ✦ ${escapeHtml(kp.title)} <span class="kp-link-vis">(${escapeHtml(kp.visibility)})</span>
        </button>`).join("")}
      <button type="button" class="btn btn-xs btn-ghost" data-add-kp-scene="${sc.id}" title="Añadir un punto clave vinculado a esta escena">+ ✦</button>
    </div>`;

  const reorderBtns = reorder ? `
    <button type="button" class="icon-btn" data-move-scene-up="${sc.id}" data-sess-id="${reorder.sessionId}" ${reorder.canMoveUp ? "" : "disabled"} title="Subir escena" style="width:24px;height:24px;font-size:0.7rem">▲</button>
    <button type="button" class="icon-btn" data-move-scene-down="${sc.id}" data-sess-id="${reorder.sessionId}" ${reorder.canMoveDown ? "" : "disabled"} title="Bajar escena" style="width:24px;height:24px;font-size:0.7rem">▼</button>
  ` : "";

  return `
    <article class="card scene-card status-${slugClass(sc.status)}">
      <div class="card-header">
        <div>
          <div class="badges" style="margin-bottom:5px">
            <span class="badge mono">#${sc.scene_order || 1}</span>
            <span class="badge ${statusBadgeClass(sc.status)}">${escapeHtml(sc.status)}</span>
            <span class="badge">${escapeHtml(sc.scene_type)}</span>
            ${sc.is_secret ? `<span class="badge badge-secret">Oculta</span>` : ""}
          </div>
          <h3>${escapeHtml(sc.title)}</h3>
          ${(() => {
            const linkedLoc = sc.location_id
              ? (overview?.locations || []).find((l) => l.id === Number(sc.location_id) && (!hideSecrets || !l.is_secret))
              : null;
            if (linkedLoc) {
              return `<div class="muted" style="font-size:0.82rem;display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                <button type="button" class="badge badge-click badge-gold" data-open-location="${linkedLoc.id}" title="Ver ficha del lugar">📍 ${escapeHtml(linkedLoc.name)}</button>
                ${sc.location && sc.location !== linkedLoc.name ? `<span>${escapeHtml(sc.location)}</span>` : ""}
              </div>`;
            }
            return sc.location ? `<div class="muted" style="font-size:0.82rem">⌖ ${escapeHtml(sc.location)}</div>` : "";
          })()}
        </div>
        <div class="card-actions">
          ${reorderBtns}
          <select data-scene-status="${sc.id}" style="background:var(--bg-input);border:1px solid var(--border-strong);color:var(--text);border-radius:6px;padding:3px 6px;font-size:0.78rem">
            ${SCENE_STATUSES.map((st) => `<option value="${st}" ${sc.status === st ? "selected" : ""}>${st}</option>`).join("")}
          </select>
          <button class="btn btn-xs btn-crimson" data-roll-scene="${sc.id}" title="Tirar para esta escena">⚄</button>
          <button class="icon-btn" data-live-scene="${sc.id}" title="Abrir en Director de Escena en vivo">🎬</button>
          <button class="icon-btn" data-spot-scene="${sc.id}" title="Proyectar escena en /mesa">📺</button>
          <button class="icon-btn" data-export-scene-md="${sc.id}" title="Exportar esta escena a Markdown">📄</button>
          <button class="icon-btn" data-edit-scene="${sc.id}" title="Editar">✎</button>
          <button class="icon-btn" data-del-scene="${sc.id}" title="Eliminar">🗑</button>
        </div>
      </div>

      ${sc.mood_sensory ? `<p class="soft" style="font-style:italic;font-size:0.85rem;margin-bottom:8px">“${renderWikiLinksHtml(sc.mood_sensory, overview, hideSecrets)}”</p>` : ""}

      <div class="scene-sections">
        ${sc.objectives ? `<div class="scene-block"><div class="scene-block-label">Objetivos</div>${renderWikiLinksHtml(sc.objectives, overview, hideSecrets)}</div>` : ""}
        ${sc.complications ? `<div class="scene-block"><div class="scene-block-label">Complicaciones</div>${renderWikiLinksHtml(sc.complications, overview, hideSecrets)}</div>` : ""}
        ${sc.summary ? `<div class="scene-block"><div class="scene-block-label">Desarrollo / Notas</div>${renderWikiLinksHtml(sc.summary, overview, hideSecrets)}</div>` : ""}
        ${sc.resolution ? `<div class="scene-block"><div class="scene-block-label">Resolución</div>${renderWikiLinksHtml(sc.resolution, overview, hideSecrets)}</div>` : ""}
      </div>

      ${tags ? `<div class="badges" style="margin-top:10px">${tags}</div>` : ""}
      ${renderTagChips(sc.tags)}
      ${kpsHtml}

      ${!hideSecrets && sc.secret_notes ? `
        <div class="secret-box">
          <div class="secret-box-title">Nota secreta del Narrador</div>
          ${renderWikiLinksHtml(sc.secret_notes, overview, hideSecrets)}
        </div>` : ""}
    </article>`;
}

export function openSceneModal(ctx, existing = null, defaultSessionId = null) {
  const isEdit = Boolean(existing);
  const allStories = ctx.state.overview?.stories || [];
  const storyMap = new Map(allStories.map((st) => [st.id, st]));
  const allSessions = ctx.state.overview?.sessions || [];
  const defaultSess = allSessions.find((s) => s.id === defaultSessionId)
    || (existing?.session_id ? allSessions.find((s) => s.id === existing.session_id) : null)
    || allSessions[0]
    || null;
  const currentSessNum = defaultSess?.session_number || ctx.state.overview?.chronicle?.current_session || 1;
  const existingOrder = defaultSess
    ? scenesForSession(defaultSess, ctx.state.overview?.scenes || []).length + 1
    : 1;

  const sc = existing || {
    session_id: defaultSess ? defaultSess.id : null,
    session_number: currentSessNum,
    scene_order: existingOrder,
    title: "",
    location: "",
    scene_type: "Investigación",
    status: "Planeada",
    mood_sensory: "",
    objectives: "",
    complications: "",
    summary: "",
    resolution: "",
    is_secret: false,
    secret_notes: "",
    character_ids: [],
  };
  const selectedSessionId = sc.session_id ?? (defaultSess ? defaultSess.id : "");
  const allLocations = (ctx.state.overview?.locations || []);
  const chars = getCharacters({ includeHidden: true });
  const selectedSet = new Set(sc.character_ids || []);
  let imageUrl = sc.image_url || "";

  ctx.openModal(
    isEdit ? `Editar escena: ${sc.title}` : "Nueva escena",
    `
    <form id="scene-form" class="form-grid">
      <div class="field form-full">
        <label for="s-title">Título de la escena *</label>
        <input id="s-title" required value="${escapeHtml(sc.title)}" placeholder="Ej: Encuentro en el almacén portuario" />
      </div>
      <div class="field">
        <label for="s-session-id">Sesión padre</label>
        <select id="s-session-id">
          <option value="">Sin sesión asignada</option>
          ${allSessions.map((sess) => {
            const st = sess.story_id ? storyMap.get(sess.story_id) : null;
            const prefix = st ? `Partida ${st.story_number} · ` : "";
            return `<option value="${sess.id}" data-snum="${sess.session_number}" ${String(selectedSessionId) === String(sess.id) ? "selected" : ""}>${prefix}Sesión ${sess.session_number}: ${escapeHtml(sess.title)}</option>`;
          }).join("")}
        </select>
      </div>
      <div class="field">
        <label for="s-order">Orden dentro de la sesión</label>
        <input id="s-order" type="number" min="1" value="${sc.scene_order || 1}" />
      </div>
      <div class="field">
        <label for="s-type">Tipo de escena</label>
        <select id="s-type">
          ${SCENE_TYPES.map((t) => `<option value="${t}" ${sc.scene_type === t ? "selected" : ""}>${t}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="s-status">Estado</label>
        <select id="s-status">
          ${SCENE_STATUSES.map((st) => `<option value="${st}" ${sc.status === st ? "selected" : ""}>${st}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="s-location-id">Lugar enlazado (ficha de Lugares)</label>
        <select id="s-location-id">
          <option value="">— Ninguno —</option>
          ${allLocations.map((loc) => `<option value="${loc.id}" data-locname="${escapeHtml(loc.name)}" ${Number(sc.location_id) === loc.id ? "selected" : ""}>📍 ${escapeHtml(loc.name)} (${escapeHtml(loc.location_type || "Lugar")})</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="s-loc">Localización (texto breve)</label>
        <input id="s-loc" value="${escapeHtml(sc.location)}" placeholder="Ej: Elíseo, club nocturno, alcantarillas..." />
      </div>
      <div class="field form-full" style="flex-direction:row;align-items:center;gap:10px;flex-wrap:wrap">
        <div id="sc-img-preview">${imageUrl ? `<img src="${escapeHtml(imageUrl)}" alt="Escena" style="width:96px;height:54px;object-fit:cover;border-radius:6px;border:1px solid var(--border-gold)" />` : `<span class="muted" style="font-size:0.78rem">Sin imagen ambiental</span>`}</div>
        <button type="button" class="btn btn-xs" id="btn-sc-upload-img">🖼 Subir imagen para /mesa</button>
        <button type="button" class="btn btn-xs btn-ghost ${imageUrl ? "" : "hidden"}" id="btn-sc-clear-img">Quitar</button>
        <input type="file" id="s-img-file" accept="image/*" hidden />
      </div>
      <div class="field form-full">
        <label for="s-mood">Ambiente sensorial (para leer en voz alta)</label>
        <textarea id="s-mood" rows="2">${escapeHtml(sc.mood_sensory)}</textarea>
      </div>
      <div class="field">
        <label for="s-obj">Objetivos</label>
        <textarea id="s-obj" rows="2">${escapeHtml(sc.objectives)}</textarea>
      </div>
      <div class="field">
        <label for="s-comp">Complicaciones / Giros</label>
        <textarea id="s-comp" rows="2">${escapeHtml(sc.complications)}</textarea>
      </div>
      <div class="field">
        <label for="s-sum">Desarrollo / Resumen</label>
        <textarea id="s-sum" rows="2">${escapeHtml(sc.summary)}</textarea>
      </div>
      <div class="field">
        <label for="s-res">Resolución</label>
        <textarea id="s-res" rows="2">${escapeHtml(sc.resolution)}</textarea>
      </div>
      <div class="field form-full">
        <label>Personajes implicados</label>
        <div class="check-pills">
          ${chars.map((c) => `
            <label class="check-pill">
              <input type="checkbox" name="sc-chars" value="${c.id}" ${selectedSet.has(c.id) ? "checked" : ""} />
              <span>${escapeHtml(c.name)}</span>
            </label>`).join("") || `<span class="muted">Sin personajes todavía.</span>`}
        </div>
      </div>
      <div class="field form-full">
        <label class="checkbox-row">
          <input type="checkbox" id="s-secret" ${sc.is_secret ? "checked" : ""} />
          <span>Ocultar escena en Modo Pantalla</span>
        </label>
      </div>
      <div class="field form-full">
        <label for="s-tags">Etiquetas (#tags separadas por comas)</label>
        <input id="s-tags" value="${escapeHtml(sc.tags || "")}" placeholder="Ej: eliseo, combate, pista-principal" />
      </div>
      <div class="field form-full">
        <label for="s-snotes">Notas secretas del Narrador</label>
        <textarea id="s-snotes" rows="2">${escapeHtml(sc.secret_notes)}</textarea>
      </div>
      <div class="form-footer form-full">
        <button type="button" class="btn" id="btn-cancel-sc">Cancelar</button>
        <button type="submit" class="btn btn-crimson">${isEdit ? "Guardar cambios" : "Crear escena"}</button>
      </div>
    </form>`,
    {
      onMount: (root) => {
        const imgFile = root.querySelector("#s-img-file");
        const imgPrev = root.querySelector("#sc-img-preview");
        const imgClear = root.querySelector("#btn-sc-clear-img");
        root.querySelector("#btn-sc-upload-img")?.addEventListener("click", () => imgFile.click());
        imgFile?.addEventListener("change", async () => {
          const file = imgFile.files?.[0];
          if (!file) return;
          try {
            const dataUrl = await readImageAsDataUrl(file);
            const up = await ctx.api.uploadImage(file.name, dataUrl);
            imageUrl = up.url;
            imgPrev.innerHTML = `<img src="${escapeHtml(imageUrl)}" alt="Escena" style="width:96px;height:54px;object-fit:cover;border-radius:6px;border:1px solid var(--border-gold)" />`;
            imgClear.classList.remove("hidden");
            ctx.showToast("Imagen ambiental cargada.", "success");
          } catch (err) {
            ctx.showToast(err.message, "error");
          } finally {
            imgFile.value = "";
          }
        });
        imgClear?.addEventListener("click", () => {
          imageUrl = "";
          imgPrev.innerHTML = `<span class="muted" style="font-size:0.78rem">Sin imagen ambiental</span>`;
          imgClear.classList.add("hidden");
        });
        root.querySelector("#btn-cancel-sc").addEventListener("click", ctx.closeModal);
        const locSel = root.querySelector("#s-location-id");
        const locTxt = root.querySelector("#s-loc");
        let lastAutoLoc = locSel?.options[locSel.selectedIndex]?.dataset?.locname || "";
        locSel?.addEventListener("change", () => {
          const picked = locSel.options[locSel.selectedIndex]?.dataset?.locname || "";
          if (picked && (!locTxt.value.trim() || locTxt.value.trim() === lastAutoLoc)) {
            locTxt.value = picked;
          }
          lastAutoLoc = picked;
        });
        root.querySelector("#scene-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const charIds = [...root.querySelectorAll('input[name="sc-chars"]:checked')].map((el) => Number(el.value));
          const sessSel = root.querySelector("#s-session-id");
          const sessIdVal = sessSel.value ? Number(sessSel.value) : null;
          const opt = sessSel.options[sessSel.selectedIndex];
          const sessNum = opt?.dataset?.snum ? Number(opt.dataset.snum) : (sc.session_number || 1);
          const locIdVal = locSel?.value ? Number(locSel.value) : null;

          const payload = {
            title: root.querySelector("#s-title").value.trim(),
            session_id: sessIdVal,
            session_number: sessNum,
            scene_order: Number(root.querySelector("#s-order").value) || 1,
            scene_type: root.querySelector("#s-type").value,
            status: root.querySelector("#s-status").value,
            location_id: locIdVal,
            location: root.querySelector("#s-loc").value.trim(),
            mood_sensory: root.querySelector("#s-mood").value.trim(),
            objectives: root.querySelector("#s-obj").value.trim(),
            complications: root.querySelector("#s-comp").value.trim(),
            summary: root.querySelector("#s-sum").value.trim(),
            resolution: root.querySelector("#s-res").value.trim(),
            character_ids: charIds,
            image_url: imageUrl,
            tags: root.querySelector("#s-tags").value.trim(),
            is_secret: root.querySelector("#s-secret").checked,
            secret_notes: root.querySelector("#s-snotes").value.trim(),
          };
          try {
            if (isEdit) {
              await ctx.api.updateScene(sc.id, payload);
              ctx.showToast("Escena actualizada.", "success");
            } else {
              await ctx.api.createScene(ctx.state.activeChronicleId, payload);
              ctx.showToast("Escena creada.", "success");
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

// Modal de Sesiones (Crónica -> Partida -> Sesión -> Escenas) y delegación a la vista unificada

import { escapeHtml, formatSpanishDate } from "../utils.js";
import { renderScenesView } from "./scenes.js";
import { openDistributeXpModal } from "../trash_stats.js";

export function renderSessionsView(container, ctx) {
  renderScenesView(container, ctx);
}

export function openSessionModal(ctx, existing = null, defaultStoryId = null) {
  const isEdit = Boolean(existing);
  const allStories = ctx.state.overview?.stories || [];
  const allSessions = ctx.state.overview?.sessions || [];
  const nextNum = allSessions.reduce((m, s) => Math.max(m, s.session_number || 0), 0) + 1;
  const chronDate = ctx.state.overview?.chronicle?.in_game_date || "";

  const chosenStoryId = existing
    ? (existing.story_id ?? "")
    : (defaultStoryId ?? (allStories[0]?.id ?? ""));

  const sess = existing || {
    story_id: chosenStoryId || null,
    session_number: nextNum,
    title: "",
    play_date: new Date().toISOString().slice(0, 10),
    in_game_date: chronDate ? formatSpanishDate(chronDate) : "",
    recap: "",
    highlights: "",
    next_hooks: "",
    xp_awarded: 2,
    xp_notes: "",
    is_secret: false,
    secret_notes: "",
  };

  ctx.openModal(isEdit ? `Editar Sesión ${sess.session_number}` : "Nueva Sesión", `
    <form id="sess-form" class="form-grid">
      <div class="field form-full">
        <label for="se-story-id">Partida padre</label>
        <select id="se-story-id">
          <option value="">Sin partida asignada</option>
          ${allStories.map((st) => `<option value="${st.id}" ${String(chosenStoryId) === String(st.id) ? "selected" : ""}>Partida ${st.story_number}: ${escapeHtml(st.title)}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="se-num">Número de sesión</label>
        <input id="se-num" type="number" min="1" value="${sess.session_number}" />
      </div>
      <div class="field">
        <label for="se-xp">PX otorgados</label>
        <input id="se-xp" type="number" min="0" max="100" value="${sess.xp_awarded || 0}" />
      </div>
      <div class="field form-full">
        <label for="se-title">Título de la sesión *</label>
        <input id="se-title" required value="${escapeHtml(sess.title)}" placeholder="Ej: Noche de espejos rotos" />
      </div>
      <div class="field">
        <label for="se-pdate">Fecha real de juego</label>
        <input id="se-pdate" type="date" value="${escapeHtml(sess.play_date)}" />
      </div>
      <div class="field">
        <label for="se-igdate">Fecha en juego</label>
        <input id="se-igdate" value="${escapeHtml(sess.in_game_date)}" placeholder="Ej: 2 de noviembre de 1242" />
      </div>
      <div class="field form-full">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <label for="se-recap">Resumen («En la noche anterior…»)</label>
          <button type="button" class="btn btn-xs btn-gold" id="se-auto-recap" data-no-dirty title="Rellena borrador automático con escenas, pistas, tiradas dramáticas y cazas">✨ Generar borrador automático</button>
        </div>
        <textarea id="se-recap" rows="3">${escapeHtml(sess.recap)}</textarea>
      </div>
      <div class="field">
        <label for="se-high">Decisiones y momentos clave</label>
        <textarea id="se-high" rows="3">${escapeHtml(sess.highlights)}</textarea>
      </div>
      <div class="field">
        <label for="se-hooks">Ganchos para la próxima sesión</label>
        <textarea id="se-hooks" rows="3">${escapeHtml(sess.next_hooks)}</textarea>
      </div>
      <div class="field form-full">
        <label for="se-xpn">Notas de experiencia (PX por PJ, hitos…)</label>
        <input id="se-xpn" value="${escapeHtml(sess.xp_notes)}" />
      </div>
      <div class="field form-full">
        <label class="checkbox-row">
          <input type="checkbox" id="se-secret" ${sess.is_secret ? "checked" : ""} />
          <span>Ocultar sesión en Modo Pantalla</span>
        </label>
      </div>
      <div class="field form-full">
        <label for="se-snotes">Notas secretas del Narrador</label>
        <textarea id="se-snotes" rows="2">${escapeHtml(sess.secret_notes)}</textarea>
      </div>
      <div class="form-footer form-full" style="justify-content:space-between;flex-wrap:wrap">
        <div>${isEdit ? `<button type="button" class="btn btn-gold" id="se-dist-xp" data-no-dirty>⚡ Repartir PX a la coterie</button>` : ""}</div>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn" id="se-cancel">Cancelar</button>
          <button type="submit" class="btn btn-crimson">${isEdit ? "Guardar cambios" : "Crear sesión"}</button>
        </div>
      </div>
    </form>`, {
    onMount: (root) => {
      root.querySelector("#se-auto-recap")?.addEventListener("click", () => {
        const recapEl = root.querySelector("#se-recap");
        const highEl = root.querySelector("#se-high");
        if (recapEl.value.trim() && !confirm("¿Reemplazar el resumen actual con el borrador automático?")) return;

        const ov = ctx.state.overview || {};
        const sNum = Number(root.querySelector("#se-num").value) || sess.session_number || 1;
        const linkedScenes = (ov.scenes || []).filter(
          (sc) => (existing?.id && sc.session_id === existing.id) || sc.session_number === sNum,
        ).sort((a, b) => (a.scene_order || 1) - (b.scene_order || 1));
        const sceneIds = new Set(linkedScenes.map((s) => s.id));
        const doneScenes = linkedScenes.filter((s) => s.status === "Completada" || s.status === "En curso");
        const revealedKps = (ov.key_points || []).filter(
          (k) => (k.scene_id && sceneIds.has(k.scene_id)) && k.visibility !== "Oculto" && !k.is_secret,
        );
        const dramaticRolls = (ov.rolls || []).filter(
          (r) => !r.is_secret && ["critical", "messy_critical", "bestial_failure", "botch"].includes(r.result?.outcome),
        ).slice(0, 6);
        const recentHunts = (ov.hunt_logs || []).slice(0, 4);

        const recapLines = [];
        if (doneScenes.length) {
          recapLines.push("Escenas vividas:");
          doneScenes.forEach((sc) => {
            recapLines.push(`- ${sc.title}${sc.location ? ` (${sc.location})` : ""}${sc.resolution ? `: ${sc.resolution}` : sc.summary ? `: ${sc.summary.slice(0, 120)}` : ""}`);
          });
        } else if (linkedScenes.length) {
          recapLines.push(`Escenas previstas: ${linkedScenes.map((s) => s.title).join(", ")}.`);
        } else {
          recapLines.push("No se encontraron escenas vinculadas a esta sesión todavía.");
        }

        const highLines = [];
        if (revealedKps.length) {
          highLines.push("Pistas y puntos clave revelados:");
          revealedKps.forEach((k) => highLines.push(`- ${k.title} (${k.category})`));
        }
        if (dramaticRolls.length) {
          highLines.push("Tiradas memorables:");
          dramaticRolls.forEach((r) => highLines.push(`- ${r.character_name || "Tirada"}: ${r.label || r.mode} → ${r.result?.outcome_label || ""}`));
        }
        if (recentHunts.length) {
          highLines.push("Cazas registradas:");
          recentHunts.forEach((h) => highLines.push(`- ${h.character_name || "PJ"} en ${h.domain_name || "la ciudad"} (${h.success ? "éxito" : "fallo"}${h.resonance ? `, ${h.resonance}` : ""})`));
        }
        const xpVal = Number(root.querySelector("#se-xp").value) || 0;
        if (xpVal > 0) highLines.push(`Experiencia otorgada: +${xpVal} PX.`);

        recapEl.value = recapLines.join("\n");
        if (highLines.length) highEl.value = highLines.join("\n");
        ctx.showToast("Borrador de acta generado.", "success");
      });
      root.querySelector("#se-dist-xp")?.addEventListener("click", () => {
        openDistributeXpModal(ctx, existing);
      });
      root.querySelector("#se-cancel").addEventListener("click", ctx.closeModal);
      root.querySelector("#sess-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const rawStory = root.querySelector("#se-story-id").value;
        const payload = {
          story_id: rawStory ? Number(rawStory) : null,
          session_number: Number(root.querySelector("#se-num").value) || 1,
          xp_awarded: Number(root.querySelector("#se-xp").value) || 0,
          title: root.querySelector("#se-title").value.trim(),
          play_date: root.querySelector("#se-pdate").value,
          in_game_date: root.querySelector("#se-igdate").value.trim(),
          recap: root.querySelector("#se-recap").value.trim(),
          highlights: root.querySelector("#se-high").value.trim(),
          next_hooks: root.querySelector("#se-hooks").value.trim(),
          xp_notes: root.querySelector("#se-xpn").value.trim(),
          is_secret: root.querySelector("#se-secret").checked,
          secret_notes: root.querySelector("#se-snotes").value.trim(),
        };
        try {
          if (isEdit) {
            await ctx.api.updateSession(sess.id, payload);
            ctx.showToast("Sesión actualizada.", "success");
          } else {
            await ctx.api.createSession(ctx.state.activeChronicleId, payload);
            ctx.showToast("Sesión creada.", "success");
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

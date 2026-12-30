// Vista: Diario de Sesiones y Control de PX (Experiencia)

import { getSessions, getScenes } from "../state.js";
import { escapeHtml } from "../utils.js";
import {
  downloadTextFile,
  slugFilename,
  exportSessionMarkdown,
  exportChronicleMarkdown,
  printMarkdownPreview,
} from "../export_md.js";

export function renderSessionsView(container, ctx) {
  const sessions = getSessions();
  const scenes = getScenes();
  const totalXp = (ctx.state.overview.sessions || []).reduce((sum, s) => sum + (Number(s.xp_awarded) || 0), 0);

  const cardsHtml = sessions.length
    ? sessions.map((sess) => {
        const linkedScenes = scenes.filter((sc) => sc.session_number === sess.session_number);
        return `
          <article class="card">
            <div class="card-header">
              <div>
                <div class="badges" style="margin-bottom:5px">
                  <span class="badge badge-gold mono">Sesión ${sess.session_number}</span>
                  ${sess.xp_awarded ? `<span class="badge badge-emerald">+${sess.xp_awarded} PX</span>` : ""}
                  ${sess.play_date ? `<span class="badge">📅 ${escapeHtml(sess.play_date)}</span>` : ""}
                  ${sess.in_game_date ? `<span class="badge">☽ ${escapeHtml(sess.in_game_date)}</span>` : ""}
                  ${sess.is_secret ? `<span class="badge badge-secret">Oculta</span>` : ""}
                </div>
                <h3>${escapeHtml(sess.title)}</h3>
              </div>
              <div class="card-actions">
                <button class="btn btn-xs" data-sess-md="${sess.id}" title="Exportar esta sesión a Markdown">📄 MD</button>
                <button class="icon-btn" data-edit-sess="${sess.id}" title="Editar">✎</button>
                <button class="icon-btn" data-del-sess="${sess.id}" title="Eliminar">🗑</button>
              </div>
            </div>

            ${sess.recap ? `<div class="scene-block" style="margin-bottom:8px"><div class="scene-block-label">En la noche anterior…</div><div style="white-space:pre-line">${escapeHtml(sess.recap)}</div></div>` : ""}
            <div class="scene-sections">
              ${sess.highlights ? `<div class="scene-block"><div class="scene-block-label">Decisiones y momentos clave</div><div style="white-space:pre-line">${escapeHtml(sess.highlights)}</div></div>` : ""}
              ${sess.next_hooks ? `<div class="scene-block"><div class="scene-block-label">Ganchos próxima sesión</div><div style="white-space:pre-line">${escapeHtml(sess.next_hooks)}</div></div>` : ""}
            </div>

            ${sess.xp_notes ? `<div class="muted" style="font-size:0.78rem;margin-top:8px"><strong>Detalle PX:</strong> ${escapeHtml(sess.xp_notes)}</div>` : ""}
            ${linkedScenes.length ? `
              <div class="badges" style="margin-top:8px">
                <span class="muted" style="font-size:0.74rem">Escenas:</span>
                ${linkedScenes.map((sc) => `<span class="badge">${escapeHtml(sc.title)}</span>`).join("")}
              </div>` : ""}

            ${!ctx.state.hideSecrets && sess.secret_notes ? `
              <div class="secret-box">
                <div class="secret-box-title">Notas secretas del Narrador</div>
                <div style="white-space:pre-line">${escapeHtml(sess.secret_notes)}</div>
              </div>` : ""}
          </article>`;
      }).join("")
    : `<div class="empty-state">
         <h3>Aún no hay entradas en el diario de sesiones</h3>
         <p>Documenta cada noche jugada, resume lo ocurrido y lleva el total de PX otorgados.</p>
       </div>`;

  container.innerHTML = `
    <div class="view-header">
      <div>
        <h1>Diario de Sesiones y PX</h1>
        <div class="view-header-sub">
          ${sessions.length} sesión(es) registrada(s) · <strong class="text-gold">${totalXp} PX</strong> otorgados en total en esta crónica.
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-sm" id="btn-export-chron-md">📄 Exportar crónica MD</button>
        <button class="btn btn-sm" id="btn-print-chron">🖨 Imprimir resumen</button>
        <button class="btn btn-crimson" id="btn-new-session">+ Nueva sesión</button>
      </div>
    </div>

    <div style="display:flex;flex-direction:column;gap:14px">${cardsHtml}</div>
  `;

  container.querySelector("#btn-new-session").addEventListener("click", () => openSessionModal(ctx, null));

  container.querySelector("#btn-export-chron-md").addEventListener("click", () => {
    const md = exportChronicleMarkdown(ctx.state.overview, ctx.state.hideSecrets);
    const fname = `${slugFilename(ctx.state.overview.chronicle.title, "cronica")}.md`;
    downloadTextFile(fname, md);
    ctx.showToast("Resumen de crónica exportado a Markdown.", "success");
  });

  container.querySelector("#btn-print-chron").addEventListener("click", () => {
    const md = exportChronicleMarkdown(ctx.state.overview, ctx.state.hideSecrets);
    const ok = printMarkdownPreview(ctx.state.overview.chronicle.title, md);
    if (!ok) ctx.showToast("El navegador bloqueó la ventana de impresión.", "error");
  });

  container.querySelectorAll("[data-sess-md]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sess = ctx.state.overview.sessions.find((s) => s.id === Number(btn.dataset.sessMd));
      if (!sess) return;
      const md = exportSessionMarkdown(sess, ctx.state.overview.scenes, ctx.state.hideSecrets);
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
      if (!sess || !confirm(`¿Eliminar el registro de la Sesión ${sess.session_number}?`)) return;
      try {
        await ctx.api.deleteSession(sess.id);
        await ctx.reloadOverview();
        ctx.renderActiveView();
        ctx.showToast("Sesión eliminada.", "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });
}

function openSessionModal(ctx, existing = null) {
  const isEdit = Boolean(existing);
  const nextNum = (ctx.state.overview.sessions || []).reduce((m, s) => Math.max(m, s.session_number || 0), 0) + 1;
  const sess = existing || {
    session_number: nextNum,
    title: "",
    play_date: new Date().toISOString().slice(0, 10),
    in_game_date: "",
    recap: "",
    highlights: "",
    next_hooks: "",
    xp_awarded: 2,
    xp_notes: "",
    is_secret: false,
    secret_notes: "",
  };

  ctx.openModal(isEdit ? `Editar Sesión ${sess.session_number}` : "Nueva entrada de sesión", `
    <form id="sess-form" class="form-grid">
      <div class="field">
        <label for="se-num">Número de sesión</label>
        <input id="se-num" type="number" min="1" value="${sess.session_number}" />
      </div>
      <div class="field">
        <label for="se-xp">PX otorgados</label>
        <input id="se-xp" type="number" min="0" max="100" value="${sess.xp_awarded || 0}" />
      </div>
      <div class="field form-full">
        <label for="se-title">Título *</label>
        <input id="se-title" required value="${escapeHtml(sess.title)}" placeholder="Ej: Noche de espejos rotos" />
      </div>
      <div class="field">
        <label for="se-pdate">Fecha real de partida</label>
        <input id="se-pdate" type="date" value="${escapeHtml(sess.play_date)}" />
      </div>
      <div class="field">
        <label for="se-igdate">Fecha en juego</label>
        <input id="se-igdate" value="${escapeHtml(sess.in_game_date)}" placeholder="Ej: 2 de noviembre de 1242" />
      </div>
      <div class="field form-full">
        <label for="se-recap">Resumen («En la noche anterior…»)</label>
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
          <span>Ocultar en Modo Pantalla</span>
        </label>
      </div>
      <div class="field form-full">
        <label for="se-snotes">Notas secretas del Narrador</label>
        <textarea id="se-snotes" rows="2">${escapeHtml(sess.secret_notes)}</textarea>
      </div>
      <div class="form-footer form-full">
        <button type="button" class="btn" id="se-cancel">Cancelar</button>
        <button type="submit" class="btn btn-crimson">${isEdit ? "Guardar cambios" : "Registrar sesión"}</button>
      </div>
    </form>`, {
    onMount: (root) => {
      root.querySelector("#se-cancel").addEventListener("click", ctx.closeModal);
      root.querySelector("#sess-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = {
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
            ctx.showToast("Sesión registrada.", "success");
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

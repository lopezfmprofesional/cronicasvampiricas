// Vista: Puntos Clave, Pistas, Prestaciones y Relojes de Amenaza

import { getKeyPoints, getClocks, getCharacters, getScenes } from "../state.js";
import {
  KP_CATEGORIES,
  KP_VISIBILITY,
  KP_IMPORTANCE,
  BOON_TYPES,
  BOON_STATUSES,
  CLOCK_TYPES,
  escapeHtml,
  statusBadgeClass,
  renderClockSvg,
} from "../utils.js";
import { openCharacterSheetModal } from "./sheet.js";
import { renderTagChips } from "../tags.js";

const kpFilter = { tab: "keypoints", category: "", visibility: "", boonType: "", boonStatus: "", boonSearch: "" };

export function renderKeyPointsView(container, ctx) {
  const allKps = getKeyPoints();
  const clocks = getClocks();
  const sceneMap = new Map(ctx.state.overview.scenes.map((s) => [s.id, s]));
  const charMap = new Map(ctx.state.overview.characters.map((c) => [c.id, c]));

  const filtered = allKps.filter((kp) => {
    if (kpFilter.category && kp.category !== kpFilter.category) return false;
    if (kpFilter.visibility && kp.visibility !== kpFilter.visibility) return false;
    return true;
  });

  const clocksHtml = clocks.length
    ? clocks.map((clk) => `
      <div class="clock-card">
        ${renderClockSvg(clk, 74)}
        <div style="min-width:0;flex:1">
          <div class="badges" style="margin-bottom:3px">
            <span class="badge ${clk.status === "Completado" ? "badge-crimson" : "badge-gold"}">${escapeHtml(clk.clock_type)}</span>
            <span class="badge ${statusBadgeClass(clk.status)}">${escapeHtml(clk.status)}</span>
            ${clk.is_secret ? `<span class="badge badge-secret">Secreto</span>` : ""}
          </div>
          <h3 style="font-size:0.98rem">${escapeHtml(clk.title)}</h3>
          <p class="muted" style="font-size:0.8rem;margin:2px 0 6px">${escapeHtml(clk.description || "")}</p>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <span class="mono text-gold" style="font-size:0.8rem">${clk.segments_filled} / ${clk.segments_total}</span>
            <button class="btn btn-xs" data-clock-step="${clk.id}" data-step="-1">−1</button>
            <button class="btn btn-xs btn-crimson" data-clock-step="${clk.id}" data-step="1">+1</button>
            <button class="icon-btn" data-edit-clock="${clk.id}" title="Editar reloj">✎</button>
            <button class="icon-btn" data-del-clock="${clk.id}" title="Eliminar reloj">🗑</button>
          </div>
        </div>
      </div>`).join("")
    : `<div class="muted">Aún no hay relojes. Añade un reloj de amenaza, intriga o proyecto.</div>`;

  const kpCardsHtml = filtered.length
    ? filtered.map((kp) => {
        const sc = kp.scene_id ? sceneMap.get(kp.scene_id) : null;
        const ctags = (kp.character_ids || [])
          .map((id) => charMap.get(id))
          .filter((c) => c && (!ctx.state.hideSecrets || !c.is_secret))
          .map((c) => `<button type="button" class="badge badge-click" data-open-sheet="${c.id}" title="Abrir hoja de ${escapeHtml(c.name)}">${escapeHtml(c.name)}</button>`).join("");

        return `
          <article class="card ${kp.category === "Ruptura de Mascarada" ? "card-crimson" : ""}">
            <div class="card-header">
              <div>
                <div class="badges" style="margin-bottom:5px">
                  <span class="badge badge-gold">${escapeHtml(kp.category)}</span>
                  <span class="badge ${statusBadgeClass(kp.visibility)}">${escapeHtml(kp.visibility)}</span>
                  <span class="badge">${escapeHtml(kp.importance)}</span>
                  ${kp.is_secret ? `<span class="badge badge-secret">Secreto</span>` : ""}
                </div>
                <h3>${escapeHtml(kp.title)}</h3>
                ${sc ? `<div style="font-size:0.78rem;margin-top:2px"><button type="button" class="link-btn muted" data-go-scenes="1" title="Ver en Partidas y Sesiones">❖ Escena: Sesión ${sc.session_number} — ${escapeHtml(sc.title)}</button></div>` : ""}
              </div>
              <div class="card-actions">
                <select data-kp-vis="${kp.id}" style="background:var(--bg-input);border:1px solid var(--border-strong);color:var(--text);border-radius:6px;padding:3px 6px;font-size:0.76rem">
                  ${KP_VISIBILITY.map((v) => `<option value="${v}" ${kp.visibility === v ? "selected" : ""}>${v}</option>`).join("")}
                </select>
                <button class="icon-btn" data-edit-kp="${kp.id}" title="Editar">✎</button>
                <button class="icon-btn" data-del-kp="${kp.id}" title="Eliminar">🗑</button>
              </div>
            </div>

            ${kp.category === "Prestación" && (kp.boon_debtor || kp.boon_creditor) ? `
              <div class="badges" style="margin-bottom:8px">
                <span class="badge badge-amber">Prestación ${escapeHtml(kp.boon_type || "")}</span>
                <span class="badge">${escapeHtml(kp.boon_debtor || "?")} → debe a → ${escapeHtml(kp.boon_creditor || "?")}</span>
              </div>` : ""}

            ${kp.description ? `<p class="soft" style="font-size:0.86rem;white-space:pre-line">${escapeHtml(kp.description)}</p>` : ""}
            ${ctags ? `<div class="badges" style="margin-top:8px">${ctags}</div>` : ""}

            ${!ctx.state.hideSecrets && kp.secret_notes ? `
              <div class="secret-box">
                <div class="secret-box-title">Nota secreta del Narrador</div>
                ${escapeHtml(kp.secret_notes)}
              </div>` : ""}
            ${renderTagChips(kp.tags)}
          </article>`;
      }).join("")
    : `<div class="empty-state" style="grid-column:1/-1"><h3>No hay puntos clave con este filtro</h3><p>Registra pistas, secretos, rupturas de la Mascarada y prestaciones.</p></div>`;

  let bodyHtml = "";
  if (kpFilter.tab === "boons") {
    const boons = allKps.filter((k) => {
      if (k.category !== "Prestación") return false;
      if (kpFilter.boonType && k.boon_type !== kpFilter.boonType) return false;
      if (kpFilter.boonStatus && (k.boon_status || "Pendiente") !== kpFilter.boonStatus) return false;
      if (kpFilter.boonSearch) {
        const hay = `${k.title} ${k.boon_debtor} ${k.boon_creditor} ${k.description}`.toLowerCase();
        if (!hay.includes(kpFilter.boonSearch.toLowerCase())) return false;
      }
      return true;
    });

    const boonStatusBadge = (st) => {
      if (st === "Saldada") return "badge-emerald";
      if (st === "En disputa") return "badge-crimson";
      if (st === "Anulada") return "badge";
      return "badge-amber";
    };

    bodyHtml = `
      <div class="toolbar">
        <input type="search" id="bf-search" placeholder="Filtrar por deudor, acreedor o motivo..." value="${escapeHtml(kpFilter.boonSearch)}" style="min-width:220px;flex:1" />
        <select id="bf-type">
          <option value="">Todos los tipos</option>
          ${BOON_TYPES.map((t) => `<option value="${t}" ${kpFilter.boonType === t ? "selected" : ""}>${t}</option>`).join("")}
        </select>
        <select id="bf-status">
          <option value="">Todos los estados</option>
          ${BOON_STATUSES.map((s) => `<option value="${s}" ${kpFilter.boonStatus === s ? "selected" : ""}>${s}</option>`).join("")}
        </select>
        <button class="btn btn-sm btn-crimson" id="btn-new-boon">+ Nueva Prestación</button>
      </div>
      <section class="card card-gold" style="overflow-x:auto">
        ${boons.length ? `
          <table class="disc-table">
            <thead>
              <tr>
                <th>Tipo</th>
                <th>Deudor (debe)</th>
                <th>Acreedor (cobra)</th>
                <th>Motivo / Título</th>
                <th>Estado</th>
                <th style="width:74px"></th>
              </tr>
            </thead>
            <tbody>
              ${boons.map((b) => `
                <tr>
                  <td><span class="badge badge-gold">${escapeHtml(b.boon_type || "Menor")}</span></td>
                  <td><strong>${escapeHtml(b.boon_debtor || "—")}</strong></td>
                  <td><strong>${escapeHtml(b.boon_creditor || "—")}</strong></td>
                  <td>
                    <div>${escapeHtml(b.title)}</div>
                    ${b.description ? `<div class="muted" style="font-size:0.74rem">${escapeHtml(b.description)}</div>` : ""}
                  </td>
                  <td>
                    <select data-boon-status="${b.id}" style="background:var(--bg-input);border:1px solid var(--border-strong);color:var(--text);border-radius:6px;padding:3px 6px;font-size:0.76rem">
                      ${BOON_STATUSES.map((st) => `<option value="${st}" ${(b.boon_status || "Pendiente") === st ? "selected" : ""}>${st}</option>`).join("")}
                    </select>
                  </td>
                  <td style="text-align:right;white-space:nowrap">
                    <button class="icon-btn" data-edit-kp="${b.id}" title="Editar">✎</button>
                    <button class="icon-btn" data-del-kp="${b.id}" title="Eliminar">🗑</button>
                  </td>
                </tr>`).join("")}
            </tbody>
          </table>
        ` : `<div class="empty-state" style="padding:24px"><h3>Sin prestaciones registradas</h3><p>Usa «+ Nueva Prestación» para llevar el control exacto de deudas y favores.</p></div>`}
      </section>`;
  } else {
    bodyHtml = `
      <section class="card card-gold" style="margin-bottom:20px">
        <div class="card-header">
          <h2>Relojes de Amenaza e Intriga</h2>
          <span class="muted" style="font-size:0.78rem">Haz clic en un reloj para avanzar su cuenta</span>
        </div>
        <div class="grid-2">${clocksHtml}</div>
      </section>

      <div class="toolbar">
        <select id="kf-cat">
          <option value="">Todas las categorías</option>
          ${KP_CATEGORIES.map((c) => `<option value="${c}" ${kpFilter.category === c ? "selected" : ""}>${c}</option>`).join("")}
        </select>
        <select id="kf-vis">
          <option value="">Cualquier visibilidad</option>
          ${KP_VISIBILITY.map((v) => `<option value="${v}" ${kpFilter.visibility === v ? "selected" : ""}>${v}</option>`).join("")}
        </select>
        <button class="btn btn-sm btn-ghost" id="kf-clear">Limpiar</button>
      </div>

      <div class="grid-cards">${kpCardsHtml}</div>`;
  }

  container.innerHTML = `
    <div class="view-header">
      <div>
        <h1>Puntos Clave, Relojes y Prestaciones</h1>
        <div class="view-header-sub">Controla pistas, secretos, cuentas atrás y el libro de deudas y favores (Boons).</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <div class="dice-mode-tabs" style="margin:0">
          <button class="dice-tab ${kpFilter.tab === "keypoints" ? "active" : ""}" data-kptab="keypoints">✦ Puntos Clave</button>
          <button class="dice-tab ${kpFilter.tab === "boons" ? "active" : ""}" data-kptab="boons">⚖ Prestaciones</button>
        </div>
        <button class="btn btn-sm" id="btn-new-clock">+ Reloj</button>
        <button class="btn btn-sm btn-crimson" id="btn-new-kp">+ Punto clave</button>
      </div>
    </div>
    ${bodyHtml}
  `;

  container.querySelectorAll("[data-kptab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      kpFilter.tab = btn.dataset.kptab;
      renderKeyPointsView(container, ctx);
    });
  });

  container.querySelector("#btn-new-clock").addEventListener("click", () => openClockModal(ctx, null));
  container.querySelector("#btn-new-kp").addEventListener("click", () => openKeyPointModal(ctx, null));
  container.querySelector("#btn-new-boon")?.addEventListener("click", () =>
    openKeyPointModal(ctx, { category: "Prestación", visibility: "Revelado", importance: "Media", boon_type: "Menor", boon_status: "Pendiente", title: "", description: "", character_ids: [], boon_debtor: "", boon_creditor: "" }));

  container.querySelector("#bf-search")?.addEventListener("input", (e) => {
    kpFilter.boonSearch = e.target.value;
    renderKeyPointsView(container, ctx);
    const inp = container.querySelector("#bf-search");
    inp.focus();
    inp.setSelectionRange(inp.value.length, inp.value.length);
  });
  container.querySelector("#bf-type")?.addEventListener("change", (e) => {
    kpFilter.boonType = e.target.value;
    renderKeyPointsView(container, ctx);
  });
  container.querySelector("#bf-status")?.addEventListener("change", (e) => {
    kpFilter.boonStatus = e.target.value;
    renderKeyPointsView(container, ctx);
  });
  container.querySelectorAll("[data-boon-status]").forEach((sel) => {
    sel.addEventListener("change", async () => {
      try {
        await ctx.api.updateKeyPoint(Number(sel.dataset.boonStatus), { boon_status: sel.value });
        await ctx.reloadOverview();
        ctx.renderActiveView();
        ctx.showToast(`Prestación: ${sel.value}`, "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });

  container.querySelector("#kf-cat")?.addEventListener("change", (e) => {
    kpFilter.category = e.target.value;
    renderKeyPointsView(container, ctx);
  });
  container.querySelector("#kf-vis")?.addEventListener("change", (e) => {
    kpFilter.visibility = e.target.value;
    renderKeyPointsView(container, ctx);
  });
  container.querySelector("#kf-clear")?.addEventListener("click", () => {
    kpFilter.category = "";
    kpFilter.visibility = "";
    renderKeyPointsView(container, ctx);
  });

  // Relojes
  container.querySelectorAll("[data-clock-step]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = Number(btn.dataset.clockStep);
      const step = Number(btn.dataset.step);
      const clk = ctx.state.overview.clocks.find((c) => c.id === id);
      if (!clk) return;
      const next = Math.max(0, Math.min(clk.segments_total, clk.segments_filled + step));
      try {
        await ctx.api.updateClock(id, { segments_filled: next });
        await ctx.reloadOverview();
        ctx.renderActiveView();
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });
  container.querySelectorAll("[data-edit-clock]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const clk = ctx.state.overview.clocks.find((c) => c.id === Number(btn.dataset.editClock));
      if (clk) openClockModal(ctx, clk);
    });
  });
  container.querySelectorAll("[data-del-clock]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const clk = ctx.state.overview.clocks.find((c) => c.id === Number(btn.dataset.delClock));
      if (!clk || !confirm(`¿Eliminar el reloj “${clk.title}”?`)) return;
      try {
        await ctx.api.deleteClock(clk.id);
        await ctx.reloadOverview();
        ctx.renderActiveView();
        ctx.showToast("Reloj eliminado.", "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });

  // Puntos clave
  container.querySelectorAll("[data-kp-vis]").forEach((sel) => {
    sel.addEventListener("change", async () => {
      try {
        await ctx.api.updateKeyPoint(Number(sel.dataset.kpVis), { visibility: sel.value });
        await ctx.reloadOverview();
        ctx.renderActiveView();
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });
  container.querySelectorAll("[data-edit-kp]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const kp = ctx.state.overview.key_points.find((k) => k.id === Number(btn.dataset.editKp));
      if (kp) openKeyPointModal(ctx, kp);
    });
  });
  container.querySelectorAll("[data-open-sheet]").forEach((btn) => {
    btn.addEventListener("click", () => openCharacterSheetModal(ctx, Number(btn.dataset.openSheet)));
  });
  container.querySelectorAll("[data-go-scenes]").forEach((btn) => {
    btn.addEventListener("click", () => ctx.navigate("scenes"));
  });
  container.querySelectorAll("[data-del-kp]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const kp = ctx.state.overview.key_points.find((k) => k.id === Number(btn.dataset.delKp));
      if (!kp || !confirm(`¿Eliminar “${kp.title}”?`)) return;
      try {
        await ctx.api.deleteKeyPoint(kp.id);
        await ctx.reloadOverview();
        ctx.renderActiveView();
        ctx.showToast("Punto clave eliminado.", "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });
}

export function openKeyPointModal(ctx, existing = null) {
  const isEdit = Boolean(existing && existing.id);
  const kp = existing || {
    category: "Pista",
    title: "",
    description: "",
    visibility: "Oculto",
    importance: "Media",
    scene_id: "",
    is_secret: false,
    secret_notes: "",
    character_ids: [],
    boon_type: "Menor",
    boon_status: "Pendiente",
    boon_debtor: "",
    boon_creditor: "",
  };
  const chars = getCharacters({ includeHidden: true });
  const scenes = getScenes({ includeHidden: true });
  const selected = new Set(kp.character_ids || []);

  ctx.openModal(
    isEdit ? "Editar punto clave" : "Nuevo punto clave",
    `
    <form id="kp-form" class="form-grid">
      <div class="field form-full">
        <label for="kp-title">Título *</label>
        <input id="kp-title" required value="${escapeHtml(kp.title)}" />
      </div>
      <div class="field">
        <label for="kp-cat">Categoría</label>
        <select id="kp-cat">
          ${KP_CATEGORIES.map((c) => `<option value="${c}" ${kp.category === c ? "selected" : ""}>${c}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="kp-vis">Visibilidad para los PJs</label>
        <select id="kp-vis">
          ${KP_VISIBILITY.map((v) => `<option value="${v}" ${kp.visibility === v ? "selected" : ""}>${v}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="kp-imp">Importancia</label>
        <select id="kp-imp">
          ${KP_IMPORTANCE.map((i) => `<option value="${i}" ${kp.importance === i ? "selected" : ""}>${i}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="kp-scene">Escena asociada</label>
        <select id="kp-scene">
          <option value="">Ninguna</option>
          ${scenes.map((s) => `<option value="${s.id}" ${Number(kp.scene_id) === s.id ? "selected" : ""}>S${s.session_number}: ${escapeHtml(s.title)}</option>`).join("")}
        </select>
      </div>

      <div id="boon-fields" class="form-grid form-full ${kp.category === "Prestación" ? "" : "hidden"}" style="padding:10px;border:1px solid var(--border-gold);border-radius:8px;background:rgba(200,160,85,0.06)">
        <div class="field">
          <label for="kp-btype">Tipo de Prestación</label>
          <select id="kp-btype">
            ${BOON_TYPES.map((b) => `<option value="${b}" ${kp.boon_type === b ? "selected" : ""}>${b}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label for="kp-bstatus">Estado</label>
          <select id="kp-bstatus">
            ${BOON_STATUSES.map((s) => `<option value="${s}" ${(kp.boon_status || "Pendiente") === s ? "selected" : ""}>${s}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label for="kp-debtor">Deudor (quien debe)</label>
          <input id="kp-debtor" value="${escapeHtml(kp.boon_debtor)}" />
        </div>
        <div class="field">
          <label for="kp-creditor">Acreedor (a quien se le debe)</label>
          <input id="kp-creditor" value="${escapeHtml(kp.boon_creditor)}" />
        </div>
      </div>

      <div class="field form-full">
        <label for="kp-desc">Descripción</label>
        <textarea id="kp-desc" rows="3">${escapeHtml(kp.description)}</textarea>
      </div>
      <div class="field form-full">
        <label>Personajes implicados</label>
        <div class="check-pills">
          ${chars.map((c) => `
            <label class="check-pill">
              <input type="checkbox" name="kp-chars" value="${c.id}" ${selected.has(c.id) ? "checked" : ""} />
              <span>${escapeHtml(c.name)}</span>
            </label>`).join("")}
        </div>
      </div>
      <div class="field form-full">
        <label class="checkbox-row">
          <input type="checkbox" id="kp-secret" ${kp.is_secret ? "checked" : ""} />
          <span>Ocultar en Modo Pantalla (secreto del Narrador)</span>
        </label>
      </div>
      <div class="field form-full">
        <label for="kp-tags">Etiquetas (#tags separadas por comas)</label>
        <input id="kp-tags" value="${escapeHtml(kp.tags || "")}" placeholder="Ej: trama-sheriff, mascarada" />
      </div>
      <div class="field form-full">
        <label for="kp-snotes">Notas secretas del Narrador</label>
        <textarea id="kp-snotes" rows="2">${escapeHtml(kp.secret_notes)}</textarea>
      </div>
      <div class="form-footer form-full">
        <button type="button" class="btn" id="btn-cancel-kp">Cancelar</button>
        <button type="submit" class="btn btn-crimson">${isEdit ? "Guardar cambios" : "Crear punto clave"}</button>
      </div>
    </form>`,
    {
      onMount: (root) => {
        root.querySelector("#kp-cat").addEventListener("change", (e) => {
          root.querySelector("#boon-fields").classList.toggle("hidden", e.target.value !== "Prestación");
        });
        root.querySelector("#btn-cancel-kp").addEventListener("click", ctx.closeModal);
        root.querySelector("#kp-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const payload = {
            title: root.querySelector("#kp-title").value.trim(),
            category: root.querySelector("#kp-cat").value,
            visibility: root.querySelector("#kp-vis").value,
            importance: root.querySelector("#kp-imp").value,
            scene_id: root.querySelector("#kp-scene").value || null,
            description: root.querySelector("#kp-desc").value.trim(),
            character_ids: [...root.querySelectorAll('input[name="kp-chars"]:checked')].map((el) => Number(el.value)),
            is_secret: root.querySelector("#kp-secret").checked,
            secret_notes: root.querySelector("#kp-snotes").value.trim(),
            tags: root.querySelector("#kp-tags").value.trim(),
            boon_type: root.querySelector("#kp-btype").value,
            boon_status: root.querySelector("#kp-bstatus").value,
            boon_debtor: root.querySelector("#kp-debtor").value.trim(),
            boon_creditor: root.querySelector("#kp-creditor").value.trim(),
          };
          try {
            if (isEdit) {
              await ctx.api.updateKeyPoint(kp.id, payload);
              ctx.showToast("Punto clave actualizado.", "success");
            } else {
              await ctx.api.createKeyPoint(ctx.state.activeChronicleId, payload);
              ctx.showToast("Punto clave creado.", "success");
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

function openClockModal(ctx, existing = null) {
  const isEdit = Boolean(existing);
  const clk = existing || {
    title: "",
    description: "",
    clock_type: "Amenaza",
    segments_total: 6,
    segments_filled: 0,
    is_secret: false,
  };

  ctx.openModal(
    isEdit ? "Editar reloj" : "Nuevo reloj de trama",
    `
    <form id="clock-form" class="form-grid">
      <div class="field form-full">
        <label for="clk-title">Título *</label>
        <input id="clk-title" required value="${escapeHtml(clk.title)}" placeholder="Ej: Investigación de la Segunda Inquisición" />
      </div>
      <div class="field">
        <label for="clk-type">Tipo</label>
        <select id="clk-type">
          ${CLOCK_TYPES.map((t) => `<option value="${t}" ${clk.clock_type === t ? "selected" : ""}>${t}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="clk-total">Segmentos totales</label>
        <select id="clk-total">
          ${[4, 6, 8, 10, 12].map((n) => `<option value="${n}" ${Number(clk.segments_total) === n ? "selected" : ""}>${n} segmentos</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="clk-filled">Segmentos actuales</label>
        <input id="clk-filled" type="number" min="0" max="12" value="${clk.segments_filled || 0}" />
      </div>
      <div class="field" style="justify-content:flex-end">
        <label class="checkbox-row" style="margin-top:16px">
          <input type="checkbox" id="clk-secret" ${clk.is_secret ? "checked" : ""} />
          <span>Oculto en Modo Pantalla</span>
        </label>
      </div>
      <div class="field form-full">
        <label for="clk-desc">Qué ocurre al completarse</label>
        <textarea id="clk-desc" rows="2">${escapeHtml(clk.description)}</textarea>
      </div>
      <div class="form-footer form-full">
        <button type="button" class="btn" id="btn-cancel-clk">Cancelar</button>
        <button type="submit" class="btn btn-crimson">${isEdit ? "Guardar cambios" : "Crear reloj"}</button>
      </div>
    </form>`,
    {
      onMount: (root) => {
        root.querySelector("#btn-cancel-clk").addEventListener("click", ctx.closeModal);
        root.querySelector("#clock-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const payload = {
            title: root.querySelector("#clk-title").value.trim(),
            clock_type: root.querySelector("#clk-type").value,
            segments_total: Number(root.querySelector("#clk-total").value) || 6,
            segments_filled: Number(root.querySelector("#clk-filled").value) || 0,
            description: root.querySelector("#clk-desc").value.trim(),
            is_secret: root.querySelector("#clk-secret").checked,
          };
          try {
            if (isEdit) {
              await ctx.api.updateClock(clk.id, payload);
              ctx.showToast("Reloj actualizado.", "success");
            } else {
              await ctx.api.createClock(ctx.state.activeChronicleId, payload);
              ctx.showToast("Reloj creado.", "success");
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

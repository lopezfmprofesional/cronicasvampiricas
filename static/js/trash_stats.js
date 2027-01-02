// Herramientas de mesa: Reparto rápido de PX, Papelera de reciclaje,
// Registro de Objetos Clave / Reliquias y Estadísticas de la Crónica (SVG)

import { escapeHtml, normalizeTraits, editionLabel, roleLabel, formatSpanishDate } from "./utils.js";
import { renderTagChips } from "./tags.js";

const ITEM_TYPES = [
  "Reliquia",
  "Grimorio / Documento",
  "Arma / Equipo",
  "Artefacto de Sangre",
  "Prueba / Evidencia",
  "Llave / Acceso",
  "Otro",
];

const ITEM_STATUSES = [
  "En posesión",
  "Oculto",
  "Perdido",
  "En disputa",
  "Destruido",
];

const ENTITY_LABELS = {
  character: "Personaje",
  scene: "Escena",
  key_point: "Punto clave",
  rumor: "Rumor",
  location: "Lugar",
};

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// 1. Reparto rápido de PX a la Coterie desde una Sesión
// ---------------------------------------------------------------------------

export function openDistributeXpModal(ctx, session) {
  const ov = ctx.state.overview;
  if (!ov || !session) return;
  const ed = ov.chronicle.edition || "V5";
  const pcs = (ov.characters || []).filter((c) => c.role === "pc");

  const defaultAmount = Math.max(1, Number(session.xp_awarded) || 2);
  const defaultDesc = `Sesión ${session.session_number}: ${session.title}`;
  const defaultDate = session.play_date || todayIso();

  const html = `
    <form id="xp-dist-form" style="display:flex;flex-direction:column;gap:12px">
      <div class="muted" style="font-size:0.84rem">
        Reparte experiencia directamente a la hoja y al historial (<code>xp_log</code>) de los PJs seleccionados.
      </div>
      <div class="grid-3">
        <div class="field">
          <label>Cantidad de PX</label>
          <input type="number" id="xp-amount" min="1" max="50" value="${defaultAmount}" required />
        </div>
        <div class="field">
          <label>Fecha</label>
          <input type="date" id="xp-date" value="${escapeHtml(defaultDate)}" />
        </div>
        <div class="field">
          <label>Anotación en sesión</label>
          <label style="display:flex;align-items:center;gap:6px;margin-top:8px;font-size:0.82rem;cursor:pointer">
            <input type="checkbox" id="xp-sync-session" checked /> Actualizar sesión
          </label>
        </div>
      </div>
      <div class="field">
        <label>Motivo / descripción en historial</label>
        <input type="text" id="xp-desc" value="${escapeHtml(defaultDesc)}" maxlength="160" required />
      </div>
      <div class="sheet-section" style="margin:0">
        <h3>Coterie / PJs receptores (${pcs.length})</h3>
        ${pcs.length ? `
          <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px">
            ${pcs.map((pc) => {
              const tr = normalizeTraits(pc.traits, ed);
              const total = Number(tr.xp_total || 0);
              const spent = Number(tr.xp_spent || 0);
              return `
                <label class="hist-link-row" style="cursor:pointer">
                  <span style="display:flex;align-items:center;gap:8px">
                    <input type="checkbox" class="xp-pc-chk" value="${pc.id}" checked />
                    <span>
                      <strong>${escapeHtml(pc.name)}</strong>
                      <div class="muted" style="font-size:0.74rem">${escapeHtml(pc.clan || "Sin clan")}${pc.player_name ? ` · jug. ${escapeHtml(pc.player_name)}` : ""}</div>
                    </span>
                  </span>
                  <span class="mono muted" style="font-size:0.78rem">${total} PX (${total - spent} disp.)</span>
                </label>`;
            }).join("")}
          </div>` : `<div class="muted" style="font-size:0.83rem;margin-top:6px">No hay personajes con rol «PJ» en esta crónica todavía.</div>`}
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:4px">
        <button type="button" class="btn btn-ghost" id="xp-cancel">Cancelar</button>
        <button type="submit" class="btn btn-crimson" ${pcs.length ? "" : "disabled"}>⚡ Repartir PX</button>
      </div>
    </form>`;

  ctx.openModal(`⚡ Repartir PX — Sesión ${session.session_number}`, html, {
    onMount: (root) => {
      root.querySelector("#xp-cancel").addEventListener("click", () => ctx.closeModal());
      root.querySelector("#xp-dist-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const amount = Math.max(1, parseInt(root.querySelector("#xp-amount").value, 10) || 1);
        const date = root.querySelector("#xp-date").value || todayIso();
        const desc = root.querySelector("#xp-desc").value.trim() || defaultDesc;
        const syncSess = root.querySelector("#xp-sync-session").checked;
        const selectedIds = [...root.querySelectorAll(".xp-pc-chk:checked")].map((el) => Number(el.value));
        if (!selectedIds.length) {
          ctx.showToast("Selecciona al menos un PJ.", "error");
          return;
        }
        try {
          for (const pcId of selectedIds) {
            const pc = pcs.find((c) => c.id === pcId);
            if (!pc) continue;
            const tr = normalizeTraits(pc.traits, ed);
            const nextTotal = Number(tr.xp_total || 0) + amount;
            const nextLog = [
              { date, cost: amount, description: desc },
              ...(Array.isArray(tr.xp_log) ? tr.xp_log : []),
            ];
            await ctx.api.patchTraits(pcId, { xp_total: nextTotal, xp_log: nextLog });
          }
          if (syncSess && Number(session.xp_awarded || 0) !== amount) {
            await ctx.api.updateSession(session.id, { xp_awarded: amount });
          }
          ctx.closeModal();
          await ctx.reloadOverview();
          ctx.showToast(`+${amount} PX repartidos a ${selectedIds.length} PJ(s).`, "success");
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    },
  });
}

// ---------------------------------------------------------------------------
// 2. Papelera de Reciclaje / Restauración de borrados accidentales
// ---------------------------------------------------------------------------

export async function openTrashModal(ctx) {
  const cid = ctx.state.activeChronicleId;
  if (!cid) return;

  const renderBody = async (root) => {
    root.innerHTML = `<div class="muted" style="font-size:0.86rem;padding:12px 0">Cargando papelera…</div>`;
    let trash = [];
    try {
      const resp = await ctx.api.listTrash(cid);
      trash = resp.trash || [];
    } catch (err) {
      root.innerHTML = `<div class="outcome-banner bestial_failure">${escapeHtml(err.message)}</div>`;
      return;
    }

    root.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:12px">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
          <div class="muted" style="font-size:0.83rem">
            Se conservan hasta los últimos <strong>40 elementos</strong> borrados (personajes, escenas, puntos clave y rumores).
          </div>
          ${trash.length ? `<button type="button" class="btn btn-sm btn-danger" id="trash-empty-all">🗑 Vaciar papelera (${trash.length})</button>` : ""}
        </div>
        ${trash.length ? `
          <div style="display:flex;flex-direction:column;gap:8px;max-height:56vh;overflow:auto">
            ${trash.map((item) => {
              const dt = item.deleted_at ? String(item.deleted_at).replace("T", " ").slice(0, 16) : "";
              return `
                <div class="card" style="padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:10px">
                  <div style="min-width:0">
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                      <span class="badge">${escapeHtml(ENTITY_LABELS[item.entity_type] || item.entity_type)}</span>
                      <strong style="overflow-wrap:anywhere">${escapeHtml(item.title)}</strong>
                    </div>
                    <div class="muted mono" style="font-size:0.74rem;margin-top:2px">Borrado: ${escapeHtml(dt)}</div>
                  </div>
                  <div style="display:flex;gap:6px;flex-shrink:0">
                    <button type="button" class="btn btn-sm btn-gold" data-trash-restore="${item.id}">↺ Restaurar</button>
                    <button type="button" class="btn btn-sm btn-danger" data-trash-del="${item.id}" title="Eliminar definitivamente">×</button>
                  </div>
                </div>`;
            }).join("")}
          </div>` : `<div class="empty-state" style="padding:28px 16px"><div class="empty-icon">🧹</div><p>La papelera está vacía.</p></div>`}
      </div>`;

    root.querySelectorAll("[data-trash-restore]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const res = await ctx.api.restoreTrash(Number(btn.dataset.trashRestore));
          await ctx.reloadOverview();
          ctx.showToast(`${ENTITY_LABELS[res.entity_type] || "Elemento"} restaurado.`, "success");
          await renderBody(root);
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    });

    root.querySelectorAll("[data-trash-del]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!window.confirm("¿Eliminar definitivamente este elemento de la papelera?")) return;
        try {
          await ctx.api.deleteTrashItem(Number(btn.dataset.trashDel));
          await ctx.reloadOverview();
          ctx.showToast("Eliminado definitivamente.", "success");
          await renderBody(root);
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    });

    const emptyBtn = root.querySelector("#trash-empty-all");
    if (emptyBtn) {
      emptyBtn.addEventListener("click", async () => {
        if (!window.confirm(`¿Vaciar definitivamente los ${trash.length} elementos de la papelera?`)) return;
        try {
          await ctx.api.emptyTrash(cid);
          await ctx.reloadOverview();
          ctx.showToast("Papelera vaciada.", "success");
          await renderBody(root);
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    }
  };

  ctx.openModal("🗑 Papelera de Reciclaje", "", {
    onMount: (root) => {
      document.getElementById("modal-card").classList.add("modal-wide");
      renderBody(root);
    },
  });
}

// ---------------------------------------------------------------------------
// 3. Registro de Objetos Clave y Reliquias con traspaso de portador
// ---------------------------------------------------------------------------

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("No se pudo leer el archivo."));
    reader.readAsDataURL(file);
  });
}

function openItemFormModal(ctx, item = null, onDone = null) {
  const ov = ctx.state.overview;
  if (!ov) return;
  const chars = ov.characters || [];
  const scenes = ov.scenes || [];
  const isEdit = Boolean(item);

  const html = `
    <form id="item-form" style="display:flex;flex-direction:column;gap:10px">
      <div class="grid-2">
        <div class="field">
          <label>Nombre del objeto *</label>
          <input type="text" id="it-name" value="${escapeHtml(item?.name || "")}" required />
        </div>
        <div class="field">
          <label>Tipo</label>
          <select id="it-type">
            ${ITEM_TYPES.map((t) => `<option value="${escapeHtml(t)}" ${(item?.item_type || "Reliquia") === t ? "selected" : ""}>${escapeHtml(t)}</option>`).join("")}
          </select>
        </div>
      </div>
      <div class="grid-3">
        <div class="field">
          <label>Estado</label>
          <select id="it-status">
            ${ITEM_STATUSES.map((s) => `<option value="${escapeHtml(s)}" ${(item?.status || "En posesión") === s ? "selected" : ""}>${escapeHtml(s)}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label>Portador actual (PNJ/PJ)</label>
          <select id="it-holder-id">
            <option value="">— Sin personaje vinculado —</option>
            ${chars.map((c) => `<option value="${c.id}" ${Number(item?.holder_id) === c.id ? "selected" : ""}>${escapeHtml(c.name)} (${roleLabel(c.role)})</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label>Escena de aparición</label>
          <select id="it-scene-id">
            <option value="">— Ninguna —</option>
            ${scenes.map((s) => `<option value="${s.id}" ${Number(item?.scene_id) === s.id ? "selected" : ""}>S${s.session_number} #${s.scene_order || 1}: ${escapeHtml(s.title)}</option>`).join("")}
          </select>
        </div>
      </div>
      <div class="grid-2">
        <div class="field">
          <label>Nombre libre del portador / ubicación</label>
          <input type="text" id="it-holder-name" value="${escapeHtml(item?.holder_name || "")}" placeholder="Si no está en la lista…" />
        </div>
        <div class="field">
          <label>Etiquetas (#tags)</label>
          <input type="text" id="it-tags" value="${escapeHtml(item?.tags || "")}" placeholder="reliquia, sabbat, pacto" />
        </div>
      </div>
      <div class="field">
        <label>Descripción pública</label>
        <textarea id="it-desc" rows="3" placeholder="Aspecto, propiedades aparentes, pistas…">${escapeHtml(item?.description || "")}</textarea>
      </div>
      <div class="field">
        <label>Imagen local o URL</label>
        <div style="display:flex;gap:8px;align-items:center">
          <input type="text" id="it-img" value="${escapeHtml(item?.image_url || "")}" placeholder="/uploads/… o https://…" style="flex:1" />
          <label class="btn btn-sm btn-ghost" style="cursor:pointer;white-space:nowrap">
            📎 Subir <input type="file" id="it-img-file" accept="image/png,image/jpeg,image/webp,image/gif" hidden />
          </label>
        </div>
      </div>
      <div class="field">
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer">
          <input type="checkbox" id="it-secret" ${item?.is_secret ? "checked" : ""} /> Objeto secreto del Narrador
        </label>
      </div>
      <div class="field">
        <label>Notas secretas ST (poderes ocultos, maldiciones…)</label>
        <textarea id="it-secret-notes" rows="2">${escapeHtml(item?.secret_notes || "")}</textarea>
      </div>
      ${isEdit ? `
        <div class="field">
          <label>Nota de traspaso (si cambias el portador)</label>
          <input type="text" id="it-transfer-note" placeholder="Ej: Robado en el Elíseo, entregado como prestación…" />
        </div>` : ""}
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:6px">
        <button type="button" class="btn btn-ghost" id="it-back">Cancelar</button>
        <button type="submit" class="btn btn-crimson">${isEdit ? "Guardar cambios" : "Crear objeto"}</button>
      </div>
    </form>`;

  ctx.openModal(isEdit ? `Editar: ${item.name}` : "Nuevo Objeto Clave / Reliquia", html, {
    onMount: (root) => {
      root.querySelector("#it-back").addEventListener("click", () => (onDone ? onDone() : ctx.closeModal()));
      root.querySelector("#it-holder-id").addEventListener("change", (e) => {
        const picked = chars.find((c) => c.id === Number(e.target.value));
        if (picked) root.querySelector("#it-holder-name").value = picked.name;
      });
      root.querySelector("#it-img-file").addEventListener("change", async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        try {
          const dataUrl = await readFileAsDataUrl(f);
          const up = await ctx.api.uploadImage(f.name, dataUrl);
          root.querySelector("#it-img").value = up.url;
          ctx.showToast("Imagen subida.", "success");
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
      root.querySelector("#item-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = {
          name: root.querySelector("#it-name").value.trim(),
          item_type: root.querySelector("#it-type").value,
          status: root.querySelector("#it-status").value,
          holder_id: root.querySelector("#it-holder-id").value ? Number(root.querySelector("#it-holder-id").value) : null,
          holder_name: root.querySelector("#it-holder-name").value.trim(),
          scene_id: root.querySelector("#it-scene-id").value ? Number(root.querySelector("#it-scene-id").value) : null,
          tags: root.querySelector("#it-tags").value.trim(),
          description: root.querySelector("#it-desc").value.trim(),
          image_url: root.querySelector("#it-img").value.trim(),
          is_secret: root.querySelector("#it-secret").checked,
          secret_notes: root.querySelector("#it-secret-notes").value.trim(),
        };
        const tNote = root.querySelector("#it-transfer-note")?.value.trim();
        if (tNote) payload.transfer_note = tNote;
        try {
          if (isEdit) await ctx.api.updateItem(item.id, payload);
          else await ctx.api.createItem(ctx.state.activeChronicleId, payload);
          await ctx.reloadOverview();
          ctx.showToast(isEdit ? "Objeto actualizado." : "Objeto registrado.", "success");
          if (onDone) onDone();
          else ctx.closeModal();
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    },
  });
}

function openTransferItemModal(ctx, item, onDone) {
  const ov = ctx.state.overview;
  if (!ov || !item) return;
  const chars = ov.characters || [];
  const html = `
    <form id="transfer-form" style="display:flex;flex-direction:column;gap:10px">
      <div class="muted" style="font-size:0.84rem">
        Portador actual de <strong>${escapeHtml(item.name)}</strong>: <strong>${escapeHtml(item.holder_name || "Sin portador")}</strong>
      </div>
      <div class="field">
        <label>Nuevo portador (PJ/PNJ)</label>
        <select id="tr-holder-id">
          <option value="">— Ninguno / ubicación libre —</option>
          ${chars.map((c) => `<option value="${c.id}" ${Number(item.holder_id) === c.id ? "selected" : ""}>${escapeHtml(c.name)} (${roleLabel(c.role)})</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label>Nombre libre / lugar</label>
        <input type="text" id="tr-holder-name" value="" placeholder="Ej: Cámara acorazada del Elíseo" />
      </div>
      <div class="grid-2">
        <div class="field">
          <label>Fecha del traspaso</label>
          <input type="text" id="tr-date" value="${escapeHtml(ov.chronicle.in_game_date || todayIso())}" />
        </div>
        <div class="field">
          <label>Estado resultante</label>
          <select id="tr-status">
            ${ITEM_STATUSES.map((s) => `<option value="${escapeHtml(s)}" ${item.status === s ? "selected" : ""}>${escapeHtml(s)}</option>`).join("")}
          </select>
        </div>
      </div>
      <div class="field">
        <label>Nota / motivo</label>
        <input type="text" id="tr-note" placeholder="Entregado, robado, vendido, perdido…" />
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:6px">
        <button type="button" class="btn btn-ghost" id="tr-cancel">Cancelar</button>
        <button type="submit" class="btn btn-gold">⇄ Confirmar traspaso</button>
      </div>
    </form>`;

  ctx.openModal(`⇄ Traspasar: ${item.name}`, html, {
    onMount: (root) => {
      root.querySelector("#tr-cancel").addEventListener("click", () => onDone());
      root.querySelector("#tr-holder-id").addEventListener("change", (e) => {
        const picked = chars.find((c) => c.id === Number(e.target.value));
        if (picked) root.querySelector("#tr-holder-name").value = picked.name;
      });
      root.querySelector("#transfer-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const hid = root.querySelector("#tr-holder-id").value ? Number(root.querySelector("#tr-holder-id").value) : null;
        const hname = root.querySelector("#tr-holder-name").value.trim();
        try {
          await ctx.api.updateItem(item.id, {
            holder_id: hid,
            holder_name: hname,
            status: root.querySelector("#tr-status").value,
            transfer_date: root.querySelector("#tr-date").value.trim() || todayIso(),
            transfer_note: root.querySelector("#tr-note").value.trim(),
          });
          await ctx.reloadOverview();
          ctx.showToast("Traspaso registrado en el historial.", "success");
          onDone();
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    },
  });
}

export function openItemsModal(ctx) {
  const ov = ctx.state.overview;
  if (!ov) return;
  let search = "";

  const renderList = (root) => {
    const freshOv = ctx.state.overview;
    const hideSec = ctx.state.hideSecrets;
    const all = (freshOv.items || []).filter((it) => !hideSec || !it.is_secret);
    const scenes = freshOv.scenes || [];
    const q = search.trim().toLowerCase();
    const list = q
      ? all.filter((it) =>
          [it.name, it.item_type, it.holder_name, it.description, it.tags]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()
            .includes(q))
      : all;

    root.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:12px">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <input type="search" id="items-search" placeholder="Filtrar objetos, portadores, #tags…" value="${escapeHtml(search)}" style="flex:1;min-width:200px" />
          <button type="button" class="btn btn-crimson btn-sm" id="items-new-btn">＋ Nuevo objeto</button>
        </div>
        ${list.length ? `
          <div style="display:flex;flex-direction:column;gap:10px;max-height:58vh;overflow:auto">
            ${list.map((it) => {
              const sc = it.scene_id ? scenes.find((s) => s.id === it.scene_id) : null;
              const hist = Array.isArray(it.history) ? it.history : [];
              return `
                <div class="card" style="padding:12px;display:flex;flex-direction:column;gap:8px">
                  <div style="display:flex;gap:12px;align-items:flex-start;justify-content:space-between;flex-wrap:wrap">
                    <div style="display:flex;gap:10px;align-items:flex-start;min-width:0;flex:1">
                      ${it.image_url ? `<img src="${escapeHtml(it.image_url)}" alt="${escapeHtml(it.name)}" style="width:52px;height:52px;object-fit:cover;border-radius:8px;border:1px solid var(--border);flex-shrink:0" />` : ""}
                      <div style="min-width:0">
                        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
                          <strong>${escapeHtml(it.name)}</strong>
                          <span class="badge">${escapeHtml(it.item_type)}</span>
                          <span class="badge badge-gold">${escapeHtml(it.status)}</span>
                          ${it.is_secret ? `<span class="badge badge-secret">Secreto ST</span>` : ""}
                        </div>
                        <div class="muted" style="font-size:0.8rem;margin-top:3px">
                          Portador: <strong>${escapeHtml(it.holder_name || "Sin portador")}</strong>
                          ${sc ? ` · Escena: ${escapeHtml(sc.title)}` : ""}
                        </div>
                        ${it.description ? `<div style="font-size:0.84rem;margin-top:4px;white-space:pre-line">${escapeHtml(it.description)}</div>` : ""}
                        ${!hideSec && it.secret_notes ? `<div class="secret-callout" style="margin-top:4px;font-size:0.8rem"><strong>Secreto ST:</strong> ${escapeHtml(it.secret_notes)}</div>` : ""}
                        ${renderTagChips(it.tags)}
                      </div>
                    </div>
                    <div style="display:flex;gap:6px;flex-shrink:0;flex-wrap:wrap">
                      <button type="button" class="btn btn-sm btn-gold" data-it-transfer="${it.id}">⇄ Traspasar</button>
                      <button type="button" class="btn btn-sm btn-ghost" data-it-edit="${it.id}">Editar</button>
                      <button type="button" class="btn btn-sm btn-danger" data-it-del="${it.id}">×</button>
                    </div>
                  </div>
                  ${hist.length ? `
                    <details class="item-history-details">
                      <summary class="muted" style="cursor:pointer;font-size:0.78rem">Historial de traspasos (${hist.length})</summary>
                      <ul class="item-history-list">
                        ${hist.slice().reverse().map((h) => `
                          <li>
                            <span class="mono muted">${escapeHtml(h.date || "")}</span>
                            <strong>${escapeHtml(h.from || "—")}</strong> → <strong>${escapeHtml(h.to || "—")}</strong>
                            ${h.note ? `<span class="muted">— ${escapeHtml(h.note)}</span>` : ""}
                          </li>`).join("")}
                      </ul>
                    </details>` : ""}
                </div>`;
            }).join("")}
          </div>` : `<div class="empty-state" style="padding:28px 16px"><div class="empty-icon">🗝</div><p>No hay objetos registrados.</p></div>`}
      </div>`;

    const sInput = root.querySelector("#items-search");
    sInput.addEventListener("input", () => {
      search = sInput.value;
      const pos = sInput.selectionStart;
      renderList(root);
      const next = root.querySelector("#items-search");
      if (next) {
        next.focus();
        if (pos !== null) next.setSelectionRange(pos, pos);
      }
    });
    root.querySelector("#items-new-btn").addEventListener("click", () =>
      openItemFormModal(ctx, null, () => openItemsModal(ctx)));
    root.querySelectorAll("[data-it-edit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const it = all.find((x) => x.id === Number(btn.dataset.itEdit));
        if (it) openItemFormModal(ctx, it, () => openItemsModal(ctx));
      });
    });
    root.querySelectorAll("[data-it-transfer]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const it = all.find((x) => x.id === Number(btn.dataset.itTransfer));
        if (it) openTransferItemModal(ctx, it, () => openItemsModal(ctx));
      });
    });
    root.querySelectorAll("[data-it-del]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!window.confirm("¿Eliminar este objeto clave?")) return;
        try {
          await ctx.api.deleteItem(Number(btn.dataset.itDel));
          await ctx.reloadOverview();
          ctx.showToast("Objeto eliminado.", "success");
          renderList(root);
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    });
  };

  ctx.openModal("🗝 Objetos Clave y Reliquias", "", {
    onMount: (root) => {
      document.getElementById("modal-card").classList.add("modal-wide");
      renderList(root);
    },
  });
}

// ---------------------------------------------------------------------------
// 4. Estadísticas de la Crónica (gráficos SVG ligeros)
// ---------------------------------------------------------------------------

function svgBarChart(entries, color = "#e11d48", maxValOverride = 0) {
  if (!entries.length) {
    return `<div class="muted" style="font-size:0.82rem;padding:8px 0">Sin datos suficientes aún.</div>`;
  }
  const maxVal = maxValOverride || Math.max(1, ...entries.map((e) => e.value));
  return `<div class="stats-bar-list">
    ${entries.map((e) => {
      const pct = Math.max(2, Math.round((e.value / maxVal) * 100));
      return `
        <div class="stats-bar-row">
          <div class="stats-bar-label" title="${escapeHtml(e.label)}">${escapeHtml(e.label)}</div>
          <svg class="stats-bar-svg" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">
            <rect x="0" y="0" width="100" height="10" rx="5" fill="rgba(255,255,255,0.08)"></rect>
            <rect x="0" y="0" width="${pct}" height="10" rx="5" fill="${escapeHtml(e.color || color)}"></rect>
          </svg>
          <div class="stats-bar-val mono">${escapeHtml(e.display ?? String(e.value))}</div>
        </div>`;
    }).join("")}
  </div>`;
}

export function openChronicleStatsModal(ctx) {
  const ov = ctx.state.overview;
  if (!ov) return;
  const ch = ov.chronicle;
  const ed = ch.edition || "V5";
  const chars = ov.characters || [];
  const pcs = chars.filter((c) => c.role === "pc");
  const npcs = chars.filter((c) => c.role === "npc");
  const antags = chars.filter((c) => c.role === "antagonist");
  const scenes = ov.scenes || [];
  const kps = ov.key_points || [];
  const sessions = ov.sessions || [];
  const rolls = ov.rolls || [];
  const items = ov.items || [];

  // Conteo por clan
  const clanMap = new Map();
  for (const c of chars) {
    const k = c.clan || "Sin clan";
    clanMap.set(k, (clanMap.get(k) || 0) + 1);
  }
  const clanBars = [...clanMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([label, value]) => ({ label, value, color: "#c8a055" }));

  // Conteo por secta / corte
  const sectMap = new Map();
  for (const c of chars) {
    const k = c.sect || "Sin afiliación";
    sectMap.set(k, (sectMap.get(k) || 0) + 1);
  }
  const sectBars = [...sectMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([label, value]) => ({ label, value, color: "#818cf8" }));

  // Tiradas y éxitos por personaje
  const rollStats = new Map();
  for (const r of rolls) {
    const nm = r.character_name || "Sin asignar";
    const prev = rollStats.get(nm) || { rolls: 0, successes: 0 };
    prev.rolls += 1;
    const succ = Number(r.result?.successes ?? r.result?.total_successes ?? 0);
    if (!Number.isNaN(succ) && succ > 0) prev.successes += succ;
    rollStats.set(nm, prev);
  }
  const rollBars = [...rollStats.entries()]
    .sort((a, b) => b[1].rolls - a[1].rolls)
    .slice(0, 8)
    .map(([label, st]) => ({
      label,
      value: st.rolls,
      display: `${st.rolls} (${st.successes}★)`,
      color: "#e11d48",
    }));

  // Estado de escenas
  const sceneStatusMap = new Map();
  for (const s of scenes) {
    const k = s.status || "Planeada";
    sceneStatusMap.set(k, (sceneStatusMap.get(k) || 0) + 1);
  }
  const statusColors = {
    Completada: "#34d399",
    "En curso": "#38bdf8",
    Planeada: "#c8a055",
    Descartada: "#6b7280",
  };
  const sceneBars = [...sceneStatusMap.entries()].map(([label, value]) => ({
    label,
    value,
    color: statusColors[label] || "#c8a055",
  }));

  // Puntos clave por visibilidad
  const kpVisMap = new Map();
  for (const k of kps) {
    const vis = k.visibility || "Oculto";
    kpVisMap.set(vis, (kpVisMap.get(vis) || 0) + 1);
  }
  const kpBars = [...kpVisMap.entries()].map(([label, value]) => ({
    label,
    value,
    color: label === "Revelado" ? "#34d399" : label === "Sospechado" ? "#f59e0b" : "#94a3b8",
  }));

  const totalSessionXp = sessions.reduce((acc, s) => acc + (Number(s.xp_awarded) || 0), 0);

  const html = `
    <div style="display:flex;flex-direction:column;gap:14px">
      <div class="muted" style="font-size:0.83rem">
        ${escapeHtml(ch.title)} · <strong>${escapeHtml(editionLabel(ed))}</strong> · Noche ${ch.night_count || 1}
        ${ch.in_game_date ? ` (${escapeHtml(formatSpanishDate(ch.in_game_date, { short: true }))})` : ""}
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px">
        <div class="card" style="padding:10px;text-align:center">
          <div class="mono" style="font-size:1.35rem;font-weight:700">${pcs.length} / ${npcs.length} / ${antags.length}</div>
          <div class="muted" style="font-size:0.74rem">PJs / PNJs / Antag.</div>
        </div>
        <div class="card" style="padding:10px;text-align:center">
          <div class="mono" style="font-size:1.35rem;font-weight:700">${sessions.length}</div>
          <div class="muted" style="font-size:0.74rem">Sesiones (${totalSessionXp} PX)</div>
        </div>
        <div class="card" style="padding:10px;text-align:center">
          <div class="mono" style="font-size:1.35rem;font-weight:700">${scenes.length}</div>
          <div class="muted" style="font-size:0.74rem">Escenas</div>
        </div>
        <div class="card" style="padding:10px;text-align:center">
          <div class="mono" style="font-size:1.35rem;font-weight:700">${rolls.length}</div>
          <div class="muted" style="font-size:0.74rem">Tiradas</div>
        </div>
        <div class="card" style="padding:10px;text-align:center">
          <div class="mono" style="font-size:1.35rem;font-weight:700">${kps.length} / ${items.length}</div>
          <div class="muted" style="font-size:0.74rem">Pistas / Objetos</div>
        </div>
      </div>

      <div class="grid-2" style="gap:12px">
        <div class="sheet-section" style="margin:0">
          <h3>🎲 Tiradas y éxitos (últimas ${rolls.length})</h3>
          ${svgBarChart(rollBars, "#e11d48")}
        </div>
        <div class="sheet-section" style="margin:0">
          <h3>🩸 Distribución por Clan</h3>
          ${svgBarChart(clanBars, "#c8a055")}
        </div>
        <div class="sheet-section" style="margin:0">
          <h3>🎬 Estado de Escenas</h3>
          ${svgBarChart(sceneBars)}
        </div>
        <div class="sheet-section" style="margin:0">
          <h3>🏛 ${ed === "VDA20" ? "Cortes" : "Sectas"} / Facciones</h3>
          ${svgBarChart(sectBars, "#818cf8")}
        </div>
      </div>

      <div class="grid-2" style="gap:12px">
        <div class="sheet-section" style="margin:0">
          <h3>🧩 Visibilidad de Puntos Clave</h3>
          ${svgBarChart(kpBars)}
        </div>
        <div class="sheet-section" style="margin:0">
          <h3>⚡ PX acumulados por PJ</h3>
          ${pcs.length ? `
            <table class="mini-table" style="width:100%;margin-top:6px;font-size:0.82rem">
              <thead><tr><th style="text-align:left">Personaje</th><th>Total</th><th>Gastado</th><th>Disp.</th></tr></thead>
              <tbody>
                ${pcs.map((pc) => {
                  const tr = normalizeTraits(pc.traits, ed);
                  const tot = Number(tr.xp_total || 0);
                  const sp = Number(tr.xp_spent || 0);
                  return `<tr><td><strong>${escapeHtml(pc.name)}</strong></td><td class="mono" style="text-align:center">${tot}</td><td class="mono" style="text-align:center">${sp}</td><td class="mono" style="text-align:center">${tot - sp}</td></tr>`;
                }).join("")}
              </tbody>
            </table>` : `<div class="muted" style="font-size:0.82rem;padding:8px 0">No hay PJs registrados.</div>`}
        </div>
      </div>
    </div>`;

  ctx.openModal("📊 Estadísticas de la Crónica", html, {
    onMount: () => {
      document.getElementById("modal-card").classList.add("modal-wide");
    },
  });
}

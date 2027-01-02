// Vista: Dominios, Feudos, Rebaños y Mapa de la Ciudad / Comarca

import { getEdition, getDomains, getCharacters } from "../state.js";
import {
  DOMAIN_TYPES,
  MASQUERADE_STATUSES,
  PIN_TYPES,
  escapeHtml,
  readImageAsDataUrl,
} from "../utils.js";
import { openCharacterSheetModal } from "./sheet.js";

let placingPin = false;
let placingZone = false;
let showPinsLayer = true;
let showZonesLayer = true;

function masqBadgeClass(status) {
  if (status === "Segura") return "badge-emerald";
  if (status === "Bajo presión") return "badge-gold";
  if (status === "Inestable") return "badge-amber";
  return "badge-crimson";
}

export function renderDomainsView(container, ctx) {
  const edition = getEdition();
  const { chronicle } = ctx.state.overview;
  const domains = getDomains();
  const charMap = new Map(ctx.state.overview.characters.map((c) => [c.id, c]));
  const masqLabel = edition === "VDA20" ? "Silencio de la Sangre" : "Mascarada";

  const cardsHtml = domains.length
    ? domains.map((d) => {
        const ctrl = d.controller_id ? charMap.get(d.controller_id) : null;
        return `
          <article class="card ${d.masquerade_status === "Comprometida" || d.masquerade_status === "Caza de Sangre" ? "card-crimson" : ""}">
            <div class="card-header">
              <div>
                <div class="badges" style="margin-bottom:5px">
                  <span class="badge badge-gold">${escapeHtml(d.domain_type)}</span>
                  <span class="badge ${masqBadgeClass(d.masquerade_status)}">${masqLabel}: ${escapeHtml(d.masquerade_status)}</span>
                  <span class="badge mono">Caza Dif. ${d.hunting_difficulty}</span>
                  ${d.is_secret ? `<span class="badge badge-secret">Secreto</span>` : ""}
                </div>
                <h3>${escapeHtml(d.name)}</h3>
                <div class="muted" style="font-size:0.8rem">
                  Señor / Control: ${ctrl && (!ctx.state.hideSecrets || !ctrl.is_secret)
                    ? `<button type="button" class="link-btn" data-open-sheet="${ctrl.id}">${escapeHtml(ctrl.name)}</button>`
                    : escapeHtml(d.controller_name || "Sin asignar / Libre")}
                </div>
              </div>
              <div class="card-actions">
                <button class="icon-btn" data-edit-dom="${d.id}" title="Editar">✎</button>
                <button class="icon-btn" data-del-dom="${d.id}" title="Eliminar">🗑</button>
              </div>
            </div>

            ${d.description ? `<p class="soft" style="font-size:0.85rem">${escapeHtml(d.description)}</p>` : ""}
            ${d.conflicts ? `<div class="scene-block" style="margin-top:6px"><div class="scene-block-label">Conflictos activos</div>${escapeHtml(d.conflicts)}</div>` : ""}
            ${!ctx.state.hideSecrets && d.secret_notes ? `
              <div class="secret-box">
                <div class="secret-box-title">Nota secreta del Narrador</div>
                ${escapeHtml(d.secret_notes)}
              </div>` : ""}
          </article>`;
      }).join("")
    : `<div class="empty-state" style="grid-column:1/-1">
         <h3>Sin dominios registrados</h3>
         <p>Controla los distritos, feudos, refugios, Elíseos y cotos de caza de tu crónica.</p>
       </div>`;

  container.innerHTML = `
    <div class="view-header">
      <div>
        <h1>${edition === "VDA20" ? "Feudos, Dominios y Rebaños" : "Dominios, Distritos y Rebaños"}</h1>
        <div class="view-header-sub">Dificultad de caza, estado de ${masqLabel}, señores y mapa local de la crónica.</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-sm" id="btn-upload-map">🗺 ${chronicle.map_image_url ? "Cambiar mapa" : "Subir mapa"}</button>
        ${chronicle.map_image_url ? `<button class="btn btn-sm btn-ghost" id="btn-remove-map">Quitar mapa</button>` : ""}
        <input type="file" id="map-file-input" accept="image/*" hidden />
        <button class="btn btn-crimson" id="btn-new-domain">+ Nuevo ${edition === "VDA20" ? "feudo" : "dominio"}</button>
      </div>
    </div>

    ${chronicle.map_image_url ? `
      <section class="card card-gold" style="margin-bottom:18px;padding:12px">
        <div class="card-header" style="margin-bottom:8px;flex-wrap:wrap;gap:8px">
          <h3>Mapa de ${escapeHtml(chronicle.title)}</h3>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
            <label class="badge" style="cursor:pointer;display:flex;align-items:center;gap:4px">
              <input type="checkbox" id="chk-layer-zones" ${showZonesLayer ? "checked" : ""} /> Zonas (${(ctx.state.overview.map_zones || []).length})
            </label>
            <label class="badge" style="cursor:pointer;display:flex;align-items:center;gap:4px">
              <input type="checkbox" id="chk-layer-pins" ${showPinsLayer ? "checked" : ""} /> Pines (${(ctx.state.overview.map_pins || []).length})
            </label>
            <button class="btn btn-xs ${placingZone ? "btn-crimson" : ""}" id="btn-toggle-zone">
              ${placingZone ? "✕ Cancelar zona" : "⭕ Colocar zona"}
            </button>
            <button class="btn btn-xs ${placingPin ? "btn-crimson" : "btn-gold"}" id="btn-toggle-pin">
              ${placingPin ? "✕ Cancelar pin" : "📍 Colocar pin"}
            </button>
            <button class="btn btn-xs btn-ghost" id="btn-zoom-map">⤢ Ampliar</button>
          </div>
        </div>
        <div class="chronicle-map-wrap">
          <div class="map-stage ${placingPin || placingZone ? "placing" : ""}" id="map-stage">
            <img src="${escapeHtml(chronicle.map_image_url)}" alt="Mapa de la crónica" id="chronicle-map-img" class="chronicle-map-img" />
            ${showZonesLayer ? (ctx.state.overview.map_zones || [])
              .filter((z) => !ctx.state.hideSecrets || !z.is_secret)
              .map((z) => `
                <button type="button" class="map-zone ${z.is_secret ? "secret" : ""}"
                        data-zone-id="${z.id}"
                        style="left:${z.x_pct}%;top:${z.y_pct}%;width:${(z.radius_pct || 12) * 2}%;aspect-ratio:1/1;--zone-color:${escapeHtml(z.color || "#e11d48")}"
                        title="${escapeHtml(z.label)}${z.notes ? `: ${escapeHtml(z.notes)}` : ""}">
                  <span class="map-zone-label">${escapeHtml(z.label)}</span>
                </button>`).join("") : ""}
            ${showPinsLayer ? (ctx.state.overview.map_pins || [])
              .filter((p) => !ctx.state.hideSecrets || !p.is_secret)
              .map((p) => `
                <button type="button" class="map-pin ${p.is_secret ? "secret" : ""}"
                        data-pin-id="${p.id}"
                        style="left:${p.x_pct}%;top:${p.y_pct}%;--pin-color:${escapeHtml(p.color || "#e11d48")}"
                        title="${escapeHtml(p.label)} (${escapeHtml(p.pin_type)})">
                  <span class="map-pin-dot"></span>
                  <span class="map-pin-label">${escapeHtml(p.label)}</span>
                </button>`).join("") : ""}
          </div>
        </div>
      </section>` : ""}

    <div class="grid-cards">${cardsHtml}</div>
  `;

  // Subir mapa
  const mapInput = container.querySelector("#map-file-input");
  container.querySelector("#btn-upload-map").addEventListener("click", () => mapInput.click());
  mapInput.addEventListener("change", async () => {
    const file = mapInput.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readImageAsDataUrl(file);
      const up = await ctx.api.uploadImage(file.name, dataUrl);
      await ctx.api.updateChronicle(chronicle.id, { map_image_url: up.url });
      await ctx.reloadOverview();
      renderDomainsView(container, ctx);
      ctx.showToast("Mapa guardado en la crónica.", "success");
    } catch (err) {
      ctx.showToast(err.message, "error");
    } finally {
      mapInput.value = "";
    }
  });

  container.querySelector("#btn-remove-map")?.addEventListener("click", async () => {
    if (!confirm("¿Quitar la imagen del mapa de la crónica?")) return;
    try {
      await ctx.api.updateChronicle(chronicle.id, { map_image_url: "" });
      await ctx.reloadOverview();
      renderDomainsView(container, ctx);
    } catch (err) {
      ctx.showToast(err.message, "error");
    }
  });

  container.querySelector("#chk-layer-zones")?.addEventListener("change", (e) => {
    showZonesLayer = e.target.checked;
    renderDomainsView(container, ctx);
  });
  container.querySelector("#chk-layer-pins")?.addEventListener("change", (e) => {
    showPinsLayer = e.target.checked;
    renderDomainsView(container, ctx);
  });

  container.querySelector("#btn-toggle-pin")?.addEventListener("click", () => {
    placingPin = !placingPin;
    if (placingPin) placingZone = false;
    renderDomainsView(container, ctx);
  });

  container.querySelector("#btn-toggle-zone")?.addEventListener("click", () => {
    placingZone = !placingZone;
    if (placingZone) placingPin = false;
    renderDomainsView(container, ctx);
  });

  container.querySelector("#map-stage")?.addEventListener("click", (ev) => {
    if (ev.target.closest("[data-pin-id]") || ev.target.closest("[data-zone-id]")) return;
    if (!placingPin && !placingZone) return;
    const img = container.querySelector("#chronicle-map-img");
    const rect = img.getBoundingClientRect();
    const xPct = Math.round(Math.max(0, Math.min(100, ((ev.clientX - rect.left) / rect.width) * 100)) * 10) / 10;
    const yPct = Math.round(Math.max(0, Math.min(100, ((ev.clientY - rect.top) / rect.height) * 100)) * 10) / 10;
    if (placingZone) {
      placingZone = false;
      openZoneModal(ctx, null, xPct, yPct, () => renderDomainsView(container, ctx));
    } else {
      placingPin = false;
      openPinModal(ctx, null, xPct, yPct, () => renderDomainsView(container, ctx));
    }
  });

  container.querySelectorAll("[data-zone-id]").forEach((btn) => {
    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const zone = (ctx.state.overview.map_zones || []).find((z) => z.id === Number(btn.dataset.zoneId));
      if (zone) openZoneModal(ctx, zone, zone.x_pct, zone.y_pct, () => renderDomainsView(container, ctx));
    });
  });

  container.querySelectorAll("[data-pin-id]").forEach((btn) => {
    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const pin = (ctx.state.overview.map_pins || []).find((p) => p.id === Number(btn.dataset.pinId));
      if (pin) openPinModal(ctx, pin, pin.x_pct, pin.y_pct, () => renderDomainsView(container, ctx));
    });
  });

  container.querySelector("#btn-zoom-map")?.addEventListener("click", () => {
    ctx.openModal(`Mapa — ${chronicle.title}`, `
      <div style="text-align:center">
        <img src="${escapeHtml(chronicle.map_image_url)}" alt="Mapa ampliado" style="max-width:100%;max-height:74vh;border-radius:8px;border:1px solid var(--border-strong)" />
      </div>`, {
      onMount: () => document.getElementById("modal-card").classList.add("modal-wide"),
    });
  });

  container.querySelector("#btn-new-domain").addEventListener("click", () => openDomainModal(ctx, null));
  container.querySelectorAll("[data-open-sheet]").forEach((btn) => {
    btn.addEventListener("click", () => openCharacterSheetModal(ctx, Number(btn.dataset.openSheet)));
  });
  container.querySelectorAll("[data-edit-dom]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const dom = ctx.state.overview.domains.find((d) => d.id === Number(btn.dataset.editDom));
      if (dom) openDomainModal(ctx, dom);
    });
  });
  container.querySelectorAll("[data-del-dom]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const dom = ctx.state.overview.domains.find((d) => d.id === Number(btn.dataset.delDom));
      if (!dom || !confirm(`¿Eliminar “${dom.name}”?`)) return;
      try {
        await ctx.api.deleteDomain(dom.id);
        await ctx.reloadOverview();
        renderDomainsView(container, ctx);
        ctx.showToast("Dominio eliminado.", "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });
}

function openDomainModal(ctx, existing = null) {
  const isEdit = Boolean(existing);
  const edition = getEdition();
  const masqLabel = edition === "VDA20" ? "Silencio de la Sangre" : "Mascarada";
  const chars = getCharacters({ includeHidden: true });
  const d = existing || {
    name: "",
    domain_type: edition === "VDA20" ? "Feudo / Comarca" : "Distrito / Dominio",
    controller_id: "",
    controller_name: "",
    hunting_difficulty: 3,
    masquerade_status: "Segura",
    description: "",
    conflicts: "",
    is_secret: false,
    secret_notes: "",
  };

  ctx.openModal(isEdit ? `Editar: ${d.name}` : "Nuevo dominio / feudo", `
    <form id="dom-form" class="form-grid">
      <div class="field form-full">
        <label for="dm-name">Nombre *</label>
        <input id="dm-name" required value="${escapeHtml(d.name)}" placeholder="Ej: Barrio Gótico, Feudo de Ávila..." />
      </div>
      <div class="field">
        <label for="dm-type">Tipo</label>
        <select id="dm-type">
          ${DOMAIN_TYPES.map((t) => `<option value="${t}" ${d.domain_type === t ? "selected" : ""}>${t}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="dm-masq">Estado de ${masqLabel}</label>
        <select id="dm-masq">
          ${MASQUERADE_STATUSES.map((m) => `<option value="${m}" ${d.masquerade_status === m ? "selected" : ""}>${m}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="dm-ctrl">Controlador (personaje de la crónica)</label>
        <select id="dm-ctrl">
          <option value="">— Ninguno / Externo —</option>
          ${chars.map((c) => `<option value="${c.id}" ${Number(d.controller_id) === c.id ? "selected" : ""}>${escapeHtml(c.name)}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="dm-ctrlname">Nombre libre de controlador (opcional)</label>
        <input id="dm-ctrlname" value="${escapeHtml(d.controller_name)}" placeholder="Ej: La Iglesia, el Príncipe..." />
      </div>
      <div class="field">
        <label for="dm-hunt">Dificultad de caza (1–10)</label>
        <input id="dm-hunt" type="number" min="1" max="10" value="${d.hunting_difficulty || 3}" />
      </div>
      <div class="field" style="justify-content:flex-end">
        <label class="checkbox-row" style="margin-top:16px">
          <input type="checkbox" id="dm-secret" ${d.is_secret ? "checked" : ""} />
          <span>Oculto en Modo Pantalla</span>
        </label>
      </div>
      <div class="field form-full">
        <label for="dm-desc">Descripción / Recursos / Presas</label>
        <textarea id="dm-desc" rows="2">${escapeHtml(d.description)}</textarea>
      </div>
      <div class="field form-full">
        <label for="dm-conf">Conflictos activos</label>
        <textarea id="dm-conf" rows="2">${escapeHtml(d.conflicts)}</textarea>
      </div>
      <div class="field form-full">
        <label for="dm-snotes">Notas secretas del Narrador</label>
        <textarea id="dm-snotes" rows="2">${escapeHtml(d.secret_notes)}</textarea>
      </div>
      <div class="form-footer form-full">
        <button type="button" class="btn" id="dm-cancel">Cancelar</button>
        <button type="submit" class="btn btn-crimson">${isEdit ? "Guardar cambios" : "Crear dominio"}</button>
      </div>
    </form>`, {
    onMount: (root) => {
      root.querySelector("#dm-cancel").addEventListener("click", ctx.closeModal);
      root.querySelector("#dom-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const ctrlId = root.querySelector("#dm-ctrl").value;
        const payload = {
          name: root.querySelector("#dm-name").value.trim(),
          domain_type: root.querySelector("#dm-type").value,
          masquerade_status: root.querySelector("#dm-masq").value,
          controller_id: ctrlId ? Number(ctrlId) : null,
          controller_name: root.querySelector("#dm-ctrlname").value.trim(),
          hunting_difficulty: Number(root.querySelector("#dm-hunt").value) || 3,
          is_secret: root.querySelector("#dm-secret").checked,
          description: root.querySelector("#dm-desc").value.trim(),
          conflicts: root.querySelector("#dm-conf").value.trim(),
          secret_notes: root.querySelector("#dm-snotes").value.trim(),
        };
        try {
          if (isEdit) {
            await ctx.api.updateDomain(d.id, payload);
            ctx.showToast("Dominio actualizado.", "success");
          } else {
            await ctx.api.createDomain(ctx.state.activeChronicleId, payload);
            ctx.showToast("Dominio creado.", "success");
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


function openPinModal(ctx, existing, xPct, yPct, onDone) {
  const isEdit = Boolean(existing);
  const p = existing || {
    label: "",
    pin_type: "Dominio",
    color: "#e11d48",
    link_kind: "",
    link_id: "",
    notes: "",
    is_secret: false,
    x_pct: xPct,
    y_pct: yPct,
  };
  const chars = getCharacters({ includeHidden: true });

  ctx.openModal(isEdit ? `Pin: ${p.label}` : "Nuevo pin en el mapa", `
    <form id="pin-form" class="form-grid">
      <div class="field form-full">
        <label>Etiqueta *</label>
        <input id="pn-label" required value="${escapeHtml(p.label)}" placeholder="Ej: Elíseo del Palace, Refugio de Clara..." />
      </div>
      <div class="field">
        <label>Tipo</label>
        <select id="pn-type">
          ${PIN_TYPES.map((t) => `<option value="${t}" ${p.pin_type === t ? "selected" : ""}>${t}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label>Color</label>
        <select id="pn-color">
          <option value="#e11d48" ${p.color === "#e11d48" ? "selected" : ""}>Carmesí (peligro / clave)</option>
          <option value="#c8a055" ${p.color === "#c8a055" ? "selected" : ""}>Dorado (Elíseo / PJ)</option>
          <option value="#34d399" ${p.color === "#34d399" ? "selected" : ""}>Esmeralda (seguro / refugio)</option>
          <option value="#a78bfa" ${p.color === "#a78bfa" ? "selected" : ""}>Violeta (intriga / místico)</option>
          <option value="#38bdf8" ${p.color === "#38bdf8" ? "selected" : ""}>Azul (caza / información)</option>
        </select>
      </div>
      <div class="field form-full">
        <label>Enlazar con personaje (opcional)</label>
        <select id="pn-char">
          <option value="">— Ninguno —</option>
          ${chars.map((c) => `<option value="${c.id}" ${p.link_kind === "character" && Number(p.link_id) === c.id ? "selected" : ""}>${escapeHtml(c.name)}</option>`).join("")}
        </select>
      </div>
      <div class="field form-full">
        <label>Notas</label>
        <textarea id="pn-notes" rows="2">${escapeHtml(p.notes)}</textarea>
      </div>
      <div class="field form-full">
        <label class="checkbox-row">
          <input type="checkbox" id="pn-secret" ${p.is_secret ? "checked" : ""} />
          <span>Oculto en Modo Pantalla y en /mesa</span>
        </label>
      </div>
      <div class="form-footer form-full" style="justify-content:space-between">
        <div>
          ${isEdit ? `<button type="button" class="btn btn-danger" id="pn-del">Eliminar pin</button>` : ""}
          ${isEdit && p.link_kind === "character" && p.link_id ? `<button type="button" class="btn btn-gold" id="pn-open-char">📋 Abrir ficha</button>` : ""}
        </div>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn" id="pn-cancel">Cancelar</button>
          <button type="submit" class="btn btn-crimson">${isEdit ? "Guardar" : "Colocar pin"}</button>
        </div>
      </div>
    </form>`, {
    onMount: (root) => {
      root.querySelector("#pn-cancel").addEventListener("click", ctx.closeModal);
      root.querySelector("#pn-open-char")?.addEventListener("click", () => openCharacterSheetModal(ctx, Number(p.link_id)));
      root.querySelector("#pn-del")?.addEventListener("click", async () => {
        if (!confirm(`¿Eliminar el pin “${p.label}”?`)) return;
        try {
          await ctx.api.deleteMapPin(p.id);
          ctx.closeModal();
          await ctx.reloadOverview();
          onDone();
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
      root.querySelector("#pin-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const cid = root.querySelector("#pn-char").value;
        const payload = {
          label: root.querySelector("#pn-label").value.trim(),
          pin_type: root.querySelector("#pn-type").value,
          color: root.querySelector("#pn-color").value,
          link_kind: cid ? "character" : "",
          link_id: cid ? Number(cid) : null,
          notes: root.querySelector("#pn-notes").value.trim(),
          is_secret: root.querySelector("#pn-secret").checked,
          x_pct: p.x_pct,
          y_pct: p.y_pct,
        };
        try {
          if (isEdit) await ctx.api.updateMapPin(p.id, payload);
          else await ctx.api.createMapPin(ctx.state.activeChronicleId, payload);
          ctx.closeModal();
          await ctx.reloadOverview();
          onDone();
          ctx.showToast("Pin guardado en el mapa.", "success");
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    },
  });
}

function openZoneModal(ctx, existing = null, xPct = 50, yPct = 50, onDone = () => {}) {
  const isEdit = Boolean(existing);
  const domains = ctx.state.overview?.domains || [];
  const z = existing || {
    label: "",
    x_pct: xPct,
    y_pct: yPct,
    radius_pct: 12,
    color: "#e11d48",
    domain_id: "",
    notes: "",
    is_secret: false,
  };

  ctx.openModal(isEdit ? `Zona: ${z.label}` : "Nueva zona de dominio", `
    <form id="zone-form" class="form-grid">
      <div class="field form-full">
        <label>Nombre de la zona *</label>
        <input id="zn-label" required value="${escapeHtml(z.label)}" placeholder="Ej: Territorio Brujah, Coto del Palacio…" />
      </div>
      <div class="field">
        <label>Radio (% del mapa): <strong id="zn-rad-val">${z.radius_pct || 12}%</strong></label>
        <input id="zn-rad" type="range" min="3" max="45" step="1" value="${z.radius_pct || 12}" />
      </div>
      <div class="field">
        <label>Color</label>
        <select id="zn-color">
          <option value="#e11d48" ${z.color === "#e11d48" ? "selected" : ""}>Carmesí (Peligro / Sabbat / SI)</option>
          <option value="#c8a055" ${z.color === "#c8a055" ? "selected" : ""}>Dorado (Camarilla / Elíseo)</option>
          <option value="#34d399" ${z.color === "#34d399" ? "selected" : ""}>Esmeralda (Anarquista / Coterie)</option>
          <option value="#a78bfa" ${z.color === "#a78bfa" ? "selected" : ""}>Violeta (Místico / Tremere)</option>
          <option value="#38bdf8" ${z.color === "#38bdf8" ? "selected" : ""}>Azul (Neutral / Caza)</option>
        </select>
      </div>
      <div class="field form-full">
        <label>Vincular a dominio / feudo (opcional)</label>
        <select id="zn-dom">
          <option value="">— Ninguno —</option>
          ${domains.map((d) => `<option value="${d.id}" ${Number(z.domain_id) === d.id ? "selected" : ""}>${escapeHtml(d.name)}</option>`).join("")}
        </select>
      </div>
      <div class="field form-full">
        <label>Notas</label>
        <textarea id="zn-notes" rows="2">${escapeHtml(z.notes || "")}</textarea>
      </div>
      <div class="field form-full">
        <label class="checkbox-row">
          <input type="checkbox" id="zn-secret" ${z.is_secret ? "checked" : ""} />
          <span>Ocultar en Modo Pantalla y en /mesa</span>
        </label>
      </div>
      <div class="form-footer form-full" style="justify-content:space-between">
        <div>${isEdit ? `<button type="button" class="btn btn-danger" id="zn-del">Eliminar zona</button>` : ""}</div>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn" id="zn-cancel">Cancelar</button>
          <button type="submit" class="btn btn-crimson">${isEdit ? "Guardar" : "Crear zona"}</button>
        </div>
      </div>
    </form>`, {
    onMount: (root) => {
      root.querySelector("#zn-rad").addEventListener("input", (e) => {
        root.querySelector("#zn-rad-val").textContent = `${e.target.value}%`;
      });
      root.querySelector("#zn-cancel").addEventListener("click", ctx.closeModal);
      root.querySelector("#zn-del")?.addEventListener("click", async () => {
        if (!confirm(`¿Eliminar la zona “${z.label}”?`)) return;
        try {
          await ctx.api.deleteMapZone(z.id);
          ctx.closeModal();
          await ctx.reloadOverview();
          onDone();
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
      root.querySelector("#zone-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const did = root.querySelector("#zn-dom").value;
        const payload = {
          label: root.querySelector("#zn-label").value.trim(),
          radius_pct: Number(root.querySelector("#zn-rad").value) || 12,
          color: root.querySelector("#zn-color").value,
          domain_id: did ? Number(did) : null,
          notes: root.querySelector("#zn-notes").value.trim(),
          is_secret: root.querySelector("#zn-secret").checked,
          x_pct: z.x_pct,
          y_pct: z.y_pct,
        };
        try {
          if (isEdit) await ctx.api.updateMapZone(z.id, payload);
          else await ctx.api.createMapZone(ctx.state.activeChronicleId, payload);
          ctx.closeModal();
          await ctx.reloadOverview();
          onDone();
          ctx.showToast("Zona guardada en el mapa.", "success");
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    },
  });
}

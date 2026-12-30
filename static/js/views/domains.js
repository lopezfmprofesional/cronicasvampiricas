// Vista: Dominios, Feudos, Rebaños y Mapa de la Ciudad / Comarca

import { getEdition, getDomains, getCharacters } from "../state.js";
import {
  DOMAIN_TYPES,
  MASQUERADE_STATUSES,
  escapeHtml,
  readImageAsDataUrl,
} from "../utils.js";
import { openCharacterSheetModal } from "./sheet.js";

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
        <div class="card-header" style="margin-bottom:8px">
          <h3>Mapa de ${escapeHtml(chronicle.title)}</h3>
          <span class="muted" style="font-size:0.76rem">Clic en la imagen para ampliar</span>
        </div>
        <div class="chronicle-map-wrap">
          <img src="${escapeHtml(chronicle.map_image_url)}" alt="Mapa de la crónica" id="chronicle-map-img" class="chronicle-map-img" />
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

  container.querySelector("#chronicle-map-img")?.addEventListener("click", () => {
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

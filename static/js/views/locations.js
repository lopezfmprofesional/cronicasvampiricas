// Vista: Lugares y Localizaciones clave (foto opcional, sucesos, vampiros y enlace con escenas)

import { getLocations, getDomains, getCharacters, getScenes } from "../state.js";
import {
  LOCATION_TYPES,
  escapeHtml,
  roleLabel,
  renderWikiLinksHtml,
  readImageAsDataUrl,
} from "../utils.js";
import { openCharacterSheetModal } from "./sheet.js";
import { renderTagChips } from "../tags.js";

const locFilter = { search: "", type: "" };

export function renderLocationsView(container, ctx) {
  const allLocs = getLocations();
  const domains = ctx.state.overview?.domains || [];
  const domainMap = new Map(domains.map((d) => [d.id, d]));
  const charMap = new Map((ctx.state.overview?.characters || []).map((c) => [c.id, c]));
  const scenes = getScenes();

  const q = locFilter.search.trim().toLowerCase();
  const filtered = allLocs.filter((loc) => {
    if (locFilter.type && loc.location_type !== locFilter.type) return false;
    if (q) {
      const hay = [loc.name, loc.location_type, loc.address_area, loc.description, loc.notable_events, loc.tags]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const cardsHtml = filtered.length
    ? filtered.map((loc) => {
        const dom = loc.domain_id ? domainMap.get(loc.domain_id) : null;
        const relChars = (loc.character_ids || [])
          .map((id) => charMap.get(id))
          .filter((c) => c && (!ctx.state.hideSecrets || !c.is_secret));
        const linkedScenes = scenes.filter((sc) => Number(sc.location_id) === loc.id);

        return `
          <article class="card location-card ${loc.is_secret ? "card-crimson" : ""}">
            ${loc.image_url ? `<img src="${escapeHtml(loc.image_url)}" alt="${escapeHtml(loc.name)}" class="location-card-img" data-open-loc="${loc.id}" />` : ""}
            <div class="card-header" style="margin-bottom:6px">
              <div style="min-width:0">
                <div class="badges" style="margin-bottom:5px">
                  <span class="badge badge-gold">${escapeHtml(loc.location_type || "Lugar")}</span>
                  ${dom && (!ctx.state.hideSecrets || !dom.is_secret) ? `<span class="badge">🏰 ${escapeHtml(dom.name)}</span>` : ""}
                  ${linkedScenes.length ? `<span class="badge badge-emerald">❖ ${linkedScenes.length} escena(s)</span>` : ""}
                  ${loc.is_secret ? `<span class="badge badge-secret">Secreto</span>` : ""}
                </div>
                <h3><button type="button" class="link-btn" style="font-size:1.05rem;font-weight:700" data-open-loc="${loc.id}">${escapeHtml(loc.name)}</button></h3>
                ${loc.address_area ? `<div class="muted" style="font-size:0.8rem">⌖ ${escapeHtml(loc.address_area)}</div>` : ""}
              </div>
              <div class="card-actions">
                <button class="icon-btn" data-spot-loc="${loc.id}" title="Proyectar foto y descripción en /mesa">📺</button>
                <button class="icon-btn" data-edit-loc="${loc.id}" title="Editar lugar">✎</button>
                <button class="icon-btn" data-del-loc="${loc.id}" title="Eliminar lugar">🗑</button>
              </div>
            </div>

            ${loc.description ? `<p class="soft" style="font-size:0.85rem;margin-bottom:6px">${renderWikiLinksHtml(loc.description, ctx.state.overview, ctx.state.hideSecrets)}</p>` : ""}

            ${loc.notable_events ? `
              <div class="scene-block" style="margin-top:6px">
                <div class="scene-block-label">Sucesos relevantes</div>
                <div style="font-size:0.82rem">${renderWikiLinksHtml(loc.notable_events, ctx.state.overview, ctx.state.hideSecrets)}</div>
              </div>` : ""}

            ${relChars.length ? `
              <div class="badges" style="margin-top:8px">
                <span class="muted" style="font-size:0.74rem">Vampiros / PNJs:</span>
                ${relChars.map((c) => `
                  <button type="button" class="badge badge-click ${c.role === "pc" ? "badge-gold" : c.role === "antagonist" ? "badge-crimson" : "badge-violet"}" data-open-sheet="${c.id}">
                    ${escapeHtml(c.name)}
                  </button>`).join("")}
              </div>` : ""}

            ${linkedScenes.length ? `
              <div class="badges" style="margin-top:7px">
                <span class="muted" style="font-size:0.74rem">Escenas:</span>
                ${linkedScenes.map((sc) => `
                  <button type="button" class="badge badge-click" data-open-scene="${sc.id}" title="Dirigir escena en vivo">
                    ❖ S${sc.session_number} #${sc.scene_order || 1}: ${escapeHtml(sc.title)}
                  </button>`).join("")}
              </div>` : ""}

            ${renderTagChips(loc.tags)}

            ${!ctx.state.hideSecrets && loc.secret_notes ? `
              <div class="secret-box" style="margin-top:8px">
                <div class="secret-box-title">Notas secretas del Narrador</div>
                <div>${renderWikiLinksHtml(loc.secret_notes, ctx.state.overview, ctx.state.hideSecrets)}</div>
              </div>` : ""}
          </article>`;
      }).join("")
    : `<div class="empty-state" style="grid-column:1/-1">
         <h3>${allLocs.length ? "Sin lugares que coincidan" : "Sin lugares registrados todavía"}</h3>
         <p>Guarda refugios, Elíseos, clubs nocturnos, criptas o cualquier localización con foto, historia, sucesos y vampiros vinculados. Después podrás enlazarla desde cada escena.</p>
         ${allLocs.length ? "" : `<button class="btn btn-crimson" id="empty-new-loc" style="margin-top:10px">+ Crear primer lugar</button>`}
       </div>`;

  container.innerHTML = `
    <div class="view-header">
      <div>
        <h1>Lugares y Localizaciones</h1>
        <div class="view-header-sub">
          <strong>${allLocs.length} lugar(es)</strong> registrados · enlazables desde cualquier escena y proyectables en <code>/mesa</code>.
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-crimson" id="btn-new-loc">+ Nuevo lugar</button>
      </div>
    </div>

    <div class="toolbar">
      <input type="search" id="loc-search" placeholder="Buscar lugar, barrio, suceso, #tag…" value="${escapeHtml(locFilter.search)}" style="min-width:220px;flex:1" />
      <select id="loc-type">
        <option value="">Todos los tipos</option>
        ${LOCATION_TYPES.map((t) => `<option value="${escapeHtml(t)}" ${locFilter.type === t ? "selected" : ""}>${escapeHtml(t)}</option>`).join("")}
      </select>
      <button class="btn btn-sm btn-ghost" id="loc-clear">Limpiar</button>
    </div>

    <div class="grid-cards">${cardsHtml}</div>
  `;

  container.querySelector("#btn-new-loc")?.addEventListener("click", () => openLocationModal(ctx, null));
  container.querySelector("#empty-new-loc")?.addEventListener("click", () => openLocationModal(ctx, null));

  container.querySelector("#loc-search")?.addEventListener("input", (e) => {
    locFilter.search = e.target.value;
    renderLocationsView(container, ctx);
    const inp = container.querySelector("#loc-search");
    if (inp) {
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    }
  });
  container.querySelector("#loc-type")?.addEventListener("change", (e) => {
    locFilter.type = e.target.value;
    renderLocationsView(container, ctx);
  });
  container.querySelector("#loc-clear")?.addEventListener("click", () => {
    locFilter.search = "";
    locFilter.type = "";
    renderLocationsView(container, ctx);
  });

  container.querySelectorAll("[data-open-loc]").forEach((el) => {
    el.addEventListener("click", () => openLocationDetailModal(ctx, Number(el.dataset.openLoc)));
  });
  container.querySelectorAll("[data-open-sheet]").forEach((btn) => {
    btn.addEventListener("click", () => openCharacterSheetModal(ctx, Number(btn.dataset.openSheet)));
  });
  container.querySelectorAll("[data-open-scene]").forEach((btn) => {
    btn.addEventListener("click", () => ctx.openLiveScene(Number(btn.dataset.openScene)));
  });
  container.querySelectorAll("[data-spot-loc]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const loc = (ctx.state.overview?.locations || []).find((l) => l.id === Number(btn.dataset.spotLoc));
      if (!loc) return;
      try {
        const up = await ctx.api.patchSpotlight(ctx.state.activeChronicleId, {
          kind: "scene",
          title: loc.name,
          subtitle: [loc.location_type, loc.address_area].filter(Boolean).join(" · "),
          caption: (loc.description || "").slice(0, 200),
          image_url: loc.image_url || "",
        });
        ctx.state.overview.chronicle = { ...ctx.state.overview.chronicle, ...up };
        ctx.updateSpotlightPill();
        ctx.showToast(`Lugar «${loc.name}» proyectado en /mesa.`, "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });
  container.querySelectorAll("[data-edit-loc]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const loc = (ctx.state.overview?.locations || []).find((l) => l.id === Number(btn.dataset.editLoc));
      if (loc) openLocationModal(ctx, loc);
    });
  });
  container.querySelectorAll("[data-del-loc]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const loc = (ctx.state.overview?.locations || []).find((l) => l.id === Number(btn.dataset.delLoc));
      if (!loc || !confirm(`¿Eliminar el lugar “${loc.name}”? (Se guardará en la Papelera.)`)) return;
      try {
        await ctx.api.deleteLocation(loc.id);
        await ctx.reloadOverview();
        renderLocationsView(container, ctx);
        ctx.showToast("Lugar enviado a la papelera.", "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });
}

export function openLocationModal(ctx, existing = null) {
  const isEdit = Boolean(existing);
  const domains = getDomains({ includeHidden: true });
  const chars = getCharacters({ includeHidden: true });
  const loc = existing || {
    name: "",
    location_type: "Refugio",
    domain_id: "",
    address_area: "",
    image_url: "",
    description: "",
    notable_events: "",
    character_ids: [],
    tags: "",
    is_secret: false,
    secret_notes: "",
  };
  let imageUrl = loc.image_url || "";
  const selectedSet = new Set(loc.character_ids || []);

  ctx.openModal(isEdit ? `Editar lugar: ${loc.name}` : "Nuevo lugar", `
    <form id="loc-form" class="form-grid">
      <div class="field">
        <label for="lc-name">Nombre del lugar *</label>
        <input id="lc-name" required value="${escapeHtml(loc.name)}" placeholder="Ej: Hotel Palace (Elíseo), Cripta de San Isidro…" />
      </div>
      <div class="field">
        <label for="lc-type">Tipo</label>
        <select id="lc-type">
          ${LOCATION_TYPES.map((t) => `<option value="${escapeHtml(t)}" ${(loc.location_type || "Refugio") === t ? "selected" : ""}>${escapeHtml(t)}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="lc-area">Dirección / Barrio / Zona</label>
        <input id="lc-area" value="${escapeHtml(loc.address_area || "")}" placeholder="Ej: Plaza de Neptuno, Barrio de Salamanca…" />
      </div>
      <div class="field">
        <label for="lc-dom">Dominio / Feudo asociado</label>
        <select id="lc-dom">
          <option value="">— Ninguno —</option>
          ${domains.map((d) => `<option value="${d.id}" ${Number(loc.domain_id) === d.id ? "selected" : ""}>${escapeHtml(d.name)}</option>`).join("")}
        </select>
      </div>
      <div class="field form-full">
        <label for="lc-img-url">Foto (URL o subida local opcional)</label>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <input id="lc-img-url" type="text" value="${escapeHtml(imageUrl)}" placeholder="/uploads/… o https://…" style="flex:1;min-width:200px" />
          <button type="button" class="btn btn-sm" id="btn-lc-upload">📷 Subir foto</button>
          <button type="button" class="btn btn-sm btn-ghost ${imageUrl ? "" : "hidden"}" id="btn-lc-clear-img">Quitar</button>
          <input type="file" id="lc-img-file" accept="image/*" hidden />
        </div>
        <div id="lc-img-preview" style="margin-top:6px">
          ${imageUrl ? `<img src="${escapeHtml(imageUrl)}" alt="Vista previa" style="max-height:110px;border-radius:8px;border:1px solid var(--border-gold);object-fit:cover" />` : ""}
        </div>
      </div>
      <div class="field form-full">
        <label for="lc-desc">Descripción</label>
        <textarea id="lc-desc" rows="3" placeholder="Aspecto, arquitectura, seguridad, atmósfera…">${escapeHtml(loc.description || "")}</textarea>
      </div>
      <div class="field form-full">
        <label for="lc-events">Sucesos relevantes</label>
        <textarea id="lc-events" rows="3" placeholder="Batallas pasadas, cónclaves, rupturas de la Mascarada, desapariciones…">${escapeHtml(loc.notable_events || "")}</textarea>
      </div>
      <div class="field form-full">
        <label>Vampiros / Personajes relacionados</label>
        <div class="check-pills">
          ${chars.map((c) => `
            <label class="check-pill">
              <input type="checkbox" name="lc-chars" value="${c.id}" ${selectedSet.has(c.id) ? "checked" : ""} />
              <span>${escapeHtml(c.name)} <small class="muted">(${roleLabel(c.role)})</small></span>
            </label>`).join("") || `<span class="muted">Sin personajes todavía.</span>`}
        </div>
      </div>
      <div class="field form-full">
        <label for="lc-tags">Etiquetas (#tags separadas por comas)</label>
        <input id="lc-tags" value="${escapeHtml(loc.tags || "")}" placeholder="Ej: eliseo, refugio, camarilla" />
      </div>
      <div class="field form-full">
        <label class="checkbox-row">
          <input type="checkbox" id="lc-secret" ${loc.is_secret ? "checked" : ""} />
          <span>Ocultar lugar en Modo Pantalla y en /mesa</span>
        </label>
      </div>
      <div class="field form-full">
        <label for="lc-snotes">Notas secretas del Narrador</label>
        <textarea id="lc-snotes" rows="2" placeholder="Pasadizos ocultos, trampas, refugios secretos…">${escapeHtml(loc.secret_notes || "")}</textarea>
      </div>
      <div class="form-footer form-full">
        <button type="button" class="btn" id="lc-cancel">Cancelar</button>
        <button type="submit" class="btn btn-crimson">${isEdit ? "Guardar cambios" : "Crear lugar"}</button>
      </div>
    </form>`, {
    onMount: (root) => {
      const imgInput = root.querySelector("#lc-img-url");
      const imgFile = root.querySelector("#lc-img-file");
      const imgPrev = root.querySelector("#lc-img-preview");
      const imgClear = root.querySelector("#btn-lc-clear-img");

      const updatePrev = (url) => {
        imageUrl = url || "";
        imgInput.value = imageUrl;
        imgPrev.innerHTML = imageUrl
          ? `<img src="${escapeHtml(imageUrl)}" alt="Vista previa" style="max-height:110px;border-radius:8px;border:1px solid var(--border-gold);object-fit:cover" />`
          : "";
        imgClear.classList.toggle("hidden", !imageUrl);
      };

      imgInput.addEventListener("change", () => updatePrev(imgInput.value.trim()));
      root.querySelector("#btn-lc-upload").addEventListener("click", () => imgFile.click());
      imgFile.addEventListener("change", async () => {
        const f = imgFile.files?.[0];
        if (!f) return;
        try {
          const dataUrl = await readImageAsDataUrl(f);
          const up = await ctx.api.uploadImage(f.name, dataUrl);
          updatePrev(up.url);
          ctx.showToast("Foto subida.", "success");
        } catch (err) {
          ctx.showToast(err.message, "error");
        } finally {
          imgFile.value = "";
        }
      });
      imgClear.addEventListener("click", () => updatePrev(""));
      root.querySelector("#lc-cancel").addEventListener("click", ctx.closeModal);

      root.querySelector("#loc-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const charIds = [...root.querySelectorAll('input[name="lc-chars"]:checked')].map((el) => Number(el.value));
        const domVal = root.querySelector("#lc-dom").value;
        const payload = {
          name: root.querySelector("#lc-name").value.trim(),
          location_type: root.querySelector("#lc-type").value,
          address_area: root.querySelector("#lc-area").value.trim(),
          domain_id: domVal ? Number(domVal) : null,
          image_url: imgInput.value.trim(),
          description: root.querySelector("#lc-desc").value.trim(),
          notable_events: root.querySelector("#lc-events").value.trim(),
          character_ids: charIds,
          tags: root.querySelector("#lc-tags").value.trim(),
          is_secret: root.querySelector("#lc-secret").checked,
          secret_notes: root.querySelector("#lc-snotes").value.trim(),
        };
        try {
          if (isEdit) {
            await ctx.api.updateLocation(loc.id, payload);
            ctx.showToast("Lugar actualizado.", "success");
          } else {
            await ctx.api.createLocation(ctx.state.activeChronicleId, payload);
            ctx.showToast("Lugar creado.", "success");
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

export function openLocationDetailModal(ctx, locationId) {
  const ov = ctx.state.overview;
  const loc = (ov?.locations || []).find((l) => l.id === Number(locationId));
  if (!loc) return;
  const hideSec = ctx.state.hideSecrets;
  const dom = loc.domain_id ? (ov.domains || []).find((d) => d.id === loc.domain_id) : null;
  const charMap = new Map((ov.characters || []).map((c) => [c.id, c]));
  const relChars = (loc.character_ids || []).map((id) => charMap.get(id)).filter((c) => c && (!hideSec || !c.is_secret));
  const linkedScenes = (ov.scenes || []).filter((s) => Number(s.location_id) === loc.id && (!hideSec || !s.is_secret));

  ctx.openModal(`📍 ${loc.name}`, `
    <div style="display:flex;flex-direction:column;gap:12px">
      ${loc.image_url ? `<img src="${escapeHtml(loc.image_url)}" alt="${escapeHtml(loc.name)}" class="location-detail-img" />` : ""}
      <div class="badges">
        <span class="badge badge-gold">${escapeHtml(loc.location_type || "Lugar")}</span>
        ${dom && (!hideSec || !dom.is_secret) ? `<span class="badge">🏰 ${escapeHtml(dom.name)}</span>` : ""}
        ${loc.address_area ? `<span class="badge">⌖ ${escapeHtml(loc.address_area)}</span>` : ""}
        ${loc.is_secret ? `<span class="badge badge-secret">Secreto ST</span>` : ""}
      </div>
      ${loc.description ? `<p class="soft" style="font-size:0.9rem;margin:0">${renderWikiLinksHtml(loc.description, ov, hideSec)}</p>` : ""}
      ${loc.notable_events ? `
        <div class="sheet-section" style="margin:0">
          <h3>Sucesos relevantes</h3>
          <div style="font-size:0.86rem;margin-top:4px">${renderWikiLinksHtml(loc.notable_events, ov, hideSec)}</div>
        </div>` : ""}
      ${!hideSec && loc.secret_notes ? `
        <div class="secret-box">
          <div class="secret-box-title">Notas secretas del Narrador</div>
          <div>${renderWikiLinksHtml(loc.secret_notes, ov, hideSec)}</div>
        </div>` : ""}
      <div class="grid-2" style="gap:10px">
        <div class="sheet-section" style="margin:0">
          <h3>Vampiros / PNJs relacionados (${relChars.length})</h3>
          ${relChars.map((c) => `<button type="button" class="hist-link-row" style="margin-top:6px" data-ld-char="${c.id}"><span><strong>${escapeHtml(c.name)}</strong><div class="muted" style="font-size:0.74rem">${roleLabel(c.role)} · ${escapeHtml(c.clan || "Sin clan")}</div></span></button>`).join("") || `<div class="muted" style="font-size:0.8rem;margin-top:4px">—</div>`}
        </div>
        <div class="sheet-section" style="margin:0">
          <h3>Escenas en este lugar (${linkedScenes.length})</h3>
          ${linkedScenes.map((s) => `<button type="button" class="hist-link-row" style="margin-top:6px" data-ld-scene="${s.id}"><span><strong>${escapeHtml(s.title)}</strong><div class="muted" style="font-size:0.74rem">S${s.session_number} #${s.scene_order || 1} · ${escapeHtml(s.status)}</div></span></button>`).join("") || `<div class="muted" style="font-size:0.8rem;margin-top:4px">—</div>`}
        </div>
      </div>
      ${renderTagChips(loc.tags)}
      <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:4px">
        <button type="button" class="btn btn-sm btn-gold" id="ld-spotlight">📺 Proyectar en /mesa</button>
        <button type="button" class="btn btn-sm" id="ld-edit">✎ Editar lugar</button>
        <button type="button" class="btn btn-sm btn-ghost" id="ld-close">Cerrar</button>
      </div>
    </div>`, {
    onMount: (root) => {
      document.getElementById("modal-card").classList.add("modal-wide");
      root.querySelector("#ld-close").addEventListener("click", ctx.closeModal);
      root.querySelector("#ld-edit").addEventListener("click", () => openLocationModal(ctx, loc));
      root.querySelector("#ld-spotlight").addEventListener("click", async () => {
        try {
          const up = await ctx.api.patchSpotlight(ctx.state.activeChronicleId, {
            kind: "scene",
            title: loc.name,
            subtitle: [loc.location_type, loc.address_area].filter(Boolean).join(" · "),
            caption: (loc.description || "").slice(0, 200),
            image_url: loc.image_url || "",
          });
          ctx.state.overview.chronicle = { ...ctx.state.overview.chronicle, ...up };
          ctx.updateSpotlightPill();
          ctx.showToast(`Lugar «${loc.name}» proyectado en /mesa.`, "success");
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
      root.querySelectorAll("[data-ld-char]").forEach((btn) => {
        btn.addEventListener("click", () => openCharacterSheetModal(ctx, Number(btn.dataset.ldChar)));
      });
      root.querySelectorAll("[data-ld-scene]").forEach((btn) => {
        btn.addEventListener("click", () => {
          ctx.closeModal();
          ctx.openLiveScene(Number(btn.dataset.ldScene));
        });
      });
    },
  });
}

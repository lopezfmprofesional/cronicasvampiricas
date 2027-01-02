// Vista: Modo «Escena Activa» / Director de Escena en directo

import { getEdition, getScenes, getSceneLinks, getCharacters, getKeyPoints } from "../state.js";
import {
  SCENE_STATUSES,
  SCENE_LINK_COLORS,
  escapeHtml,
  roleLabel,
  statusBadgeClass,
  renderCharacterTrackers,
  renderWikiLinksHtml,
} from "../utils.js";
import { openSceneModal } from "./scenes.js";
import { openCharacterSheetModal } from "./sheet.js";
import { openKeyPointModal } from "./keypoints.js";
import { openLocationDetailModal } from "./locations.js";
import { openBeastCheckModal } from "../beast_checks.js";

let activeLiveSceneId = null;
let autoUpdateStatusOnBranch = true;

export function setLiveSceneId(id) {
  activeLiveSceneId = id ? Number(id) : null;
}

export function renderLiveSceneView(container, ctx) {
  const edition = getEdition();
  const scenes = getScenes();
  const allLinks = getSceneLinks();
  const allChars = getCharacters();
  const allKps = getKeyPoints();
  const charMap = new Map(allChars.map((c) => [c.id, c]));
  const sceneMap = new Map(scenes.map((s) => [s.id, s]));

  if (!scenes.length) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>No hay escenas disponibles</h3>
        <p>Crea tu primera escena para dirigirla desde aquí.</p>
        <button class="btn btn-crimson" id="ls-new-empty">+ Nueva escena</button>
      </div>`;
    container.querySelector("#ls-new-empty")?.addEventListener("click", () => openSceneModal(ctx, null));
    return;
  }

  let sc = scenes.find((s) => s.id === activeLiveSceneId)
    || scenes.find((s) => s.status === "En curso")
    || scenes.find((s) => s.status === "Planeada")
    || scenes[0];
  activeLiveSceneId = sc.id;

  const outgoingLinks = allLinks.filter((l) => l.source_id === sc.id && sceneMap.has(l.target_id));
  const incomingLinks = allLinks.filter((l) => l.target_id === sc.id && sceneMap.has(l.source_id));
  const linkedKps = (ctx.state.overview.key_points || []).filter(
    (k) => k.scene_id === sc.id && (!ctx.state.hideSecrets || (!k.is_secret && k.visibility !== "Oculto")),
  );
  const presentChars = (sc.character_ids || []).map((id) => charMap.get(id)).filter(Boolean);
  const availableToAdd = allChars.filter((c) => !(sc.character_ids || []).includes(c.id));
  const linkedLoc = sc.location_id
    ? (ctx.state.overview.locations || []).find((l) => l.id === Number(sc.location_id) && (!ctx.state.hideSecrets || !l.is_secret))
    : null;
  const effectiveImageUrl = sc.image_url || linkedLoc?.image_url || "";

  const branchHtml = outgoingLinks.length
    ? outgoingLinks.map((l) => {
        const tgt = sceneMap.get(l.target_id);
        const col = SCENE_LINK_COLORS[l.link_type] || "#c8a055";
        return `
          <button type="button" class="live-branch-btn" data-ls-jump="${tgt.id}" style="border-left:4px solid ${col}">
            <span class="badge" style="border-color:${col};color:${col}">${escapeHtml(l.link_type)}</span>
            <strong>→ ${escapeHtml(tgt.title)}</strong>
            ${l.label || l.condition_text ? `<span class="muted" style="font-size:0.76rem">${escapeHtml([l.label, l.condition_text].filter(Boolean).join(" · "))}</span>` : ""}
          </button>`;
      }).join("")
    : `<div class="muted" style="font-size:0.82rem">Sin salidas en el Mapa de Escenas. Puedes añadir bifurcaciones desde «🗺 Mapa».</div>`;

  const backHtml = incomingLinks.length
    ? `<div class="badges" style="margin-top:8px"><span class="muted" style="font-size:0.76rem">Viene de:</span>${incomingLinks.map((l) => {
        const src = sceneMap.get(l.source_id);
        return `<button type="button" class="badge badge-click" data-ls-jump-raw="${src.id}">← ${escapeHtml(src.title)}</button>`;
      }).join("")}</div>`
    : "";

  container.innerHTML = `
    <div class="view-header">
      <div>
        <h1>🎬 Director de Escena</h1>
        <div class="view-header-sub">Vista en directo para dirigir la escena, revelar pistas a <code>/mesa</code>, proyectar PNJs y saltar por bifurcaciones.</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <select id="ls-picker" style="min-width:220px;background:var(--bg-input);border:1px solid var(--border-gold);color:var(--text);border-radius:6px;padding:6px 10px;font-size:0.84rem">
          ${scenes.map((item) => `<option value="${item.id}" ${item.id === sc.id ? "selected" : ""}>S${item.session_number} #${item.scene_order || 1}: ${escapeHtml(item.title)} (${item.status})</option>`).join("")}
        </select>
        <select id="ls-status" title="Cambiar estado de la escena" style="background:var(--bg-input);border:1px solid var(--border-strong);color:var(--text);border-radius:6px;padding:6px 8px;font-size:0.82rem">
          ${SCENE_STATUSES.map((st) => `<option value="${st}" ${sc.status === st ? "selected" : ""}>${st}</option>`).join("")}
        </select>
        <button type="button" class="btn btn-sm btn-gold" id="ls-spotlight" title="Proyectar imagen y localización de esta escena en /mesa">📺 Proyectar</button>
        <button type="button" class="btn btn-sm btn-crimson" id="ls-roll">⚄ Tirar</button>
        <button type="button" class="btn btn-sm" id="ls-edit">✎ Editar</button>
        <button type="button" class="btn btn-sm" id="ls-open-map">🗺 Mapa</button>
      </div>
    </div>

    <section class="card card-gold" style="margin-bottom:16px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px">
        <strong style="font-size:0.9rem;color:var(--gold)">Salidas del Mapa de Escenas (Bifurcaciones)</strong>
        <label class="checkbox-row" style="font-size:0.78rem">
          <input type="checkbox" id="ls-auto-status" ${autoUpdateStatusOnBranch ? "checked" : ""} />
          <span>Al saltar, marcar actual como <em>Completada</em> y destino <em>En curso</em></span>
        </label>
      </div>
      <div class="live-branch-grid">${branchHtml}</div>
      ${backHtml}
    </section>

    <div class="live-scene-grid">
      <div style="display:flex;flex-direction:column;gap:14px">
        <section class="card">
          <div class="badges" style="margin-bottom:6px">
            <span class="badge mono">Sesión ${sc.session_number} · #${sc.scene_order || 1}</span>
            <span class="badge ${statusBadgeClass(sc.status)}">${escapeHtml(sc.status)}</span>
            <span class="badge">${escapeHtml(sc.scene_type)}</span>
            ${sc.is_secret ? `<span class="badge badge-secret">Oculta</span>` : ""}
          </div>
          <h2 style="font-size:1.35rem;margin-bottom:4px">${escapeHtml(sc.title)}</h2>
          ${linkedLoc
            ? `<div class="muted" style="font-size:0.86rem;margin-bottom:10px;display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                 <button type="button" class="badge badge-click badge-gold" data-ls-open-loc="${linkedLoc.id}">📍 ${escapeHtml(linkedLoc.name)}</button>
                 ${sc.location && sc.location !== linkedLoc.name ? `<span>${escapeHtml(sc.location)}</span>` : ""}
               </div>`
            : (sc.location ? `<div class="muted" style="font-size:0.86rem;margin-bottom:10px">⌖ ${escapeHtml(sc.location)}</div>` : "")}
          ${effectiveImageUrl ? `<img src="${escapeHtml(effectiveImageUrl)}" alt="${escapeHtml(sc.title)}" class="live-scene-banner" />` : ""}
          ${sc.mood_sensory ? `
            <div class="live-readaloud">
              <div class="scene-block-label">Ambiente sensorial (leer en voz alta)</div>
              <div>“${renderWikiLinksHtml(sc.mood_sensory, ctx.state.overview, ctx.state.hideSecrets)}”</div>
            </div>` : ""}
          <div class="scene-sections" style="margin-top:10px">
            ${sc.objectives ? `<div class="scene-block"><div class="scene-block-label">Objetivos</div>${renderWikiLinksHtml(sc.objectives, ctx.state.overview, ctx.state.hideSecrets)}</div>` : ""}
            ${sc.complications ? `<div class="scene-block"><div class="scene-block-label">Complicaciones</div>${renderWikiLinksHtml(sc.complications, ctx.state.overview, ctx.state.hideSecrets)}</div>` : ""}
            ${sc.summary ? `<div class="scene-block"><div class="scene-block-label">Desarrollo / Notas</div>${renderWikiLinksHtml(sc.summary, ctx.state.overview, ctx.state.hideSecrets)}</div>` : ""}
            ${sc.resolution ? `<div class="scene-block"><div class="scene-block-label">Resolución</div>${renderWikiLinksHtml(sc.resolution, ctx.state.overview, ctx.state.hideSecrets)}</div>` : ""}
          </div>
          ${!ctx.state.hideSecrets && sc.secret_notes ? `
            <div class="secret-box" style="margin-top:10px">
              <div class="secret-box-title">Notas secretas del Narrador</div>
              <div>${renderWikiLinksHtml(sc.secret_notes, ctx.state.overview, ctx.state.hideSecrets)}</div>
            </div>` : ""}
        </section>

        <section class="card">
          <div class="card-header">
            <h3>✦ Puntos clave y pistas (${linkedKps.length})</h3>
            <button type="button" class="btn btn-xs btn-gold" id="ls-add-kp">+ Nuevo punto clave</button>
          </div>
          ${linkedKps.length ? `
            <div style="display:flex;flex-direction:column;gap:8px">
              ${linkedKps.map((kp) => `
                <div class="live-kp-row">
                  <div style="min-width:0;flex:1">
                    <div class="badges" style="margin-bottom:3px">
                      <span class="badge ${kp.visibility === "Revelado" ? "badge-emerald" : kp.visibility === "Sospechado" ? "badge-violet" : "badge-crimson"}">${escapeHtml(kp.visibility)}</span>
                      <span class="badge">${escapeHtml(kp.category)}</span>
                    </div>
                    <strong>${escapeHtml(kp.title)}</strong>
                    ${kp.description ? `<div class="muted" style="font-size:0.8rem">${escapeHtml(kp.description)}</div>` : ""}
                  </div>
                  <div class="card-actions">
                    ${kp.visibility !== "Revelado" || kp.is_secret
                      ? `<button type="button" class="btn btn-xs btn-gold" data-ls-reveal="${kp.id}" title="Revelar a los jugadores en /mesa">👁 Revelar</button>`
                      : `<span class="badge badge-emerald">En /mesa</span>`}
                    <button type="button" class="icon-btn" data-ls-edit-kp="${kp.id}" title="Editar">✎</button>
                  </div>
                </div>`).join("")}
            </div>` : `<div class="muted" style="font-size:0.82rem">Sin puntos clave asociados a esta escena todavía.</div>`}
        </section>
      </div>

      <section class="card">
        <div class="card-header" style="flex-wrap:wrap;gap:6px">
          <h3>Personajes presentes (${presentChars.length})</h3>
          ${availableToAdd.length ? `
            <select id="ls-add-char" style="background:var(--bg-input);border:1px solid var(--border-strong);color:var(--text);border-radius:6px;padding:3px 6px;font-size:0.78rem">
              <option value="">+ Añadir personaje…</option>
              ${availableToAdd.map((c) => `<option value="${c.id}">${escapeHtml(c.name)} (${roleLabel(c.role)})</option>`).join("")}
            </select>` : ""}
        </div>
        ${presentChars.length ? `
          <div style="display:flex;flex-direction:column;gap:10px">
            ${presentChars.map((ch) => `
              <div class="live-char-card ${ch.role === "antagonist" ? "card-crimson" : ""}">
                <div class="card-header" style="margin-bottom:4px">
                  <div style="display:flex;gap:8px;align-items:center;min-width:0">
                    ${ch.portrait_url ? `<img src="${escapeHtml(ch.portrait_url)}" alt="${escapeHtml(ch.name)}" class="avatar-sm" />` : ""}
                    <div style="min-width:0">
                      <strong style="font-size:0.94rem">${escapeHtml(ch.name)}</strong>
                      <div class="muted" style="font-size:0.76rem">${roleLabel(ch.role)} · ${escapeHtml(ch.clan || "Sin clan")}</div>
                    </div>
                  </div>
                  <div class="card-actions">
                    <button type="button" class="btn btn-xs" data-ls-spot-char="${ch.id}" title="Mostrar como hablante en /mesa">📺</button>
                    <button type="button" class="btn btn-xs" data-ls-beast="${ch.id}" title="Frenesí / Rötschreck / Remordimiento">🔥</button>
                    <button type="button" class="btn btn-xs btn-gold" data-ls-sheet="${ch.id}" title="Hoja">📋</button>
                    <button type="button" class="btn btn-xs btn-crimson" data-ls-roll-char="${ch.id}" title="Tirar">⚄</button>
                  </div>
                </div>
                ${renderCharacterTrackers(ch, edition, { compact: true })}
              </div>`).join("")}
          </div>` : `<div class="muted" style="font-size:0.84rem">No hay personajes asignados a esta escena todavía.</div>`}
      </section>
    </div>
  `;

  // Eventos
  container.querySelector("#ls-picker")?.addEventListener("change", (e) => {
    activeLiveSceneId = Number(e.target.value);
    renderLiveSceneView(container, ctx);
  });
  container.querySelector("#ls-status")?.addEventListener("change", async (e) => {
    try {
      await ctx.api.updateScene(sc.id, { status: e.target.value });
      await ctx.reloadOverview();
      renderLiveSceneView(container, ctx);
      ctx.showToast(`Estado: ${e.target.value}`, "success");
    } catch (err) {
      ctx.showToast(err.message, "error");
    }
  });
  container.querySelector("#ls-auto-status")?.addEventListener("change", (e) => {
    autoUpdateStatusOnBranch = e.target.checked;
  });
  container.querySelector("#ls-spotlight")?.addEventListener("click", async () => {
    try {
      const up = await ctx.api.patchSpotlight(ctx.state.activeChronicleId, {
        kind: "scene",
        title: sc.title,
        subtitle: sc.location || linkedLoc?.name || `Sesión ${sc.session_number}`,
        caption: sc.mood_sensory || "",
        image_url: effectiveImageUrl,
      });
      ctx.state.overview.chronicle = { ...ctx.state.overview.chronicle, ...up };
      ctx.updateSpotlightPill();
      ctx.showToast(`Escena «${sc.title}» proyectada en /mesa.`, "success");
    } catch (err) {
      ctx.showToast(err.message, "error");
    }
  });
  container.querySelector("#ls-roll")?.addEventListener("click", () => {
    ctx.openDiceDrawer({ sceneId: String(sc.id), label: `Escena: ${sc.title}` });
  });
  container.querySelector("#ls-edit")?.addEventListener("click", () => openSceneModal(ctx, sc));
  container.querySelector("#ls-open-map")?.addEventListener("click", () => ctx.navigate("scene_map"));
  container.querySelector("[data-ls-open-loc]")?.addEventListener("click", (e) => {
    openLocationDetailModal(ctx, Number(e.currentTarget.dataset.lsOpenLoc));
  });

  container.querySelectorAll("[data-ls-jump]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const nextId = Number(btn.dataset.lsJump);
      if (autoUpdateStatusOnBranch) {
        try {
          await ctx.api.updateScene(sc.id, { status: "Completada" });
          await ctx.api.updateScene(nextId, { status: "En curso" });
          await ctx.reloadOverview();
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      }
      activeLiveSceneId = nextId;
      renderLiveSceneView(container, ctx);
    });
  });
  container.querySelectorAll("[data-ls-jump-raw]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeLiveSceneId = Number(btn.dataset.lsJumpRaw);
      renderLiveSceneView(container, ctx);
    });
  });

  container.querySelector("#ls-add-kp")?.addEventListener("click", () => {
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
  container.querySelectorAll("[data-ls-reveal]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await ctx.api.updateKeyPoint(Number(btn.dataset.lsReveal), { visibility: "Revelado", is_secret: false });
        await ctx.reloadOverview();
        renderLiveSceneView(container, ctx);
        ctx.showToast("Punto clave revelado en /mesa.", "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });
  container.querySelectorAll("[data-ls-edit-kp]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const kp = ctx.state.overview.key_points.find((k) => k.id === Number(btn.dataset.lsEditKp));
      if (kp) openKeyPointModal(ctx, kp);
    });
  });

  container.querySelector("#ls-add-char")?.addEventListener("change", async (e) => {
    const addId = Number(e.target.value);
    if (!addId) return;
    try {
      const nextIds = [...new Set([...(sc.character_ids || []), addId])];
      await ctx.api.updateScene(sc.id, { character_ids: nextIds });
      await ctx.reloadOverview();
      renderLiveSceneView(container, ctx);
      ctx.showToast("Personaje añadido a la escena.", "success");
    } catch (err) {
      ctx.showToast(err.message, "error");
    }
  });

  container.querySelectorAll("[data-ls-spot-char]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const ch = charMap.get(Number(btn.dataset.lsSpotChar));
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
  container.querySelectorAll("[data-ls-beast]").forEach((btn) => {
    btn.addEventListener("click", () => openBeastCheckModal(ctx, { characterId: btn.dataset.lsBeast }));
  });
  container.querySelectorAll("[data-ls-sheet]").forEach((btn) => {
    btn.addEventListener("click", () => openCharacterSheetModal(ctx, Number(btn.dataset.lsSheet)));
  });
  container.querySelectorAll("[data-ls-roll-char]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const ch = charMap.get(Number(btn.dataset.lsRollChar));
      if (!ch) return;
      ctx.openDiceDrawer({
        characterId: String(ch.id),
        sceneId: String(sc.id),
        pool: ch.quick_pool || 5,
        hunger: edition === "V5" ? (ch.hunger ?? 0) : 0,
        difficulty: edition === "V5" ? 3 : 6,
      });
    });
  });
}

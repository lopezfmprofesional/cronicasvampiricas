// Vista: Panel de Crónica (Dashboard del Narrador)

import {
  getEdition,
  getCharacters,
  getScenes,
  getKeyPoints,
  getClocks,
  getRolls,
} from "../state.js";
import {
  escapeHtml,
  renderCharacterTrackers,
  renderClockSvg,
  renderDiceChips,
  statusBadgeClass,
  formatTimeShort,
  editionLabel,
  editionBadgeClass,
} from "../utils.js";
import { openCharacterSheetModal } from "./sheet.js";
import { openHuntingModal } from "../hunting.js";
import { openBeastCheckModal } from "../beast_checks.js";
import { printPlayerDossier } from "../export_md.js";

export function renderDashboard(container, ctx) {
  const { chronicle } = ctx.state.overview;
  const edition = getEdition();
  const chars = getCharacters();
  const pcs = chars.filter((c) => c.role === "pc");
  const npcs = chars.filter((c) => c.role !== "pc");
  const scenes = getScenes();
  const activeScene = scenes.find((s) => s.status === "En curso") || scenes.find((s) => s.status === "Planeada") || null;
  const keyPoints = getKeyPoints();
  const clocks = getClocks();
  const rolls = getRolls().slice(0, 5);

  const pcsHtml = pcs.length
    ? pcs.map((ch) => `
      <div class="card" style="padding:13px 14px">
        <div class="card-header" style="margin-bottom:4px">
          <div>
            <h3 style="font-size:1rem">${escapeHtml(ch.name)}</h3>
            <div class="muted" style="font-size:0.78rem">
              ${escapeHtml(ch.clan || "Sin clan")} · ${escapeHtml(ch.sect || "")}
              ${ch.player_name ? ` · Jugador: ${escapeHtml(ch.player_name)}` : ""}
            </div>
          </div>
          <div style="display:flex;gap:4px">
            <button class="btn btn-xs btn-gold" data-dash-sheet="${ch.id}" title="Abrir hoja completa">📋</button>
            <button class="btn btn-xs btn-crimson" data-dash-roll="${ch.id}" title="Tirar con este PJ">⚄ Tirar</button>
          </div>
        </div>
        ${renderCharacterTrackers(ch, edition, { compact: true })}
      </div>`).join("")
    : `<div class="empty-state" style="padding:20px"><p>No hay personajes jugadores todavía.</p><button class="btn btn-sm btn-crimson" data-go="characters">Ir a Personajes</button></div>`;

  const clocksHtml = clocks.length
    ? clocks.map((clk) => `
      <div class="clock-card">
        ${renderClockSvg(clk, 66)}
        <div style="min-width:0;flex:1">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <strong style="font-size:0.9rem">${escapeHtml(clk.title)}</strong>
            <span class="badge ${clk.status === "Completado" ? "badge-crimson" : "badge-gold"}">${escapeHtml(clk.clock_type)}</span>
            ${clk.is_secret ? `<span class="badge badge-secret">Secreto</span>` : ""}
          </div>
          <div class="muted" style="font-size:0.78rem;margin:2px 0 4px">${escapeHtml(clk.description || "")}</div>
          <div class="mono" style="font-size:0.76rem;color:var(--gold)">${clk.segments_filled} / ${clk.segments_total} segmentos · clic en el reloj para avanzar</div>
        </div>
      </div>`).join("")
    : `<div class="muted" style="font-size:0.84rem">No hay relojes activos. Créalos en Puntos Clave y Relojes.</div>`;

  const kpHtml = keyPoints.slice(0, 5).map((kp) => `
    <div style="padding:8px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;gap:10px;align-items:flex-start">
      <div>
        <div style="font-weight:600;font-size:0.86rem">${escapeHtml(kp.title)}</div>
        <div class="muted" style="font-size:0.78rem">${escapeHtml((kp.description || "").slice(0, 120))}${(kp.description || "").length > 120 ? "…" : ""}</div>
      </div>
      <div class="badges" style="flex-shrink:0">
        <span class="badge ${statusBadgeClass(kp.visibility)}">${escapeHtml(kp.visibility)}</span>
        ${kp.is_secret ? `<span class="badge badge-secret">Secreto</span>` : ""}
      </div>
    </div>`).join("") || `<div class="muted" style="font-size:0.84rem">Sin puntos clave registrados.</div>`;

  const rollsHtml = rolls.map((rl) => {
    const res = rl.result || {};
    return `
      <div class="roll-history-item" style="margin-bottom:7px">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:center">
          <strong style="font-size:0.84rem">${escapeHtml(rl.character_name || "Tirada")} ${rl.label ? `— ${escapeHtml(rl.label)}` : ""}</strong>
          <span class="muted mono" style="font-size:0.72rem">${formatTimeShort(rl.created_at)}</span>
        </div>
        <div class="badges" style="margin:4px 0">
          <span class="badge ${res.is_success ? "badge-emerald" : "badge-crimson"}">${escapeHtml(res.outcome_label || "Resultado")}</span>
          ${res.successes !== undefined ? `<span class="badge mono">${res.successes} éxito(s)</span>` : ""}
        </div>
        ${renderDiceChips(rl, { small: true })}
      </div>`;
  }).join("") || `<div class="muted" style="font-size:0.84rem">Todavía no se han hecho tiradas en esta crónica.</div>`;

  container.innerHTML = `
    <section class="dashboard-hero">
      <div>
        <div class="badges" style="margin-bottom:6px">
          <span class="edition-badge ${editionBadgeClass(edition)}">${editionLabel(edition)}</span>
          <span class="badge badge-gold">Sesión actual #${chronicle.current_session || 1}</span>
          ${ctx.state.hideSecrets ? `<span class="badge badge-emerald">Modo Pantalla activo</span>` : ""}
        </div>
        <h1>${escapeHtml(chronicle.title)}</h1>
        <div class="hero-meta">${escapeHtml(chronicle.setting || "Sin ambientación definida")}</div>
        <p class="soft" style="font-size:0.9rem;margin-top:6px">${escapeHtml(chronicle.synopsis || "Pulsa 'Editar' arriba para añadir la sinopsis y los principios de tu crónica.")}</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
          <button class="btn btn-sm btn-crimson" data-open-dice="1">⚄ Lanzar dados</button>
          <button class="btn btn-sm btn-gold" data-open-hunt="1">🩸 Cazar</button>
          <button class="btn btn-sm" data-open-beast="1">🔥 Bestia</button>
          <button class="btn btn-sm" data-go="live_scene">🎬 Director</button>
          <button class="btn btn-sm" data-go="scenes">❖ Partidas</button>
          <button class="btn btn-sm" data-go="scene_map">🗺 Mapa Escenas</button>
          <button class="btn btn-sm" data-dossier-pj="1" title="Dossier imprimible / PDF sin secretos">📕 Dossier PJ</button>
        </div>
      </div>
      <div>
        <div style="font-size:0.74rem;text-transform:uppercase;letter-spacing:0.08em;color:var(--gold);margin-bottom:6px">Principios de Crónica / Leyes</div>
        <div class="hero-tenets">${escapeHtml(chronicle.tenets || "Sin principios registrados todavía.")}</div>
      </div>
    </section>

    <section class="grid-4" style="margin-bottom:18px">
      <div class="stat-card"><span class="stat-value">${pcs.length}</span><span class="stat-label">Personajes (PJs)</span></div>
      <div class="stat-card"><span class="stat-value">${npcs.length}</span><span class="stat-label">PNJs y Antagonistas</span></div>
      <div class="stat-card"><span class="stat-value">${scenes.length}</span><span class="stat-label">Escenas</span></div>
      <div class="stat-card"><span class="stat-value">${keyPoints.length}</span><span class="stat-label">Puntos Clave</span></div>
    </section>

    <div class="grid-2" style="margin-bottom:18px">
      <section class="card">
        <div class="card-header">
          <h2>Estado de la Coterie (PJs)</h2>
          <button class="btn btn-xs" data-go="characters">Gestionar →</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px">${pcsHtml}</div>
      </section>

      <div style="display:flex;flex-direction:column;gap:16px">
        <section class="card card-gold">
          <div class="card-header">
            <h2>Escena en foco</h2>
            <div style="display:flex;gap:5px">
              ${activeScene ? `<button class="btn btn-xs btn-gold" data-dash-live="${activeScene.id}">🎬 Dirigir</button>` : ""}
              <button class="btn btn-xs" data-go="scenes">Ver todas →</button>
            </div>
          </div>
          ${activeScene ? `
            <div class="badges" style="margin-bottom:6px">
              <span class="badge ${statusBadgeClass(activeScene.status)}">${escapeHtml(activeScene.status)}</span>
              <span class="badge badge-gold">Sesión ${activeScene.session_number}</span>
              <span class="badge">${escapeHtml(activeScene.scene_type)}</span>
              ${activeScene.is_secret ? `<span class="badge badge-secret">Secreto</span>` : ""}
            </div>
            <h3>${escapeHtml(activeScene.title)}</h3>
            <div class="muted" style="font-size:0.8rem;margin:2px 0 8px">${escapeHtml(activeScene.location || "")}</div>
            ${activeScene.mood_sensory ? `<p class="soft" style="font-size:0.84rem;font-style:italic">“${escapeHtml(activeScene.mood_sensory)}”</p>` : ""}
            ${activeScene.objectives ? `<p style="font-size:0.84rem"><strong class="text-gold">Objetivo:</strong> ${escapeHtml(activeScene.objectives)}</p>` : ""}
            ${!ctx.state.hideSecrets && activeScene.secret_notes ? `
              <div class="secret-box">
                <div class="secret-box-title">Nota secreta del Narrador</div>
                ${escapeHtml(activeScene.secret_notes)}
              </div>` : ""}
          ` : `<p class="muted">No hay escenas en curso ni planeadas.</p>`}
        </section>

        <section class="card">
          <div class="card-header">
            <h2>Relojes de amenaza e intriga</h2>
            <button class="btn btn-xs" data-go="keypoints">Gestionar →</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:10px">${clocksHtml}</div>
        </section>
      </div>
    </div>

    <div class="grid-2">
      <section class="card">
        <div class="card-header">
          <h2>Últimos puntos clave</h2>
          <button class="btn btn-xs" data-go="keypoints">Ver todos →</button>
        </div>
        ${kpHtml}
      </section>

      <section class="card">
        <div class="card-header">
          <h2>Últimas tiradas</h2>
          <button class="btn btn-xs" data-go="dice">Abrir lanzador →</button>
        </div>
        ${rollsHtml}
      </section>
    </div>

    ${renderFactionsCard(chronicle, edition, ctx.state.hideSecrets)}
    ${renderCoterieCard(chronicle, edition)}
  `;

  container.querySelectorAll("[data-go]").forEach((btn) => {
    btn.addEventListener("click", () => ctx.navigate(btn.dataset.go));
  });
  container.querySelector("[data-open-dice]")?.addEventListener("click", () => ctx.openDiceDrawer());
  container.querySelector("[data-open-hunt]")?.addEventListener("click", () => openHuntingModal(ctx));
  container.querySelector("[data-open-beast]")?.addEventListener("click", () => openBeastCheckModal(ctx));
  container.querySelector("[data-dossier-pj]")?.addEventListener("click", () => {
    const ok = printPlayerDossier(ctx.state.overview);
    if (!ok) ctx.showToast("El navegador bloqueó la ventana de impresión.", "error");
  });
  container.querySelector("[data-dash-live]")?.addEventListener("click", (e) => {
    ctx.openLiveScene(Number(e.currentTarget.dataset.dashLive));
  });
  container.querySelector("#btn-edit-coterie")?.addEventListener("click", () => openCoterieModal(ctx));

  // Termómetro Mascarada / Silencio de la Sangre y Facciones
  container.querySelectorAll("[data-masq-lvl]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const lvl = Number(btn.dataset.masqLvl);
      try {
        const up = await ctx.api.patchFactions(chronicle.id, { masquerade_level: lvl });
        ctx.state.overview.chronicle = { ...ctx.state.overview.chronicle, ...up };
        renderDashboard(container, ctx);
        ctx.showToast(`${edition === "VDA20" ? "Silencio de la Sangre" : "Presión de la Mascarada"}: ${lvl}/5`, "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });
  container.querySelector("#btn-seed-factions")?.addEventListener("click", async () => {
    const presets = edition === "VDA20"
      ? ["Altos Clanes", "Bajos Clanes", "Iglesia / Inquisición", "Nobleza Mortal", "Herejía Cainita"]
      : ["Camarilla", "Anarquistas", "Sabbat", "Segunda Inquisición", "Policía / Prensa"];
    const cur = Array.isArray(chronicle.factions) ? [...chronicle.factions] : [];
    const existingNames = new Set(cur.map((f) => String(f.name || "").toLowerCase()));
    presets.forEach((nm, i) => {
      if (!existingNames.has(nm.toLowerCase())) {
        cur.push({ id: `fac-${Date.now()}-${i}`, name: nm, attitude: 0, notes: "", is_secret: false });
      }
    });
    try {
      const up = await ctx.api.patchFactions(chronicle.id, { factions: cur });
      ctx.state.overview.chronicle = { ...ctx.state.overview.chronicle, ...up };
      renderDashboard(container, ctx);
      ctx.showToast("Facciones típicas añadidas.", "success");
    } catch (err) {
      ctx.showToast(err.message, "error");
    }
  });
  container.querySelector("#btn-add-faction")?.addEventListener("click", async () => {
    const nm = prompt("Nombre de la facción o clan:");
    if (!nm || !nm.trim()) return;
    const next = [...(chronicle.factions || []), { id: `fac-${Date.now()}`, name: nm.trim(), attitude: 0, notes: "", is_secret: false }];
    try {
      const up = await ctx.api.patchFactions(chronicle.id, { factions: next });
      ctx.state.overview.chronicle = { ...ctx.state.overview.chronicle, ...up };
      renderDashboard(container, ctx);
    } catch (err) {
      ctx.showToast(err.message, "error");
    }
  });
  container.querySelectorAll("[data-fac-att]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const idx = Number(btn.dataset.facIdx);
      const att = Number(btn.dataset.facAtt);
      const next = (chronicle.factions || []).map((f, i) => (i === idx ? { ...f, attitude: att } : f));
      try {
        const up = await ctx.api.patchFactions(chronicle.id, { factions: next });
        ctx.state.overview.chronicle = { ...ctx.state.overview.chronicle, ...up };
        renderDashboard(container, ctx);
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });
  container.querySelectorAll("[data-fac-del]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const idx = Number(btn.dataset.facDel);
      const next = (chronicle.factions || []).filter((_, i) => i !== idx);
      try {
        const up = await ctx.api.patchFactions(chronicle.id, { factions: next });
        ctx.state.overview.chronicle = { ...ctx.state.overview.chronicle, ...up };
        renderDashboard(container, ctx);
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });
  container.querySelectorAll("[data-dash-sheet]").forEach((btn) => {
    btn.addEventListener("click", () => openCharacterSheetModal(ctx, Number(btn.dataset.dashSheet)));
  });
  container.querySelectorAll("[data-dash-roll]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const ch = ctx.state.overview.characters.find((c) => c.id === Number(btn.dataset.dashRoll));
      if (!ch) return;
      ctx.openDiceDrawer({
        characterId: String(ch.id),
        pool: ch.quick_pool || 5,
        hunger: ch.hunger || 0,
        difficulty: edition === "V5" ? 3 : 6,
        label: "",
      });
    });
  });
}

function renderFactionsCard(chronicle, edition, hideSecrets) {
  const masqLevel = Math.max(0, Math.min(5, Number(chronicle.masquerade_level ?? 1)));
  const levels = [
    { v: 0, label: "Tranquila", desc: "Sin sospechas mortales." },
    { v: 1, label: "Rumores", desc: "Susurros aislados en prensa local o redes." },
    { v: 2, label: "Vigilancia", desc: "Investigadores o curiosos observan dominios." },
    { v: 3, label: "Alerta", desc: "Redadas puntuales; la corte exige explicaciones." },
    { v: 4, label: "Crisis", desc: "Caza activa de autoridades / Inquisición." },
    { v: 5, label: "Purga", desc: "Caza de Sangre / exposición total." },
  ];
  const attOpts = [
    { v: -2, label: "Hostil" },
    { v: -1, label: "Recelo" },
    { v: 0, label: "Neutral" },
    { v: 1, label: "Favor." },
    { v: 2, label: "Aliado" },
  ];
  const facs = (Array.isArray(chronicle.factions) ? chronicle.factions : [])
    .map((f, idx) => ({ ...f, _idx: idx }))
    .filter((f) => !hideSecrets || !f.is_secret);

  return `
    <section class="card" style="margin-top:18px">
      <div class="card-header" style="flex-wrap:wrap;gap:8px">
        <h2>⚖ ${edition === "VDA20" ? "Silencio de la Sangre y Facciones" : "Termómetro de la Mascarada y Facciones"}</h2>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" class="btn btn-xs btn-ghost" id="btn-seed-factions">⚡ Cargar típicas</button>
          <button type="button" class="btn btn-xs btn-gold" id="btn-add-faction">+ Facción</button>
        </div>
      </div>

      <div class="masquerade-meter">
        ${levels.map((lv) => `
          <button type="button" class="masq-step ${masqLevel === lv.v ? "active" : ""} lvl-${lv.v}" data-masq-lvl="${lv.v}" title="${escapeHtml(lv.desc)}">
            <span class="mono">${lv.v}</span>
            <span>${escapeHtml(lv.label)}</span>
          </button>`).join("")}
      </div>
      <div class="muted" style="font-size:0.78rem;margin:6px 0 12px">
        Estado actual (${masqLevel}/5): <strong>${escapeHtml(levels[masqLevel].desc)}</strong>
      </div>

      ${facs.length ? `
        <div class="factions-list">
          ${facs.map((f) => `
            <div class="faction-row">
              <strong style="min-width:130px;font-size:0.86rem">${escapeHtml(f.name)}</strong>
              <div class="attitude-group">
                ${attOpts.map((a) => `
                  <button type="button" class="attitude-pill ${(Number(f.attitude) || 0) === a.v ? "active" : ""} att-${a.v}" data-fac-idx="${f._idx}" data-fac-att="${a.v}">${escapeHtml(a.label)}</button>`).join("")}
              </div>
              <button type="button" class="icon-btn" data-fac-del="${f._idx}" style="width:24px;height:24px;font-size:0.72rem" title="Eliminar">✕</button>
            </div>`).join("")}
        </div>` : `<div class="muted" style="font-size:0.8rem">Pulsa «Cargar típicas» o «+ Facción» para seguir la reputación de la coterie ante los clanes y cortes.</div>`}
    </section>`;
}

function renderCoterieCard(chronicle, edition) {
  const cot = chronicle.coterie && typeof chronicle.coterie === "object" ? chronicle.coterie : {};
  const bgs = Array.isArray(cot.shared_backgrounds) ? cot.shared_backgrounds : [];
  const hasData = cot.name || cot.coterie_type || cot.haven_name || bgs.length || cot.agreements;
  return `
    <section class="card card-gold" style="margin-top:18px">
      <div class="card-header">
        <h2>🏛 Coterie y Refugio Común</h2>
        <button class="btn btn-xs btn-gold" id="btn-edit-coterie">✎ Editar Coterie</button>
      </div>
      ${hasData ? `
        <div class="badges" style="margin-bottom:8px">
          ${cot.name ? `<span class="badge badge-gold"><strong>${escapeHtml(cot.name)}</strong></span>` : ""}
          ${cot.coterie_type ? `<span class="badge">${escapeHtml(cot.coterie_type)}</span>` : ""}
          ${cot.haven_name ? `<span class="badge">🏠 ${escapeHtml(cot.haven_name)}${cot.haven_location ? ` (${escapeHtml(cot.haven_location)})` : ""}</span>` : ""}
          ${edition === "V5" ? `
            <span class="badge mono">Chasse ${cot.chasse || 0}</span>
            <span class="badge mono">Lien ${cot.lien || 0}</span>
            <span class="badge mono">Portillon ${cot.portillon || 0}</span>` : ""}
        </div>
        ${bgs.length ? `
          <div class="badges" style="margin-bottom:6px">
            ${bgs.map((b) => `<span class="badge badge-emerald">${escapeHtml(b.name)} ${"●".repeat(b.rating)}${"○".repeat(Math.max(0, 5 - b.rating))}</span>`).join("")}
          </div>` : ""}
        ${cot.agreements ? `<div class="soft" style="font-size:0.83rem;white-space:pre-line"><strong>Acuerdos:</strong> ${escapeHtml(cot.agreements)}</div>` : ""}
        ${cot.notes ? `<div class="muted" style="font-size:0.8rem;margin-top:4px;white-space:pre-line">${escapeHtml(cot.notes)}</div>` : ""}
      ` : `<p class="muted" style="font-size:0.84rem;margin:0">Registra aquí el nombre de la coterie, su refugio común, trasfondos compartidos y acuerdos internos (visible también en <code>/mesa</code>).</p>`}
    </section>`;
}

export function openCoterieModal(ctx) {
  const ch = ctx.state.overview?.chronicle;
  if (!ch) return;
  const edition = getEdition();
  const base = ch.coterie && typeof ch.coterie === "object" ? ch.coterie : {};
  let bgRows = Array.isArray(base.shared_backgrounds) ? base.shared_backgrounds.map((b) => ({ ...b })) : [];

  const renderBgRows = (root) => {
    const list = root.querySelector("#cot-bg-list");
    list.innerHTML = bgRows.map((b, i) => `
      <div class="discipline-editor-row" data-bi="${i}">
        <input type="text" data-bk="name" value="${escapeHtml(b.name || "")}" placeholder="Ej: Rebaño, Contactos, Arsenal…" />
        <input type="number" data-bk="rating" min="1" max="5" value="${Number(b.rating) || 1}" title="Nivel 1–5" />
        <input type="text" data-bk="notes" value="${escapeHtml(b.notes || "")}" placeholder="Notas" style="flex:1" />
        <button type="button" class="icon-btn" data-bremove="${i}">✕</button>
      </div>`).join("");
    list.querySelectorAll("[data-bk]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const idx = Number(inp.closest("[data-bi]").dataset.bi);
        bgRows[idx][inp.dataset.bk] = inp.dataset.bk === "rating" ? Number(inp.value) || 1 : inp.value;
      });
    });
    list.querySelectorAll("[data-bremove]").forEach((btn) => {
      btn.addEventListener("click", () => {
        bgRows.splice(Number(btn.dataset.bremove), 1);
        renderBgRows(root);
      });
    });
  };

  ctx.openModal("Ficha de Coterie y Refugio Común", `
    <form id="cot-form" class="form-grid">
      <div class="field">
        <label for="cot-name">Nombre de la Coterie / Manada</label>
        <input id="cot-name" value="${escapeHtml(base.name || "")}" placeholder="Ej: Los Hijos de Atocha" />
      </div>
      <div class="field">
        <label for="cot-type">Tipo de Coterie</label>
        <input id="cot-type" value="${escapeHtml(base.coterie_type || "")}" placeholder="Ej: Cerberus, Guardia, Mercaderes…" />
      </div>
      <div class="field">
        <label for="cot-haven">Nombre del Refugio común</label>
        <input id="cot-haven" value="${escapeHtml(base.haven_name || "")}" placeholder="Ej: Sótano de la Galería" />
      </div>
      <div class="field">
        <label for="cot-hloc">Localización del refugio</label>
        <input id="cot-hloc" value="${escapeHtml(base.haven_location || "")}" placeholder="Barrio / calle / castillo" />
      </div>
      ${edition === "V5" ? `
        <div class="field"><label for="cot-chasse">Chasse (Caza, 0–5)</label><input id="cot-chasse" type="number" min="0" max="5" value="${base.chasse || 0}" /></div>
        <div class="field"><label for="cot-lien">Lien (Vínculo, 0–5)</label><input id="cot-lien" type="number" min="0" max="5" value="${base.lien || 0}" /></div>
        <div class="field"><label for="cot-port">Portillon (Seguridad, 0–5)</label><input id="cot-port" type="number" min="0" max="5" value="${base.portillon || 0}" /></div>
      ` : ""}
      <div class="field form-full">
        <label>Trasfondos compartidos (1–5)</label>
        <div id="cot-bg-list"></div>
        <button type="button" class="btn btn-xs" id="cot-add-bg">+ Añadir trasfondo común</button>
      </div>
      <div class="field form-full">
        <label for="cot-agree">Reglas y acuerdos internos</label>
        <textarea id="cot-agree" rows="2">${escapeHtml(base.agreements || "")}</textarea>
      </div>
      <div class="field form-full">
        <label for="cot-notes">Notas adicionales</label>
        <textarea id="cot-notes" rows="2">${escapeHtml(base.notes || "")}</textarea>
      </div>
      <div class="form-footer form-full">
        <button type="button" class="btn" id="cot-cancel">Cancelar</button>
        <button type="submit" class="btn btn-crimson">Guardar Coterie</button>
      </div>
    </form>`, {
    onMount: (root) => {
      renderBgRows(root);
      root.querySelector("#cot-add-bg").addEventListener("click", () => {
        bgRows.push({ name: "", rating: 1, notes: "" });
        renderBgRows(root);
      });
      root.querySelector("#cot-cancel").addEventListener("click", ctx.requestCloseModal || ctx.closeModal);
      root.querySelector("#cot-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = {
          name: root.querySelector("#cot-name").value.trim(),
          coterie_type: root.querySelector("#cot-type").value.trim(),
          haven_name: root.querySelector("#cot-haven").value.trim(),
          haven_location: root.querySelector("#cot-hloc").value.trim(),
          chasse: Number(root.querySelector("#cot-chasse")?.value) || 0,
          lien: Number(root.querySelector("#cot-lien")?.value) || 0,
          portillon: Number(root.querySelector("#cot-port")?.value) || 0,
          shared_backgrounds: bgRows.filter((b) => String(b.name || "").trim()),
          agreements: root.querySelector("#cot-agree").value.trim(),
          notes: root.querySelector("#cot-notes").value.trim(),
        };
        try {
          const updated = await ctx.api.patchCoterie(ch.id, payload);
          ctx.state.overview.chronicle = { ...ctx.state.overview.chronicle, ...updated };
          ctx.closeModal();
          ctx.renderActiveView();
          ctx.showToast("Ficha de Coterie guardada.", "success");
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    },
  });
}

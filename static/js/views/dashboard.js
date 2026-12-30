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
          <span class="badge badge-gold">Partida actual #${chronicle.current_session || 1}</span>
          ${ctx.state.hideSecrets ? `<span class="badge badge-emerald">Modo Pantalla activo</span>` : ""}
        </div>
        <h1>${escapeHtml(chronicle.title)}</h1>
        <div class="hero-meta">${escapeHtml(chronicle.setting || "Sin ambientación definida")}</div>
        <p class="soft" style="font-size:0.9rem;margin-top:6px">${escapeHtml(chronicle.synopsis || "Pulsa 'Editar' arriba para añadir la sinopsis y los principios de tu crónica.")}</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
          <button class="btn btn-sm btn-crimson" data-open-dice="1">⚄ Lanzar dados</button>
          <button class="btn btn-sm" data-go="scenes">❖ Ver partidas y escenas</button>
          <button class="btn btn-sm" data-go="relations">☍ Mapa de relaciones</button>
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
            <button class="btn btn-xs" data-go="scenes">Ver todas →</button>
          </div>
          ${activeScene ? `
            <div class="badges" style="margin-bottom:6px">
              <span class="badge ${statusBadgeClass(activeScene.status)}">${escapeHtml(activeScene.status)}</span>
              <span class="badge badge-gold">Partida ${activeScene.session_number}</span>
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
  `;

  container.querySelectorAll("[data-go]").forEach((btn) => {
    btn.addEventListener("click", () => ctx.navigate(btn.dataset.go));
  });
  container.querySelector("[data-open-dice]")?.addEventListener("click", () => ctx.openDiceDrawer());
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

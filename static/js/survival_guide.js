// Asistente de Supervivencia Vampírica: Despertar, Curación, Fuego/Sol y Diablerie (V5 / V20 / VDA20)

import { getEdition, getCharacters } from "./state.js";
import { escapeHtml, isClassicEdition, renderDiceChips } from "./utils.js";
import { openBeastCheckModal } from "./beast_checks.js";

const BLOOD_PER_TURN_BY_GEN = {
  "15.ª": 1, "14.ª": 1, "13.ª": 1, "12.ª": 1, "11.ª": 1, "10.ª": 1,
  "9.ª": 2, "8.ª": 3, "7.ª": 4, "6.ª": 6, "5.ª": 8, "4.ª": 10,
};

function mendAmountV5(bp) {
  const n = Number(bp) || 1;
  if (n >= 8) return 4;
  if (n >= 4) return 3;
  if (n >= 2) return 2;
  return 1;
}

export function openSurvivalModal(ctx, { characterId = "", initialTab = "vitae" } = {}) {
  const edition = getEdition();
  const classic = isClassicEdition(edition);
  const allChars = getCharacters();
  const pcs = allChars.filter((c) => c.role === "pc");
  const list = pcs.length ? pcs : allChars;

  let selectedCharId = characterId ? String(characterId) : (list[0] ? String(list[0].id) : "");
  let tab = initialTab; // "vitae" | "hazards" | "diablerie"
  let lastRoll = null;
  let lastRollDesc = "";

  const getChar = () => ctx.state.overview?.characters?.find((c) => String(c.id) === selectedCharId) || null;

  const updateCharTrackers = async (ch, patch, msg) => {
    try {
      const updated = await ctx.api.patchTrackers(ch.id, patch);
      const idx = ctx.state.overview.characters.findIndex((c) => c.id === updated.id);
      if (idx >= 0) ctx.state.overview.characters[idx] = updated;
      ctx.renderActiveView();
      ctx.showToast(msg, "success");
    } catch (err) {
      ctx.showToast(err.message, "error");
    }
  };

  const render = (root) => {
    const ch = getChar();
    const bpPerTurn = BLOOD_PER_TURN_BY_GEN[ch?.generation] || 1;
    const mendV5 = mendAmountV5(ch?.blood_potency ?? 1);

    let tabBody = "";
    if (!ch) {
      tabBody = `<div class="empty-state"><p>Crea un personaje primero.</p></div>`;
    } else if (tab === "vitae") {
      if (edition === "V5") {
        tabBody = `
          <div class="grid-2" style="gap:10px">
            <div class="sheet-section" style="margin:0">
              <h3>Despertar y Rubor de la Vida</h3>
              <p class="muted" style="font-size:0.79rem;margin:4px 0 8px">Cada noche el vástago hace 1 prueba de Enardecimiento (Rouse). Sacar 1–5 sube el Ansia en +1.</p>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button type="button" class="btn btn-sm btn-crimson" data-sv-rouse="Despertar nocturno">⚄ Despertar</button>
                <button type="button" class="btn btn-sm" data-sv-rouse="Rubor de la Vida">⚄ Rubor de la Vida</button>
                <button type="button" class="btn btn-sm btn-gold" data-sv-rouse="Potenciación de Sangre">⚄ Potenciación (+2 dados)</button>
              </div>
            </div>
            <div class="sheet-section" style="margin:0">
              <h3>Curación (PS ${ch.blood_potency ?? 1}: ${mendV5} sup/Rouse)</h3>
              <p class="muted" style="font-size:0.79rem;margin:4px 0 8px">Curar daño agravado cuesta 3 pruebas de Enardecimiento durante el descanso diurno.</p>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button type="button" class="btn btn-sm btn-gold" data-sv-heal-sup-v5="${mendV5}">♥ Curar ${mendV5} sup (+Rouse)</button>
                <button type="button" class="btn btn-sm" data-sv-heal-agg-v5="1" ${(ch.health_aggravated || 0) <= 0 ? "disabled" : ""}>✚ −1 Agravado</button>
              </div>
            </div>
          </div>`;
      } else {
        tabBody = `
          <div class="grid-2" style="gap:10px">
            <div class="sheet-section" style="margin:0">
              <h3>Reserva y Potenciación (${escapeHtml(ch.generation || "Gen. ?")} · máx. ${bpPerTurn} PS/turno)</h3>
              <p class="muted" style="font-size:0.79rem;margin:4px 0 8px">Sangre actual: <strong>${ch.blood_pool ?? 0}/${ch.blood_pool_max ?? 10}</strong></p>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button type="button" class="btn btn-sm btn-crimson" data-sv-blood="-1" ${(ch.blood_pool || 0) <= 0 ? "disabled" : ""}>☽ Despertar (−1)</button>
                <button type="button" class="btn btn-sm" data-sv-blood="-1" ${(ch.blood_pool || 0) <= 0 ? "disabled" : ""}>💪 Potenciar Atrib. (−1)</button>
                <button type="button" class="btn btn-sm btn-gold" data-sv-blood="1">+1 Beber</button>
              </div>
            </div>
            <div class="sheet-section" style="margin:0">
              <h3>Curación de heridas</h3>
              <p class="muted" style="font-size:0.79rem;margin:4px 0 8px">1 PS cura 1 Contundente o Letal. 5 PS + 1 noche cura 1 Agravado.</p>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button type="button" class="btn btn-sm btn-gold" data-sv-heal-std-v20="1" ${(ch.blood_pool || 0) <= 0 || ((ch.health_bashing || 0) + (ch.health_superficial || 0)) <= 0 ? "disabled" : ""}>♥ −1 Cont./Letal (−1 PS)</button>
                <button type="button" class="btn btn-sm btn-crimson" data-sv-heal-agg-v20="1" ${(ch.blood_pool || 0) < 5 || (ch.health_aggravated || 0) <= 0 ? "disabled" : ""}>✚ −1 Agrav. (−5 PS)</button>
              </div>
            </div>
          </div>`;
      }
    } else if (tab === "hazards") {
      tabBody = `
        <div class="sheet-section" style="margin:0">
          <h3>Daño Agravado: Fuego, Luz Solar y Estaca</h3>
          <table class="disc-table" style="margin-top:8px">
            <thead><tr><th>Peligro</th><th>Daño / Efecto (${edition})</th></tr></thead>
            <tbody>
              <tr><td><strong>Luz solar directa</strong></td><td>${edition === "V5" ? "Daño agravado igual a Severidad de Perdición (1–4/turno) + Rötschreck Dif. 4–5." : "3 niveles agravados/turno (absorción Fortaleza Dif. 10) + Rötschreck Dif. 9."}</td></tr>
              <tr><td><strong>Fuego / Antorcha</strong></td><td>${edition === "V5" ? "Antorcha: 1 agrav./turno · Incendio: 2–3 agrav./turno + Rötschreck Dif. 3–4." : "Antorcha: 1 agrav. (Dif. 5) · Incendio: 2–3 agrav. (Dif. 7–9)."}</td></tr>
              <tr><td><strong>Estaca al corazón</strong></td><td>${edition === "V5" ? "−2 dados al ataque; requiere 5+ de daño neto para paralizar." : "Apuntar Dif. 9; requiere 3 niveles de daño tras absorción para paralizar."}</td></tr>
            </tbody>
          </table>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">
            <button type="button" class="btn btn-sm btn-danger" data-sv-agg="1">+1 Agravado</button>
            <button type="button" class="btn btn-sm btn-danger" data-sv-agg="2">+2 Agravado</button>
            <button type="button" class="btn btn-sm btn-danger" data-sv-agg="3">+3 Agravado</button>
            <button type="button" class="btn btn-sm btn-gold" id="sv-open-rot">🔥 Tirar Rötschreck</button>
          </div>
        </div>`;
    } else {
      tabBody = `
        <div class="sheet-section" style="margin:0">
          <h3>☠ Secuencia de Diablerie (${edition})</h3>
          ${edition === "V5" ? `
            <ol style="font-size:0.84rem;margin:8px 0 10px 18px;padding:0;display:flex;flex-direction:column;gap:5px">
              <li><strong>Drenar a la víctima hasta Ansia 5</strong> (y continuar bebiendo hasta el último aliento del corazón).</li>
              <li><strong>Pérdida automática:</strong> el diabolista pierde <strong>1 punto de Humanidad</strong> al instante.</li>
              <li><strong>Prueba enfrentada de almas:</strong> <em>Humanidad + Potencia de Sangre</em> vs <em>Resolución + Potencia de Sangre</em> de la víctima (con 0 éxitos, riesgo de posesión/marca).</li>
              <li><strong>Recompensa:</strong> gana 5×éxitos PX exclusivos para Potencia de Sangre/Disciplinas y reduce su Generación en 1 si la víctima era más potente.</li>
              <li><strong>Mancha en el Aura:</strong> vetas negras visibles con Auspex durante un año.</li>
            </ol>
          ` : `
            <ol style="font-size:0.84rem;margin:8px 0 10px 18px;padding:0;display:flex;flex-direction:column;gap:5px">
              <li><strong>Drenar toda la vitae</strong> del vampiro objetivo (hasta 0 puntos de sangre).</li>
              <li><strong>Tirada extendida de Fuerza (Dif. 9):</strong> cada éxito quita 1 nivel de salud automático e irabsorbible hasta vaciar el alma.</li>
              <li><strong>Generación y Disciplinas:</strong> si la víctima tenía menor generación, el atacante mejora su Generación en 1 (o más con diferencia enorme).</li>
              <li><strong>Degeneración:</strong> tirada de Conciencia/Convicción (Dif. 8); la Humanidad baja 1 punto (o más en V20/VDA20 según el Camino).</li>
              <li><strong>Estigma:</strong> líneas negras en el aura durante 1 año por cada generación robada.</li>
            </ol>
          `}
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn btn-sm btn-crimson" data-sv-hum="-1">−1 Humanidad / Senda</button>
            <button type="button" class="btn btn-sm btn-gold" id="sv-open-remorse">⚖ Tirar ${classic ? "Degeneración" : "Remordimiento"}</button>
            <button type="button" class="btn btn-sm" id="sv-open-dice-diab">⚄ Abrir dados</button>
          </div>
        </div>`;
    }

    root.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:12px">
        <div class="field">
          <label for="sv-char">Personaje</label>
          <select id="sv-char">
            ${allChars.map((c) => `<option value="${c.id}" ${String(c.id) === selectedCharId ? "selected" : ""}>${escapeHtml(c.name)} (${edition === "V5" ? `Ansia ${c.hunger ?? 0}` : `Sangre ${c.blood_pool ?? 0}/${c.blood_pool_max ?? 10}`} · Agrav. ${c.health_aggravated || 0})</option>`).join("")}
          </select>
        </div>

        <div class="dice-mode-tabs">
          <button type="button" class="dice-tab ${tab === "vitae" ? "active" : ""}" data-sv-tab="vitae">🩸 Despertar y Curación</button>
          <button type="button" class="dice-tab ${tab === "hazards" ? "active" : ""}" data-sv-tab="hazards">☀ Sol, Fuego y Estaca</button>
          <button type="button" class="dice-tab ${tab === "diablerie" ? "active" : ""}" data-sv-tab="diablerie">☠ Diablerie</button>
        </div>

        ${tabBody}

        ${lastRoll ? `
          <div class="card ${lastRoll.result?.is_success ? "card-gold" : "card-crimson"}">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
              <strong>${escapeHtml(lastRollDesc)}</strong>
              <span class="badge ${lastRoll.result?.is_success ? "badge-emerald" : "badge-crimson"}">${escapeHtml(lastRoll.result?.outcome_label || "")}</span>
            </div>
            ${renderDiceChips(lastRoll, { small: true })}
            ${!lastRoll.result?.is_success && edition === "V5" && ch ? `
              <div style="margin-top:8px">
                <button type="button" class="btn btn-xs btn-crimson" id="sv-apply-hunger">+1 Ansia (fallo de Enardecimiento)</button>
              </div>` : ""}
          </div>` : ""}
      </div>`;

    root.querySelector("#sv-char")?.addEventListener("change", (e) => {
      selectedCharId = e.target.value;
      lastRoll = null;
      render(root);
    });
    root.querySelectorAll("[data-sv-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        tab = btn.dataset.svTab;
        render(root);
      });
    });

    const fireRouse = async (label) => {
      if (!ch) return;
      try {
        const saved = await ctx.api.createRoll(ctx.state.activeChronicleId, {
          mode: "v5_rouse",
          character_id: ch.id,
          pool: 1,
          difficulty: 1,
          label,
        });
        ctx.state.overview.rolls.unshift(saved);
        lastRoll = saved;
        lastRollDesc = label;
        render(root);
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    };

    root.querySelectorAll("[data-sv-rouse]").forEach((btn) => {
      btn.addEventListener("click", () => fireRouse(btn.dataset.svRouse));
    });
    root.querySelector("#sv-apply-hunger")?.addEventListener("click", async () => {
      if (!ch) return;
      await updateCharTrackers(ch, { hunger: Math.min(5, (ch.hunger ?? 0) + 1) }, `Ansia de ${ch.name}: ${Math.min(5, (ch.hunger ?? 0) + 1)}`);
      render(root);
    });
    root.querySelectorAll("[data-sv-heal-sup-v5]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!ch) return;
        const amt = Number(btn.dataset.svHealSupV5) || 1;
        await fireRouse(`Curar ${amt} daño superficial`);
        await updateCharTrackers(ch, { health_superficial: Math.max(0, (ch.health_superficial || 0) - amt) }, `Curado daño superficial de ${ch.name}.`);
        render(root);
      });
    });
    root.querySelectorAll("[data-sv-heal-agg-v5]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!ch) return;
        await updateCharTrackers(ch, { health_aggravated: Math.max(0, (ch.health_aggravated || 0) - 1) }, `−1 daño agravado de ${ch.name} (recuerda hacer 3 Rouse).`);
        render(root);
      });
    });
    root.querySelectorAll("[data-sv-blood]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!ch) return;
        const delta = Number(btn.dataset.svBlood);
        const next = Math.max(0, Math.min(ch.blood_pool_max || 50, (ch.blood_pool ?? 0) + delta));
        await updateCharTrackers(ch, { blood_pool: next }, `Sangre de ${ch.name}: ${next}/${ch.blood_pool_max || 10}`);
        render(root);
      });
    });
    root.querySelectorAll("[data-sv-heal-std-v20]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!ch) return;
        const patch = { blood_pool: Math.max(0, (ch.blood_pool ?? 0) - 1) };
        if ((ch.health_bashing || 0) > 0) patch.health_bashing = ch.health_bashing - 1;
        else if ((ch.health_superficial || 0) > 0) patch.health_superficial = ch.health_superficial - 1;
        await updateCharTrackers(ch, patch, `Curado 1 nivel de daño (−1 Sangre) en ${ch.name}.`);
        render(root);
      });
    });
    root.querySelectorAll("[data-sv-heal-agg-v20]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!ch) return;
        await updateCharTrackers(ch, {
          blood_pool: Math.max(0, (ch.blood_pool ?? 0) - 5),
          health_aggravated: Math.max(0, (ch.health_aggravated || 0) - 1),
        }, `Curado 1 daño agravado (−5 Sangre) en ${ch.name}.`);
        render(root);
      });
    });
    root.querySelectorAll("[data-sv-agg]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!ch) return;
        const add = Number(btn.dataset.svAgg) || 1;
        const max = Math.max(1, ch.health_max || 7);
        const agg = Math.min(max, (ch.health_aggravated || 0) + add);
        const sup = Math.min(max - agg, ch.health_superficial || 0);
        const bash = Math.min(max - agg - sup, ch.health_bashing || 0);
        await updateCharTrackers(ch, { health_aggravated: agg, health_superficial: sup, health_bashing: bash }, `+${add} daño agravado a ${ch.name}.`);
        render(root);
      });
    });
    root.querySelectorAll("[data-sv-hum]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!ch) return;
        const next = Math.max(0, (ch.humanity ?? 7) + Number(btn.dataset.svHum));
        await updateCharTrackers(ch, { humanity: next }, `Humanidad / Senda de ${ch.name}: ${next}`);
        render(root);
      });
    });
    root.querySelector("#sv-open-rot")?.addEventListener("click", () => {
      openBeastCheckModal(ctx, { characterId: selectedCharId, initialTab: "rotschreck" });
    });
    root.querySelector("#sv-open-remorse")?.addEventListener("click", () => {
      openBeastCheckModal(ctx, { characterId: selectedCharId, initialTab: "remorse" });
    });
    root.querySelector("#sv-open-dice-diab")?.addEventListener("click", () => {
      ctx.closeModal();
      ctx.openDiceDrawer({ characterId: selectedCharId, label: "Diablerie" });
    });
  };

  ctx.openModal(`🩸 Supervivencia Vampírica (${edition})`, "", {
    onMount: (root) => {
      document.getElementById("modal-card").classList.add("modal-wide");
      render(root);
    },
  });
}

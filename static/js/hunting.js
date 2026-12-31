// Modal rápido: Caza conectada a Dominios y Resonancia / Temperamento (V5 / V20 / VDA20)

import { getEdition, getCharacters, getDomains } from "./state.js";
import { escapeHtml, getTraitValue, renderDiceChips } from "./utils.js";

const RESONANCES_V5 = [
  { name: "Colérica", desc: "Ira, ambición, violencia, pasión intensa.", disc: "Celeridad · Potencia" },
  { name: "Melancólica", desc: "Tristeza, miedo, nostalgia, reflexión.", disc: "Fortaleza · Ofuscación" },
  { name: "Flemática", desc: "Calma, apatía, concentración, rutina.", disc: "Auspex · Dominación" },
  { name: "Sanguínea", desc: "Deseo, alegría, euforia, lujuria.", disc: "Hechicería de Sangre · Presencia" },
  { name: "Vacía (sin resonancia)", desc: "Presa apática o sangre animal/embotellada.", disc: "Ninguna" },
];

const INTENSITIES_V5 = ["Fugaz (1)", "Fugaz (1)", "Fugaz (1)", "Intensa (+1 dado)", "Intensa (+1 dado)", "Aguda / Discrasia"];

const PREY_MODERN = [
  "Ejecutivo insomne saliendo de la oficina",
  "Estudiante en la parada de bus nocturna",
  "Artista callejero recogiendo el equipo",
  "Guardia nocturno aburrido en su descanso",
  "Camarero exhausto tras cerrar el bar",
  "Turista desorientado buscando su hotel",
  "Conductor de reparto parado en un callejón",
  "Médico de guardia fumando en la puerta trasera",
];

const PREY_MEDIEVAL = [
  "Peregrino cansado junto a la muralla",
  "Siervo volviendo de la taberna al anochecer",
  "Guardia de la ronda con farol de sebo",
  "Novicio rezando solo en el claustro",
  "Mercader embriagado cerca del mercado",
  "Juglar ambulante afinando el laúd en el patio",
  "Mozo de cuadra dormitando entre la paja",
  "Centinela del puente medio congelado",
];

const HUNT_METHODS = [
  { id: "sirena", label: "Seducción / Sirena", traits: ["Carisma", "Subterfugio"] },
  { id: "acecho", label: "Acecho / Callejón", traits: ["Destreza", "Sigilo"] },
  { id: "fuerza", label: "Gato Callejero / Fuerza", traits: ["Fuerza", "Pelea"] },
  { id: "consensual", label: "Consensualista / Persuasión", traits: ["Manipulación", "Persuasión"] },
  { id: "rebaño", label: "Rebaño / Engaño", traits: ["Astucia", "Latrocinio"] },
  { id: "custom", label: "Personalizada", traits: [] },
];

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function openHuntingModal(ctx, { characterId = "", domainId = "" } = {}) {
  const edition = getEdition();
  const chars = getCharacters().filter((c) => c.role === "pc");
  const allChars = chars.length ? chars : getCharacters();
  const domains = getDomains();

  let selectedCharId = characterId ? String(characterId) : (allChars[0] ? String(allChars[0].id) : "");
  let selectedDomainId = domainId ? String(domainId) : (domains[0] ? String(domains[0].id) : "");
  let selectedMethod = "sirena";
  let lastRoll = null;
  let lastPrey = null;

  const getChar = () => ctx.state.overview.characters.find((c) => String(c.id) === selectedCharId) || null;
  const getDomain = () => domains.find((d) => String(d.id) === selectedDomainId) || null;

  const calcSuggestedPool = () => {
    const ch = getChar();
    const m = HUNT_METHODS.find((x) => x.id === selectedMethod);
    if (!ch || !m || !m.traits.length) return ch?.quick_pool || 5;
    const sum = m.traits.reduce((acc, name) => acc + getTraitValue(ch, name, edition), 0);
    return sum > 0 ? sum : (ch.quick_pool || 5);
  };

  const render = (root) => {
    const ch = getChar();
    const dom = getDomain();
    const pool = calcSuggestedPool();
    const diff = dom ? (Number(dom.hunting_difficulty) || 3) : (edition === "V5" ? 3 : 6);
    const classicDiff = dom ? Math.max(4, Math.min(9, 4 + Number(dom.hunting_difficulty || 2))) : 6;

    let resultHtml = "";
    if (lastRoll && lastPrey) {
      const res = lastRoll.result || {};
      const ok = Boolean(res.is_success);
      resultHtml = `
        <div class="card ${ok ? "card-gold" : "card-crimson"}" style="margin-top:12px">
          <div class="outcome-banner ${escapeHtml(res.outcome || "")}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
              <strong>${escapeHtml(res.outcome_label || "Resultado")}</strong>
              <span class="mono">${res.successes ?? 0} éxito(s)</span>
            </div>
          </div>
          ${renderDiceChips(lastRoll, { small: true })}
          <div class="divider"></div>
          <div style="font-size:0.86rem;display:flex;flex-direction:column;gap:5px">
            <div><strong class="text-gold">Presa:</strong> ${escapeHtml(lastPrey.prey)}</div>
            ${edition === "V5" ? `
              <div><strong class="text-gold">Resonancia:</strong> ${escapeHtml(lastPrey.resonance.name)} · <span class="badge badge-gold">${escapeHtml(lastPrey.intensity)}</span></div>
              <div class="muted" style="font-size:0.78rem">${escapeHtml(lastPrey.resonance.desc)} · Disciplinas afines: ${escapeHtml(lastPrey.resonance.disc)}</div>
            ` : `
              <div><strong class="text-gold">Sangre segura:</strong> hasta ${lastPrey.safeBlood} punto(s) sin matar al mortal.</div>
            `}
            ${!ok ? `<div class="text-crimson" style="font-size:0.8rem">⚠ Caza fallida: posible pérdida de tiempo, presa asustada o alerta en el dominio.</div>` : ""}
          </div>
          ${ch ? `
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
              ${edition === "V5" ? `
                <button type="button" class="btn btn-xs btn-gold" data-hunt-hunger="-1">−1 Ansia</button>
                <button type="button" class="btn btn-xs btn-gold" data-hunt-hunger="-2">−2 Ansia</button>
                <button type="button" class="btn btn-xs btn-crimson" data-hunt-hunger="set1">Calmar a 1</button>
              ` : `
                <button type="button" class="btn btn-xs btn-gold" data-hunt-blood="1">+1 Sangre</button>
                <button type="button" class="btn btn-xs btn-gold" data-hunt-blood="2">+2 Sangre</button>
                <button type="button" class="btn btn-xs btn-crimson" data-hunt-blood="3">+3 Sangre</button>
              `}
            </div>` : ""}
        </div>`;
    }

    root.innerHTML = `
      <form id="hunt-form" class="form-grid">
        <div class="field">
          <label for="h-char">Personaje cazador</label>
          <select id="h-char">
            ${allChars.map((c) => `<option value="${c.id}" ${String(c.id) === selectedCharId ? "selected" : ""}>${escapeHtml(c.name)} (${edition === "V5" ? `Ansia ${c.hunger ?? 0}` : `Sangre ${c.blood_pool ?? 0}/${c.blood_pool_max ?? 10}`})</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label for="h-domain">Dominio / Coto de caza</label>
          <select id="h-domain">
            <option value="">— Sin dominio específico —</option>
            ${domains.map((d) => `<option value="${d.id}" ${String(d.id) === selectedDomainId ? "selected" : ""}>${escapeHtml(d.name)} (Dif. ${d.hunting_difficulty} · ${escapeHtml(d.masquerade_status)})</option>`).join("")}
          </select>
        </div>
        <div class="field form-full">
          <label for="h-method">Método de caza</label>
          <select id="h-method">
            ${HUNT_METHODS.map((m) => `<option value="${m.id}" ${m.id === selectedMethod ? "selected" : ""}>${escapeHtml(m.label)}${m.traits.length ? ` (${m.traits.join(" + ")})` : ""}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label for="h-pool">Reserva (d10)</label>
          <input id="h-pool" type="number" min="1" max="30" value="${pool}" />
        </div>
        <div class="field">
          <label for="h-diff">${edition === "V5" ? "Dificultad (éxitos)" : "Dificultad (2–10)"}</label>
          <input id="h-diff" type="number" min="${edition === "V5" ? 1 : 2}" max="${edition === "V5" ? 10 : 10}" value="${edition === "V5" ? diff : classicDiff}" />
        </div>
        <div class="form-footer form-full" style="justify-content:space-between;align-items:center">
          <span class="muted" style="font-size:0.78rem">
            ${dom ? `Mascarada en ${escapeHtml(dom.name)}: <strong>${escapeHtml(dom.masquerade_status)}</strong>` : "Puedes definir dominios y su dificultad en «Dominios y Feudos»."}
          </span>
          <button type="submit" class="btn btn-crimson">⚄ Tirar Caza</button>
        </div>
      </form>
      ${resultHtml}
    `;

    root.querySelector("#h-char")?.addEventListener("change", (e) => {
      selectedCharId = e.target.value;
      render(root);
    });
    root.querySelector("#h-domain")?.addEventListener("change", (e) => {
      selectedDomainId = e.target.value;
      render(root);
    });
    root.querySelector("#h-method")?.addEventListener("change", (e) => {
      selectedMethod = e.target.value;
      render(root);
    });

    root.querySelector("#hunt-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const chCur = getChar();
      const domCur = getDomain();
      const methodLabel = HUNT_METHODS.find((m) => m.id === selectedMethod)?.label || "Caza";
      const payload = {
        mode: edition === "V5" ? "v5_pool" : "v20_pool",
        character_id: chCur ? chCur.id : null,
        pool: Number(root.querySelector("#h-pool").value) || 1,
        difficulty: Number(root.querySelector("#h-diff").value) || (edition === "V5" ? 3 : 6),
        hunger: edition === "V5" && chCur ? (chCur.hunger ?? 0) : 0,
        label: `Caza (${methodLabel}${domCur ? ` en ${domCur.name}` : ""})`,
      };
      try {
        const saved = await ctx.api.createRoll(ctx.state.activeChronicleId, payload);
        ctx.state.overview.rolls.unshift(saved);
        lastRoll = saved;
        lastPrey = {
          prey: pick(edition === "VDA20" ? PREY_MEDIEVAL : PREY_MODERN),
          resonance: pick(RESONANCES_V5),
          intensity: pick(INTENSITIES_V5),
          safeBlood: 1 + Math.floor(Math.random() * 3),
        };
        render(root);
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });

    root.querySelectorAll("[data-hunt-hunger]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const chCur = getChar();
        if (!chCur) return;
        const val = btn.dataset.huntHunger;
        const nextHunger = val === "set1" ? Math.min(1, chCur.hunger ?? 1) : Math.max(0, (chCur.hunger ?? 1) + Number(val));
        try {
          const updated = await ctx.api.patchTrackers(chCur.id, { hunger: nextHunger });
          const idx = ctx.state.overview.characters.findIndex((c) => c.id === updated.id);
          if (idx >= 0) ctx.state.overview.characters[idx] = updated;
          ctx.showToast(`Ansia de ${updated.name}: ${updated.hunger}`, "success");
          ctx.renderActiveView();
          render(root);
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    });

    root.querySelectorAll("[data-hunt-blood]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const chCur = getChar();
        if (!chCur) return;
        const add = Number(btn.dataset.huntBlood);
        const maxBp = chCur.blood_pool_max || 10;
        const nextBp = Math.min(maxBp, (chCur.blood_pool ?? 0) + add);
        try {
          const updated = await ctx.api.patchTrackers(chCur.id, { blood_pool: nextBp });
          const idx = ctx.state.overview.characters.findIndex((c) => c.id === updated.id);
          if (idx >= 0) ctx.state.overview.characters[idx] = updated;
          ctx.showToast(`Sangre de ${updated.name}: ${updated.blood_pool}/${maxBp}`, "success");
          ctx.renderActiveView();
          render(root);
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    });
  };

  ctx.openModal(`🩸 Caza y Resonancia (${edition})`, "", { onMount: (root) => render(root) });
}

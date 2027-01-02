// Modal rápido: Caza conectada a Dominios, Resonancia, Restricciones y Diario de Cazas

import { getEdition, getCharacters, getDomains } from "./state.js";
import { escapeHtml, getTraitValue, normalizeTraits, renderDiceChips } from "./utils.js";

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

const FEEDING_KEYWORDS = ["exclusion", "exclusión", "alimento", "presa", "bebedor", "rebaño", "herd", "sangre", "animal", "ferro", "biberon"];

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function suggestMethodFromPredator(predatorType) {
  const p = String(predatorType || "").toLowerCase();
  if (p.includes("sirena") || p.includes("escena")) return "sirena";
  if (p.includes("acech") || p.includes("sandman") || p.includes("arena")) return "acecho";
  if (p.includes("gato") || p.includes("callej")) return "fuerza";
  if (p.includes("consens") || p.includes("osiris")) return "consensual";
  if (p.includes("biberon") || p.includes("embols") || p.includes("reba")) return "rebaño";
  return null;
}

function getFeedingRestrictions(ch, edition) {
  if (!ch) return [];
  const items = [];
  if (edition === "V5" && ch.predator_type) {
    items.push({ kind: "gold", text: `Depredador: ${ch.predator_type}` });
  }
  const clanLc = String(ch.clan || "").toLowerCase();
  if (clanLc.includes("ventrue")) {
    items.push({ kind: "amber", text: "Maldición Ventrue: solo puede alimentarse de un tipo específico de presa mortal." });
  } else if (clanLc.includes("nosferatu")) {
    items.push({ kind: "amber", text: "Aspecto Nosferatu: alto riesgo de Mascarada en caza social; suele usar acecho o alcantarillas." });
  } else if (clanLc.includes("banu haqim") || clanLc.includes("assamita")) {
    items.push({ kind: "amber", text: "Prohibición de sangre: vigilar adicción o dieta ritual." });
  } else if (clanLc.includes("hecata") || clanLc.includes("capadocio")) {
    items.push({ kind: "amber", text: "Mordisco doloroso (Hecata): no provoca el Beso placentero." });
  }
  const traits = normalizeTraits(ch.traits, edition);
  for (const adv of traits.advantages || []) {
    const hay = `${adv.name} ${adv.notes || ""}`.toLowerCase();
    if (FEEDING_KEYWORDS.some((kw) => hay.includes(kw))) {
      items.push({
        kind: adv.kind === "Defecto" ? "crimson" : "emerald",
        text: `${adv.kind}: ${adv.name} (${adv.rating}/5)${adv.notes ? ` — ${adv.notes}` : ""}`,
      });
    }
  }
  if (traits.merits_flaws && FEEDING_KEYWORDS.some((kw) => traits.merits_flaws.toLowerCase().includes(kw))) {
    items.push({ kind: "amber", text: `Notas de alimentación: ${traits.merits_flaws.slice(0, 120)}` });
  }
  return items;
}

export function openHuntingModal(ctx, { characterId = "", domainId = "" } = {}) {
  const edition = getEdition();
  const chars = getCharacters().filter((c) => c.role === "pc");
  const allChars = chars.length ? chars : getCharacters();
  const domains = getDomains();

  let selectedCharId = characterId ? String(characterId) : (allChars[0] ? String(allChars[0].id) : "");
  let selectedDomainId = domainId ? String(domainId) : (domains[0] ? String(domains[0].id) : "");
  const initialCh = ctx.state.overview?.characters?.find((c) => String(c.id) === selectedCharId);
  let selectedMethod = suggestMethodFromPredator(initialCh?.predator_type) || "sirena";
  let lastRoll = null;
  let lastPrey = null;
  let loggedThisRoll = false;

  const getChar = () => ctx.state.overview.characters.find((c) => String(c.id) === selectedCharId) || null;
  const getDomain = () => domains.find((d) => String(d.id) === selectedDomainId) || null;

  const calcSuggestedPool = () => {
    const ch = getChar();
    const m = HUNT_METHODS.find((x) => x.id === selectedMethod);
    if (!ch || !m || !m.traits.length) return ch?.quick_pool || 5;
    const sum = m.traits.reduce((acc, name) => acc + getTraitValue(ch, name, edition), 0);
    return sum > 0 ? sum : (ch.quick_pool || 5);
  };

  const saveLog = async ({ bloodDelta = 0, complication = "" } = {}) => {
    if (!lastRoll || !lastPrey) return;
    const chCur = getChar();
    const domCur = getDomain();
    const mLabel = HUNT_METHODS.find((m) => m.id === selectedMethod)?.label || "Caza";
    const chron = ctx.state.overview?.chronicle;
    try {
      const created = await ctx.api.createHuntLog(ctx.state.activeChronicleId, {
        character_id: chCur ? chCur.id : null,
        character_name: chCur ? chCur.name : "",
        domain_id: domCur ? domCur.id : null,
        domain_name: domCur ? domCur.name : "",
        method: mLabel,
        prey: lastPrey.prey,
        resonance: edition === "V5" ? lastPrey.resonance.name : "",
        intensity: edition === "V5" ? lastPrey.intensity : "",
        blood_delta: bloodDelta,
        success: Boolean(lastRoll.result?.is_success),
        complication,
        night_label: chron ? `Noche ${chron.night_count || 1}` : "",
      });
      if (!Array.isArray(ctx.state.overview.hunt_logs)) ctx.state.overview.hunt_logs = [];
      ctx.state.overview.hunt_logs.unshift(created);
      loggedThisRoll = true;
      ctx.showToast("Caza registrada en el diario.", "success");
    } catch (err) {
      ctx.showToast(err.message, "error");
    }
  };

  const render = (root) => {
    const ch = getChar();
    const dom = getDomain();
    const pool = calcSuggestedPool();
    const diff = dom ? (Number(dom.hunting_difficulty) || 3) : (edition === "V5" ? 3 : 6);
    const classicDiff = dom ? Math.max(4, Math.min(9, 4 + Number(dom.hunting_difficulty || 2))) : 6;
    const restrictions = getFeedingRestrictions(ch, edition);
    const logs = (ctx.state.overview?.hunt_logs || []).slice(0, 10);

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
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;align-items:center">
            <input type="text" id="h-complication" placeholder="Complicación opcional (ej: testigo, policía)..." style="flex:1;min-width:180px;background:var(--bg-input);border:1px solid var(--border-strong);color:var(--text);border-radius:6px;padding:4px 8px;font-size:0.8rem" />
            <button type="button" class="btn btn-xs" id="h-save-log" ${loggedThisRoll ? "disabled" : ""}>${loggedThisRoll ? "✓ Registrada" : "💾 Registrar en diario"}</button>
          </div>
          ${ch ? `
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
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
        ${restrictions.length ? `
          <div class="field form-full" style="gap:4px">
            <div class="badges">
              ${restrictions.map((r) => `<span class="badge badge-${r.kind}">${escapeHtml(r.text)}</span>`).join("")}
            </div>
          </div>` : ""}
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
          <input id="h-diff" type="number" min="${edition === "V5" ? 1 : 2}" max="10" value="${edition === "V5" ? diff : classicDiff}" />
        </div>
        <div class="form-footer form-full" style="justify-content:space-between;align-items:center">
          <span class="muted" style="font-size:0.78rem">
            ${dom ? `Mascarada en ${escapeHtml(dom.name)}: <strong>${escapeHtml(dom.masquerade_status)}</strong>` : "Puedes definir dominios y su dificultad en «Dominios y Feudos»."}
          </span>
          <button type="submit" class="btn btn-crimson">⚄ Tirar Caza</button>
        </div>
      </form>
      ${resultHtml}

      <div class="divider" style="margin:14px 0"></div>
      <div>
        <div style="font-size:0.84rem;font-weight:700;color:var(--gold);margin-bottom:6px">Diario de cazas recientes (${logs.length})</div>
        ${logs.length ? `
          <div style="display:flex;flex-direction:column;gap:5px;max-height:170px;overflow-y:auto">
            ${logs.map((hl) => `
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;padding:5px 7px;border:1px solid var(--border);border-radius:6px;font-size:0.77rem">
                <div style="min-width:0">
                  <strong>${escapeHtml(hl.character_name || "Vástago")}</strong>
                  ${hl.domain_name ? `<span class="muted"> · ${escapeHtml(hl.domain_name)}</span>` : ""}
                  ${hl.night_label ? `<span class="badge mono">${escapeHtml(hl.night_label)}</span>` : ""}
                  <span class="badge ${hl.success ? "badge-emerald" : "badge-crimson"}">${hl.success ? "Éxito" : "Fallo"}</span>
                  ${hl.resonance ? `<span class="badge badge-gold">${escapeHtml(hl.resonance)}</span>` : ""}
                  ${hl.blood_delta ? `<span class="badge mono">${hl.blood_delta > 0 ? `+${hl.blood_delta}` : hl.blood_delta}</span>` : ""}
                  <div class="muted">${escapeHtml(hl.prey || "")}${hl.complication ? ` · ⚠ ${escapeHtml(hl.complication)}` : ""}</div>
                </div>
                <button type="button" class="icon-btn" data-del-hunt="${hl.id}" style="width:22px;height:22px;font-size:0.7rem" title="Borrar registro">✕</button>
              </div>`).join("")}
          </div>` : `<div class="muted" style="font-size:0.78rem">Aún no se ha registrado ninguna caza.</div>`}
      </div>
    `;

    root.querySelector("#h-char")?.addEventListener("change", (e) => {
      selectedCharId = e.target.value;
      const suggested = suggestMethodFromPredator(getChar()?.predator_type);
      if (suggested) selectedMethod = suggested;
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
        loggedThisRoll = false;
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

    root.querySelector("#h-save-log")?.addEventListener("click", async () => {
      const comp = root.querySelector("#h-complication")?.value.trim() || "";
      await saveLog({ bloodDelta: 0, complication: comp });
      render(root);
    });

    root.querySelectorAll("[data-hunt-hunger]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const chCur = getChar();
        if (!chCur) return;
        const val = btn.dataset.huntHunger;
        const prev = chCur.hunger ?? 1;
        const nextHunger = val === "set1" ? Math.min(1, prev) : Math.max(0, prev + Number(val));
        try {
          const updated = await ctx.api.patchTrackers(chCur.id, { hunger: nextHunger });
          const idx = ctx.state.overview.characters.findIndex((c) => c.id === updated.id);
          if (idx >= 0) ctx.state.overview.characters[idx] = updated;
          if (!loggedThisRoll && lastRoll) {
            await saveLog({
              bloodDelta: nextHunger - prev,
              complication: root.querySelector("#h-complication")?.value.trim() || "",
            });
          }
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
        const prev = chCur.blood_pool ?? 0;
        const nextBp = Math.min(maxBp, prev + add);
        try {
          const updated = await ctx.api.patchTrackers(chCur.id, { blood_pool: nextBp });
          const idx = ctx.state.overview.characters.findIndex((c) => c.id === updated.id);
          if (idx >= 0) ctx.state.overview.characters[idx] = updated;
          if (!loggedThisRoll && lastRoll) {
            await saveLog({
              bloodDelta: nextBp - prev,
              complication: root.querySelector("#h-complication")?.value.trim() || "",
            });
          }
          ctx.showToast(`Sangre de ${updated.name}: ${updated.blood_pool}/${maxBp}`, "success");
          ctx.renderActiveView();
          render(root);
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    });

    root.querySelectorAll("[data-del-hunt]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = Number(btn.dataset.delHunt);
        try {
          await ctx.api.deleteHuntLog(id);
          ctx.state.overview.hunt_logs = (ctx.state.overview.hunt_logs || []).filter((x) => x.id !== id);
          render(root);
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    });
  };

  ctx.openModal(`🩸 Caza y Resonancia (${edition})`, "", { onMount: (root) => render(root) });
}

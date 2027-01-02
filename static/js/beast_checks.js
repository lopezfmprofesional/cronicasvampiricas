// Asistente de Frenesí, Rötschreck y Remordimiento / Degeneración (V5 / V20 / VDA20)

import { getEdition, getCharacters } from "./state.js";
import { escapeHtml, isClassicEdition, normalizeTraits, getTraitValue, renderDiceChips } from "./utils.js";

const FRENZY_PRESETS_V5 = [
  { label: "Olor a sangre / Hambre", diff: 2 },
  { label: "Insulto / Provocación grave", diff: 3 },
  { label: "Humillación pública", diff: 4 },
  { label: "Daño agravado / Traición brutal", diff: 5 },
];

const ROTSCHRECK_PRESETS_V5 = [
  { label: "Llama pequeña / Vela cerca", diff: 2 },
  { label: "Antorcha / Fuego abierto", diff: 3 },
  { label: "Incendio / Rayo de sol indirecto", diff: 4 },
  { label: "Luz solar directa / Infierno", diff: 5 },
];

const FRENZY_PRESETS_CLASSIC = [
  { label: "Olor a sangre fresca", diff: 4 },
  { label: "Insulto / Acoso", diff: 5 },
  { label: "Herida grave / Provocación", diff: 6 },
  { label: "Hambre extrema / Humillación", diff: 7 },
  { label: "Furia desatada / Tormento", diff: 8 },
];

const ROTSCHRECK_PRESETS_CLASSIC = [
  { label: "Cerilla / Llama diminuta", diff: 5 },
  { label: "Antorcha / Hoguera", diff: 6 },
  { label: "Fuego intenso / Incendio", diff: 7 },
  { label: "Luz solar indirecta", diff: 8 },
  { label: "Sol directo", diff: 9 },
];

export function openBeastCheckModal(ctx, { characterId = "", initialTab = "frenzy" } = {}) {
  const edition = getEdition();
  const classic = isClassicEdition(edition);
  const allChars = getCharacters();
  const pcs = allChars.filter((c) => c.role === "pc");
  const list = pcs.length ? pcs : allChars;

  let selectedCharId = characterId ? String(characterId) : (list[0] ? String(list[0].id) : "");
  let tab = initialTab; // "frenzy" | "rotschreck" | "remorse"
  let customDiff = null;
  let lastRoll = null;

  const getChar = () => ctx.state.overview?.characters?.find((c) => String(c.id) === selectedCharId) || null;

  const computeSetup = (ch) => {
    const hum = Math.max(0, Math.min(10, Number(ch?.humanity ?? 7)));
    const stains = Math.max(0, Math.min(10, Number(ch?.stains ?? 0)));
    const wpMax = Math.max(1, Number(ch?.willpower_max ?? 6));
    const wpSpent = (Number(ch?.willpower_superficial) || 0) + (Number(ch?.willpower_aggravated) || 0);
    const wpUnmarked = Math.max(0, wpMax - wpSpent);
    const traits = normalizeTraits(ch?.traits, edition);
    const pathName = edition === "VDA20"
      ? (traits.road_name || "Camino de la Humanidad")
      : edition === "V20"
        ? (traits.road_name || "Humanidad")
        : "Humanidad";

    if (tab === "frenzy") {
      if (edition === "V5") {
        return {
          mode: "v5_frenzy",
          pool: Math.max(1, wpUnmarked + Math.floor(hum / 3)),
          poolDesc: `Voluntad sin marcar (${wpUnmarked}) + ⅓ Humanidad (${Math.floor(hum / 3)})`,
          defaultDiff: 3,
          presets: FRENZY_PRESETS_V5,
          label: "Frenesí de Furia / Hambre",
          pathName,
        };
      }
      const val = getTraitValue(ch, "Autocontrol / Instinto", edition) || 1;
      return {
        mode: "v20_virtue",
        pool: Math.max(1, val),
        poolDesc: `Autocontrol / Instinto (${val})`,
        defaultDiff: 6,
        presets: FRENZY_PRESETS_CLASSIC,
        label: "Frenesí (Autocontrol / Instinto)",
        pathName,
      };
    }

    if (tab === "rotschreck") {
      if (edition === "V5") {
        return {
          mode: "v5_frenzy",
          pool: Math.max(1, wpUnmarked + Math.floor(hum / 3)),
          poolDesc: `Voluntad sin marcar (${wpUnmarked}) + ⅓ Humanidad (${Math.floor(hum / 3)})`,
          defaultDiff: 3,
          presets: ROTSCHRECK_PRESETS_V5,
          label: "Rötschreck (Terror al fuego / sol)",
          pathName,
        };
      }
      const val = getTraitValue(ch, "Coraje", edition) || 1;
      return {
        mode: "v20_virtue",
        pool: Math.max(1, val),
        poolDesc: `Coraje (${val})`,
        defaultDiff: 6,
        presets: ROTSCHRECK_PRESETS_CLASSIC,
        label: "Rötschreck (Coraje)",
        pathName,
      };
    }

    // Remordimiento / Degeneración
    if (edition === "V5") {
      const remPool = Math.max(1, 10 - hum - stains);
      return {
        mode: "v5_remorse",
        pool: remPool,
        poolDesc: `Casillas vacías de Humanidad (10 − ${hum} − ${stains} manchas, mín. 1)`,
        defaultDiff: 1,
        presets: [],
        label: "Remordimiento (cierre de sesión)",
        pathName,
        stains,
        hum,
      };
    }
    const consc = getTraitValue(ch, "Conciencia / Convicción", edition) || 1;
    return {
      mode: "v20_virtue",
      pool: Math.max(1, consc),
      poolDesc: `Conciencia / Convicción (${consc}) · ${pathName}: ${hum}`,
      defaultDiff: 8,
      presets: [
        { label: "Pecado estándar (Dif. 8)", diff: 8 },
        { label: "Falta leve (Dif. 7)", diff: 7 },
        { label: "Acto atroz (Dif. 9)", diff: 9 },
      ],
      label: `Degeneración (${pathName})`,
      pathName,
      hum,
    };
  };

  const render = (root) => {
    const ch = getChar();
    const setup = computeSetup(ch);
    const diff = customDiff !== null ? customDiff : setup.defaultDiff;

    let resultHtml = "";
    if (lastRoll) {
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
          ${tab === "remorse" ? `
            <div style="font-size:0.84rem;margin-bottom:8px">
              ${ok
                ? (edition === "V5" ? "Mantiene su Humanidad. Todas las Manchas se limpian." : "Siente remordimiento y conserva su puntuación de Camino/Senda.")
                : (edition === "V5" ? "La Bestia avanza: pierde 1 punto de Humanidad y se limpian las Manchas." : `Pierde 1 punto de ${escapeHtml(setup.pathName)}.`)}
            </div>
            ${ch ? `
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                ${edition === "V5" ? `
                  <button type="button" class="btn btn-sm btn-gold" id="bc-clear-stains">✓ Limpiar manchas</button>
                  <button type="button" class="btn btn-sm btn-crimson" id="bc-lose-hum-stains">−1 Humanidad y limpiar manchas</button>
                ` : `
                  <button type="button" class="btn btn-sm btn-crimson" id="bc-lose-hum">−1 ${escapeHtml(setup.pathName)}</button>
                `}
              </div>` : ""}
          ` : `
            <div style="font-size:0.84rem">
              ${ok
                ? "Logra contener a la Bestia y mantiene el control."
                : tab === "rotschreck"
                  ? "⚠ Cede al Terror Rojo: huye de la fuente de fuego o luz solar durante la escena."
                  : "⚠ Cede al Frenesí: la Bestia toma el control hasta saciar el impulso o neutralizar la amenaza."}
            </div>
          `}
        </div>`;
    }

    root.innerHTML = `
      <div class="dice-mode-tabs" style="margin-bottom:12px">
        <button type="button" class="dice-tab ${tab === "frenzy" ? "active" : ""}" data-bc-tab="frenzy">🔥 Frenesí</button>
        <button type="button" class="dice-tab ${tab === "rotschreck" ? "active" : ""}" data-bc-tab="rotschreck">☀ Rötschreck</button>
        <button type="button" class="dice-tab ${tab === "remorse" ? "active" : ""}" data-bc-tab="remorse">⚖ ${classic ? "Degeneración" : "Remordimiento"}</button>
      </div>

      ${!allChars.length ? `<div class="empty-state"><p>Crea un personaje primero.</p></div>` : `
        <form id="bc-form" class="form-grid">
          <div class="field form-full">
            <label for="bc-char">Personaje</label>
            <select id="bc-char">
              ${allChars.map((c) => `<option value="${c.id}" ${String(c.id) === selectedCharId ? "selected" : ""}>${escapeHtml(c.name)} — Hum. ${c.humanity ?? 7}${edition === "V5" ? ` · Manchas ${c.stains ?? 0}` : ""}</option>`).join("")}
            </select>
          </div>
          <div class="field form-full">
            <div class="muted" style="font-size:0.8rem"><strong>Reserva calculada:</strong> ${escapeHtml(setup.poolDesc)}</div>
          </div>
          <div class="field">
            <label for="bc-pool">Reserva (d10)</label>
            <input id="bc-pool" type="number" min="1" max="30" value="${setup.pool}" />
          </div>
          ${tab === "remorse" && edition === "V5" ? `
            <div class="field">
              <label>Objetivo</label>
              <div class="muted" style="padding:8px 0;font-size:0.84rem">Basta con <strong>1 éxito</strong> (6+ en cualquier d10)</div>
            </div>
          ` : `
            <div class="field">
              <label for="bc-diff">${edition === "V5" ? "Dificultad (éxitos)" : "Dificultad (2–10)"}</label>
              <input id="bc-diff" type="number" min="${edition === "V5" ? 1 : 2}" max="10" value="${diff}" />
            </div>
          `}
          ${setup.presets.length ? `
            <div class="field form-full">
              <label>Detonantes típicos</label>
              <div class="badges" style="gap:6px">
                ${setup.presets.map((p) => `
                  <button type="button" class="btn btn-xs ${diff === p.diff ? "btn-gold" : ""}" data-bc-diff="${p.diff}">
                    ${escapeHtml(p.label)} (${p.diff})
                  </button>`).join("")}
              </div>
            </div>` : ""}
          <div class="form-footer form-full">
            <button type="submit" class="btn btn-crimson">⚄ Tirar ${escapeHtml(tab === "frenzy" ? "Frenesí" : tab === "rotschreck" ? "Rötschreck" : classic ? "Degeneración" : "Remordimiento")}</button>
          </div>
        </form>
        ${resultHtml}
      `}
    `;

    root.querySelectorAll("[data-bc-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        tab = btn.dataset.bcTab;
        customDiff = null;
        lastRoll = null;
        render(root);
      });
    });

    root.querySelector("#bc-char")?.addEventListener("change", (e) => {
      selectedCharId = e.target.value;
      lastRoll = null;
      render(root);
    });

    root.querySelectorAll("[data-bc-diff]").forEach((btn) => {
      btn.addEventListener("click", () => {
        customDiff = Number(btn.dataset.bcDiff);
        const inp = root.querySelector("#bc-diff");
        if (inp) inp.value = String(customDiff);
        root.querySelectorAll("[data-bc-diff]").forEach((b) => b.classList.toggle("btn-gold", Number(b.dataset.bcDiff) === customDiff));
      });
    });

    root.querySelector("#bc-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const chCur = getChar();
      const curSetup = computeSetup(chCur);
      const poolVal = Math.max(1, Number(root.querySelector("#bc-pool").value) || curSetup.pool);
      const diffEl = root.querySelector("#bc-diff");
      const diffVal = diffEl ? (Number(diffEl.value) || curSetup.defaultDiff) : 1;
      try {
        const saved = await ctx.api.createRoll(ctx.state.activeChronicleId, {
          mode: curSetup.mode,
          character_id: chCur ? chCur.id : null,
          pool: poolVal,
          difficulty: diffVal,
          hunger: 0,
          label: curSetup.label,
        });
        ctx.state.overview.rolls.unshift(saved);
        lastRoll = saved;
        render(root);
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });

    const patchChar = async (patch, msg) => {
      const chCur = getChar();
      if (!chCur) return;
      try {
        const updated = await ctx.api.patchTrackers(chCur.id, patch);
        const idx = ctx.state.overview.characters.findIndex((c) => c.id === updated.id);
        if (idx >= 0) ctx.state.overview.characters[idx] = updated;
        ctx.showToast(msg, "success");
        ctx.renderActiveView();
        render(root);
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    };

    root.querySelector("#bc-clear-stains")?.addEventListener("click", () => {
      const chCur = getChar();
      if (chCur) patchChar({ stains: 0 }, `Manchas de ${chCur.name} limpiadas.`);
    });
    root.querySelector("#bc-lose-hum-stains")?.addEventListener("click", () => {
      const chCur = getChar();
      if (chCur) patchChar({ humanity: Math.max(0, (chCur.humanity ?? 7) - 1), stains: 0 }, `Humanidad de ${chCur.name}: ${Math.max(0, (chCur.humanity ?? 7) - 1)} (manchas limpiadas).`);
    });
    root.querySelector("#bc-lose-hum")?.addEventListener("click", () => {
      const chCur = getChar();
      if (chCur) patchChar({ humanity: Math.max(0, (chCur.humanity ?? 7) - 1) }, `Puntuación de ${chCur.name}: ${Math.max(0, (chCur.humanity ?? 7) - 1)}.`);
    });
  };

  ctx.openModal(`🔥 Bestia y ${classic ? "Degeneración" : "Remordimiento"} (${edition})`, "", {
    onMount: (root) => render(root),
  });
}

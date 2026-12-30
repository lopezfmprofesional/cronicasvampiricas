// Asistente guiado (Wizard) de creación de PJ adaptado a V5, V20 y VDA20

import { getEdition } from "../state.js";
import {
  V20_VIRTUES,
  V20_BLOOD_BY_GEN,
  isClassicEdition,
  getPathsForEdition,
  getClansForEdition,
  getSectsForEdition,
  getAttributesForEdition,
  getSkillsForEdition,
  escapeHtml,
  editionLabel,
} from "../utils.js";

function renderWizardDots(group, name, val, max = 5) {
  let out = "";
  for (let i = 1; i <= max; i++) {
    out += `<span class="dot-pip ${i <= val ? "filled" : ""}" data-wiz-dot="${group}" data-wiz-name="${escapeHtml(name)}" data-wiz-val="${i}"></span>`;
  }
  return `<div class="dot-track">${out}</div>`;
}

export function openCharacterWizardModal(ctx) {
  const edition = getEdition();
  const classic = isClassicEdition(edition);
  const attrCols = getAttributesForEdition(edition);
  const skillCols = getSkillsForEdition(edition);
  const clans = getClansForEdition(edition);
  const sects = getSectsForEdition(edition);

  const attrs = {};
  attrCols.forEach((c) => c.items.forEach((n) => { attrs[n] = edition === "V5" ? 2 : 1; }));
  const skills = {};
  skillCols.forEach((c) => c.items.forEach((n) => { skills[n] = 0; }));
  const virtues = {};
  V20_VIRTUES.forEach((v) => { virtues[v] = 1; });

  let step = 1;
  const draft = {
    name: "",
    player_name: "",
    clan: clans[0] || "Brujah",
    sect: edition === "VDA20" ? "Altos Clanes" : "Camarilla",
    generation: edition === "V5" ? "13.ª" : "12.ª",
    concept: "",
    sire: "",
    predator_type: "Sirena",
    nature_demeanor: "",
    road_name: edition === "VDA20" ? "Camino de la Humanidad" : edition === "V20" ? "Humanidad" : "",
    wp_override: null,
    hp_override: null,
    hum_override: null,
    disc1: "Dominación",
    disc1Lvl: 2,
    disc2: "Presencia",
    disc2Lvl: 1,
    disc3: "",
    disc3Lvl: 0,
  };

  const countAttrSpent = () => {
    const base = edition === "V5" ? 0 : 9;
    const sum = Object.values(attrs).reduce((a, b) => a + b, 0);
    return edition === "V5" ? sum : sum - base;
  };
  const countAttrTarget = () => (edition === "V5" ? 22 : 15); // V5: 4+3×3+4×2+1=22 pts totales; V20/VDA20: 7+5+3=15 extra

  const countSkillSpent = () => Object.values(skills).reduce((a, b) => a + b, 0);
  const countSkillTarget = () => (edition === "V5" ? 29 : 27); // V5 equilibrado ≈29; V20/VDA20: 13+9+5=27

  const render = (root) => {
    const stepsNav = [
      { n: 1, t: "Identidad" },
      { n: 2, t: "Atributos" },
      { n: 3, t: "Habilidades y Poderes" },
      { n: 4, t: "Resumen y Crear" },
    ].map((s) => `<span class="badge ${step === s.n ? "badge-crimson" : step > s.n ? "badge-emerald" : ""}">${s.n}. ${s.t}</span>`).join("");

    let body = "";
    if (step === 1) {
      body = `
        <div class="form-grid">
          <div class="field">
            <label>Nombre del PJ *</label>
            <input id="w-name" value="${escapeHtml(draft.name)}" placeholder="Ej: Lucía Valdés" />
          </div>
          <div class="field">
            <label>Jugador</label>
            <input id="w-player" value="${escapeHtml(draft.player_name)}" />
          </div>
          <div class="field">
            <label>Clan</label>
            <select id="w-clan">${clans.map((c) => `<option ${draft.clan === c ? "selected" : ""}>${escapeHtml(c)}</option>`).join("")}</select>
          </div>
          <div class="field">
            <label>${edition === "VDA20" ? "Corte / Facción" : "Secta"}</label>
            <select id="w-sect">${sects.map((s) => `<option ${draft.sect === s ? "selected" : ""}>${escapeHtml(s)}</option>`).join("")}</select>
          </div>
          <div class="field">
            <label>Generación</label>
            <select id="w-gen">
              ${Object.keys(V20_BLOOD_BY_GEN).map((g) => `<option value="${g}" ${draft.generation === g ? "selected" : ""}>${g}</option>`).join("")}
            </select>
          </div>
          <div class="field">
            <label>${edition === "V5" ? "Tipo de Depredador" : edition === "VDA20" ? "Camino (o personalizado)" : "Naturaleza / Conducta"}</label>
            ${edition === "VDA20"
              ? `<input id="w-road" list="wiz-roads-dl" value="${escapeHtml(draft.road_name)}" placeholder="Camino de la Humanidad o personalizado..." />
                 <datalist id="wiz-roads-dl">${getPathsForEdition(edition).map((r) => `<option value="${escapeHtml(r)}">`).join("")}</datalist>`
              : `<input id="w-pred" value="${escapeHtml(edition === "V5" ? draft.predator_type : draft.nature_demeanor)}" placeholder="${edition === "V5" ? "Sirena, Callejón, Consensualista…" : "Arquitecto / Rebelde…"}" />`}
          </div>
          ${edition === "V20" ? `
          <div class="field form-full">
            <label>Humanidad o Senda (puedes escribir una personalizada)</label>
            <input id="w-road" list="wiz-roads-dl" value="${escapeHtml(draft.road_name)}" placeholder="Humanidad o Senda de la Noche..." />
            <datalist id="wiz-roads-dl">${getPathsForEdition("V20").map((r) => `<option value="${escapeHtml(r)}">`).join("")}</datalist>
          </div>` : ""}
          <div class="field form-full">
            <label>Concepto</label>
            <input id="w-concept" value="${escapeHtml(draft.concept)}" placeholder="Ej: Anticuaria nocturna en deuda con el Sheriff" />
          </div>
          <div class="field form-full">
            <label>Sire</label>
            <input id="w-sire" value="${escapeHtml(draft.sire)}" />
          </div>
        </div>`;
    } else if (step === 2) {
      const spent = countAttrSpent();
      const target = countAttrTarget();
      body = `
        <div class="outcome-banner ${spent === target ? "success" : ""}" style="margin-bottom:12px">
          <strong>Puntos de Atributo (${editionLabel(edition)}):</strong>
          <span class="mono">${spent} / ${target}</span>
          <span class="muted" style="font-size:0.78rem;margin-left:8px">
            ${edition === "V5" ? "Orientativo: un 4, tres 3, cuatro 2 y un 1." : "Orientativo: 7 / 5 / 3 repartidos entre categorías."}
          </span>
        </div>
        <div class="sheet-cols">
          ${attrCols.map((col) => `
            <div class="sheet-col">
              <div class="sheet-col-title">${escapeHtml(col.group)} (${col.items.reduce((s, n) => s + attrs[n], 0)})</div>
              ${col.items.map((n) => `
                <div class="trait-row">
                  <span style="font-size:0.84rem">${escapeHtml(n)}</span>
                  ${renderWizardDots("attrs", n, attrs[n], 5)}
                </div>`).join("")}
            </div>`).join("")}
        </div>`;
    } else if (step === 3) {
      const spent = countSkillSpent();
      const target = countSkillTarget();
      body = `
        <div class="outcome-banner ${spent === target ? "success" : ""}" style="margin-bottom:10px">
          <strong>Puntos de Habilidad:</strong> <span class="mono">${spent} / ${target}</span>
          <span class="muted" style="font-size:0.78rem;margin-left:8px">
            ${edition === "V5" ? "Orientativo: Equilibrado (tres 3, cinco 2, siete 1 ≈ 26+)." : "Orientativo: 13 / 9 / 5 entre Talentos, Técnicas y Conocimientos."}
          </span>
        </div>
        <div class="sheet-cols" style="margin-bottom:12px">
          ${skillCols.map((col) => `
            <div class="sheet-col">
              <div class="sheet-col-title">${escapeHtml(col.group)} (${col.items.reduce((s, n) => s + skills[n], 0)})</div>
              ${col.items.map((n) => `
                <div class="trait-row">
                  <span style="font-size:0.8rem">${escapeHtml(n)}</span>
                  ${renderWizardDots("skills", n, skills[n], 5)}
                </div>`).join("")}
            </div>`).join("")}
        </div>
        <div class="sheet-section" style="margin-bottom:10px">
          <div class="sheet-section-header"><h3>Disciplinas iniciales (3 puntos totales recomendados)</h3></div>
          <div class="form-grid" style="grid-template-columns:2fr 1fr">
            <input id="w-d1" value="${escapeHtml(draft.disc1)}" placeholder="Disciplina 1" />
            <input id="w-d1l" type="number" min="0" max="5" value="${draft.disc1Lvl}" />
            <input id="w-d2" value="${escapeHtml(draft.disc2)}" placeholder="Disciplina 2" />
            <input id="w-d2l" type="number" min="0" max="5" value="${draft.disc2Lvl}" />
            <input id="w-d3" value="${escapeHtml(draft.disc3)}" placeholder="Disciplina 3 (opcional)" />
            <input id="w-d3l" type="number" min="0" max="5" value="${draft.disc3Lvl}" />
          </div>
        </div>
        ${classic ? `
          <div class="sheet-section">
            <div class="sheet-section-header"><h3>Virtudes (7 puntos extra recomendados)</h3></div>
            <div class="sheet-cols">
              ${V20_VIRTUES.map((v) => `
                <div class="trait-row">
                  <span style="font-size:0.8rem">${escapeHtml(v)}</span>
                  ${renderWizardDots("virtues", v, virtues[v], 5)}
                </div>`).join("")}
            </div>
          </div>` : ""}`;
    } else {
      const derivedHMax = edition === "V5" ? (Number(attrs.Resistencia || 1) + 3) : 7;
      const derivedWpMax = edition === "V5"
        ? (Number(attrs.Compostura || 1) + Number(attrs.Resolución || 1))
        : Number(virtues.Coraje || 3);
      const derivedHum = classic ? (Number(virtues["Conciencia / Convicción"] || 3) + Number(virtues["Autocontrol / Instinto"] || 3)) : 7;
      const hMax = draft.hp_override ?? derivedHMax;
      const wpMax = draft.wp_override ?? derivedWpMax;
      const hum = draft.hum_override ?? derivedHum;
      const bpMax = classic ? (V20_BLOOD_BY_GEN[draft.generation] || 11) : 10;
      const bestAttr = Math.max(...Object.values(attrs));
      const bestSkill = Math.max(...Object.values(skills));
      const pathLabel = edition === "VDA20" ? (draft.road_name || "Camino de la Humanidad") : (draft.road_name || "Humanidad");

      let wpDots = "";
      for (let i = 1; i <= 10; i++) {
        wpDots += `<span class="tbox circle ${i <= wpMax ? "filled-wp" : ""}" data-wiz-wp="${i}" title="Voluntad ${i}">${i <= wpMax ? "●" : ""}</span>`;
      }

      body = `
        <div class="card card-gold" style="margin-bottom:12px">
          <h3 style="font-size:1.15rem;color:var(--gold)">${escapeHtml(draft.name || "Nuevo PJ")} — ${escapeHtml(draft.clan)}</h3>
          <div class="muted" style="font-size:0.84rem;margin:3px 0 8px">${escapeHtml(draft.sect)} · Gen. ${escapeHtml(draft.generation)} · ${escapeHtml(draft.concept || "")}</div>
          <div class="badges">
            <span class="badge badge-crimson mono">Salud máx: ${hMax}</span>
            <span class="badge badge-gold mono">Voluntad máx: ${wpMax}/10</span>
            ${edition === "V5"
              ? `<span class="badge mono">Ansia: 1 · Humanidad: ${hum}</span>`
              : `<span class="badge mono">Sangre: ${bpMax}/${bpMax} · ${escapeHtml(pathLabel)}: ${hum}</span>`}
            <span class="badge badge-emerald mono">Reserva rápida: ${Math.max(4, bestAttr + bestSkill)}d10</span>
          </div>
        </div>

        <div class="sheet-section" style="margin-bottom:10px">
          <div class="sheet-section-header">
            <h3>Ajustar marcadores finales</h3>
            <span class="muted" style="font-size:0.75rem">${classic ? "En V20/VDA20 Voluntad empieza en Coraje y puedes subirla hasta 10 con puntos gratuitos." : "Puedes ajustar Salud, Voluntad (1–10) o Humanidad antes de crear."}</span>
          </div>
          <div class="form-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));margin-bottom:10px">
            <div class="field">
              <label for="w-wp-max">Voluntad máxima (1–10)</label>
              <input id="w-wp-max" type="number" min="1" max="10" value="${wpMax}" />
            </div>
            <div class="field">
              <label for="w-hp-max">Salud máxima (1–15)</label>
              <input id="w-hp-max" type="number" min="1" max="15" value="${hMax}" />
            </div>
            <div class="field">
              <label for="w-hum-val">${escapeHtml(classic ? pathLabel : "Humanidad")} (1–10)</label>
              <input id="w-hum-val" type="number" min="1" max="10" value="${hum}" />
            </div>
          </div>
          <div class="wp-perm-strip">
            <span class="wp-perm-label">Voluntad (${wpMax}/10):</span>
            <div class="tracker-boxes">${wpDots}</div>
          </div>
        </div>
        <p class="muted" style="font-size:0.82rem">
          Al pulsar <strong>«Crear personaje»</strong> se guardará con todos sus atributos, habilidades, disciplinas y marcadores listos para jugar.
        </p>`;
    }

    root.innerHTML = `
      <div class="badges" style="margin-bottom:14px">${stepsNav}</div>
      ${body}
      <div class="form-footer" style="justify-content:space-between">
        <div>${step > 1 ? `<button type="button" class="btn" id="w-prev">← Atrás</button>` : `<button type="button" class="btn" id="w-cancel">Cancelar</button>`}</div>
        <div>${step < 4
          ? `<button type="button" class="btn btn-crimson" id="w-next">Siguiente →</button>`
          : `<button type="button" class="btn btn-crimson" id="w-finish">✨ Crear personaje</button>`}</div>
      </div>`;

    // Capturar inputs del paso actual
    const saveStepInputs = () => {
      if (step === 1) {
        draft.name = root.querySelector("#w-name").value.trim();
        draft.player_name = root.querySelector("#w-player").value.trim();
        draft.clan = root.querySelector("#w-clan").value;
        draft.sect = root.querySelector("#w-sect").value;
        draft.generation = root.querySelector("#w-gen").value;
        draft.concept = root.querySelector("#w-concept").value.trim();
        draft.sire = root.querySelector("#w-sire").value.trim();
        if (edition === "VDA20") {
          draft.road_name = root.querySelector("#w-road").value.trim() || "Camino de la Humanidad";
        } else if (edition === "V5") {
          draft.predator_type = root.querySelector("#w-pred").value.trim();
        } else {
          draft.nature_demeanor = root.querySelector("#w-pred").value.trim();
          draft.road_name = root.querySelector("#w-road")?.value.trim() || "Humanidad";
        }
      } else if (step === 3) {
        draft.disc1 = root.querySelector("#w-d1").value.trim();
        draft.disc1Lvl = Number(root.querySelector("#w-d1l").value) || 0;
        draft.disc2 = root.querySelector("#w-d2").value.trim();
        draft.disc2Lvl = Number(root.querySelector("#w-d2l").value) || 0;
        draft.disc3 = root.querySelector("#w-d3").value.trim();
        draft.disc3Lvl = Number(root.querySelector("#w-d3l").value) || 0;
      } else if (step === 4) {
        const wEl = root.querySelector("#w-wp-max");
        const hEl = root.querySelector("#w-hp-max");
        const humEl = root.querySelector("#w-hum-val");
        if (wEl) draft.wp_override = Math.max(1, Math.min(10, Number(wEl.value) || 1));
        if (hEl) draft.hp_override = Math.max(1, Math.min(15, Number(hEl.value) || 7));
        if (humEl) draft.hum_override = Math.max(1, Math.min(10, Number(humEl.value) || 7));
      }
    };

    root.querySelectorAll("[data-wiz-wp]").forEach((dot) => {
      dot.addEventListener("click", () => {
        saveStepInputs();
        draft.wp_override = Number(dot.dataset.wizWp);
        render(root);
      });
    });
    root.querySelector("#w-wp-max")?.addEventListener("change", (e) => {
      draft.wp_override = Math.max(1, Math.min(10, Number(e.target.value) || 1));
      render(root);
    });
    root.querySelector("#w-hp-max")?.addEventListener("input", (e) => {
      draft.hp_override = Math.max(1, Math.min(15, Number(e.target.value) || 7));
    });
    root.querySelector("#w-hum-val")?.addEventListener("input", (e) => {
      draft.hum_override = Math.max(1, Math.min(10, Number(e.target.value) || 7));
    });

    root.querySelectorAll("[data-wiz-dot]").forEach((pip) => {
      pip.addEventListener("click", () => {
        const g = pip.dataset.wizDot;
        const name = pip.dataset.wizName;
        const v = Number(pip.dataset.wizVal);
        const map = g === "attrs" ? attrs : g === "skills" ? skills : virtues;
        map[name] = map[name] === v ? Math.max(g === "skills" ? 0 : 1, v - 1) : v;
        render(root);
      });
    });

    root.querySelector("#w-cancel")?.addEventListener("click", ctx.closeModal);
    root.querySelector("#w-prev")?.addEventListener("click", () => { saveStepInputs(); step -= 1; render(root); });
    root.querySelector("#w-next")?.addEventListener("click", () => {
      saveStepInputs();
      if (step === 1 && !draft.name) {
        ctx.showToast("Escribe un nombre para el personaje.", "error");
        return;
      }
      step += 1;
      render(root);
    });

    root.querySelector("#w-finish")?.addEventListener("click", async () => {
      saveStepInputs();
      const discs = [
        { name: draft.disc1, level: draft.disc1Lvl },
        { name: draft.disc2, level: draft.disc2Lvl },
        { name: draft.disc3, level: draft.disc3Lvl },
      ].filter((d) => d.name && d.level > 0);

      const hMax = draft.hp_override ?? (edition === "V5" ? (Number(attrs.Resistencia || 1) + 3) : 7);
      const wpMax = draft.wp_override ?? (edition === "V5"
        ? (Number(attrs.Compostura || 1) + Number(attrs.Resolución || 1))
        : Number(virtues.Coraje || 3));
      const bpMax = classic ? (V20_BLOOD_BY_GEN[draft.generation] || 11) : 10;
      const hum = draft.hum_override ?? (classic ? (Number(virtues["Conciencia / Convicción"] || 3) + Number(virtues["Autocontrol / Instinto"] || 3)) : 7);
      const quickPool = Math.max(4, Math.max(...Object.values(attrs)) + Math.max(...Object.values(skills)));

      try {
        await ctx.api.createCharacter(ctx.state.activeChronicleId, {
          role: "pc",
          name: draft.name,
          player_name: draft.player_name,
          clan: draft.clan,
          sect: draft.sect,
          generation: draft.generation,
          concept: draft.concept,
          sire: draft.sire,
          predator_type: draft.predator_type,
          nature_demeanor: draft.nature_demeanor,
          health_max: hMax,
          willpower_max: Math.max(1, Math.min(10, wpMax)),
          hunger: 1,
          blood_potency: 1,
          blood_pool: bpMax,
          blood_pool_max: bpMax,
          humanity: Math.max(1, Math.min(10, hum)),
          quick_pool: quickPool,
          disciplines: discs,
          traits: {
            attributes: attrs,
            skills,
            virtues: classic ? virtues : {},
            road_name: classic ? (draft.road_name || (edition === "VDA20" ? "Camino de la Humanidad" : "Humanidad")) : "",
            specialties: [],
            advantages: [],
            merits_flaws: "",
          },
        });
        ctx.closeModal();
        await ctx.reloadOverview();
        ctx.renderActiveView();
        ctx.showToast(`PJ «${draft.name}» creado con éxito.`, "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  };

  ctx.openModal(`Asistente de creación de PJ (${editionLabel(edition)})`, "", {
    onMount: (root) => {
      document.getElementById("modal-card").classList.add("modal-wide");
      render(root);
    },
  });
}

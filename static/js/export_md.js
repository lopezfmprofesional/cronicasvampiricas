// Exportación a Markdown e Impresión limpia (omitiendo secretos cuando se solicita)

import {
  normalizeTraits,
  getAttributesForEdition,
  getSkillsForEdition,
  V20_VIRTUES,
  isClassicEdition,
  editionLabel,
  escapeHtml,
} from "./utils.js";

export function downloadTextFile(filename, content, mime = "text/markdown;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function slugFilename(name, fallback = "documento") {
  const clean = String(name || fallback)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return clean || fallback;
}

export function exportCharacterMarkdown(ch, edition = "V5", hideSecrets = true) {
  const classic = isClassicEdition(edition);
  const traits = normalizeTraits(ch.traits, edition);
  const attrDefs = getAttributesForEdition(edition);
  const skillDefs = getSkillsForEdition(edition);

  const lines = [];
  lines.push(`# ${ch.name}${ch.alias ? ` — «${ch.alias}»` : ""}`);
  lines.push("");
  lines.push(`- **Edición:** ${editionLabel(edition)}`);
  lines.push(`- **Clan:** ${ch.clan || "Sin clan"} | **${edition === "VDA20" ? "Corte" : "Secta"}:** ${ch.sect || "—"} | **Generación:** ${ch.generation || "—"}`);
  if (ch.player_name) lines.push(`- **Jugador:** ${ch.player_name}`);
  if (ch.concept) lines.push(`- **Concepto:** ${ch.concept}`);
  if (ch.sire) lines.push(`- **Sire:** ${ch.sire}`);
  lines.push(`- **Estado:** ${ch.status || "Activo"}`);
  lines.push("");

  lines.push("## Marcadores");
  lines.push(`- **Salud:** max ${ch.health_max} (sup/let: ${ch.health_superficial || 0}, agr: ${ch.health_aggravated || 0}${classic ? `, cont: ${ch.health_bashing || 0}` : ""})`);
  lines.push(`- **Voluntad:** max ${ch.willpower_max} (sup: ${ch.willpower_superficial || 0}, agr: ${ch.willpower_aggravated || 0})`);
  if (edition === "V5") {
    lines.push(`- **Ansia:** ${ch.hunger ?? 0} | **Potencia de Sangre:** ${ch.blood_potency ?? 1}`);
    lines.push(`- **Humanidad:** ${ch.humanity ?? 7} | **Manchas:** ${ch.stains || 0}`);
  } else {
    lines.push(`- **Reserva de Sangre:** ${ch.blood_pool ?? 0}/${ch.blood_pool_max ?? 10}`);
    const pName = traits.road_name || (edition === "VDA20" ? "Camino de la Humanidad" : "Humanidad");
    lines.push(`- **${edition === "VDA20" ? `Camino (${pName})` : pName === "Humanidad" ? "Humanidad" : `Senda (${pName})`}:** ${ch.humanity ?? 7}`);
  }
  lines.push("");

  lines.push("## Atributos");
  for (const col of attrDefs) {
    lines.push(`- **${col.group}:** ${col.items.map((n) => `${n} ${traits.attributes[n] ?? 1}`).join(" · ")}`);
  }
  lines.push("");

  lines.push("## Habilidades");
  for (const col of skillDefs) {
    const active = col.items.filter((n) => Number(traits.skills[n] || 0) > 0);
    if (active.length) {
      lines.push(`- **${col.group}:** ${active.map((n) => `${n} ${traits.skills[n]}`).join(" · ")}`);
    } else {
      lines.push(`- **${col.group}:** (ninguna)`);
    }
  }
  lines.push("");

  if (classic) {
    lines.push("## Virtudes");
    lines.push(V20_VIRTUES.map((v) => `- **${v}:** ${traits.virtues[v] ?? 1}`).join("\n"));
    lines.push("");
  }

  if (Array.isArray(ch.disciplines) && ch.disciplines.length) {
    lines.push("## Disciplinas");
    for (const d of ch.disciplines) {
      lines.push(`- **${d.name}:** ${d.level}`);
    }
    if (traits.powers.length) {
      lines.push("\n### Poderes");
      for (const p of traits.powers) {
        lines.push(`- **${p.name}** (${p.discipline || "Disciplina"} Nv.${p.level})${p.roll ? ` — ${p.roll}` : ""}`);
      }
    }
    if (traits.rituals.length) {
      lines.push("\n### Rituales");
      for (const r of traits.rituals) {
        lines.push(`- **${r.name}** (${r.tradition || "Ritual"} Nv.${r.level})${r.roll ? ` — ${r.roll}` : ""}`);
      }
    }
    lines.push("");
  }

  if (traits.specialties.length) {
    lines.push("## Especialidades");
    for (const s of traits.specialties) {
      lines.push(`- ${s.skill ? `**${s.skill}:** ` : ""}${s.name}`);
    }
    lines.push("");
  }

  if (traits.advantages.length || traits.merits_flaws) {
    lines.push("## Ventajas, Trasfondos y Defectos");
    for (const a of traits.advantages) {
      lines.push(`- **[${a.kind}] ${a.name}** (${a.rating}/5)${a.notes ? ` — ${a.notes}` : ""}`);
    }
    if (traits.merits_flaws) {
      lines.push(traits.advantages.length ? `\n${traits.merits_flaws}` : traits.merits_flaws);
    }
    lines.push("");
  }
  if (ch.touchstones) {
    lines.push(`## Piedras de Toque / Convicciones\n${ch.touchstones}\n`);
  }
  if (ch.ambition_desire) {
    lines.push(`## Ambición / Deseo\n${ch.ambition_desire}\n`);
  }
  if (ch.notes) {
    lines.push(`## Notas\n${ch.notes}\n`);
  }
  if (!hideSecrets && ch.secret_notes) {
    lines.push(`## Notas secretas del Narrador\n${ch.secret_notes}\n`);
  }
  return lines.join("\n");
}

export function exportSessionMarkdown(session, scenes = [], hideSecrets = true, story = null) {
  const lines = [];
  lines.push(`# Sesión ${session.session_number}: ${session.title}`);
  lines.push("");
  if (story) {
    lines.push(`- **Partida:** ${story.story_number}. ${story.title}`);
  }
  if (session.play_date || session.in_game_date) {
    lines.push(`- **Fecha real:** ${session.play_date || "—"} | **Fecha en juego:** ${session.in_game_date || "—"}`);
  }
  if (session.xp_awarded) lines.push(`- **PX otorgados:** ${session.xp_awarded}${session.xp_notes ? ` (${session.xp_notes})` : ""}`);
  lines.push("");
  if (session.recap) {
    lines.push("## En la noche anterior…");
    lines.push(session.recap);
    lines.push("");
  }
  if (session.highlights) {
    lines.push("## Momentos clave");
    lines.push(session.highlights);
    lines.push("");
  }
  if (session.next_hooks) {
    lines.push("## Ganchos para la próxima sesión");
    lines.push(session.next_hooks);
    lines.push("");
  }
  const linked = scenes.filter(
    (s) =>
      (s.session_id ? s.session_id === session.id : s.session_number === session.session_number) &&
      (!hideSecrets || !s.is_secret),
  );
  if (linked.length) {
    lines.push("## Escenas");
    for (const s of linked) {
      lines.push(`### ${s.scene_order}. ${s.title} (${s.status})`);
      if (s.location) lines.push(`- **Lugar:** ${s.location}`);
      if (s.summary) lines.push(s.summary);
      if (s.resolution) lines.push(`- **Resolución:** ${s.resolution}`);
      if (!hideSecrets && s.secret_notes) lines.push(`- **Secreto ST:** ${s.secret_notes}`);
      lines.push("");
    }
  }
  if (!hideSecrets && session.secret_notes) {
    lines.push("## Notas secretas del Narrador");
    lines.push(session.secret_notes);
    lines.push("");
  }
  return lines.join("\n");
}

export function exportChronicleMarkdown(overview, hideSecrets = true) {
  const { chronicle } = overview;
  const ed = chronicle.edition || "V5";
  const lines = [];
  lines.push(`# ${chronicle.title}`);
  lines.push(`*${editionLabel(ed)}* · ${chronicle.setting || ""}`);
  lines.push("");
  if (chronicle.synopsis) {
    lines.push("## Sinopsis");
    lines.push(chronicle.synopsis);
    lines.push("");
  }
  if (chronicle.tenets) {
    lines.push("## Principios / Leyes");
    lines.push(chronicle.tenets);
    lines.push("");
  }

  const chars = (overview.characters || []).filter((c) => !hideSecrets || !c.is_secret);
  const pcs = chars.filter((c) => c.role === "pc");
  const npcs = chars.filter((c) => c.role !== "pc");

  if (pcs.length) {
    lines.push("## Coterie (PJs)");
    for (const c of pcs) {
      lines.push(`- **${c.name}** (${c.clan || "Sin clan"}${c.player_name ? `, jug. ${c.player_name}` : ""}) — ${c.concept || ""}`);
    }
    lines.push("");
  }
  if (npcs.length) {
    lines.push("## PNJs y Antagonistas");
    for (const c of npcs) {
      lines.push(`- **${c.name}** [${c.role === "antagonist" ? "Antagonista" : "PNJ"}] (${c.clan || "—"}, ${c.sect || "—"}) — ${c.concept || ""}`);
    }
    lines.push("");
  }

  const domains = (overview.domains || []).filter((d) => !hideSecrets || !d.is_secret);
  if (domains.length) {
    lines.push("## Dominios / Feudos");
    for (const d of domains) {
      lines.push(`- **${d.name}** (${d.domain_type}) — Control: ${d.controller_name || "Libre"} · Caza Dif. ${d.hunting_difficulty}`);
    }
    lines.push("");
  }

  const stories = (overview.stories || []).filter((st) => !hideSecrets || !st.is_secret);
  const sessions = (overview.sessions || []).filter((s) => !hideSecrets || !s.is_secret);
  const allScenes = (overview.scenes || []).filter((sc) => !hideSecrets || !sc.is_secret);

  const pushSession = (s, headingPrefix) => {
    lines.push(`${headingPrefix} Sesión ${s.session_number}: ${s.title}${s.xp_awarded ? ` (+${s.xp_awarded} PX)` : ""}`);
    if (s.recap) lines.push(s.recap);
    const linked = allScenes.filter((sc) => (sc.session_id ? sc.session_id === s.id : sc.session_number === s.session_number));
    for (const sc of linked) {
      lines.push(`- **Escena ${sc.scene_order}: ${sc.title}** (${sc.status})${sc.location ? ` — ${sc.location}` : ""}`);
    }
    lines.push("");
  };

  if (stories.length || sessions.length) {
    lines.push("## Partidas, Sesiones y Escenas");
    const assignedSessIds = new Set();
    for (const st of stories) {
      lines.push(`### Partida ${st.story_number}: ${st.title} (${st.status || "En curso"})`);
      if (st.synopsis) lines.push(st.synopsis);
      lines.push("");
      const stSessions = sessions.filter((s) => s.story_id === st.id);
      for (const s of stSessions) {
        assignedSessIds.add(s.id);
        pushSession(s, "####");
      }
    }
    const orphanSessions = sessions.filter((s) => !assignedSessIds.has(s.id));
    if (orphanSessions.length) {
      if (stories.length) lines.push("### Sesiones sin partida asignada");
      for (const s of orphanSessions) {
        pushSession(s, stories.length ? "####" : "###");
      }
    }
  }

  const kps = (overview.key_points || []).filter((k) => !hideSecrets || (!k.is_secret && k.visibility !== "Oculto"));
  if (kps.length) {
    lines.push("## Puntos Clave y Pistas");
    for (const k of kps) {
      lines.push(`- **[${k.category} · ${k.visibility}] ${k.title}:** ${k.description || ""}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

export function printMarkdownPreview(title, markdownText) {
  const safeHtml = escapeHtml(markdownText)
    .replace(/^### (.+)$/gm, "<h3>$1</h3>")
    .replace(/^## (.+)$/gm, "<h2>$1</h2>")
    .replace(/^# (.+)$/gm, "<h1>$1</h1>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/^- (.+)$/gm, "<li>$1</li>")
    .replace(/(<li>.*<\/li>\n?)+/g, (m) => `<ul>${m}</ul>`)
    .replace(/\n{2,}/g, "<br/><br/>");

  const win = window.open("", "_blank", "width=820,height=720");
  if (!win) return false;
  win.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
    <style>
      body { font-family: Georgia, serif; color: #1b161e; max-width: 760px; margin: 28px auto; padding: 0 20px; line-height: 1.5; }
      h1 { border-bottom: 2px solid #7f1d1d; padding-bottom: 6px; color: #4a0e17; }
      h2 { color: #6b1420; margin-top: 20px; border-bottom: 1px solid #d6c8c0; padding-bottom: 3px; }
      h3 { margin: 12px 0 4px; color: #3a2b20; }
      ul { margin: 4px 0 10px 20px; }
      .print-bar { text-align: right; margin-bottom: 14px; }
      @media print { .print-bar { display: none; } body { margin: 0; } }
    </style></head><body>
    <div class="print-bar"><button onclick="window.print()">🖨 Imprimir / Guardar PDF</button></div>
    ${safeHtml}
  </body></html>`);
  win.document.close();
  return true;
}

export function printCharacterSheet(ch, edition = "V5", hideSecrets = true, chronicleTitle = "") {
  const classic = isClassicEdition(edition);
  const traits = normalizeTraits(ch.traits, edition);
  const attrDefs = getAttributesForEdition(edition);
  const skillDefs = getSkillsForEdition(edition);
  const discs = Array.isArray(ch.disciplines) ? ch.disciplines : [];

  const dots = (val, max = 5) => {
    const n = Math.max(0, Math.min(max, Number(val) || 0));
    let s = "";
    for (let i = 1; i <= max; i++) {
      s += `<span class="pdot ${i <= n ? "on" : ""}"></span>`;
    }
    return `<span class="pdots">${s}</span>`;
  };
  const boxes = (count, marked = [], markChars = []) => {
    let s = "";
    for (let i = 0; i < count; i++) {
      let cls = "";
      let sym = "";
      for (let k = 0; k < marked.length; k++) {
        if (i < marked[k]) {
          sym = markChars[k];
          cls = "marked";
          break;
        }
      }
      s += `<span class="pbox ${cls}">${sym}</span>`;
    }
    return `<span class="pboxes">${s}</span>`;
  };

  const hMax = Math.max(1, Number(ch.health_max) || 7);
  const hAgg = Math.min(hMax, Number(ch.health_aggravated) || 0);
  const hSup = Math.min(hMax - hAgg, Number(ch.health_superficial) || 0);
  const hBash = classic ? Math.min(hMax - hAgg - hSup, Number(ch.health_bashing) || 0) : 0;

  const wMax = Math.max(1, Number(ch.willpower_max) || 6);
  const wAgg = Math.min(wMax, Number(ch.willpower_aggravated) || 0);
  const wSup = Math.min(wMax - wAgg, Number(ch.willpower_superficial) || 0);

  const pathLabel = edition === "VDA20"
    ? (traits.road_name || "Camino de la Humanidad")
    : edition === "V20"
      ? (traits.road_name || "Humanidad")
      : "Humanidad";

  const bloodGridCount = Math.max(10, Math.min(50, Number(ch.blood_pool_max) || 10));
  const bloodCur = Math.max(0, Math.min(bloodGridCount, Number(ch.blood_pool) || 0));

  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8">
    <title>Ficha — ${escapeHtml(ch.name)}</title>
    <style>
      @page { size: A4; margin: 10mm; }
      * { box-sizing: border-box; }
      body { font-family: Georgia, "Times New Roman", serif; color: #1a151b; background: #fff; margin: 0; padding: 14px 18px; font-size: 9.5pt; line-height: 1.28; }
      .print-bar { text-align: right; margin-bottom: 10px; }
      .sheet { max-width: 780px; margin: 0 auto; border: 2px solid #4a0e17; padding: 14px 16px; }
      .sheet-head { text-align: center; border-bottom: 2px solid #4a0e17; padding-bottom: 6px; margin-bottom: 10px; }
      .sheet-head h1 { margin: 0; font-size: 18pt; letter-spacing: 0.04em; color: #4a0e17; text-transform: uppercase; }
      .sheet-head .sub { font-size: 8.5pt; color: #5b4942; text-transform: uppercase; letter-spacing: 0.1em; }
      .sec-title { text-align: center; font-size: 9.5pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.12em; color: #4a0e17; border-top: 1px solid #9d8b84; border-bottom: 1px solid #9d8b84; margin: 10px 0 6px; padding: 2px 0; background: #f8f3f0; }
      .cols-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
      .cols-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
      .id-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px 12px; font-size: 8.6pt; }
      .id-row { border-bottom: 1px dotted #b7a8a1; padding: 2px 0; }
      .id-row strong { color: #4a0e17; }
      .col-title { text-align: center; font-size: 8.5pt; font-weight: 700; color: #3d2c28; margin-bottom: 3px; text-transform: uppercase; }
      .trait { display: flex; justify-content: space-between; align-items: center; gap: 4px; padding: 1px 0; font-size: 8.4pt; }
      .pdots { display: inline-flex; gap: 2.5px; flex-shrink: 0; }
      .pdot { width: 9px; height: 9px; border: 1px solid #2b1d20; border-radius: 50%; display: inline-block; }
      .pdot.on { background: #4a0e17; }
      .pboxes { display: inline-flex; flex-wrap: wrap; gap: 3px; }
      .pbox { width: 12px; height: 12px; border: 1px solid #2b1d20; display: inline-flex; align-items: center; justify-content: center; font-family: monospace; font-size: 8pt; font-weight: 700; }
      .pbox.marked { background: #efe4e1; }
      .center-block { text-align: center; padding: 4px 0; }
      .center-block .lbl { font-weight: 700; font-size: 8.5pt; text-transform: uppercase; color: #4a0e17; margin-bottom: 3px; display: block; }
      .blood-grid { display: grid; grid-template-columns: repeat(10, 12px); gap: 3px; justify-content: center; margin-top: 3px; }
      .small-list { font-size: 8.2pt; margin: 0; padding-left: 14px; }
      .small-list li { margin-bottom: 2px; }
      .notes-box { font-size: 8.2pt; white-space: pre-line; border: 1px solid #d5c7c2; padding: 5px 8px; min-height: 28px; }
      @media print {
        .print-bar { display: none; }
        body { padding: 0; }
        .sheet { border-width: 1.5px; }
      }
    </style></head><body>
    <div class="print-bar"><button onclick="window.print()">🖨 Imprimir / Guardar PDF</button></div>
    <div class="sheet">
      <div class="sheet-head">
        <h1>${escapeHtml(ch.name)}</h1>
        <div class="sub">${escapeHtml(editionLabel(edition))}${chronicleTitle ? ` · ${escapeHtml(chronicleTitle)}` : ""}${ch.alias ? ` · «${escapeHtml(ch.alias)}»` : ""}</div>
      </div>

      <div class="id-grid">
        <div class="id-row"><strong>Jugador:</strong> ${escapeHtml(ch.player_name || "—")}</div>
        <div class="id-row"><strong>Clan:</strong> ${escapeHtml(ch.clan || "—")}</div>
        <div class="id-row"><strong>${edition === "VDA20" ? "Corte:" : "Secta:"}</strong> ${escapeHtml(ch.sect || "—")}</div>
        <div class="id-row"><strong>Generación:</strong> ${escapeHtml(ch.generation || "—")}</div>
        <div class="id-row"><strong>Sire:</strong> ${escapeHtml(ch.sire || "—")}</div>
        <div class="id-row"><strong>${edition === "V5" ? "Depredador:" : "Naturaleza:"}</strong> ${escapeHtml((edition === "V5" ? ch.predator_type : ch.nature_demeanor) || "—")}</div>
        <div class="id-row" style="grid-column:1 / span 2"><strong>Concepto:</strong> ${escapeHtml(ch.concept || "—")}</div>
        <div class="id-row"><strong>Estado:</strong> ${escapeHtml(ch.status || "Activo")}</div>
      </div>

      <div class="sec-title">Atributos</div>
      <div class="cols-3">
        ${attrDefs.map((col) => `
          <div>
            <div class="col-title">${escapeHtml(col.group)}</div>
            ${col.items.map((n) => `<div class="trait"><span>${escapeHtml(n)}</span>${dots(traits.attributes[n] ?? 1, 5)}</div>`).join("")}
          </div>`).join("")}
      </div>

      <div class="sec-title">Habilidades</div>
      <div class="cols-3">
        ${skillDefs.map((col) => `
          <div>
            <div class="col-title">${escapeHtml(col.group)}</div>
            ${col.items.map((n) => `<div class="trait"><span>${escapeHtml(n)}</span>${dots(traits.skills[n] ?? 0, 5)}</div>`).join("")}
          </div>`).join("")}
      </div>

      <div class="sec-title">Ventajas y Disciplinas</div>
      <div class="cols-3">
        <div>
          <div class="col-title">Disciplinas</div>
          ${discs.length
            ? discs.map((d) => `<div class="trait"><span>${escapeHtml(d.name)}</span>${dots(d.level, 5)}</div>`).join("")
            : `<div style="font-size:8pt;color:#777">—</div>`}
        </div>
        <div>
          <div class="col-title">Trasfondos / Ventajas / Defectos</div>
          ${traits.advantages.length
            ? traits.advantages.map((a) => `<div class="trait"><span><strong>${escapeHtml(a.kind.slice(0, 1))}:</strong> ${escapeHtml(a.name)}</span>${dots(a.rating, 5)}</div>`).join("")
            : `<div style="font-size:8pt;color:#777">—</div>`}
          ${traits.merits_flaws ? `<div style="font-size:7.6pt;margin-top:4px;color:#444">${escapeHtml(traits.merits_flaws)}</div>` : ""}
        </div>
        <div>
          <div class="col-title">Especialidades ${classic ? "y Virtudes" : ""}</div>
          ${traits.specialties.length
            ? `<ul class="small-list">${traits.specialties.map((sp) => `<li>${sp.skill ? `<strong>${escapeHtml(sp.skill)}:</strong> ` : ""}${escapeHtml(sp.name)}</li>`).join("")}</ul>`
            : `<div style="font-size:8pt;color:#777;margin-bottom:4px">Sin especialidades</div>`}
          ${classic ? `<div style="margin-top:6px">${V20_VIRTUES.map((v) => `<div class="trait"><span>${escapeHtml(v)}</span>${dots(traits.virtues[v] ?? 1, 5)}</div>`).join("")}</div>` : ""}
        </div>
      </div>

      <div class="sec-title">Marcadores</div>
      <div class="cols-3">
        <div class="center-block">
          <span class="lbl">${escapeHtml(pathLabel)}</span>
          ${dots(ch.humanity ?? 7, 10)}
          ${edition === "V5" ? `<div style="font-size:7.6pt;margin-top:3px">Manchas: ${ch.stains || 0}</div>` : ""}
        </div>
        <div class="center-block">
          <span class="lbl">Fuerza de Voluntad (${wMax})</span>
          <div>${dots(wMax, Math.max(10, wMax))}</div>
          <div style="margin-top:4px">${boxes(Math.max(10, wMax), [wAgg, wAgg + wSup], ["X", "/"])}</div>
        </div>
        <div class="center-block">
          <span class="lbl">Salud (${hMax})</span>
          <div>${boxes(hMax, classic ? [hAgg, hAgg + hSup, hAgg + hSup + hBash] : [hAgg, hAgg + hSup], classic ? ["*", "X", "/"] : ["X", "/"])}</div>
          <div style="font-size:7.2pt;margin-top:3px;color:#555">${classic ? "/ Contund. · X Letal · * Agrav." : "/ Superficial · X Agravado"}</div>
        </div>
      </div>

      <div class="cols-2" style="margin-top:8px">
        <div class="center-block">
          ${edition === "V5"
            ? `<span class="lbl">Ansia (${ch.hunger ?? 0}/5) · Potencia de Sangre (${ch.blood_potency ?? 1})</span>
               <div>${boxes(5, [ch.hunger ?? 0], ["♦"])}</div>`
            : `<span class="lbl">Reserva de Sangre (${bloodCur}/${bloodGridCount})</span>
               <div class="blood-grid">${Array.from({ length: bloodGridCount }, (_, i) => `<span class="pbox ${i < bloodCur ? "marked" : ""}">${i < bloodCur ? "●" : ""}</span>`).join("")}</div>`}
        </div>
        <div class="center-block">
          <span class="lbl">Experiencia (PX)</span>
          <div style="font-size:8.4pt">Total: <strong>${traits.xp_total}</strong> · Gastados: <strong>${traits.xp_spent}</strong> · Disponibles: <strong>${traits.xp_total - traits.xp_spent}</strong></div>
        </div>
      </div>

      ${(traits.gear.length || traits.retainers.length) ? `
      <div class="sec-title">Equipo, Armas y Retenedores</div>
      <div class="cols-2">
        <div>
          <div class="col-title">Equipo y Armas</div>
          ${traits.gear.length
            ? `<ul class="small-list">${traits.gear.map((g) => `<li><strong>${escapeHtml(g.name)}</strong> (${escapeHtml(g.kind || "Equipo")}${g.rating ? `, ${escapeHtml(g.rating)}` : ""})${g.notes ? ` — ${escapeHtml(g.notes)}` : ""}</li>`).join("")}</ul>`
            : `<div style="font-size:8pt;color:#777">—</div>`}
        </div>
        <div>
          <div class="col-title">Refugios, Ghouls y Contactos</div>
          ${traits.retainers.length
            ? `<ul class="small-list">${traits.retainers.map((r) => `<li><strong>${escapeHtml(r.name)}</strong> (${escapeHtml(r.role || "Aliado")} ${r.rating || 1}/5)${r.notes ? ` — ${escapeHtml(r.notes)}` : ""}</li>`).join("")}</ul>`
            : `<div style="font-size:8pt;color:#777">—</div>`}
        </div>
      </div>` : ""}

      <div class="sec-title">Trasfondo y Notas</div>
      <div class="cols-2">
        <div>
          <div class="col-title">Piedras de Toque / Ambición</div>
          <div class="notes-box">${escapeHtml([ch.touchstones, ch.ambition_desire].filter(Boolean).join("\n") || "—")}</div>
        </div>
        <div>
          <div class="col-title">Notas${!hideSecrets && ch.secret_notes ? " (incluye secretos ST)" : ""}</div>
          <div class="notes-box">${escapeHtml([ch.notes, !hideSecrets && ch.secret_notes ? `[SECRETO] ${ch.secret_notes}` : ""].filter(Boolean).join("\n") || "—")}</div>
        </div>
      </div>
    </div>
  </body></html>`;

  const win = window.open("", "_blank", "width=880,height=780");
  if (!win) return false;
  win.document.write(html);
  win.document.close();
  return true;
}

export function printPlayerDossier(overview) {
  if (!overview?.chronicle) return false;
  const ch = overview.chronicle;
  const ed = ch.edition || "V5";
  const masqLabels = ["Tranquila", "Rumores", "Vigilancia", "Alerta", "Crisis", "Purga / Caza de Sangre"];
  const attLabels = { "-2": "Hostil", "-1": "Desconfiado", "0": "Neutral", "1": "Favorable", "2": "Aliado" };

  const pcs = (overview.characters || []).filter((c) => c.role === "pc" && !c.is_secret);
  const npcs = (overview.characters || []).filter((c) => c.role !== "pc" && !c.is_secret);
  const domains = (overview.domains || []).filter((d) => !d.is_secret);
  const locations = (overview.locations || []).filter((l) => !l.is_secret);
  const pins = (overview.map_pins || []).filter((p) => !p.is_secret);
  const factions = (ch.factions || []).filter((f) => !f.is_secret);
  const stories = (overview.stories || []).filter((st) => !st.is_secret);
  const sessions = (overview.sessions || []).filter((s) => !s.is_secret);
  const kps = (overview.key_points || []).filter((k) => !k.is_secret && k.visibility !== "Oculto");
  const cot = ch.coterie && typeof ch.coterie === "object" ? ch.coterie : {};

  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8">
    <title>Dossier para Jugadores — ${escapeHtml(ch.title)}</title>
    <style>
      @page { size: A4; margin: 14mm; }
      * { box-sizing: border-box; }
      body { font-family: Georgia, "Times New Roman", serif; color: #1a151b; background: #fff; margin: 0; padding: 18px; line-height: 1.45; font-size: 9.8pt; }
      .print-bar { text-align: right; margin-bottom: 12px; }
      .cover { text-align: center; border: 2px solid #4a0e17; padding: 26px 20px; margin-bottom: 20px; background: #fbf8f6; page-break-after: avoid; }
      .cover h1 { margin: 6px 0; font-size: 22pt; color: #4a0e17; letter-spacing: 0.04em; text-transform: uppercase; }
      .cover .meta { color: #5b4942; font-size: 9pt; text-transform: uppercase; letter-spacing: 0.1em; }
      h2 { color: #4a0e17; border-bottom: 1.5px solid #4a0e17; padding-bottom: 3px; margin: 18px 0 10px; font-size: 13pt; text-transform: uppercase; letter-spacing: 0.06em; }
      h3 { margin: 10px 0 4px; color: #3a2b20; font-size: 10.5pt; }
      .grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
      .box { border: 1px solid #d5c7c2; border-radius: 5px; padding: 8px 10px; break-inside: avoid; background: #fff; }
      .box-head { display: flex; gap: 10px; align-items: center; margin-bottom: 4px; }
      .portrait { width: 46px; height: 46px; border-radius: 50%; object-fit: cover; border: 1.5px solid #4a0e17; flex-shrink: 0; }
      .tag { display: inline-block; font-size: 7.5pt; padding: 1px 6px; border: 1px solid #9d8b84; border-radius: 99px; margin-right: 4px; color: #4a0e17; background: #f8f3f0; }
      .map-img { max-width: 100%; max-height: 300px; object-fit: contain; border: 1px solid #b7a8a1; display: block; margin: 6px auto; }
      ul { margin: 4px 0 8px 18px; padding: 0; }
      li { margin-bottom: 3px; }
      @media print {
        .print-bar { display: none; }
        body { padding: 0; }
        .page-break { page-break-before: always; }
      }
    </style></head><body>
    <div class="print-bar"><button onclick="window.print()">🖨 Imprimir / Guardar PDF</button></div>

    <div class="cover">
      <div class="meta">${escapeHtml(editionLabel(ed))} · Dossier de Jugadores (Sin spoilers)</div>
      <h1>${escapeHtml(ch.title)}</h1>
      <div class="meta">${escapeHtml(ch.setting || "")}${ch.in_game_date ? ` · ${escapeHtml(ch.in_game_date)}` : ""} · Noche ${ch.night_count || 1}</div>
      ${ch.synopsis ? `<p style="max-width:600px;margin:12px auto 0;font-style:italic">${escapeHtml(ch.synopsis)}</p>` : ""}
      ${ch.tenets ? `<p style="max-width:600px;margin:10px auto 0;font-size:9pt"><strong>Principios / Leyes:</strong> ${escapeHtml(ch.tenets)}</p>` : ""}
    </div>

    ${(cot.name || cot.haven_name || pcs.length) ? `
      <h2>La Coterie</h2>
      ${(cot.name || cot.haven_name || cot.agreements) ? `
        <div class="box" style="margin-bottom:10px;background:#fbf8f6">
          <strong>${escapeHtml(cot.name || "Coterie")}</strong>${cot.coterie_type ? ` (${escapeHtml(cot.coterie_type)})` : ""}
          ${cot.haven_name ? ` · <em>Refugio:</em> ${escapeHtml(cot.haven_name)}${cot.haven_location ? `, ${escapeHtml(cot.haven_location)}` : ""}` : ""}
          ${cot.agreements ? `<div style="margin-top:4px;font-size:9pt">${escapeHtml(cot.agreements)}</div>` : ""}
        </div>` : ""}
      <div class="grid-2">
        ${pcs.map((c) => `
          <div class="box">
            <div class="box-head">
              ${c.portrait_url ? `<img src="${escapeHtml(c.portrait_url)}" class="portrait" alt="${escapeHtml(c.name)}" />` : ""}
              <div>
                <strong>${escapeHtml(c.name)}</strong>${c.alias ? ` «${escapeHtml(c.alias)}»` : ""}
                <div><span class="tag">${escapeHtml(c.clan || "Sin clan")}</span>${c.sect ? `<span class="tag">${escapeHtml(c.sect)}</span>` : ""}</div>
                ${c.player_name ? `<div style="font-size:8pt;color:#666">Jugador: ${escapeHtml(c.player_name)}</div>` : ""}
              </div>
            </div>
            ${c.concept ? `<div style="font-size:8.6pt"><em>${escapeHtml(c.concept)}</em></div>` : ""}
            ${c.touchstones ? `<div style="font-size:8.2pt;margin-top:3px"><strong>Piedras de Toque:</strong> ${escapeHtml(c.touchstones)}</div>` : ""}
          </div>`).join("")}
      </div>` : ""}

    ${npcs.length ? `
      <h2>Personajes Conocidos</h2>
      <div class="grid-2">
        ${npcs.map((c) => {
          const title = normalizeTraits(c.traits, ed).court_title || "";
          return `
            <div class="box">
              <div class="box-head">
                ${c.portrait_url ? `<img src="${escapeHtml(c.portrait_url)}" class="portrait" alt="${escapeHtml(c.name)}" />` : ""}
                <div>
                  <strong>${escapeHtml(c.name)}</strong>${c.alias ? ` «${escapeHtml(c.alias)}»` : ""}
                  <div>
                    <span class="tag">${escapeHtml(c.clan || "Desconocido")}</span>
                    ${c.sect ? `<span class="tag">${escapeHtml(c.sect)}</span>` : ""}
                    ${title ? `<span class="tag">${escapeHtml(title)}</span>` : ""}
                  </div>
                </div>
              </div>
              ${c.concept ? `<div style="font-size:8.4pt">${escapeHtml(c.concept)}</div>` : ""}
              ${c.notes ? `<div style="font-size:8pt;color:#444;margin-top:2px;white-space:pre-line">${escapeHtml(c.notes)}</div>` : ""}
            </div>`;
        }).join("")}
      </div>` : ""}

    <h2>Situación de la Ciudad y Facciones</h2>
    <p><strong>${ed === "VDA20" ? "Silencio de la Sangre" : "Presión de la Mascarada"}:</strong> Nivel ${ch.masquerade_level ?? 1}/5 (${escapeHtml(masqLabels[ch.masquerade_level ?? 1] || "Rumores")})</p>
    ${factions.length ? `
      <ul>
        ${factions.map((f) => `<li><strong>${escapeHtml(f.name)}</strong> — <span class="tag">${escapeHtml(attLabels[String(f.attitude ?? 0)] || "Neutral")}</span>${f.notes ? ` ${escapeHtml(f.notes)}` : ""}</li>`).join("")}
      </ul>` : ""}

    ${domains.length || ch.map_image_url ? `
      <h2>Dominios y Mapa</h2>
      ${ch.map_image_url ? `<img src="${escapeHtml(ch.map_image_url)}" class="map-img" alt="Mapa de la crónica" />` : ""}
      ${pins.length ? `<div style="font-size:8.2pt;color:#555;text-align:center;margin-bottom:8px">Lugares marcados: ${pins.map((p) => `${escapeHtml(p.label)} (${escapeHtml(p.pin_type)})`).join(" · ")}</div>` : ""}
      ${domains.length ? `
        <div class="grid-2">
          ${domains.map((d) => `
            <div class="box">
              <strong>${escapeHtml(d.name)}</strong> <span class="tag">${escapeHtml(d.domain_type)}</span>
              <div style="font-size:8.2pt;color:#555">Control: ${escapeHtml(d.controller_name || "Libre")} · Caza Dif. ${d.hunting_difficulty} · ${escapeHtml(d.masquerade_status)}</div>
              ${d.description ? `<div style="font-size:8.2pt;margin-top:3px">${escapeHtml(d.description)}</div>` : ""}
            </div>`).join("")}
        </div>` : ""}` : ""}

    ${locations.length ? `
      <h2>Lugares Conocidos (${locations.length})</h2>
      <div class="grid-2">
        ${locations.map((loc) => `
          <div class="box">
            <strong>${escapeHtml(loc.name)}</strong> <span class="tag">${escapeHtml(loc.location_type || "Lugar")}</span>
            ${loc.address_area ? `<div style="font-size:8pt;color:#555">${escapeHtml(loc.address_area)}</div>` : ""}
            ${loc.description ? `<div style="font-size:8.2pt;margin-top:3px">${escapeHtml(loc.description)}</div>` : ""}
            ${loc.notable_events ? `<div style="font-size:8pt;margin-top:3px"><strong>Sucesos:</strong> ${escapeHtml(loc.notable_events)}</div>` : ""}
          </div>`).join("")}
      </div>` : ""}

    ${sessions.length ? `
      <h2 class="page-break">Diario de Sesiones</h2>
      ${sessions.slice().reverse().map((s) => {
        const st = s.story_id ? stories.find((x) => x.id === s.story_id) : null;
        return `
          <div class="box" style="margin-bottom:8px">
            <h3>${st ? `Partida ${st.story_number} · ` : ""}Sesión ${s.session_number}: ${escapeHtml(s.title)}</h3>
            <div style="font-size:8pt;color:#666;margin-bottom:4px">
              ${s.in_game_date ? `Fecha en juego: ${escapeHtml(s.in_game_date)}` : ""}
              ${s.xp_awarded ? ` · +${s.xp_awarded} PX` : ""}
            </div>
            ${s.recap ? `<div style="font-size:8.8pt;white-space:pre-line">${escapeHtml(s.recap)}</div>` : ""}
            ${s.highlights ? `<div style="font-size:8.4pt;margin-top:4px"><strong>Momentos clave:</strong> ${escapeHtml(s.highlights)}</div>` : ""}
          </div>`;
      }).join("")}` : ""}

    ${kps.length ? `
      <h2>Pistas Reveladas y Prestaciones Públicas</h2>
      <ul>
        ${kps.map((k) => `
          <li>
            <span class="tag">${escapeHtml(k.category)}</span>
            <span class="tag">${escapeHtml(k.visibility)}</span>
            <strong>${escapeHtml(k.title)}</strong>${k.description ? `: ${escapeHtml(k.description)}` : ""}
            ${k.category === "Prestación" && (k.boon_debtor || k.boon_creditor) ? ` <em>(${escapeHtml(k.boon_debtor)} → ${escapeHtml(k.boon_creditor)}, ${escapeHtml(k.boon_status || "Pendiente")})</em>` : ""}
          </li>`).join("")}
      </ul>` : ""}

    <footer style="margin-top:24px;text-align:center;font-size:7.6pt;color:#888;border-top:1px solid #d5c7c2;padding-top:6px">
      Generado con Noctis Codex · Información secreta del Narrador filtrada automáticamente
    </footer>
  </body></html>`;

  const win = window.open("", "_blank", "width=900,height=800");
  if (!win) return false;
  win.document.write(html);
  win.document.close();
  return true;
}

export function printStorytellerScript(overview, storyId = null) {
  if (!overview || !overview.chronicle) return false;
  const ch = overview.chronicle;
  const ed = ch.edition || "V5";
  const allStories = (overview.stories || []).slice().sort((a, b) => (a.story_number || 0) - (b.story_number || 0));
  const stories = storyId ? allStories.filter((st) => st.id === Number(storyId)) : allStories;
  const allSessions = (overview.sessions || []).slice().sort((a, b) => (a.session_number || 0) - (b.session_number || 0));
  const sessions = storyId ? allSessions.filter((s) => s.story_id === Number(storyId)) : allSessions;
  const sessionIds = new Set(sessions.map((s) => s.id));
  const allScenes = (overview.scenes || []).slice().sort((a, b) =>
    (a.session_number || 0) - (b.session_number || 0) || (a.scene_order || 0) - (b.scene_order || 0));
  const scenes = storyId
    ? allScenes.filter((sc) => sc.session_id && sessionIds.has(sc.session_id))
    : allScenes;
  const sceneMap = new Map((overview.scenes || []).map((s) => [s.id, s]));
  const chars = overview.characters || [];
  const charMap = new Map(chars.map((c) => [c.id, c]));
  const kps = overview.key_points || [];
  const links = overview.scene_links || [];
  const items = overview.items || [];
  const locations = overview.locations || [];
  const locMap = new Map(locations.map((l) => [l.id, l]));
  const alerts = overview.night_alerts || [];

  const renderSceneBlock = (sc) => {
    const scChars = (sc.character_ids || []).map((id) => charMap.get(id)).filter(Boolean);
    const scKps = kps.filter((k) => k.scene_id === sc.id);
    const outLinks = links.filter((l) => l.source_id === sc.id);
    const scItems = items.filter((it) => it.scene_id === sc.id);
    const linkedLoc = sc.location_id ? locMap.get(Number(sc.location_id)) : null;
    const locLabel = linkedLoc
      ? `${linkedLoc.name}${sc.location && sc.location !== linkedLoc.name ? ` (${sc.location})` : ""}`
      : (sc.location || "");
    return `
      <div class="scene-box">
        <div class="scene-head">
          <strong>Escena ${sc.scene_order || 1}: ${escapeHtml(sc.title)}</strong>
          <span>
            <span class="tag">${escapeHtml(sc.scene_type || "")}</span>
            <span class="tag">${escapeHtml(sc.status || "")}</span>
            ${sc.is_secret ? `<span class="tag tag-secret">SECRETO ST</span>` : ""}
          </span>
        </div>
        ${locLabel ? `<div class="sub"><strong>Lugar:</strong> ${escapeHtml(locLabel)}</div>` : ""}
        ${sc.mood_sensory ? `<div class="sub"><em>Ambiente:</em> ${escapeHtml(sc.mood_sensory)}</div>` : ""}
        ${sc.objectives ? `<div class="sub"><strong>Objetivos:</strong> ${escapeHtml(sc.objectives)}</div>` : ""}
        ${sc.complications ? `<div class="sub"><strong>Complicaciones:</strong> ${escapeHtml(sc.complications)}</div>` : ""}
        ${sc.summary ? `<div class="sub" style="white-space:pre-line">${escapeHtml(sc.summary)}</div>` : ""}
        ${sc.resolution ? `<div class="sub"><strong>Resolución:</strong> ${escapeHtml(sc.resolution)}</div>` : ""}
        ${sc.secret_notes ? `<div class="secret-box"><strong>[SECRETO ST]</strong> ${escapeHtml(sc.secret_notes)}</div>` : ""}
        ${scChars.length ? `<div class="sub"><strong>Presentes:</strong> ${scChars.map((c) => `${escapeHtml(c.name)} (${escapeHtml(c.clan || "—")}${c.is_secret ? ", SECRETO" : ""})`).join(" · ")}</div>` : ""}
        ${scKps.length ? `
          <div class="sub"><strong>Puntos clave / Pistas:</strong>
            <ul>
              ${scKps.map((k) => `<li><strong>[${escapeHtml(k.category)} · ${escapeHtml(k.visibility)}] ${escapeHtml(k.title)}</strong>${k.description ? `: ${escapeHtml(k.description)}` : ""}${k.secret_notes ? ` <span class="secret-inline">[SECRETO ST: ${escapeHtml(k.secret_notes)}]</span>` : ""}</li>`).join("")}
            </ul>
          </div>` : ""}
        ${scItems.length ? `<div class="sub"><strong>Objetos / Reliquias:</strong> ${scItems.map((it) => `${escapeHtml(it.name)} (${escapeHtml(it.holder_name || "sin portador")})`).join(" · ")}</div>` : ""}
        ${outLinks.length ? `
          <div class="sub"><strong>Siguientes escenas (conexiones):</strong>
            ${outLinks.map((l) => {
              const tgt = sceneMap.get(l.target_id);
              if (!tgt) return "";
              return `<span class="tag">${escapeHtml(l.link_type || "Secuencia")} → ${escapeHtml(tgt.title)}${l.condition_text ? ` (${escapeHtml(l.condition_text)})` : ""}</span>`;
            }).join(" ")}
          </div>` : ""}
      </div>`;
  };

  const renderSessionSection = (sess) => {
    const linked = scenes.filter((sc) =>
      sc.session_id ? sc.session_id === sess.id : sc.session_number === sess.session_number);
    return `
      <div class="session-block">
        <h3>Sesión ${sess.session_number}: ${escapeHtml(sess.title)}${sess.is_secret ? ` <span class="tag tag-secret">SECRETO ST</span>` : ""}</h3>
        <div class="meta-line">
          ${sess.play_date ? `Fecha real: ${escapeHtml(sess.play_date)} · ` : ""}
          ${sess.in_game_date ? `En juego: ${escapeHtml(sess.in_game_date)} · ` : ""}
          ${sess.xp_awarded ? `PX: ${sess.xp_awarded}` : ""}
        </div>
        ${sess.recap ? `<p class="sub" style="white-space:pre-line"><strong>Resumen:</strong> ${escapeHtml(sess.recap)}</p>` : ""}
        ${sess.secret_notes ? `<div class="secret-box"><strong>[SECRETO ST]</strong> ${escapeHtml(sess.secret_notes)}</div>` : ""}
        ${linked.map(renderSceneBlock).join("") || `<div class="sub"><em>Sin escenas asignadas.</em></div>`}
      </div>`;
  };

  const npcStats = chars.filter((c) => c.role !== "pc");
  const titleSuffix = storyId && stories[0] ? ` — Partida ${stories[0].story_number}: ${stories[0].title}` : "";

  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Guion ST — ${escapeHtml(ch.title)}${escapeHtml(titleSuffix)}</title>
    <style>
      @page { size: A4; margin: 14mm; }
      body { font-family: Georgia, "Times New Roman", serif; color: #191215; max-width: 820px; margin: 0 auto; padding: 18px 22px; line-height: 1.42; font-size: 9.5pt; }
      .print-bar { text-align: right; margin-bottom: 12px; }
      .print-bar button { padding: 6px 14px; font-size: 9.5pt; cursor: pointer; }
      .cover { border-bottom: 2px solid #7f1d1d; padding-bottom: 10px; margin-bottom: 16px; }
      .cover h1 { margin: 0 0 4px; color: #5b0f1b; font-size: 19pt; }
      .warn-banner { background: #fef2f2; border: 1px solid #dc2626; color: #991b1b; padding: 6px 10px; font-size: 8.4pt; border-radius: 4px; margin-top: 8px; }
      h2 { color: #6b1420; border-bottom: 1px solid #ccb8b3; padding-bottom: 2px; margin: 18px 0 8px; font-size: 13pt; }
      h3 { color: #2b1d20; margin: 12px 0 4px; font-size: 11pt; }
      .meta-line { font-size: 8.2pt; color: #5b4c4c; margin-bottom: 5px; }
      .scene-box { border: 1px solid #d5c7c2; border-left: 3px solid #7f1d1d; border-radius: 4px; padding: 8px 10px; margin: 8px 0; break-inside: avoid; background: #fffdfd; }
      .scene-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; flex-wrap: wrap; border-bottom: 1px dashed #e5dad6; padding-bottom: 3px; margin-bottom: 4px; }
      .sub { font-size: 8.8pt; margin-top: 3px; }
      .tag { display: inline-block; font-size: 7.4pt; background: #f3ece9; border: 1px solid #d5c7c2; border-radius: 99px; padding: 1px 6px; margin-right: 3px; }
      .tag-secret { background: #fee2e2; border-color: #ef4444; color: #991b1b; font-weight: 700; }
      .secret-box { margin-top: 5px; padding: 5px 8px; background: #fef2f2; border-left: 3px solid #dc2626; color: #7f1d1d; font-size: 8.5pt; }
      .secret-inline { color: #991b1b; font-weight: 600; }
      .npc-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
      .npc-card { border: 1px solid #d5c7c2; padding: 7px 9px; border-radius: 4px; break-inside: avoid; font-size: 8.4pt; }
      ul { margin: 3px 0 3px 18px; padding: 0; }
      @media print { .print-bar { display: none; } body { padding: 0; } .page-break { page-break-before: always; } }
    </style></head><body>
    <div class="print-bar"><button onclick="window.print()">🖨 Imprimir Guion del Narrador / Guardar PDF</button></div>
    <div class="cover">
      <h1>${escapeHtml(ch.title)}${escapeHtml(titleSuffix)}</h1>
      <div>${escapeHtml(editionLabel(ed))} · ${escapeHtml(ch.setting || "")}${ch.in_game_date ? ` · ${escapeHtml(ch.in_game_date)}` : ""} · Noche ${ch.night_count || 1}</div>
      <div class="warn-banner"><strong>DOCUMENTO CONFIDENCIAL DEL NARRADOR (INCLUYE SECRETOS).</strong> No compartir con los jugadores. Para jugadores usa el Dossier sin spoilers.</div>
    </div>

    ${alerts.length ? `
      <h2>Alertas Programadas del Reloj Nocturno</h2>
      <ul>
        ${alerts.map((a) => `<li><strong>${escapeHtml(a.target_time)}${a.target_night ? ` (Noche ${a.target_night})` : " (cualquier noche)"}</strong> — ${escapeHtml(a.title)} [${escapeHtml(a.category)}]${a.notes ? `: ${escapeHtml(a.notes)}` : ""}</li>`).join("")}
      </ul>` : ""}

    ${stories.length ? stories.map((st) => {
      const stSessions = sessions.filter((s) => s.story_id === st.id);
      return `
        <h2>Partida ${st.story_number}: ${escapeHtml(st.title)} (${escapeHtml(st.status || "En curso")})</h2>
        ${st.synopsis ? `<p>${escapeHtml(st.synopsis)}</p>` : ""}
        ${st.secret_notes ? `<div class="secret-box"><strong>[SECRETO ST]</strong> ${escapeHtml(st.secret_notes)}</div>` : ""}
        ${stSessions.map(renderSessionSection).join("")}`;
    }).join("") : ""}

    ${(() => {
      if (storyId) return "";
      const assigned = new Set(stories.flatMap((st) => sessions.filter((s) => s.story_id === st.id).map((s) => s.id)));
      const orphans = sessions.filter((s) => !assigned.has(s.id));
      const unassignedScenes = scenes.filter((sc) => !sc.session_id);
      return (orphans.length ? `<h2>Sesiones sin partida asignada</h2>${orphans.map(renderSessionSection).join("")}` : "")
        + (unassignedScenes.length ? `<h2>Escenas sin sesión asignada</h2>${unassignedScenes.map(renderSceneBlock).join("")}` : "");
    })()}

    ${npcStats.length ? `
      <h2 class="page-break">Fichas Rápidas de PNJs y Antagonistas (${npcStats.length})</h2>
      <div class="npc-grid">
        ${npcStats.map((c) => {
          const disc = (c.disciplines || []).map((d) => `${escapeHtml(d.name)} ${d.level}`).join(", ");
          return `
            <div class="npc-card">
              <div><strong>${escapeHtml(c.name)}</strong>${c.is_secret ? ` <span class="tag tag-secret">SECRETO</span>` : ""}</div>
              <div style="color:#555">${escapeHtml(c.clan || "—")} · ${escapeHtml(c.sect || "—")} · Gen. ${escapeHtml(c.generation || "—")} · Amenaza: ${escapeHtml(c.threat_level || "Media")}</div>
              <div><strong>Salud:</strong> ${c.health_max} · <strong>Vol.:</strong> ${c.willpower_max} · ${ed === "V5" ? `<strong>Ansia:</strong> ${c.hunger ?? 1}` : `<strong>Sangre:</strong> ${c.blood_pool ?? 0}/${c.blood_pool_max ?? 10}`} · <strong>Reserva rápida:</strong> ${c.quick_pool || 5}</div>
              ${disc ? `<div><strong>Disciplinas:</strong> ${disc}</div>` : ""}
              ${c.motivations ? `<div><strong>Motivación:</strong> ${escapeHtml(c.motivations)}</div>` : ""}
              ${c.secret_notes ? `<div class="secret-inline">[SECRETO ST: ${escapeHtml(c.secret_notes)}]</div>` : ""}
            </div>`;
        }).join("")}
      </div>` : ""}

    ${items.length ? `
      <h2>Objetos Clave y Reliquias (${items.length})</h2>
      <ul>
        ${items.map((it) => `<li><strong>${escapeHtml(it.name)}</strong> [${escapeHtml(it.item_type)} · ${escapeHtml(it.status)}] — Portador: ${escapeHtml(it.holder_name || "Sin portador")}${it.secret_notes ? ` <span class="secret-inline">[SECRETO ST: ${escapeHtml(it.secret_notes)}]</span>` : ""}</li>`).join("")}
      </ul>` : ""}

    ${locations.length ? `
      <h2>Lugares (${locations.length})</h2>
      <ul>
        ${locations.map((loc) => `<li><strong>${escapeHtml(loc.name)}</strong> [${escapeHtml(loc.location_type || "Lugar")}]${loc.address_area ? ` — ${escapeHtml(loc.address_area)}` : ""}${loc.is_secret ? ` <span class="tag tag-secret">SECRETO</span>` : ""}${loc.notable_events ? ` · Sucesos: ${escapeHtml(loc.notable_events)}` : ""}${loc.secret_notes ? ` <span class="secret-inline">[SECRETO ST: ${escapeHtml(loc.secret_notes)}]</span>` : ""}</li>`).join("")}
      </ul>` : ""}

    <footer style="margin-top:20px;text-align:center;font-size:7.6pt;color:#888;border-top:1px solid #d5c7c2;padding-top:6px">
      Guion del Narrador · Noctis Codex · Uso exclusivo ST
    </footer>
  </body></html>`;

  const win = window.open("", "_blank", "width=940,height=820");
  if (!win) return false;
  win.document.write(html);
  win.document.close();
  return true;
}

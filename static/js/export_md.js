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

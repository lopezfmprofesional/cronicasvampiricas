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

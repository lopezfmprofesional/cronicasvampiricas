// Vista: Mapa de Relaciones interactivo en SVG (nodos arrastrables + CRUD)

import { getCharacters, getRelationships } from "../state.js";
import {
  RELATION_TYPES,
  RELATION_COLORS,
  escapeHtml,
  roleLabel,
  normalizeTraits,
} from "../utils.js";
import { openCharacterSheetModal } from "./sheet.js";

let editingRelId = null;
let graphMode = "all"; // "all" | "lineage" | "bonds" | "court"

function nodeFill(role) {
  if (role === "pc") return "#2d2414";
  if (role === "antagonist") return "#35121c";
  return "#1e1a2d";
}

function nodeStroke(role) {
  if (role === "pc") return "#c8a055";
  if (role === "antagonist") return "#e11d48";
  return "#a78bfa";
}

function parseGenNum(genStr) {
  const m = String(genStr || "").match(/(\d{1,2})/);
  return m ? Number(m[1]) : 99;
}

function renderGenealogyTreeSvg(chars, rels) {
  if (!chars.length) return `<p class="muted" style="padding:20px">Sin personajes para construir el árbol genealógico.</p>`;
  const byName = new Map();
  for (const c of chars) {
    byName.set(c.name.toLowerCase().trim(), c);
    if (c.alias) byName.set(c.alias.toLowerCase().trim(), c);
  }
  const virtualNodes = new Map();
  const edges = [];
  const edgeKeys = new Set();
  const addEdge = (parentKey, childKey) => {
    const k = `${parentKey}->${childKey}`;
    if (parentKey === childKey || edgeKeys.has(k)) return;
    edgeKeys.add(k);
    edges.push({ from: parentKey, to: childKey });
  };

  for (const c of chars) {
    const sireName = String(c.sire || "").trim();
    if (!sireName || sireName === "—") continue;
    const hit = byName.get(sireName.toLowerCase());
    if (hit) {
      addEdge(`c-${hit.id}`, `c-${c.id}`);
    } else {
      const vk = `v-${sireName.toLowerCase()}`;
      if (!virtualNodes.has(vk)) {
        const childGen = parseGenNum(c.generation);
        virtualNodes.set(vk, {
          key: vk,
          name: sireName,
          sub: "Sire externo",
          gen: childGen < 90 ? Math.max(3, childGen - 1) : 98,
          virtual: true,
        });
      }
      addEdge(vk, `c-${c.id}`);
    }
  }
  for (const r of rels || []) {
    if (r.rel_type === "Sire / Chiquillo") {
      addEdge(`c-${r.source_id}`, `c-${r.target_id}`);
    }
  }

  const allNodes = [
    ...chars.map((c) => ({
      key: `c-${c.id}`,
      id: c.id,
      name: c.name,
      sub: c.clan || roleLabel(c.role),
      role: c.role,
      gen: parseGenNum(c.generation),
      virtual: false,
    })),
    ...virtualNodes.values(),
  ];

  const byGen = new Map();
  for (const n of allNodes) {
    if (!byGen.has(n.gen)) byGen.set(n.gen, []);
    byGen.get(n.gen).push(n);
  }
  const genKeys = [...byGen.keys()].sort((a, b) => a - b);
  const rowH = 104;
  const colW = 148;
  const maxCols = Math.max(1, ...genKeys.map((g) => byGen.get(g).length));
  const width = Math.max(820, maxCols * colW + 140);
  const height = Math.max(420, genKeys.length * rowH + 80);

  const pos = new Map();
  genKeys.forEach((gk, rIdx) => {
    const row = byGen.get(gk).sort((a, b) => a.name.localeCompare(b.name, "es"));
    const y = 60 + rIdx * rowH;
    const startX = (width - (row.length - 1) * colW) / 2;
    row.forEach((n, cIdx) => {
      pos.set(n.key, { x: startX + cIdx * colW, y });
    });
  });

  const bandsSvg = genKeys.map((gk, rIdx) => {
    const y = 60 + rIdx * rowH;
    const label = gk === 99 ? "Sin gen." : gk === 98 ? "Sire ext." : `${gk}.ª Gen.`;
    return `
      <line x1="16" y1="${y}" x2="${width - 16}" y2="${y}" stroke="rgba(200,160,85,0.12)" stroke-dasharray="4,4" />
      <text x="14" y="${y - 26}" fill="#c8a055" font-size="10.5" font-weight="700">${escapeHtml(label)}</text>`;
  }).join("");

  const edgesSvg = edges.map((e) => {
    const p1 = pos.get(e.from);
    const p2 = pos.get(e.to);
    if (!p1 || !p2) return "";
    const midY = (p1.y + p2.y) / 2;
    return `<path d="M ${p1.x} ${p1.y + 20} C ${p1.x} ${midY}, ${p2.x} ${midY}, ${p2.x} ${p2.y - 20}" fill="none" stroke="#c8a055" stroke-opacity="0.72" stroke-width="1.8" marker-end="url(#tree-arrow)" />`;
  }).join("");

  const nodesSvg = allNodes.map((n) => {
    const p = pos.get(n.key);
    const stroke = n.virtual ? "#8b8495" : nodeStroke(n.role);
    const fill = n.virtual ? "#191620" : nodeFill(n.role);
    const shortName = n.name.length > 18 ? `${n.name.slice(0, 17)}…` : n.name;
    return `
      <g transform="translate(${p.x}, ${p.y})" ${n.virtual ? "" : `data-tree-char="${n.id}" style="cursor:pointer"`}>
        <title>${escapeHtml(n.name)}${n.virtual ? " (Sire externo)" : " — clic para abrir ficha"}</title>
        <rect x="-64" y="-20" width="128" height="40" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="1.8" ${n.virtual ? 'stroke-dasharray="4,3"' : ""} />
        <text y="-3" text-anchor="middle" fill="#f5f0e8" font-size="11" font-weight="600">${escapeHtml(shortName)}</text>
        <text y="12" text-anchor="middle" fill="#9b8fa6" font-size="9.2">${escapeHtml(n.sub)}</text>
      </g>`;
  }).join("");

  return `
    <div style="overflow-x:auto;padding:8px">
      <svg class="genealogy-svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Árbol genealógico por generación">
        <defs>
          <marker id="tree-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,1 L7,4 L0,7 Z" fill="#c8a055" />
          </marker>
        </defs>
        ${bandsSvg}
        ${edgesSvg}
        ${nodesSvg}
      </svg>
    </div>`;
}

export function renderRelationsView(container, ctx) {
  const chars = getCharacters();
  const allRels = getRelationships();
  const bonds = (ctx.state.overview.blood_bonds || []).filter((b) => !ctx.state.hideSecrets || !b.is_secret);
  const charMap = new Map(chars.map((c) => [c.id, c]));

  const rels = graphMode === "lineage"
    ? allRels.filter((r) => r.rel_type === "Sire / Chiquillo")
    : graphMode === "bonds"
      ? []
      : allRels;

  const viewW = 900;
  const viewH = 580;

  const markerDefs = Object.entries(RELATION_COLORS).map(([type, color], i) => `
    <marker id="arrow-${i}" markerWidth="8" markerHeight="8" refX="30" refY="4" orient="auto">
      <path d="M0,1 L7,4 L0,7 Z" fill="${color}" />
    </marker>`).join("") + `<marker id="arrow-bond" markerWidth="9" markerHeight="9" refX="30" refY="4" orient="auto"><path d="M0,1 L8,4 L0,7 Z" fill="#e11d48" /></marker>`;
  const markerByType = {};
  Object.keys(RELATION_COLORS).forEach((t, i) => { markerByType[t] = `url(#arrow-${i})`; });

  const edgesSvg = rels.map((r) => {
    const src = charMap.get(r.source_id);
    const tgt = charMap.get(r.target_id);
    if (!src || !tgt) return "";
    const color = RELATION_COLORS[r.rel_type] || "#9a90a2";
    const strokeW = 1.4 + (r.strength || 2) * 0.7;
    const dash = r.is_secret ? 'stroke-dasharray="6,5"' : "";
    const markerEnd = r.bidirectional ? "" : `marker-end="${markerByType[r.rel_type] || ""}"`;
    const mx = ((src.graph_x || 0) + (tgt.graph_x || 0)) / 2;
    const my = ((src.graph_y || 0) + (tgt.graph_y || 0)) / 2 - 6;
    const labelText = r.label ? `${r.rel_type}: ${r.label}` : r.rel_type;

    return `
      <g class="rel-edge-group" data-edge-id="${r.id}" style="cursor:pointer">
        <line x1="${src.graph_x || 0}" y1="${src.graph_y || 0}" x2="${tgt.graph_x || 0}" y2="${tgt.graph_y || 0}"
              stroke="${color}" stroke-opacity="0.82" stroke-width="${strokeW}" ${dash} ${markerEnd} />
        <text class="rel-edge-label" x="${mx}" y="${my}">${escapeHtml(labelText)}</text>
      </g>`;
  }).join("") + (graphMode === "bonds" || graphMode === "all"
    ? bonds.map((b) => {
        const thr = charMap.get(b.thrall_id);
        const reg = charMap.get(b.regnant_id);
        if (!thr || !reg) return "";
        const mx = ((thr.graph_x || 0) + (reg.graph_x || 0)) / 2;
        const my = ((thr.graph_y || 0) + (reg.graph_y || 0)) / 2 + 10;
        const w = 1.5 + (b.bond_level || 1) * 1.1;
        return `
          <g>
            <line x1="${thr.graph_x || 0}" y1="${thr.graph_y || 0}" x2="${reg.graph_x || 0}" y2="${reg.graph_y || 0}"
                  stroke="#f43f5e" stroke-opacity="0.9" stroke-width="${w}" ${b.is_secret ? 'stroke-dasharray="4,4"' : ""} marker-end="url(#arrow-bond)" />
            <text class="rel-edge-label" fill="#fda4af" x="${mx}" y="${my}">Vínculo Nv.${b.bond_level}</text>
          </g>`;
      }).join("")
    : "");

  const portraitClips = chars.filter((c) => c.portrait_url).map((c) => `
    <clipPath id="rel-clip-${c.id}">
      <circle cx="0" cy="0" r="22" />
    </clipPath>`).join("");

  const nodesSvg = chars.map((c) => {
    const inner = c.portrait_url
      ? `<image href="${escapeHtml(c.portrait_url)}" x="-22" y="-22" width="44" height="44" preserveAspectRatio="xMidYMid slice" clip-path="url(#rel-clip-${c.id})" />`
      : `<text y="5" text-anchor="middle" fill="${nodeStroke(c.role)}" font-size="13" font-weight="700">${c.role === "pc" ? "PJ" : c.role === "antagonist" ? "⚔" : "☽"}</text>`;
    return `
      <g class="rel-node" data-node-id="${c.id}" transform="translate(${c.graph_x || 0}, ${c.graph_y || 0})">
        <title>Arrastra para mover · doble clic para abrir hoja</title>
        <circle r="24" fill="${nodeFill(c.role)}" stroke="${nodeStroke(c.role)}" stroke-width="2.4" ${c.is_secret ? 'stroke-dasharray="4,3"' : ""} />
        ${inner}
        <text class="rel-node-label" y="39">${escapeHtml(c.name)}</text>
        <text class="rel-node-sub" y="52">${escapeHtml(c.clan || roleLabel(c.role))}</text>
      </g>`;
  }).join("");

  const editingRel = editingRelId ? ctx.state.overview.relationships.find((r) => r.id === editingRelId) : null;

  const legendHtml = Object.entries(RELATION_COLORS).map(([t, color]) => `
    <span class="legend-item"><span class="legend-swatch" style="background:${color}"></span>${escapeHtml(t)}</span>`).join("");

  const relListHtml = rels.length
    ? rels.map((r) => {
        const s = charMap.get(r.source_id);
        const t = charMap.get(r.target_id);
        if (!s || !t) return "";
        const col = RELATION_COLORS[r.rel_type] || "#aaa";
        return `
          <div style="padding:8px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;gap:8px;align-items:flex-start">
            <div style="min-width:0">
              <div style="font-size:0.84rem;font-weight:600">
                ${escapeHtml(s.name)} ${r.bidirectional ? "↔" : "→"} ${escapeHtml(t.name)}
              </div>
              <div class="badges" style="margin-top:3px">
                <span class="badge" style="border-color:${col};color:${col}">${escapeHtml(r.rel_type)}</span>
                ${r.label ? `<span class="badge">${escapeHtml(r.label)}</span>` : ""}
                ${r.is_secret ? `<span class="badge badge-secret">Secreto</span>` : ""}
              </div>
              ${r.notes ? `<div class="muted" style="font-size:0.75rem;margin-top:2px">${escapeHtml(r.notes)}</div>` : ""}
            </div>
            <div class="card-actions">
              <button class="icon-btn" data-edit-rel="${r.id}" title="Editar">✎</button>
              <button class="icon-btn" data-del-rel="${r.id}" title="Eliminar">🗑</button>
            </div>
          </div>`;
      }).join("")
    : `<div class="muted" style="font-size:0.84rem">Aún no hay vínculos trazados.</div>`;

  const courtHtml = `
    <div style="padding:16px">
      <p class="muted" style="font-size:0.82rem;margin-bottom:12px">Asigna cargos políticos de la ciudad o feudo (Príncipe, Senescal, Sheriff, Arpía, Primogénito, Azote…). Se guardan al instante.</p>
      <table class="disc-table">
        <thead><tr><th>Personaje</th><th>Clan / Secta</th><th>Cargo en la Corte</th></tr></thead>
        <tbody>
          ${chars.map((c) => {
            const title = normalizeTraits(c.traits, ctx.state.overview.chronicle.edition).court_title || "";
            return `
              <tr>
                <td><button type="button" class="link-btn" data-open-court-sheet="${c.id}"><strong>${escapeHtml(c.name)}</strong></button></td>
                <td class="muted">${escapeHtml(c.clan || "—")} · ${escapeHtml(c.sect || "")}</td>
                <td><input type="text" data-court-id="${c.id}" value="${escapeHtml(title)}" placeholder="Ej: Príncipe, Sheriff, Arpía..." style="width:100%;max-width:260px;background:var(--bg-input);border:1px solid var(--border-strong);color:var(--text);border-radius:6px;padding:4px 8px;font-size:0.82rem" /></td>
              </tr>`;
          }).join("")}
        </tbody>
      </table>
    </div>`;

  const bondsPanelHtml = `
    <div class="divider"></div>
    <div>
      <h3 style="margin-bottom:6px">Vínculos de Sangre (${bonds.length})</h3>
      ${chars.length >= 2 ? `
        <form id="bond-form" style="display:flex;flex-direction:column;gap:6px;margin-bottom:10px">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
            <select id="bb-thrall" title="Esclavo / Vinculado">
              ${chars.map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("")}
            </select>
            <select id="bb-regnant" title="Regente / Amo">
              ${chars.map((c, i) => `<option value="${c.id}" ${i === 1 ? "selected" : ""}>${escapeHtml(c.name)}</option>`).join("")}
            </select>
          </div>
          <div style="display:flex;gap:6px;align-items:center">
            <select id="bb-level" style="width:92px">
              <option value="1">Nivel 1</option>
              <option value="2">Nivel 2</option>
              <option value="3">Nivel 3</option>
            </select>
            <input id="bb-date" type="date" style="flex:1" title="Fecha último sorbo" />
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center">
            <label class="checkbox-row" style="font-size:0.76rem"><input type="checkbox" id="bb-secret" checked /><span>Secreto</span></label>
            <button type="submit" class="btn btn-xs btn-crimson">+ Añadir vínculo</button>
          </div>
        </form>` : ""}
      <div style="max-height:180px;overflow-y:auto">
        ${bonds.map((b) => {
          const thr = charMap.get(b.thrall_id);
          const reg = charMap.get(b.regnant_id);
          if (!thr || !reg) return "";
          return `
            <div style="padding:5px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:0.78rem">
              <div>
                <strong>${escapeHtml(thr.name)}</strong> → <strong>${escapeHtml(reg.name)}</strong>
                <span class="badge badge-crimson mono">Nv.${b.bond_level}</span>
                ${b.last_sip_date ? `<span class="muted mono">${escapeHtml(b.last_sip_date)}</span>` : ""}
              </div>
              <button class="icon-btn" data-del-bond="${b.id}" style="width:22px;height:22px;font-size:0.72rem">✕</button>
            </div>`;
        }).join("") || `<div class="muted" style="font-size:0.76rem">Sin vínculos de sangre registrados.</div>`}
      </div>
    </div>`;

  container.innerHTML = `
    <div class="view-header">
      <div>
        <h1>Mapa de Relaciones, Linajes y Corte</h1>
        <div class="view-header-sub">Arrastra nodos para recolocar · doble clic abre la hoja · incluye Vínculos de Sangre (1–3) y cargos de la Corte.</div>
      </div>
      <div class="dice-mode-tabs" style="margin:0">
        <button class="dice-tab ${graphMode === "all" ? "active" : ""}" data-gmode="all">Todos</button>
        <button class="dice-tab ${graphMode === "lineage" ? "active" : ""}" data-gmode="lineage">Linajes</button>
        <button class="dice-tab ${graphMode === "tree" ? "active" : ""}" data-gmode="tree">🌳 Árbol Gen.</button>
        <button class="dice-tab ${graphMode === "bonds" ? "active" : ""}" data-gmode="bonds">Vínculos de Sangre</button>
        <button class="dice-tab ${graphMode === "court" ? "active" : ""}" data-gmode="court">Organigrama Corte</button>
      </div>
    </div>

    <div class="relations-layout">
      <div class="graph-panel">
        <div class="graph-toolbar">
          <div class="badges">
            <span class="badge badge-gold">● PJ</span>
            <span class="badge badge-violet">● PNJ</span>
            <span class="badge badge-crimson">● Antagonista</span>
            <span class="muted" style="font-size:0.76rem">Discontinua = secreto</span>
          </div>
          ${graphMode !== "court" && graphMode !== "tree" ? `<button class="btn btn-sm" id="btn-auto-layout">◎ Distribuir en círculo</button>` : ""}
        </div>

        ${graphMode === "court" ? courtHtml : graphMode === "tree" ? renderGenealogyTreeSvg(chars, allRels) : `
          <svg id="relations-svg" viewBox="${-viewW / 2} ${-viewH / 2} ${viewW} ${viewH}" role="img" aria-label="Grafo de relaciones">
            <defs>${markerDefs}${portraitClips}</defs>
            <g id="edges-layer">${edgesSvg}</g>
            <g id="nodes-layer">${nodesSvg}</g>
          </svg>
          <div class="legend-row">${legendHtml}</div>`}
      </div>

      <aside class="card" style="display:flex;flex-direction:column;gap:14px">
        <div>
          <h2 style="margin-bottom:8px">${editingRel ? "Editar relación" : "Nueva relación"}</h2>
          ${chars.length < 2
            ? `<p class="muted">Necesitas al menos 2 personajes para crear vínculos.</p>`
            : `
            <form id="rel-form" style="display:flex;flex-direction:column;gap:8px">
              <div class="field">
                <label for="r-src">Origen</label>
                <select id="r-src">
                  ${chars.map((c) => `<option value="${c.id}" ${editingRel?.source_id === c.id ? "selected" : ""}>${escapeHtml(c.name)}</option>`).join("")}
                </select>
              </div>
              <div class="field">
                <label for="r-tgt">Destino</label>
                <select id="r-tgt">
                  ${chars.map((c, idx) => `<option value="${c.id}" ${(editingRel ? editingRel.target_id === c.id : idx === 1) ? "selected" : ""}>${escapeHtml(c.name)}</option>`).join("")}
                </select>
              </div>
              <div class="field">
                <label for="r-type">Tipo de vínculo</label>
                <select id="r-type">
                  ${RELATION_TYPES.map((t) => `<option value="${t}" ${editingRel?.rel_type === t ? "selected" : ""}>${t}</option>`).join("")}
                </select>
              </div>
              <div class="field">
                <label for="r-label">Etiqueta breve</label>
                <input id="r-label" value="${escapeHtml(editingRel?.label || "")}" placeholder="Ej: Deuda Mayor, Traición..." />
              </div>
              <div class="field">
                <label for="r-str">Intensidad (1–5)</label>
                <input id="r-str" type="range" min="1" max="5" value="${editingRel?.strength || 2}" />
              </div>
              <label class="checkbox-row">
                <input type="checkbox" id="r-bi" ${(editingRel ? editingRel.bidirectional : true) ? "checked" : ""} />
                <span>Relación bidireccional</span>
              </label>
              <label class="checkbox-row">
                <input type="checkbox" id="r-sec" ${editingRel?.is_secret ? "checked" : ""} />
                <span>Vínculo secreto (oculto en Modo Pantalla)</span>
              </label>
              <div class="field">
                <label for="r-notes">Notas</label>
                <textarea id="r-notes" rows="2">${escapeHtml(editingRel?.notes || "")}</textarea>
              </div>
              <div style="display:flex;gap:8px;justify-content:flex-end">
                ${editingRel ? `<button type="button" class="btn btn-sm" id="btn-cancel-rel">Cancelar</button>` : ""}
                <button type="submit" class="btn btn-sm btn-crimson">${editingRel ? "Guardar" : "+ Añadir vínculo"}</button>
              </div>
            </form>`}
        </div>

        <div class="divider"></div>
        <div>
          <h3 style="margin-bottom:6px">Vínculos (${rels.length})</h3>
          <div style="max-height:240px;overflow-y:auto">${relListHtml}</div>
        </div>
        ${bondsPanelHtml}
      </aside>
    </div>
  `;

  container.querySelectorAll("[data-gmode]").forEach((btn) => {
    btn.addEventListener("click", () => { graphMode = btn.dataset.gmode; renderRelationsView(container, ctx); });
  });
  container.querySelectorAll("[data-open-court-sheet]").forEach((btn) => {
    btn.addEventListener("click", () => openCharacterSheetModal(ctx, Number(btn.dataset.openCourtSheet)));
  });
  container.querySelectorAll("[data-tree-char]").forEach((el) => {
    el.addEventListener("click", () => openCharacterSheetModal(ctx, Number(el.dataset.treeChar)));
  });
  container.querySelectorAll("[data-court-id]").forEach((inp) => {
    inp.addEventListener("change", async () => {
      try {
        const up = await ctx.api.patchTraits(Number(inp.dataset.courtId), { court_title: inp.value.trim() });
        const idx = ctx.state.overview.characters.findIndex((c) => c.id === up.id);
        if (idx >= 0) ctx.state.overview.characters[idx] = up;
        ctx.showToast("Cargo de corte guardado.", "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });

  container.querySelector("#bond-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await ctx.api.createBloodBond(ctx.state.activeChronicleId, {
        thrall_id: Number(container.querySelector("#bb-thrall").value),
        regnant_id: Number(container.querySelector("#bb-regnant").value),
        bond_level: Number(container.querySelector("#bb-level").value) || 1,
        last_sip_date: container.querySelector("#bb-date").value,
        is_secret: container.querySelector("#bb-secret").checked,
      });
      await ctx.reloadOverview();
      renderRelationsView(container, ctx);
      ctx.showToast("Vínculo de sangre registrado.", "success");
    } catch (err) {
      ctx.showToast(err.message, "error");
    }
  });
  container.querySelectorAll("[data-del-bond]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await ctx.api.deleteBloodBond(Number(btn.dataset.delBond));
        await ctx.reloadOverview();
        renderRelationsView(container, ctx);
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });

  // Drag & drop de nodos SVG
  const svg = container.querySelector("#relations-svg");
  let dragging = null;

  const clientToSvg = (clientX, clientY) => {
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    return pt.matrixTransform(svg.getScreenCTM().inverse());
  };

  if (svg) {
  svg.querySelectorAll(".rel-node").forEach((nodeEl) => {
    nodeEl.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      const charId = Number(nodeEl.dataset.nodeId);
      const ch = charMap.get(charId);
      if (!ch) return;
      const p = clientToSvg(ev.clientX, ev.clientY);
      dragging = {
        charId,
        el: nodeEl,
        offsetX: (ch.graph_x || 0) - p.x,
        offsetY: (ch.graph_y || 0) - p.y,
        x: ch.graph_x || 0,
        y: ch.graph_y || 0,
      };
      nodeEl.setPointerCapture(ev.pointerId);
    });
    nodeEl.addEventListener("dblclick", () => {
      openCharacterSheetModal(ctx, Number(nodeEl.dataset.nodeId));
    });
  });

  svg.addEventListener("pointermove", (ev) => {
    if (!dragging) return;
    const p = clientToSvg(ev.clientX, ev.clientY);
    const nx = Math.max(-410, Math.min(410, p.x + dragging.offsetX));
    const ny = Math.max(-255, Math.min(245, p.y + dragging.offsetY));
    dragging.x = nx;
    dragging.y = ny;
    dragging.el.setAttribute("transform", `translate(${nx}, ${ny})`);

    const ch = charMap.get(dragging.charId);
    if (ch) {
      ch.graph_x = nx;
      ch.graph_y = ny;
    }

    // Actualizar aristas conectadas en vivo
    svg.querySelectorAll("[data-edge-id]").forEach((g) => {
      const rel = rels.find((r) => r.id === Number(g.dataset.edgeId));
      if (!rel || (rel.source_id !== dragging.charId && rel.target_id !== dragging.charId)) return;
      const s = charMap.get(rel.source_id);
      const t = charMap.get(rel.target_id);
      const line = g.querySelector("line");
      const text = g.querySelector("text");
      line.setAttribute("x1", s.graph_x || 0);
      line.setAttribute("y1", s.graph_y || 0);
      line.setAttribute("x2", t.graph_x || 0);
      line.setAttribute("y2", t.graph_y || 0);
      text.setAttribute("x", ((s.graph_x || 0) + (t.graph_x || 0)) / 2);
      text.setAttribute("y", ((s.graph_y || 0) + (t.graph_y || 0)) / 2 - 6);
    });
  });

  const endDrag = async () => {
    if (!dragging) return;
    const { charId, x, y } = dragging;
    dragging = null;
    try {
      await ctx.api.patchPosition(charId, Math.round(x * 10) / 10, Math.round(y * 10) / 10);
    } catch (err) {
      ctx.showToast(`No se pudo guardar posición: ${err.message}`, "error");
    }
  };
  svg.addEventListener("pointerup", endDrag);
  svg.addEventListener("pointercancel", endDrag);

  // Clic en arista para editar
  svg.querySelectorAll("[data-edge-id]").forEach((g) => {
    g.addEventListener("click", () => {
      editingRelId = Number(g.dataset.edgeId);
      renderRelationsView(container, ctx);
    });
  });
  }

  // Auto-distribución circular
  container.querySelector("#btn-auto-layout")?.addEventListener("click", async () => {
    if (chars.length === 0) return;
    const rx = Math.min(310, 140 + chars.length * 18);
    const ry = Math.min(200, 110 + chars.length * 10);
    try {
      await Promise.all(chars.map((c, idx) => {
        const angle = (idx / chars.length) * Math.PI * 2 - Math.PI / 2;
        const x = Math.round(Math.cos(angle) * rx);
        const y = Math.round(Math.sin(angle) * ry);
        c.graph_x = x;
        c.graph_y = y;
        return ctx.api.patchPosition(c.id, x, y);
      }));
      renderRelationsView(container, ctx);
      ctx.showToast("Nodos distribuidos en círculo.", "success");
    } catch (err) {
      ctx.showToast(err.message, "error");
    }
  });

  // Formulario de relación
  container.querySelector("#btn-cancel-rel")?.addEventListener("click", () => {
    editingRelId = null;
    renderRelationsView(container, ctx);
  });

  container.querySelector("#rel-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      source_id: Number(container.querySelector("#r-src").value),
      target_id: Number(container.querySelector("#r-tgt").value),
      rel_type: container.querySelector("#r-type").value,
      label: container.querySelector("#r-label").value.trim(),
      strength: Number(container.querySelector("#r-str").value) || 2,
      bidirectional: container.querySelector("#r-bi").checked,
      is_secret: container.querySelector("#r-sec").checked,
      notes: container.querySelector("#r-notes").value.trim(),
    };
    try {
      if (editingRel) {
        await ctx.api.updateRelationship(editingRel.id, payload);
        ctx.showToast("Relación actualizada.", "success");
      } else {
        await ctx.api.createRelationship(ctx.state.activeChronicleId, payload);
        ctx.showToast("Relación creada.", "success");
      }
      editingRelId = null;
      await ctx.reloadOverview();
      renderRelationsView(container, ctx);
    } catch (err) {
      ctx.showToast(err.message, "error");
    }
  });

  container.querySelectorAll("[data-edit-rel]").forEach((btn) => {
    btn.addEventListener("click", () => {
      editingRelId = Number(btn.dataset.editRel);
      renderRelationsView(container, ctx);
    });
  });

  container.querySelectorAll("[data-del-rel]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = Number(btn.dataset.delRel);
      if (!confirm("¿Eliminar este vínculo?")) return;
      try {
        await ctx.api.deleteRelationship(id);
        if (editingRelId === id) editingRelId = null;
        await ctx.reloadOverview();
        renderRelationsView(container, ctx);
        ctx.showToast("Relación eliminada.", "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });
}

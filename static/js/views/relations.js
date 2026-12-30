// Vista: Mapa de Relaciones interactivo en SVG (nodos arrastrables + CRUD)

import { getCharacters, getRelationships } from "../state.js";
import {
  RELATION_TYPES,
  RELATION_COLORS,
  escapeHtml,
  roleLabel,
} from "../utils.js";
import { openCharacterSheetModal } from "./sheet.js";

let editingRelId = null;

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

export function renderRelationsView(container, ctx) {
  const chars = getCharacters();
  const rels = getRelationships();
  const charMap = new Map(chars.map((c) => [c.id, c]));

  const viewW = 900;
  const viewH = 580;

  const markerDefs = Object.entries(RELATION_COLORS).map(([type, color], i) => `
    <marker id="arrow-${i}" markerWidth="8" markerHeight="8" refX="30" refY="4" orient="auto">
      <path d="M0,1 L7,4 L0,7 Z" fill="${color}" />
    </marker>`).join("");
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
  }).join("");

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

  container.innerHTML = `
    <div class="view-header">
      <div>
        <h1>Mapa de Relaciones</h1>
        <div class="view-header-sub">Arrastra cualquier nodo para recolocarlo; su posición se guarda automáticamente.</div>
      </div>
    </div>

    <div class="relations-layout">
      <div class="graph-panel">
        <div class="graph-toolbar">
          <div class="badges">
            <span class="badge badge-gold">● PJ</span>
            <span class="badge badge-violet">● PNJ</span>
            <span class="badge badge-crimson">● Antagonista</span>
            <span class="muted" style="font-size:0.76rem">Línea discontinua = vínculo secreto</span>
          </div>
          <button class="btn btn-sm" id="btn-auto-layout">◎ Distribuir en círculo</button>
        </div>

        <svg id="relations-svg" viewBox="${-viewW / 2} ${-viewH / 2} ${viewW} ${viewH}" role="img" aria-label="Grafo de relaciones">
          <defs>${markerDefs}${portraitClips}</defs>
          <g id="edges-layer">${edgesSvg}</g>
          <g id="nodes-layer">${nodesSvg}</g>
        </svg>

        <div class="legend-row">${legendHtml}</div>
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
          <div style="max-height:300px;overflow-y:auto">${relListHtml}</div>
        </div>
      </aside>
    </div>
  `;

  // Drag & drop de nodos SVG
  const svg = container.querySelector("#relations-svg");
  let dragging = null;

  const clientToSvg = (clientX, clientY) => {
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    return pt.matrixTransform(svg.getScreenCTM().inverse());
  };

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

  // Auto-distribución circular
  container.querySelector("#btn-auto-layout").addEventListener("click", async () => {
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

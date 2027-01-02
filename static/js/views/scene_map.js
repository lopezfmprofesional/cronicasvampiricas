// Vista: Mapa de Escenas interactivo en SVG (flujo no lineal, ramificaciones y transiciones)

import { getStories, getSessions, getScenes, getSceneLinks, getKeyPoints } from "../state.js";
import {
  SCENE_STATUSES,
  SCENE_LINK_TYPES,
  SCENE_LINK_COLORS,
  escapeHtml,
  statusBadgeClass,
} from "../utils.js";
import { openSceneModal } from "./scenes.js";
import { exportScenesMarkdown, exportScenesMermaid } from "../md_io.js";
import { downloadTextFile, slugFilename } from "../export_md.js";

const CARD_W = 176;
const CARD_H = 72;
const VIEW_W = 960;
const VIEW_H = 600;

let editingLinkId = null;
let connectMode = false;
let connectSourceId = null;
let mapFilter = { storyId: "", sessionId: "", status: "" };
let cam = { x: 0, y: 0, zoom: 1 };

function truncate(str, maxLen) {
  const s = String(str || "").trim();
  if (s.length <= maxLen) return s;
  return `${s.slice(0, Math.max(1, maxLen - 1))}…`;
}

function statusColor(status) {
  if (status === "En curso") return "#34d399";
  if (status === "Completada") return "#c8a055";
  if (status === "Descartada") return "#6b7280";
  return "#94a3b8";
}

function rectBorderPoint(cx, cy, tx, ty, hw, hh) {
  const dx = tx - cx;
  const dy = ty - cy;
  if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
    return { x: cx + hw, y: cy };
  }
  const sx = Math.abs(dx) > 0.001 ? hw / Math.abs(dx) : Infinity;
  const sy = Math.abs(dy) > 0.001 ? hh / Math.abs(dy) : Infinity;
  const scale = Math.min(sx, sy);
  return { x: cx + dx * scale, y: cy + dy * scale };
}

function computeEdgeGeometry(link, src, tgt, pairMeta) {
  const sx = Number(src.graph_x) || 0;
  const sy = Number(src.graph_y) || 0;
  const tx = Number(tgt.graph_x) || 0;
  const ty = Number(tgt.graph_y) || 0;

  const minId = Math.min(src.id, tgt.id);
  const canonicalFrom = minId === src.id ? { x: sx, y: sy } : { x: tx, y: ty };
  const canonicalTo = minId === src.id ? { x: tx, y: ty } : { x: sx, y: sy };
  const cdx = canonicalTo.x - canonicalFrom.x;
  const cdy = canonicalTo.y - canonicalFrom.y;
  const clen = Math.hypot(cdx, cdy) || 1;
  const nx = -cdy / clen;
  const ny = cdx / clen;

  const offset = pairMeta.total > 1 ? (pairMeta.index - (pairMeta.total - 1) / 2) * 44 : 0;
  const mx = (sx + tx) / 2 + nx * offset;
  const my = (sy + ty) / 2 + ny * offset;

  const hw = CARD_W / 2 + 4;
  const hh = CARD_H / 2 + 4;
  const start = rectBorderPoint(sx, sy, offset ? mx : tx, offset ? my : ty, hw, hh);
  const end = rectBorderPoint(tx, ty, offset ? mx : sx, offset ? my : sy, hw, hh);

  // Punto medio real sobre la curva cuadrática de Bézier
  const lx = 0.25 * start.x + 0.5 * mx + 0.25 * end.x;
  const ly = 0.25 * start.y + 0.5 * my + 0.25 * end.y - 6;

  return {
    d: `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`,
    lx,
    ly,
  };
}

function buildPairLookup(links) {
  const groups = new Map();
  for (const l of links) {
    const key = `${Math.min(l.source_id, l.target_id)}:${Math.max(l.source_id, l.target_id)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(l.id);
  }
  const meta = new Map();
  for (const ids of groups.values()) {
    ids.forEach((id, index) => {
      meta.set(id, { index, total: ids.length });
    });
  }
  return meta;
}

function computeFlowLayout(scenes, links) {
  const sorted = [...scenes].sort(
    (a, b) => (a.session_number || 1) - (b.session_number || 1) || (a.scene_order || 1) - (b.scene_order || 1) || a.id - b.id,
  );
  const ids = new Set(sorted.map((s) => s.id));
  const outgoing = new Map();
  const inDegree = new Map();
  for (const s of sorted) {
    outgoing.set(s.id, []);
    inDegree.set(s.id, 0);
  }
  for (const l of links) {
    if (!ids.has(l.source_id) || !ids.has(l.target_id) || l.source_id === l.target_id) continue;
    outgoing.get(l.source_id).push(l.target_id);
    inDegree.set(l.target_id, (inDegree.get(l.target_id) || 0) + 1);
  }

  const layer = new Map();
  const roots = sorted.filter((s) => (inDegree.get(s.id) || 0) === 0).map((s) => s.id);
  const queue = roots.map((id) => ({ id, depth: 0 }));
  const visited = new Set();

  while (queue.length) {
    const { id, depth } = queue.shift();
    if (visited.has(id)) continue;
    visited.add(id);
    layer.set(id, depth);
    for (const nextId of outgoing.get(id) || []) {
      if (!visited.has(nextId)) {
        queue.push({ id: nextId, depth: depth + 1 });
      }
    }
  }

  // Escenas en ciclos o desconectadas
  for (const s of sorted) {
    if (!layer.has(s.id)) {
      const fallbackDepth = Math.max(0, (s.session_number || 1) - 1);
      layer.set(s.id, fallbackDepth);
    }
  }

  const columns = new Map();
  for (const s of sorted) {
    const d = layer.get(s.id) || 0;
    if (!columns.has(d)) columns.set(d, []);
    columns.get(d).push(s);
  }

  const orderedCols = [...columns.keys()].sort((a, b) => a - b);
  const xStep = 240;
  const yStep = 116;
  const startX = -((orderedCols.length - 1) * xStep) / 2;
  const positions = new Map();

  orderedCols.forEach((colKey, colIdx) => {
    const colScenes = columns.get(colKey);
    const startY = -((colScenes.length - 1) * yStep) / 2;
    colScenes.forEach((sc, rowIdx) => {
      positions.set(sc.id, {
        x: Math.round((startX + colIdx * xStep) * 10) / 10,
        y: Math.round((startY + rowIdx * yStep) * 10) / 10,
      });
    });
  });

  return positions;
}

function computeSessionLayout(scenes) {
  const bySess = new Map();
  for (const s of scenes) {
    const num = Number(s.session_number) || 1;
    if (!bySess.has(num)) bySess.set(num, []);
    bySess.get(num).push(s);
  }
  const sessNums = [...bySess.keys()].sort((a, b) => a - b);
  const xStep = 230;
  const yStep = 110;
  const startX = -((sessNums.length - 1) * xStep) / 2;
  const positions = new Map();

  sessNums.forEach((snum, colIdx) => {
    const list = bySess.get(snum).sort((a, b) => (a.scene_order || 1) - (b.scene_order || 1) || a.id - b.id);
    const startY = -((list.length - 1) * yStep) / 2;
    list.forEach((sc, rowIdx) => {
      positions.set(sc.id, {
        x: Math.round((startX + colIdx * xStep) * 10) / 10,
        y: Math.round((startY + rowIdx * yStep) * 10) / 10,
      });
    });
  });

  return positions;
}

function viewBoxString() {
  const w = VIEW_W / cam.zoom;
  const h = VIEW_H / cam.zoom;
  return `${(cam.x - w / 2).toFixed(1)} ${(cam.y - h / 2).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`;
}

function fitCameraToScenes(scenes) {
  if (!scenes.length) {
    cam = { x: 0, y: 0, zoom: 1 };
    return;
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const s of scenes) {
    const x = Number(s.graph_x) || 0;
    const y = Number(s.graph_y) || 0;
    minX = Math.min(minX, x - CARD_W / 2);
    maxX = Math.max(maxX, x + CARD_W / 2);
    minY = Math.min(minY, y - CARD_H / 2);
    maxY = Math.max(maxY, y + CARD_H / 2);
  }
  const pad = 70;
  const contentW = Math.max(200, maxX - minX + pad * 2);
  const contentH = Math.max(160, maxY - minY + pad * 2);
  cam.x = (minX + maxX) / 2;
  cam.y = (minY + maxY) / 2;
  cam.zoom = Math.max(0.4, Math.min(1.35, Math.min(VIEW_W / contentW, VIEW_H / contentH)));
}

export function renderSceneMapView(container, ctx) {
  const allStories = getStories();
  const allSessions = getSessions();
  const allScenes = getScenes();
  const allLinks = getSceneLinks();
  const allKps = getKeyPoints();

  const kpCountByScene = new Map();
  for (const kp of allKps) {
    if (!kp.scene_id) continue;
    kpCountByScene.set(kp.scene_id, (kpCountByScene.get(kp.scene_id) || 0) + 1);
  }

  const storyMap = new Map(allStories.map((st) => [st.id, st]));
  const sessionMap = new Map(allSessions.map((s) => [s.id, s]));

  // Filtrado de escenas visibles en el lienzo
  const visibleScenes = allScenes.filter((sc) => {
    if (mapFilter.status && sc.status !== mapFilter.status) return false;
    if (mapFilter.sessionId) {
      const targetSess = sessionMap.get(Number(mapFilter.sessionId));
      const match = targetSess
        ? (sc.session_id ? sc.session_id === targetSess.id : sc.session_number === targetSess.session_number)
        : String(sc.session_id) === mapFilter.sessionId;
      if (!match) return false;
    }
    if (mapFilter.storyId) {
      const inStory = allSessions.some(
        (s) => String(s.story_id) === mapFilter.storyId
          && (sc.session_id ? sc.session_id === s.id : sc.session_number === s.session_number),
      );
      if (!inStory) return false;
    }
    return true;
  }).sort(
    (a, b) => (a.session_number || 1) - (b.session_number || 1) || (a.scene_order || 1) - (b.scene_order || 1) || a.id - b.id,
  );

  // Si todas las escenas están apiladas en (0,0) (BD migrada), calcular una disposición en memoria
  const allAtOrigin = visibleScenes.length > 1
    && visibleScenes.every((s) => Math.abs(Number(s.graph_x) || 0) < 0.5 && Math.abs(Number(s.graph_y) || 0) < 0.5);
  if (allAtOrigin) {
    const autoPos = computeFlowLayout(visibleScenes, allLinks);
    for (const s of visibleScenes) {
      const pos = autoPos.get(s.id);
      if (pos) {
        s.graph_x = pos.x;
        s.graph_y = pos.y;
      }
    }
  }

  const sceneMap = new Map(visibleScenes.map((s) => [s.id, s]));
  const visibleLinks = allLinks.filter((l) => sceneMap.has(l.source_id) && sceneMap.has(l.target_id));
  const pairLookup = buildPairLookup(visibleLinks);

  if (connectSourceId && !sceneMap.has(connectSourceId)) connectSourceId = null;

  const markerDefs = Object.entries(SCENE_LINK_COLORS).map(([type, color], i) => `
    <marker id="sc-arrow-${i}" markerWidth="9" markerHeight="8" refX="8" refY="4" orient="auto">
      <path d="M0,0.8 L8,4 L0,7.2 Z" fill="${color}" />
    </marker>
    <marker id="sc-arrow-start-${i}" markerWidth="9" markerHeight="8" refX="1" refY="4" orient="auto">
      <path d="M8,0.8 L0,4 L8,7.2 Z" fill="${color}" />
    </marker>`).join("");

  const markerIdxByType = {};
  Object.keys(SCENE_LINK_COLORS).forEach((t, i) => { markerIdxByType[t] = i; });

  const edgesSvg = visibleLinks.map((l) => {
    const src = sceneMap.get(l.source_id);
    const tgt = sceneMap.get(l.target_id);
    if (!src || !tgt) return "";
    const geom = computeEdgeGeometry(l, src, tgt, pairLookup.get(l.id) || { index: 0, total: 1 });
    const color = SCENE_LINK_COLORS[l.link_type] || "#c8a055";
    const mIdx = markerIdxByType[l.link_type] ?? 0;
    const isEditing = editingLinkId === l.id;
    const dash = l.is_secret ? 'stroke-dasharray="6,5"' : "";
    const markerStart = l.bidirectional ? `marker-start="url(#sc-arrow-start-${mIdx})"` : "";
    const markerEnd = `marker-end="url(#sc-arrow-${mIdx})"`;
    const rawLabel = l.label || l.condition_text || l.link_type;
    const fullTip = [l.link_type, l.label, l.condition_text, l.notes].filter(Boolean).join(" · ");

    return `
      <g class="scene-edge-group ${isEditing ? "is-selected" : ""}" data-slink-id="${l.id}">
        <title>${escapeHtml(fullTip)} (clic para editar)</title>
        <path class="scene-edge-hit" d="${geom.d}" fill="none" stroke="transparent" stroke-width="16" />
        <path class="scene-edge-path" d="${geom.d}" fill="none" stroke="${color}"
              stroke-width="${isEditing ? 3.2 : 2.1}" stroke-opacity="${isEditing ? 1 : 0.88}"
              ${dash} ${markerStart} ${markerEnd} />
        <text class="scene-edge-label" x="${geom.lx.toFixed(1)}" y="${geom.ly.toFixed(1)}">${escapeHtml(truncate(rawLabel, 26))}</text>
      </g>`;
  }).join("");

  const nodesSvg = visibleScenes.map((sc) => {
    const x = Number(sc.graph_x) || 0;
    const y = Number(sc.graph_y) || 0;
    const accent = statusColor(sc.status);
    const kpCount = kpCountByScene.get(sc.id) || 0;
    const isConnSrc = connectSourceId === sc.id;
    const topMeta = `S${sc.session_number || 1} · #${sc.scene_order || 1} · ${truncate(sc.scene_type || "Escena", 12)}`;
    const bottomMeta = sc.location ? `⌖ ${truncate(sc.location, 18)}` : sc.status;
    const dash = sc.status === "Descartada" ? 'stroke-dasharray="5,4"' : sc.is_secret ? 'stroke-dasharray="4,3"' : "";
    const strokeCol = isConnSrc ? "#f43f5e" : accent;

    return `
      <g class="scene-node-g ${isConnSrc ? "is-connect-src" : ""}" data-scene-node="${sc.id}" transform="translate(${x}, ${y})">
        <title>${escapeHtml(sc.title)} — ${escapeHtml(sc.status)}${sc.location ? ` · ${escapeHtml(sc.location)}` : ""} (arrastra para mover · doble clic para editar · Shift+clic para conectar)</title>
        <rect class="scene-node-card" x="${-CARD_W / 2}" y="${-CARD_H / 2}" width="${CARD_W}" height="${CARD_H}" rx="10"
              stroke="${strokeCol}" stroke-width="${isConnSrc ? 2.8 : 1.7}" ${dash} />
        <rect x="${-CARD_W / 2}" y="${-CARD_H / 2}" width="6" height="${CARD_H}" rx="3" fill="${accent}" />
        <text class="scene-node-meta" x="${-CARD_W / 2 + 14}" y="${-CARD_H / 2 + 18}">${escapeHtml(topMeta)}</text>
        ${sc.is_secret ? `<text class="scene-node-secret" x="${CARD_W / 2 - 12}" y="${-CARD_H / 2 + 18}" text-anchor="end">🔒</text>` : ""}
        <text class="scene-node-title" x="${-CARD_W / 2 + 14}" y="2">${escapeHtml(truncate(sc.title, 22))}</text>
        <text class="scene-node-sub" x="${-CARD_W / 2 + 14}" y="${CARD_H / 2 - 12}">${escapeHtml(bottomMeta)}</text>
        ${kpCount ? `<text class="scene-node-kp" x="${CARD_W / 2 - 10}" y="${CARD_H / 2 - 12}" text-anchor="end">✦ ${kpCount}</text>` : ""}
      </g>`;
  }).join("");

  const editingLink = editingLinkId ? allLinks.find((l) => l.id === editingLinkId) : null;

  const legendHtml = Object.entries(SCENE_LINK_COLORS).map(([t, color]) => `
    <span class="legend-item"><span class="legend-swatch" style="background:${color}"></span>${escapeHtml(t)}</span>`).join("");

  const linkListHtml = visibleLinks.length
    ? visibleLinks.map((l) => {
        const s = sceneMap.get(l.source_id);
        const t = sceneMap.get(l.target_id);
        if (!s || !t) return "";
        const col = SCENE_LINK_COLORS[l.link_type] || "#c8a055";
        return `
          <div class="scene-link-row ${editingLinkId === l.id ? "is-selected" : ""}">
            <div style="min-width:0">
              <div style="font-size:0.82rem;font-weight:600">
                ${escapeHtml(truncate(s.title, 20))} ${l.bidirectional ? "↔" : "→"} ${escapeHtml(truncate(t.title, 20))}
              </div>
              <div class="badges" style="margin-top:3px">
                <span class="badge" style="border-color:${col};color:${col}">${escapeHtml(l.link_type)}</span>
                ${l.label ? `<span class="badge">${escapeHtml(l.label)}</span>` : ""}
                ${l.condition_text ? `<span class="badge">Si: ${escapeHtml(l.condition_text)}</span>` : ""}
                ${l.is_secret ? `<span class="badge badge-secret">Oculta</span>` : ""}
              </div>
              ${l.notes ? `<div class="muted" style="font-size:0.74rem;margin-top:2px">${escapeHtml(l.notes)}</div>` : ""}
            </div>
            <div class="card-actions">
              <button type="button" class="icon-btn" data-edit-slink="${l.id}" title="Editar transición">✎</button>
              <button type="button" class="icon-btn" data-del-slink="${l.id}" title="Eliminar transición">🗑</button>
            </div>
          </div>`;
      }).join("")
    : `<div class="muted" style="font-size:0.82rem">Aún no hay transiciones trazadas entre las escenas visibles.</div>`;

  container.innerHTML = `
    <div class="view-header">
      <div>
        <h1>Mapa de Escenas</h1>
        <div class="view-header-sub">
          Diagrama no lineal de secuencia y bifurcaciones · arrastra tarjetas · doble clic edita la escena · rueda hace zoom · <strong>Shift+clic</strong> conecta.
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn btn-sm btn-gold" id="btn-smap-live" title="Abrir Director de Escena en vivo">🎬 Dirigir</button>
        <button type="button" class="btn btn-sm" id="btn-smap-mermaid" title="Copiar diagrama Mermaid (flowchart LR)">📋 Mermaid</button>
        <button type="button" class="btn btn-sm" id="btn-smap-export-md" title="Exportar escenas y conexiones en Markdown">📤 MD</button>
        <button type="button" class="btn btn-sm" id="btn-smap-to-list">← Vista lista</button>
        <button type="button" class="btn btn-crimson" id="btn-smap-new-scene">+ Nueva escena</button>
      </div>
    </div>

    <div class="toolbar">
      <select id="smf-story">
        <option value="">Todas las partidas</option>
        ${allStories.map((st) => `<option value="${st.id}" ${mapFilter.storyId === String(st.id) ? "selected" : ""}>Partida ${st.story_number}: ${escapeHtml(st.title)}</option>`).join("")}
      </select>
      <select id="smf-session">
        <option value="">Todas las sesiones</option>
        ${allSessions.map((sess) => {
          const st = sess.story_id ? storyMap.get(sess.story_id) : null;
          return `<option value="${sess.id}" ${mapFilter.sessionId === String(sess.id) ? "selected" : ""}>${st ? `P${st.story_number} · ` : ""}Sesión ${sess.session_number}: ${escapeHtml(sess.title)}</option>`;
        }).join("")}
      </select>
      <select id="smf-status">
        <option value="">Todos los estados</option>
        ${SCENE_STATUSES.map((st) => `<option value="${st}" ${mapFilter.status === st ? "selected" : ""}>${st}</option>`).join("")}
      </select>
      <button type="button" class="btn btn-sm btn-ghost" id="smf-clear">Limpiar</button>
    </div>

    <div class="relations-layout">
      <div class="graph-panel">
        <div class="graph-toolbar">
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
            <button type="button" class="btn btn-sm ${connectMode ? "btn-connect-active" : ""}" id="btn-smap-connect" title="Activa el modo para conectar escenas haciendo clic en origen y destino">
              🔗 ${connectMode ? (connectSourceId ? "Elige destino…" : "Elige origen…") : "Conectar clicando"}
            </button>
            <button type="button" class="btn btn-sm" id="btn-smap-layout-flow" title="Ordena de izquierda a derecha siguiendo las flechas">⇁ Ordenar flujo</button>
            <button type="button" class="btn btn-sm" id="btn-smap-layout-sess" title="Agrupa las escenas en columnas por sesión">⊞ Por sesiones</button>
          </div>
          <div style="display:flex;gap:4px;align-items:center">
            <button type="button" class="btn btn-xs" id="btn-smap-zoom-out" title="Alejar">−</button>
            <button type="button" class="btn btn-xs" id="btn-smap-zoom-reset" title="Restablecer zoom">${Math.round(cam.zoom * 100)}%</button>
            <button type="button" class="btn btn-xs" id="btn-smap-zoom-in" title="Acercar">+</button>
            <button type="button" class="btn btn-xs" id="btn-smap-fit" title="Encuadrar todas las escenas">⌖ Encuadrar</button>
          </div>
        </div>

        ${visibleScenes.length === 0
          ? `<div class="empty-state" style="margin:40px 20px">
               <h3>No hay escenas para mostrar</h3>
               <p>Crea una escena o limpia los filtros para ver el flujo.</p>
             </div>`
          : `<svg id="scene-map-svg" viewBox="${viewBoxString()}" role="img" aria-label="Mapa de escenas no lineal">
               <defs>${markerDefs}</defs>
               <g id="smap-edges-layer">${edgesSvg}</g>
               <g id="smap-nodes-layer">${nodesSvg}</g>
             </svg>`}
        <div class="legend-row">
          <span class="legend-item"><span class="legend-swatch" style="background:#94a3b8"></span>Planeada</span>
          <span class="legend-item"><span class="legend-swatch" style="background:#34d399"></span>En curso</span>
          <span class="legend-item"><span class="legend-swatch" style="background:#c8a055"></span>Completada</span>
          <span class="legend-item"><span class="legend-swatch" style="background:#6b7280"></span>Descartada</span>
          <span class="muted" style="font-size:0.72rem">|</span>
          ${legendHtml}
        </div>
      </div>

      <aside class="card" style="display:flex;flex-direction:column;gap:14px">
        <div>
          <h2 style="margin-bottom:8px">${editingLink ? "Editar transición" : "Nueva transición"}</h2>
          ${visibleScenes.length < 2
            ? `<p class="muted" style="font-size:0.84rem">Necesitas al menos 2 escenas visibles para trazar conexiones.</p>`
            : `
            <form id="slink-form" style="display:flex;flex-direction:column;gap:8px">
              <div class="field">
                <label for="sl-src">Escena origen</label>
                <select id="sl-src">
                  ${visibleScenes.map((s) => `<option value="${s.id}" ${editingLink?.source_id === s.id ? "selected" : ""}>S${s.session_number} #${s.scene_order || 1}: ${escapeHtml(s.title)}</option>`).join("")}
                </select>
              </div>
              <div class="field">
                <label for="sl-tgt">Escena destino</label>
                <select id="sl-tgt">
                  ${visibleScenes.map((s, idx) => `<option value="${s.id}" ${(editingLink ? editingLink.target_id === s.id : idx === 1) ? "selected" : ""}>S${s.session_number} #${s.scene_order || 1}: ${escapeHtml(s.title)}</option>`).join("")}
                </select>
              </div>
              <div class="field">
                <label for="sl-type">Tipo de transición</label>
                <select id="sl-type">
                  ${SCENE_LINK_TYPES.map((t) => `<option value="${t}" ${editingLink?.link_type === t ? "selected" : ""}>${t}</option>`).join("")}
                </select>
              </div>
              <div class="field">
                <label for="sl-label">Etiqueta breve</label>
                <input id="sl-label" value="${escapeHtml(editingLink?.label || "")}" placeholder="Ej: Si interrogan al guardia..." />
              </div>
              <div class="field">
                <label for="sl-cond">Condición / Detonante</label>
                <input id="sl-cond" value="${escapeHtml(editingLink?.condition_text || "")}" placeholder="Ej: Éxito en Investigación, Ruptura..." />
              </div>
              <label class="checkbox-row">
                <input type="checkbox" id="sl-bi" ${editingLink?.bidirectional ? "checked" : ""} />
                <span>Bidireccional (ida y vuelta)</span>
              </label>
              <label class="checkbox-row">
                <input type="checkbox" id="sl-sec" ${editingLink?.is_secret ? "checked" : ""} />
                <span>Oculta en Modo Pantalla</span>
              </label>
              <div class="field">
                <label for="sl-notes">Notas</label>
                <textarea id="sl-notes" rows="2">${escapeHtml(editingLink?.notes || "")}</textarea>
              </div>
              <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap">
                ${editingLink ? `<button type="button" class="btn btn-sm" id="btn-cancel-slink">Cancelar</button>` : ""}
                <button type="submit" class="btn btn-sm btn-crimson">${editingLink ? "Guardar" : "+ Añadir conexión"}</button>
              </div>
            </form>
            <button type="button" class="btn btn-xs btn-ghost" id="btn-smap-autolink" style="margin-top:8px;width:100%" title="Conecta secuencialmente las escenas visibles que no tengan flecha de salida">
              ⚡ Enlazar linealmente (base rápida)
            </button>`}
        </div>

        <div class="divider"></div>
        <div>
          <h3 style="margin-bottom:6px">Transiciones (${visibleLinks.length})</h3>
          <div style="max-height:280px;overflow-y:auto">${linkListHtml}</div>
        </div>
      </aside>
    </div>
  `;

  // Navegación, exportación y creación de escena
  container.querySelector("#btn-smap-live")?.addEventListener("click", () => ctx.navigate("live_scene"));
  container.querySelector("#btn-smap-mermaid")?.addEventListener("click", async () => {
    const mermaid = exportScenesMermaid(visibleScenes, visibleLinks, ctx.state.hideSecrets);
    try {
      await navigator.clipboard.writeText(mermaid);
      ctx.showToast("Diagrama Mermaid copiado al portapapeles.", "success");
    } catch {
      ctx.openModal("Diagrama Mermaid (flowchart LR)", `<textarea rows="14" class="mono" style="width:100%;font-size:0.8rem">${escapeHtml(mermaid)}</textarea>`);
    }
  });
  container.querySelector("#btn-smap-export-md")?.addEventListener("click", () => {
    if (!visibleScenes.length) {
      ctx.showToast("No hay escenas visibles para exportar.", "error");
      return;
    }
    const charMap = new Map((ctx.state.overview?.characters || []).map((c) => [c.id, c]));
    const md = exportScenesMarkdown(visibleScenes, charMap, ctx.state.hideSecrets, visibleLinks);
    downloadTextFile(`mapa-escenas-${slugFilename(ctx.state.overview?.chronicle?.title, "cronica")}.md`, md);
    ctx.showToast("Mapa de escenas exportado a Markdown.", "success");
  });
  container.querySelector("#btn-smap-to-list")?.addEventListener("click", () => ctx.navigate("scenes"));
  container.querySelector("#btn-smap-new-scene")?.addEventListener("click", () => {
    const defaultSess = mapFilter.sessionId ? Number(mapFilter.sessionId) : null;
    openSceneModal(ctx, null, defaultSess);
  });

  // Filtros
  container.querySelector("#smf-story").addEventListener("change", (e) => {
    mapFilter.storyId = e.target.value;
    renderSceneMapView(container, ctx);
  });
  container.querySelector("#smf-session").addEventListener("change", (e) => {
    mapFilter.sessionId = e.target.value;
    renderSceneMapView(container, ctx);
  });
  container.querySelector("#smf-status").addEventListener("change", (e) => {
    mapFilter.status = e.target.value;
    renderSceneMapView(container, ctx);
  });
  container.querySelector("#smf-clear").addEventListener("click", () => {
    mapFilter = { storyId: "", sessionId: "", status: "" };
    renderSceneMapView(container, ctx);
  });

  // Modo conectar clicando
  container.querySelector("#btn-smap-connect")?.addEventListener("click", () => {
    connectMode = !connectMode;
    connectSourceId = null;
    renderSceneMapView(container, ctx);
  });

  // Controles de zoom y encuadre
  const svg = container.querySelector("#scene-map-svg");
  const updateZoomUi = () => {
    if (svg) svg.setAttribute("viewBox", viewBoxString());
    const resetBtn = container.querySelector("#btn-smap-zoom-reset");
    if (resetBtn) resetBtn.textContent = `${Math.round(cam.zoom * 100)}%`;
  };
  container.querySelector("#btn-smap-zoom-in")?.addEventListener("click", () => {
    cam.zoom = Math.min(2.0, cam.zoom * 1.2);
    updateZoomUi();
  });
  container.querySelector("#btn-smap-zoom-out")?.addEventListener("click", () => {
    cam.zoom = Math.max(0.4, cam.zoom / 1.2);
    updateZoomUi();
  });
  container.querySelector("#btn-smap-zoom-reset")?.addEventListener("click", () => {
    cam = { x: 0, y: 0, zoom: 1 };
    updateZoomUi();
  });
  container.querySelector("#btn-smap-fit")?.addEventListener("click", () => {
    fitCameraToScenes(visibleScenes);
    updateZoomUi();
  });

  // Disposiciones automáticas (persistidas en SQLite)
  const applyLayoutAndPersist = async (posMap, label) => {
    if (!posMap.size) return;
    try {
      const updates = [];
      for (const sc of visibleScenes) {
        const pos = posMap.get(sc.id);
        if (!pos) continue;
        sc.graph_x = pos.x;
        sc.graph_y = pos.y;
        updates.push(ctx.api.patchScenePosition(sc.id, pos.x, pos.y));
      }
      await Promise.all(updates);
      fitCameraToScenes(visibleScenes);
      renderSceneMapView(container, ctx);
      ctx.showToast(label, "success");
    } catch (err) {
      ctx.showToast(`No se pudo guardar la disposición: ${err.message}`, "error");
    }
  };
  container.querySelector("#btn-smap-layout-flow")?.addEventListener("click", () => {
    applyLayoutAndPersist(computeFlowLayout(visibleScenes, visibleLinks), "Flujo de escenas organizado.");
  });
  container.querySelector("#btn-smap-layout-sess")?.addEventListener("click", () => {
    applyLayoutAndPersist(computeSessionLayout(visibleScenes), "Escenas ordenadas por sesión.");
  });

  // Enlace lineal rápido
  container.querySelector("#btn-smap-autolink")?.addEventListener("click", async () => {
    if (visibleScenes.length < 2) return;
    const hasOutgoing = new Set(visibleLinks.map((l) => l.source_id));
    let created = 0;
    try {
      for (let i = 0; i < visibleScenes.length - 1; i++) {
        const cur = visibleScenes[i];
        const next = visibleScenes[i + 1];
        if (hasOutgoing.has(cur.id)) continue;
        await ctx.api.createSceneLink(ctx.state.activeChronicleId, {
          source_id: cur.id,
          target_id: next.id,
          link_type: "Secuencia",
          label: "",
        });
        created += 1;
      }
      if (!created) {
        ctx.showToast("Todas las escenas ya tienen una flecha de salida.", "info");
        return;
      }
      await ctx.reloadOverview();
      renderSceneMapView(container, ctx);
      ctx.showToast(`Creada(s) ${created} conexión(es) secuencial(es).`, "success");
    } catch (err) {
      ctx.showToast(err.message, "error");
    }
  });

  // Formulario de creación / edición de transición
  container.querySelector("#btn-cancel-slink")?.addEventListener("click", () => {
    editingLinkId = null;
    renderSceneMapView(container, ctx);
  });
  container.querySelector("#slink-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      source_id: Number(container.querySelector("#sl-src").value),
      target_id: Number(container.querySelector("#sl-tgt").value),
      link_type: container.querySelector("#sl-type").value,
      label: container.querySelector("#sl-label").value.trim(),
      condition_text: container.querySelector("#sl-cond").value.trim(),
      bidirectional: container.querySelector("#sl-bi").checked,
      is_secret: container.querySelector("#sl-sec").checked,
      notes: container.querySelector("#sl-notes").value.trim(),
    };
    try {
      if (editingLinkId) {
        await ctx.api.updateSceneLink(editingLinkId, payload);
        ctx.showToast("Transición actualizada.", "success");
        editingLinkId = null;
      } else {
        await ctx.api.createSceneLink(ctx.state.activeChronicleId, payload);
        ctx.showToast("Transición creada.", "success");
      }
      await ctx.reloadOverview();
      renderSceneMapView(container, ctx);
    } catch (err) {
      ctx.showToast(err.message, "error");
    }
  });

  // Acciones de la lista lateral
  container.querySelectorAll("[data-edit-slink]").forEach((btn) => {
    btn.addEventListener("click", () => {
      editingLinkId = Number(btn.dataset.editSlink);
      renderSceneMapView(container, ctx);
    });
  });
  container.querySelectorAll("[data-del-slink]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = Number(btn.dataset.delSlink);
      try {
        await ctx.api.deleteSceneLink(id);
        if (editingLinkId === id) editingLinkId = null;
        await ctx.reloadOverview();
        renderSceneMapView(container, ctx);
        ctx.showToast("Transición eliminada.", "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });

  // Interacción SVG: arrastrar tarjetas, pan del lienzo, zoom con rueda, conectar clicando y clic en flecha
  if (svg) {
    const clientToSvg = (clientX, clientY) => {
      const ctm = svg.getScreenCTM();
      if (!ctm) return { x: 0, y: 0 };
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      return pt.matrixTransform(ctm.inverse());
    };

    const refreshConnectedEdges = (sceneId) => {
      svg.querySelectorAll("[data-slink-id]").forEach((g) => {
        const l = visibleLinks.find((item) => item.id === Number(g.dataset.slinkId));
        if (!l || (l.source_id !== sceneId && l.target_id !== sceneId)) return;
        const src = sceneMap.get(l.source_id);
        const tgt = sceneMap.get(l.target_id);
        if (!src || !tgt) return;
        const geom = computeEdgeGeometry(l, src, tgt, pairLookup.get(l.id) || { index: 0, total: 1 });
        g.querySelector(".scene-edge-hit")?.setAttribute("d", geom.d);
        g.querySelector(".scene-edge-path")?.setAttribute("d", geom.d);
        const txt = g.querySelector(".scene-edge-label");
        if (txt) {
          txt.setAttribute("x", geom.lx.toFixed(1));
          txt.setAttribute("y", geom.ly.toFixed(1));
        }
      });
    };

    const handleConnectClick = async (sceneId) => {
      if (!connectSourceId) {
        connectSourceId = sceneId;
        renderSceneMapView(container, ctx);
        return;
      }
      if (connectSourceId === sceneId) {
        connectSourceId = null;
        renderSceneMapView(container, ctx);
        return;
      }
      const selectedType = container.querySelector("#sl-type")?.value || "Secuencia";
      const srcId = connectSourceId;
      connectSourceId = null;
      try {
        await ctx.api.createSceneLink(ctx.state.activeChronicleId, {
          source_id: srcId,
          target_id: sceneId,
          link_type: selectedType,
          label: "",
        });
        await ctx.reloadOverview();
        renderSceneMapView(container, ctx);
        ctx.showToast(`Transición (${selectedType}) añadida.`, "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
        renderSceneMapView(container, ctx);
      }
    };

    let draggingNode = null;
    let panning = null;

    svg.querySelectorAll(".scene-node-g").forEach((nodeEl) => {
      nodeEl.addEventListener("pointerdown", (ev) => {
        if (ev.button !== 0) return;
        ev.stopPropagation();
        const sceneId = Number(nodeEl.dataset.sceneNode);
        if (connectMode || ev.shiftKey) {
          ev.preventDefault();
          handleConnectClick(sceneId);
          return;
        }
        const sc = sceneMap.get(sceneId);
        if (!sc) return;
        ev.preventDefault();
        const p = clientToSvg(ev.clientX, ev.clientY);
        const sx = Number(sc.graph_x) || 0;
        const sy = Number(sc.graph_y) || 0;
        draggingNode = {
          sceneId,
          el: nodeEl,
          startX: sx,
          startY: sy,
          offsetX: sx - p.x,
          offsetY: sy - p.y,
          x: sx,
          y: sy,
          moved: false,
        };
        nodeEl.setPointerCapture(ev.pointerId);
      });

      nodeEl.addEventListener("dblclick", (ev) => {
        ev.stopPropagation();
        const sc = sceneMap.get(Number(nodeEl.dataset.sceneNode));
        if (sc) openSceneModal(ctx, sc);
      });
    });

    svg.querySelectorAll("[data-slink-id]").forEach((edgeEl) => {
      edgeEl.addEventListener("pointerdown", (ev) => ev.stopPropagation());
      edgeEl.addEventListener("click", (ev) => {
        ev.stopPropagation();
        editingLinkId = Number(edgeEl.dataset.slinkId);
        renderSceneMapView(container, ctx);
      });
    });

    svg.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      if (ev.target.closest(".scene-node-g, [data-slink-id]")) return;
      panning = {
        startClientX: ev.clientX,
        startClientY: ev.clientY,
        startCamX: cam.x,
        startCamY: cam.y,
      };
      svg.classList.add("is-panning");
      svg.setPointerCapture(ev.pointerId);
    });

    svg.addEventListener("pointermove", (ev) => {
      if (draggingNode) {
        const p = clientToSvg(ev.clientX, ev.clientY);
        const nx = p.x + draggingNode.offsetX;
        const ny = p.y + draggingNode.offsetY;
        if (Math.hypot(nx - draggingNode.startX, ny - draggingNode.startY) > 2) {
          draggingNode.moved = true;
        }
        draggingNode.x = nx;
        draggingNode.y = ny;
        draggingNode.el.setAttribute("transform", `translate(${nx.toFixed(1)}, ${ny.toFixed(1)})`);
        const sc = sceneMap.get(draggingNode.sceneId);
        if (sc) {
          sc.graph_x = nx;
          sc.graph_y = ny;
        }
        refreshConnectedEdges(draggingNode.sceneId);
      } else if (panning) {
        const rect = svg.getBoundingClientRect();
        const scaleX = (VIEW_W / cam.zoom) / (rect.width || VIEW_W);
        const scaleY = (VIEW_H / cam.zoom) / (rect.height || VIEW_H);
        cam.x = panning.startCamX - (ev.clientX - panning.startClientX) * scaleX;
        cam.y = panning.startCamY - (ev.clientY - panning.startClientY) * scaleY;
        svg.setAttribute("viewBox", viewBoxString());
      }
    });

    const endPointer = async () => {
      if (draggingNode) {
        const { sceneId, x, y, moved } = draggingNode;
        draggingNode = null;
        if (moved) {
          try {
            await ctx.api.patchScenePosition(sceneId, Math.round(x * 10) / 10, Math.round(y * 10) / 10);
          } catch (err) {
            ctx.showToast(`No se pudo guardar posición: ${err.message}`, "error");
          }
        }
      }
      if (panning) {
        panning = null;
        svg.classList.remove("is-panning");
      }
    };
    svg.addEventListener("pointerup", endPointer);
    svg.addEventListener("pointercancel", endPointer);

    svg.addEventListener("wheel", (ev) => {
      ev.preventDefault();
      const factor = ev.deltaY < 0 ? 1.12 : 1 / 1.12;
      cam.zoom = Math.max(0.4, Math.min(2.0, cam.zoom * factor));
      updateZoomUi();
    }, { passive: false });
  }
}

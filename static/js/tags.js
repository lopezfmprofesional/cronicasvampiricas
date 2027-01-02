// Etiquetas transversales (#tags) entre personajes, escenas, puntos clave, códice y rumores

import { escapeHtml, roleLabel } from "./utils.js";
import { openCharacterSheetModal } from "./views/sheet.js";
import { openKeyPointModal } from "./views/keypoints.js";
import { openLocationDetailModal } from "./views/locations.js";

export function parseTags(raw) {
  if (!raw) return [];
  const seen = new Set();
  const out = [];
  for (const part of String(raw).split(/[,;\s]+/)) {
    const clean = part.replace(/^#+/, "").trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

export function renderTagChips(raw) {
  const tags = parseTags(raw);
  if (!tags.length) return "";
  return `<div class="tag-chips-row">${tags
    .map((t) => `<button type="button" class="tag-chip" data-tag-jump="${escapeHtml(t)}" title="Ver todo lo etiquetado con #${escapeHtml(t)}">#${escapeHtml(t)}</button>`)
    .join("")}</div>`;
}

export function collectAllTags(overview, hideSecrets = false) {
  const counts = new Map();
  const addFrom = (items, filterFn) => {
    for (const it of items || []) {
      if (filterFn && !filterFn(it)) continue;
      for (const t of parseTags(it.tags)) {
        const k = t.toLowerCase();
        const prev = counts.get(k);
        if (prev) prev.count += 1;
        else counts.set(k, { tag: t, count: 1 });
      }
    }
  };
  addFrom(overview?.characters, (c) => !hideSecrets || !c.is_secret);
  addFrom(overview?.scenes, (s) => !hideSecrets || !s.is_secret);
  addFrom(overview?.key_points, (k) => !hideSecrets || (!k.is_secret && k.visibility !== "Oculto"));
  addFrom(overview?.codex_entries, (e) => !hideSecrets || !e.is_secret);
  addFrom(overview?.rumors, (r) => !hideSecrets || !r.is_secret);
  addFrom(overview?.items, (it) => !hideSecrets || !it.is_secret);
  addFrom(overview?.locations, (l) => !hideSecrets || !l.is_secret);
  return [...counts.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, "es"));
}

export function openTagExplorerModal(ctx, initialTag = "") {
  const ov = ctx.state.overview;
  if (!ov) return;
  const hideSec = ctx.state.hideSecrets;
  const allTags = collectAllTags(ov, hideSec);
  let activeTag = initialTag || (allTags[0]?.tag || "");

  const renderBody = (root) => {
    const key = activeTag.toLowerCase();
    const hasTag = (raw) => parseTags(raw).some((t) => t.toLowerCase() === key);

    const chars = (ov.characters || []).filter((c) => (!hideSec || !c.is_secret) && hasTag(c.tags));
    const scenes = (ov.scenes || []).filter((s) => (!hideSec || !s.is_secret) && hasTag(s.tags));
    const kps = (ov.key_points || []).filter((k) => (!hideSec || (!k.is_secret && k.visibility !== "Oculto")) && hasTag(k.tags));
    const codex = (ov.codex_entries || []).filter((e) => (!hideSec || !e.is_secret) && hasTag(e.tags));
    const rumors = (ov.rumors || []).filter((r) => (!hideSec || !r.is_secret) && hasTag(r.tags));
    const items = (ov.items || []).filter((it) => (!hideSec || !it.is_secret) && hasTag(it.tags));
    const locations = (ov.locations || []).filter((l) => (!hideSec || !l.is_secret) && hasTag(l.tags));

    root.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:12px">
        ${allTags.length ? `
          <div class="tag-chips-row">
            ${allTags.map((item) => `
              <button type="button" class="tag-chip ${item.tag.toLowerCase() === key ? "active" : ""}" data-te-pick="${escapeHtml(item.tag)}">
                #${escapeHtml(item.tag)} <span class="mono" style="opacity:0.75">(${item.count})</span>
              </button>`).join("")}
          </div>` : `<div class="muted" style="font-size:0.84rem">Aún no hay etiquetas (#tags) en esta crónica. Añádelas al editar personajes, escenas, puntos clave, códice o rumores.</div>`}

        ${activeTag ? `
          <div class="divider"></div>
          <div class="grid-2" style="gap:10px">
            <div class="sheet-section" style="margin:0">
              <h3>Personajes (${chars.length})</h3>
              ${chars.map((c) => `<button type="button" class="hist-link-row" style="margin-top:6px" data-te-char="${c.id}"><span><strong>${escapeHtml(c.name)}</strong><div class="muted" style="font-size:0.74rem">${roleLabel(c.role)} · ${escapeHtml(c.clan || "Sin clan")}</div></span></button>`).join("") || `<div class="muted" style="font-size:0.78rem;margin-top:4px">—</div>`}
            </div>
            <div class="sheet-section" style="margin:0">
              <h3>Escenas (${scenes.length})</h3>
              ${scenes.map((s) => `<button type="button" class="hist-link-row" style="margin-top:6px" data-te-scene="${s.id}"><span><strong>${escapeHtml(s.title)}</strong><div class="muted" style="font-size:0.74rem">S${s.session_number} #${s.scene_order || 1} · ${escapeHtml(s.status)}</div></span></button>`).join("") || `<div class="muted" style="font-size:0.78rem;margin-top:4px">—</div>`}
            </div>
            <div class="sheet-section" style="margin:0">
              <h3>Puntos Clave (${kps.length})</h3>
              ${kps.map((k) => `<button type="button" class="hist-link-row" style="margin-top:6px" data-te-kp="${k.id}"><span><strong>${escapeHtml(k.title)}</strong><div class="muted" style="font-size:0.74rem">${escapeHtml(k.category)} · ${escapeHtml(k.visibility)}</div></span></button>`).join("") || `<div class="muted" style="font-size:0.78rem;margin-top:4px">—</div>`}
            </div>
            <div class="sheet-section" style="margin:0">
              <h3>Códice (${codex.length}), Rumores (${rumors.length}) y Objetos (${items.length})</h3>
              ${codex.map((e) => `<button type="button" class="hist-link-row" style="margin-top:6px" data-te-go="codex"><span><strong>📚 ${escapeHtml(e.title)}</strong><div class="muted" style="font-size:0.74rem">${escapeHtml(e.category)}</div></span></button>`).join("")}
              ${rumors.map((r) => `<button type="button" class="hist-link-row" style="margin-top:6px" data-te-go="rumors_downtime"><span><strong>📰 ${escapeHtml(r.title)}</strong><div class="muted" style="font-size:0.74rem">${escapeHtml(r.truth_level)}</div></span></button>`).join("")}
              ${items.map((it) => `<button type="button" class="hist-link-row" style="margin-top:6px" data-te-items="1"><span><strong>🗝 ${escapeHtml(it.name)}</strong><div class="muted" style="font-size:0.74rem">${escapeHtml(it.item_type)} · ${escapeHtml(it.holder_name || "Sin portador")}</div></span></button>`).join("")}
              ${locations.map((loc) => `<button type="button" class="hist-link-row" style="margin-top:6px" data-te-loc="${loc.id}"><span><strong>📍 ${escapeHtml(loc.name)}</strong><div class="muted" style="font-size:0.74rem">${escapeHtml(loc.location_type || "Lugar")}</div></span></button>`).join("")}
              ${!codex.length && !rumors.length && !items.length && !locations.length ? `<div class="muted" style="font-size:0.78rem;margin-top:4px">—</div>` : ""}
            </div>
          </div>` : ""}
      </div>`;

    root.querySelectorAll("[data-te-pick]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeTag = btn.dataset.tePick;
        renderBody(root);
      });
    });
    root.querySelectorAll("[data-te-char]").forEach((btn) => {
      btn.addEventListener("click", () => openCharacterSheetModal(ctx, Number(btn.dataset.teChar)));
    });
    root.querySelectorAll("[data-te-scene]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ctx.closeModal();
        ctx.openLiveScene(Number(btn.dataset.teScene));
      });
    });
    root.querySelectorAll("[data-te-kp]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const kp = (ov.key_points || []).find((k) => k.id === Number(btn.dataset.teKp));
        if (kp) openKeyPointModal(ctx, kp);
      });
    });
    root.querySelectorAll("[data-te-go]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ctx.closeModal();
        ctx.navigate(btn.dataset.teGo);
      });
    });
    root.querySelectorAll("[data-te-items]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.getElementById("btn-open-items")?.click();
      });
    });
    root.querySelectorAll("[data-te-loc]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openLocationDetailModal(ctx, Number(btn.dataset.teLoc));
      });
    });
  };

  ctx.openModal(`🏷 Explorador de etiquetas${activeTag ? ` — #${activeTag}` : ""}`, "", {
    onMount: (root) => {
      document.getElementById("modal-card").classList.add("modal-wide");
      renderBody(root);
    },
  });
}

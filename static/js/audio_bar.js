// Mesa de sonido ambiental local (Web Audio procedimental + archivos de data/audio/)

import { escapeHtml } from "./utils.js";

let audioCtx = null;
let masterGain = null;
let activeNodes = [];
let activePreset = "";
let htmlAudio = null;
let barOpen = false;
let localTracks = [];

function ensureAudioCtx() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.35;
    masterGain.connect(audioCtx.destination);
  }
  if (audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}

function createNoiseBuffer(ctx, seconds = 2) {
  const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function stopSynth() {
  activeNodes.forEach((n) => {
    try { if (n.stop) n.stop(); } catch {}
    try { n.disconnect(); } catch {}
  });
  activeNodes = [];
  activePreset = "";
}

function playPreset(name) {
  if (activePreset === name) {
    stopSynth();
    return;
  }
  stopSynth();
  const ctx = ensureAudioCtx();
  if (!ctx) return;

  if (name === "rain") {
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(ctx, 3);
    src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = "bandpass";
    filt.frequency.value = 1100;
    filt.Q.value = 0.5;
    const g = ctx.createGain();
    g.gain.value = 0.55;
    src.connect(filt).connect(g).connect(masterGain);
    src.start();
    activeNodes = [src, filt, g];
  } else if (name === "wind") {
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(ctx, 4);
    src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.value = 340;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.14;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain).connect(filt.frequency);
    const g = ctx.createGain();
    g.gain.value = 0.65;
    src.connect(filt).connect(g).connect(masterGain);
    src.start();
    lfo.start();
    activeNodes = [src, filt, lfo, lfoGain, g];
  } else if (name === "drone") {
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    o1.type = "sawtooth"; o1.frequency.value = 55;
    o2.type = "triangle"; o2.frequency.value = 82.4;
    const filt = ctx.createBiquadFilter();
    filt.type = "lowpass"; filt.frequency.value = 190;
    const g = ctx.createGain(); g.gain.value = 0.25;
    o1.connect(filt); o2.connect(filt); filt.connect(g).connect(masterGain);
    o1.start(); o2.start();
    activeNodes = [o1, o2, filt, g];
  } else if (name === "fire") {
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(ctx, 3);
    src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = "lowpass"; filt.frequency.value = 580;
    const g = ctx.createGain(); g.gain.value = 0.4;
    src.connect(filt).connect(g).connect(masterGain);
    src.start();
    activeNodes = [src, filt, g];
  }
  activePreset = name;
}

function playSfx(kind) {
  const ctx = ensureAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  if (kind === "bell") {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(196, now);
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.4);
    osc.connect(g).connect(masterGain);
    osc.start(now); osc.stop(now + 2.5);
  } else if (kind === "thunder") {
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(ctx, 2.5);
    const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.setValueAtTime(220, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.9, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.2);
    src.connect(f).connect(g).connect(masterGain);
    src.start(now); src.stop(now + 2.3);
  } else if (kind === "heartbeat") {
    [0, 0.24].forEach((offset) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(62, now + offset);
      osc.frequency.exponentialRampToValueAtTime(34, now + offset + 0.16);
      g.gain.setValueAtTime(0.75, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.18);
      osc.connect(g).connect(masterGain);
      osc.start(now + offset); osc.stop(now + offset + 0.2);
    });
  }
}

export async function toggleAudioBar(ctx) {
  const bar = document.getElementById("audio-bar");
  if (!bar) return;
  barOpen = !barOpen;
  bar.classList.toggle("hidden", !barOpen);
  if (barOpen) {
    try {
      const res = await ctx.api.listAudio();
      localTracks = res.tracks || [];
    } catch {
      localTracks = [];
    }
    renderAudioBar(bar, ctx);
  }
}

function renderAudioBar(bar, ctx) {
  const presets = [
    { id: "rain", label: "🌧 Lluvia" },
    { id: "wind", label: "🌬 Cripta" },
    { id: "drone", label: "🌑 Tensión" },
    { id: "fire", label: "🔥 Antorchas" },
  ];

  bar.innerHTML = `
    <div class="audio-bar-inner">
      <div class="audio-group">
        <span class="muted" style="font-size:0.72rem;text-transform:uppercase">Ambiente:</span>
        ${presets.map((p) => `<button type="button" class="btn btn-xs ${activePreset === p.id ? "btn-crimson" : ""}" data-apreset="${p.id}">${p.label}</button>`).join("")}
      </div>
      <div class="audio-group">
        <span class="muted" style="font-size:0.72rem;text-transform:uppercase">SFX:</span>
        <button type="button" class="btn btn-xs" data-asfx="bell">🔔 Campana</button>
        <button type="button" class="btn btn-xs" data-asfx="thunder">⚡ Trueno</button>
        <button type="button" class="btn btn-xs" data-asfx="heartbeat">💓 Latido</button>
      </div>
      <div class="audio-group">
        <select id="audio-track-sel" style="background:var(--bg-input);border:1px solid var(--border-strong);color:var(--text);border-radius:6px;padding:3px 7px;font-size:0.78rem;max-width:170px">
          <option value="">Pistas locales (${localTracks.length})</option>
          ${localTracks.map((t) => `<option value="${escapeHtml(t.url)}">${escapeHtml(t.name)}</option>`).join("")}
        </select>
        <button type="button" class="btn btn-xs" id="audio-upload-btn" title="Subir archivo MP3/OGG/WAV a data/audio/">+ MP3/OGG</button>
        <input type="file" id="audio-file-input" accept="audio/*" hidden />
        <button type="button" class="btn btn-xs btn-ghost" id="audio-stop-all" title="Silenciar todo">■</button>
      </div>
      <div class="audio-group">
        <span class="muted" style="font-size:0.72rem">Vol</span>
        <input type="range" id="audio-vol" min="0" max="1" step="0.05" value="${masterGain ? masterGain.gain.value : 0.35}" style="width:76px" />
        <button type="button" class="icon-btn" id="audio-close" style="width:24px;height:24px">✕</button>
      </div>
    </div>`;

  bar.querySelectorAll("[data-apreset]").forEach((btn) => {
    btn.addEventListener("click", () => { playPreset(btn.dataset.apreset); renderAudioBar(bar, ctx); });
  });
  bar.querySelectorAll("[data-asfx]").forEach((btn) => {
    btn.addEventListener("click", () => playSfx(btn.dataset.asfx));
  });
  bar.querySelector("#audio-vol").addEventListener("input", (e) => {
    const v = Number(e.target.value);
    if (masterGain) masterGain.gain.value = v;
    if (htmlAudio) htmlAudio.volume = v;
  });
  bar.querySelector("#audio-track-sel").addEventListener("change", (e) => {
    const url = e.target.value;
    if (htmlAudio) { htmlAudio.pause(); htmlAudio = null; }
    if (!url) return;
    htmlAudio = new Audio(url);
    htmlAudio.loop = true;
    htmlAudio.volume = Number(bar.querySelector("#audio-vol").value) || 0.35;
    htmlAudio.play().catch(() => ctx.showToast("No se pudo reproducir la pista.", "error"));
  });
  bar.querySelector("#audio-stop-all").addEventListener("click", () => {
    stopSynth();
    if (htmlAudio) { htmlAudio.pause(); htmlAudio = null; }
    renderAudioBar(bar, ctx);
  });
  bar.querySelector("#audio-close").addEventListener("click", () => toggleAudioBar(ctx));

  const fileInp = bar.querySelector("#audio-file-input");
  bar.querySelector("#audio-upload-btn").addEventListener("click", () => fileInp.click());
  fileInp.addEventListener("change", async () => {
    const file = fileInp.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      ctx.showToast("El archivo de audio supera los 15 MB.", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await ctx.api.uploadAudio(file.name, String(reader.result));
        const res = await ctx.api.listAudio();
        localTracks = res.tracks || [];
        renderAudioBar(bar, ctx);
        ctx.showToast(`Pista «${file.name}» añadida.`, "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    };
    reader.readAsDataURL(file);
    fileInp.value = "";
  });
}

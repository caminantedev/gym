/**
 * FORJA Gym — Feedback sonoro sintetizado con Web Audio API.
 * Sin archivos MP3 externos ni errores de autoplay.
 */

import { MUTE_STORAGE_KEY } from './data.js';

let audioCtx = null;
let muted = readInitialMute();

function readInitialMute() {
  try {
    return localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function getContext() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function scheduleTone({
  ctx,
  destination,
  type = 'sine',
  startFreq,
  endFreq = null,
  startTime,
  duration,
  peakGain = 0.12,
}) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(startFreq, startTime);
  if (endFreq !== null) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + duration);
  }

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc.connect(gain);
  gain.connect(destination);

  osc.start(startTime);
  osc.stop(startTime + duration + 0.015);
}

export function isMuted() {
  return muted;
}

export function setMuted(value) {
  muted = Boolean(value);
  try {
    localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Ignorar error de almacenamiento
  }
  return muted;
}

export function toggleMuted() {
  return setMuted(!muted);
}

/**
 * Doble tono ascendente limpio para ACCESO PERMITIDO.
 */
export function playAllowed() {
  if (muted) return;
  const ctx = getContext();
  if (!ctx) return;

  const now = ctx.currentTime + 0.01;
  scheduleTone({
    ctx,
    destination: ctx.destination,
    type: 'sine',
    startFreq: 659.25, // E5
    startTime: now,
    duration: 0.095,
    peakGain: 0.11,
  });
  scheduleTone({
    ctx,
    destination: ctx.destination,
    type: 'sine',
    startFreq: 880, // A5
    startTime: now + 0.085,
    duration: 0.14,
    peakGain: 0.12,
  });
  // Armónico suave para nitidez en altavoces de recepción
  scheduleTone({
    ctx,
    destination: ctx.destination,
    type: 'triangle',
    startFreq: 1318.5, // E6
    startTime: now + 0.085,
    duration: 0.11,
    peakGain: 0.025,
  });
}

/**
 * Tono doble cálido de aviso para POR VENCER / última sesión.
 */
export function playWarning() {
  if (muted) return;
  const ctx = getContext();
  if (!ctx) return;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1400, ctx.currentTime);
  filter.connect(ctx.destination);

  const now = ctx.currentTime + 0.01;
  scheduleTone({
    ctx,
    destination: filter,
    type: 'triangle',
    startFreq: 523.25, // C5
    startTime: now,
    duration: 0.11,
    peakGain: 0.12,
  });
  scheduleTone({
    ctx,
    destination: filter,
    type: 'triangle',
    startFreq: 440, // A4
    startTime: now + 0.125,
    duration: 0.16,
    peakGain: 0.11,
  });
}

/**
 * Tono grave corto y firme para ACCESO DENEGADO.
 */
export function playDenied() {
  if (muted) return;
  const ctx = getContext();
  if (!ctx) return;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(560, ctx.currentTime);
  filter.connect(ctx.destination);

  const now = ctx.currentTime + 0.01;
  scheduleTone({
    ctx,
    destination: filter,
    type: 'sawtooth',
    startFreq: 196,
    endFreq: 138,
    startTime: now,
    duration: 0.24,
    peakGain: 0.12,
  });
  scheduleTone({
    ctx,
    destination: filter,
    type: 'triangle',
    startFreq: 155,
    endFreq: 112,
    startTime: now,
    duration: 0.26,
    peakGain: 0.09,
  });
}

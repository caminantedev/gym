/**
 * FORJA Gym — Aplicación principal (ES6 modular, sin backend ni build step)
 * Control de acceso en Modo Kiosco + Gestión de Recepción en Panel Admin.
 */

import {
  PLANS,
  QUICK_TEST_CASES,
  addDaysISO,
  compressImageToDataURL,
  createId,
  formatBs,
  formatDateLongToday,
  formatDateShort,
  formatTimeHM,
  formatTimeHMS,
  getInitials,
  getMemberStatus,
  getSuggestedPrice,
  isCurrentLocalMonth,
  isSameLocalDay,
  loadState,
  normalizeText,
  resetState,
  saveState,
  toLocalISODate,
} from './data.js';
import {
  isMuted,
  playAllowed,
  playDenied,
  playWarning,
  toggleMuted,
} from './audio.js';

// ============================================================================
// Estado de la aplicación
// ============================================================================
let state = loadState();
let currentView = 'kiosk'; // 'kiosk' | 'admin'
let currentAdminTab = 'directory'; // 'directory' | 'log'
let statusFilter = 'all'; // 'all' | 'active' | 'expiring' | 'expired'
let areaFilter = 'all';
let searchQuery = '';

// Control de auto-limpieza en Kiosco
let autoClearTimer = null;
let autoClearAnim = null;
let isCardShowing = false;

// Estado del Drawer de socios
let editingMemberId = null;
let pendingPhotoDataUrl = '';
let amountManuallyEdited = false;
let webcamStream = null;

// Control de modal de confirmación
let confirmCallback = null;

// Referencias DOM
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const dom = {
  srAnnouncer: $('#sr-announcer'),
  liveClock: $('#live-clock'),
  btnToggleMute: $('#btn-toggle-mute'),
  muteIconOn: $('#mute-icon-on'),
  muteIconOff: $('#mute-icon-off'),
  tabModeKiosk: $('#tab-mode-kiosk'),
  tabModeAdmin: $('#tab-mode-admin'),

  // Vistas
  viewKiosk: $('#view-kiosk'),
  viewAdmin: $('#view-admin'),

  // Kiosco
  kioskForm: $('#kiosk-form'),
  kioskInputShell: $('#kiosk-input-shell'),
  kioskCiInput: $('#kiosk-ci-input'),
  kioskIdle: $('#kiosk-idle'),
  kioskCardHost: $('#kiosk-card-host'),
  quickTestBar: $('#quick-test-bar'),

  // Admin
  adminTodayLabel: $('#admin-today-label'),
  btnResetDemo: $('#btn-reset-demo'),
  btnNewMember: $('#btn-new-member'),
  kpiActiveCount: $('#kpi-active-count'),
  kpiTotalLabel: $('#kpi-total-label'),
  kpiCheckinsToday: $('#kpi-checkins-today'),
  kpiExpiringBtn: $('#kpi-expiring-btn'),
  kpiExpiringCount: $('#kpi-expiring-count'),
  kpiRevenueMonth: $('#kpi-revenue-month'),
  adminTabDirectory: $('#admin-tab-directory'),
  adminTabLog: $('#admin-tab-log'),
  badgeCountDirectory: $('#badge-count-directory'),
  badgeCountLog: $('#badge-count-log'),
  panelDirectory: $('#panel-directory'),
  panelLog: $('#panel-log'),
  searchMembers: $('#search-members'),
  filterArea: $('#filter-area'),
  membersTbody: $('#members-tbody'),
  membersEmpty: $('#members-empty'),
  btnClearFilters: $('#btn-clear-filters'),
  attendanceTbody: $('#attendance-tbody'),
  attendanceEmpty: $('#attendance-empty'),

  // Drawer
  memberDrawer: $('#member-drawer'),
  drawerTitle: $('#drawer-title'),
  btnCloseDrawer: $('#btn-close-drawer'),
  btnCancelDrawer: $('#btn-cancel-drawer'),
  btnSaveLabel: $('#btn-save-label'),
  memberForm: $('#member-form'),
  memberIdInput: $('#member-id-input'),
  memberCi: $('#member-ci'),
  errMemberCi: $('#err-member-ci'),
  memberPhone: $('#member-phone'),
  memberName: $('#member-name'),
  memberArea: $('#member-area'),
  memberPlan: $('#member-plan'),
  memberStartDate: $('#member-start-date'),
  memberEndPreview: $('#member-end-preview'),
  memberAmount: $('#member-amount'),
  sessionsEditWrapper: $('#sessions-edit-wrapper'),
  memberSessions: $('#member-sessions'),
  photoPreviewBox: $('#photo-preview-box'),
  photoMeta: $('#photo-meta'),
  memberPhotoFile: $('#member-photo-file'),
  btnOpenWebcam: $('#btn-open-webcam'),
  btnRemovePhoto: $('#btn-remove-photo'),
  webcamContainer: $('#webcam-container'),
  webcamVideo: $('#webcam-video'),
  btnCaptureWebcam: $('#btn-capture-webcam'),
  btnCancelWebcam: $('#btn-cancel-webcam'),

  // Modal de confirmación
  confirmDialog: $('#confirm-dialog'),
  confirmIconBox: $('#confirm-icon-box'),
  confirmTitle: $('#confirm-title'),
  confirmMessage: $('#confirm-message'),
  confirmAcceptBtn: $('#confirm-accept-btn'),

  // Toasts
  toastStack: $('#toast-stack'),
};

// ============================================================================
// Utilidades de seguridad y render
// ============================================================================
function escapeHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function refreshIcons(root = document) {
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons({ nameAttr: 'data-lucide', attrs: {}, root });
  }
}

function announce(message) {
  if (!dom.srAnnouncer) return;
  dom.srAnnouncer.textContent = '';
  requestAnimationFrame(() => {
    dom.srAnnouncer.textContent = message;
  });
}

function persistState() {
  const res = saveState(state);
  if (!res.ok) {
    toast({
      type: 'error',
      title: 'Memoria local llena',
      description: 'No se pudo guardar en localStorage. Probá eliminar fotos o reiniciar la demo.',
    });
  }
  return res.ok;
}

/**
 * Crea el markup de un avatar (foto real con fallback automático a iniciales).
 */
function renderAvatarHTML(photo, name, sizeClass, roundedClass = 'rounded-xl', textClass = 'text-xs') {
  const initials = escapeHTML(getInitials(name));
  const safeName = escapeHTML(name);
  if (photo) {
    return `
      <span class="relative inline-flex ${sizeClass} ${roundedClass} overflow-hidden shrink-0 bg-[#202024]">
        <img
          src="${escapeHTML(photo)}"
          alt="${safeName}"
          class="w-full h-full object-cover"
          loading="lazy"
          data-avatar-img="true"
          data-fallback-initials="${initials}"
          data-fallback-text="${textClass}"
        >
      </span>
    `;
  }
  return `<span class="avatar-fallback ${sizeClass} ${roundedClass} ${textClass} shrink-0" aria-label="${safeName}">${initials}</span>`;
}

/**
 * Adjunta fallback limpio de iniciales a imágenes rotas o sin conexión.
 */
function bindAvatarFallbacks(root = document) {
  $$('img[data-avatar-img="true"]', root).forEach((img) => {
    if (img.dataset.bound === '1') return;
    img.dataset.bound = '1';
    img.addEventListener('error', () => {
      const parent = img.parentElement;
      if (!parent) return;
      const initials = img.dataset.fallbackInitials || 'FG';
      const textClass = img.dataset.fallbackText || 'text-xs';
      parent.innerHTML = `<span class="avatar-fallback w-full h-full ${textClass}" aria-hidden="true">${escapeHTML(initials)}</span>`;
    });
  });
}

// ============================================================================
// Helpers de <dialog> nativo (Modern Web Guidance)
// ============================================================================
let supportsDisplayTransitionCache;
function canTransitionDisplay() {
  if (supportsDisplayTransitionCache !== undefined) return supportsDisplayTransitionCache;
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransitionCache = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransitionCache;
}

function supportsTopLayerExit() {
  return Boolean(window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay());
}

async function closeTopLayer(dialog) {
  if (!dialog.open) return;
  if (!supportsTopLayerExit()) {
    dialog.setAttribute('data-closing', '');
    const animations = dialog.getAnimations({ subtree: true });
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((r) => setTimeout(r, 400)),
      ]);
    }
    if (!dialog.hasAttribute('data-closing')) return;
    dialog.removeAttribute('data-closing');
  }
  dialog.close();
}

function setupDialogFallbacks() {
  // Light-dismiss fallback para Safari (sin soporte de closedby="any")
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const dialog of $$('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = outside(e, dialog);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e, dialog)) closeTopLayer(dialog);
      });
    }
  }

  // Animar salida en cancel (Esc)
  [dom.memberDrawer, dom.confirmDialog].forEach((dialog) => {
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      closeTopLayer(dialog);
    });
  });
}

// ============================================================================
// Notificaciones tipo Sonner (esquina inferior derecha, apilables)
// ============================================================================
function toast({ type = 'info', title, description = '', duration = 4000 }) {
  const MAX_TOASTS = 4;
  while (dom.toastStack.children.length >= MAX_TOASTS) {
    dom.toastStack.firstElementChild?.remove();
  }

  const iconMap = {
    success: { name: 'check-circle-2', cls: 'text-emerald-400' },
    warning: { name: 'alert-triangle', cls: 'text-amber-400' },
    error: { name: 'x-circle', cls: 'text-red-400' },
    info: { name: 'info', cls: 'text-zinc-300' },
  };
  const icon = iconMap[type] || iconMap.info;

  const el = document.createElement('div');
  el.className = `sonner-toast is-${type}`;
  el.innerHTML = `
    <i data-lucide="${icon.name}" class="w-4 h-4 mt-0.5 shrink-0 ${icon.cls}" aria-hidden="true"></i>
    <div class="flex-1 min-w-0">
      <p class="text-[13px] font-medium text-zinc-100 leading-snug">${escapeHTML(title)}</p>
      ${description ? `<p class="text-xs text-zinc-400 mt-0.5 leading-snug">${escapeHTML(description)}</p>` : ''}
    </div>
    <button type="button" class="text-zinc-500 hover:text-zinc-200 p-0.5 rounded focus-ring" aria-label="Cerrar notificación">
      <i data-lucide="x" class="w-3.5 h-3.5" aria-hidden="true"></i>
    </button>
  `;

  dom.toastStack.appendChild(el);
  refreshIcons(el);
  announce(`${title}${description ? '. ' + description : ''}`);

  let remaining = duration;
  let startTime = Date.now();
  let timerId = null;
  let removed = false;

  const dismiss = () => {
    if (removed) return;
    removed = true;
    clearTimeout(timerId);
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), 220);
  };

  const startTimer = () => {
    clearTimeout(timerId);
    startTime = Date.now();
    timerId = setTimeout(dismiss, remaining);
  };

  const pauseTimer = () => {
    clearTimeout(timerId);
    remaining = Math.max(800, remaining - (Date.now() - startTime));
  };

  el.addEventListener('pointerenter', pauseTimer);
  el.addEventListener('pointerleave', startTimer);
  el.addEventListener('focusin', pauseTimer);
  el.addEventListener('focusout', startTimer);
  $('button', el)?.addEventListener('click', dismiss);

  startTimer();
}

// ============================================================================
// Reloj en vivo y control de audio
// ============================================================================
function updateClock() {
  if (dom.liveClock) {
    dom.liveClock.textContent = formatTimeHMS(new Date());
  }
}

function syncMuteUI() {
  const muted = isMuted();
  dom.btnToggleMute.setAttribute('aria-pressed', String(muted));
  dom.btnToggleMute.setAttribute(
    'aria-label',
    muted ? 'Activar sonidos de acceso' : 'Silenciar sonidos de acceso'
  );
  dom.muteIconOn.classList.toggle('hidden', muted);
  dom.muteIconOff.classList.toggle('hidden', !muted);
  dom.btnToggleMute.classList.toggle('text-zinc-500', muted);
  dom.btnToggleMute.classList.toggle('text-zinc-300', !muted);
}

// ============================================================================
// Conmutación de vistas (Kiosco / Panel Admin)
// ============================================================================
function anyDialogOpen() {
  return dom.memberDrawer.open || dom.confirmDialog.open;
}

function focusKioskInput() {
  if (currentView !== 'kiosk' || anyDialogOpen()) return;
  requestAnimationFrame(() => {
    dom.kioskCiInput?.focus({ preventScroll: true });
  });
}

function setView(view) {
  currentView = view;
  const isKiosk = view === 'kiosk';

  dom.tabModeKiosk.setAttribute('aria-pressed', String(isKiosk));
  dom.tabModeAdmin.setAttribute('aria-pressed', String(!isKiosk));

  dom.viewKiosk.classList.toggle('hidden', !isKiosk);
  dom.viewAdmin.classList.toggle('hidden', isKiosk);

  if (isKiosk) {
    focusKioskInput();
  } else {
    cancelAutoClear();
    renderAdmin();
  }
}

function setAdminTab(tab) {
  currentAdminTab = tab;
  const isDir = tab === 'directory';
  dom.adminTabDirectory.setAttribute('aria-selected', String(isDir));
  dom.adminTabLog.setAttribute('aria-selected', String(!isDir));
  dom.panelDirectory.classList.toggle('hidden', !isDir);
  dom.panelLog.classList.toggle('hidden', isDir);
}

// ============================================================================
// MODO KIOSCO
// ============================================================================
function renderQuickTestBar() {
  dom.quickTestBar.innerHTML = QUICK_TEST_CASES.map((item) => {
    const dotClass = `dot-${item.tone}`;
    return `
      <button
        type="button"
        class="quick-chip"
        data-quick-ci="${escapeHTML(item.ci)}"
        title="Probar ingreso de CI ${escapeHTML(item.ci)}"
      >
        <span class="dot-indicator ${dotClass}" aria-hidden="true"></span>
        <span class="font-mono font-medium text-zinc-200 tabular-nums">${escapeHTML(item.ci)}</span>
        <span class="text-zinc-500">·</span>
        <span>${escapeHTML(item.label)}</span>
      </button>
    `;
  }).join('');

  $$('[data-quick-ci]', dom.quickTestBar).forEach((btn) => {
    btn.addEventListener('click', () => {
      const ci = btn.dataset.quickCi;
      dom.kioskCiInput.value = ci;
      handleKioskCheckIn(ci);
      focusKioskInput();
    });
  });
}

function cancelAutoClear() {
  clearTimeout(autoClearTimer);
  autoClearTimer = null;
  if (autoClearAnim) {
    autoClearAnim.cancel();
    autoClearAnim = null;
  }
}

function clearKioskCard() {
  cancelAutoClear();
  isCardShowing = false;
  dom.kioskCardHost.classList.add('hidden');
  dom.kioskCardHost.innerHTML = '';
  dom.kioskIdle.classList.remove('hidden');
}

function startAutoClear(progressBarEl, durationMs = 6000) {
  cancelAutoClear();
  if (progressBarEl && typeof progressBarEl.animate === 'function') {
    autoClearAnim = progressBarEl.animate(
      [{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }],
      { duration: durationMs, easing: 'linear', fill: 'forwards' }
    );
  }
  autoClearTimer = setTimeout(() => {
    clearKioskCard();
    dom.kioskCiInput.value = '';
    focusKioskInput();
  }, durationMs);
}

function triggerInputShake() {
  dom.kioskInputShell.classList.remove('is-shake');
  void dom.kioskInputShell.offsetWidth;
  dom.kioskInputShell.classList.add('is-shake');
}

function renderSessionsGridHTML(remaining, tone, justDeducted) {
  const segs = [];
  for (let i = 0; i < 12; i += 1) {
    let cls = 'session-seg';
    if (i < remaining) {
      cls += tone === 'warning' ? ' is-filled-warning' : ' is-filled-allowed';
    } else if (justDeducted && i === remaining) {
      cls += tone === 'warning' ? ' is-deducted-warning' : ' is-deducted';
    }
    segs.push(`<span class="${cls}" aria-hidden="true"></span>`);
  }
  return `<div class="sessions-grid" role="img" aria-label="${remaining} de 12 sesiones restantes">${segs.join('')}</div>`;
}

function showKioskCard({ tone, bannerTitle, bannerMeta, member, detailHTML, unknownCI = null, duplicateNotice = null }) {
  isCardShowing = true;
  dom.kioskIdle.classList.add('hidden');
  dom.kioskCardHost.classList.remove('hidden');

  const iconByTone = {
    allowed: 'check-circle-2',
    warning: 'alert-triangle',
    denied: 'shield-x',
  };
  const bannerIcon = iconByTone[tone] || 'info';

  if (!member) {
    dom.kioskCardHost.innerHTML = `
      <article class="kiosk-card is-denied" id="active-kiosk-card">
        <div class="autoclear-track">
          <div class="autoclear-fill is-denied" id="kiosk-autoclear-bar"></div>
        </div>
        <div class="status-banner is-denied">
          <div class="flex items-center gap-2">
            <i data-lucide="${bannerIcon}" class="w-5 h-5 shrink-0" aria-hidden="true"></i>
            <span class="text-sm font-semibold tracking-wide">${escapeHTML(bannerTitle)}</span>
          </div>
          <span class="font-mono text-xs tabular-nums opacity-85">${escapeHTML(bannerMeta)}</span>
        </div>
        <div class="p-6 flex flex-col sm:flex-row items-center gap-5 text-center sm:text-left">
          <div class="kiosk-avatar-ring is-denied">
            <span class="avatar-fallback w-20 h-20 rounded-[18px] text-red-400">
              <i data-lucide="user-x" class="w-8 h-8" aria-hidden="true"></i>
            </span>
          </div>
          <div class="flex-1 space-y-2">
            <h2 class="text-xl font-semibold text-zinc-50 tracking-tight">Carnet no registrado</h2>
            <p class="text-sm text-zinc-400">
              No encontramos ningún socio activo o histórico con el CI
              <span class="font-mono font-medium text-zinc-200 tabular-nums">${escapeHTML(unknownCI)}</span>.
            </p>
            <div class="pt-1">
              <button
                type="button"
                id="btn-quick-register-ci"
                class="btn-tactile inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-zinc-50 text-zinc-950 text-xs font-semibold hover:bg-zinc-200"
              >
                <i data-lucide="user-plus" class="w-3.5 h-3.5" aria-hidden="true"></i>
                <span>Registrar este CI</span>
              </button>
            </div>
          </div>
        </div>
      </article>
    `;

    $('#btn-quick-register-ci', dom.kioskCardHost)?.addEventListener('click', () => {
      const ciToRegister = unknownCI;
      clearKioskCard();
      setView('admin');
      openMemberDrawer(null, ciToRegister);
    });
  } else {
    const duplicateBanner = duplicateNotice
      ? `
        <div class="flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-xs font-medium">
          <i data-lucide="shield-check" class="w-4 h-4 shrink-0" aria-hidden="true"></i>
          <span>${escapeHTML(duplicateNotice)}</span>
        </div>
      `
      : '';

    dom.kioskCardHost.innerHTML = `
      <article class="kiosk-card is-${tone}" id="active-kiosk-card">
        <div class="autoclear-track">
          <div class="autoclear-fill is-${tone}" id="kiosk-autoclear-bar"></div>
        </div>
        <div class="status-banner is-${tone}">
          <div class="flex items-center gap-2">
            <i data-lucide="${bannerIcon}" class="w-5 h-5 shrink-0" aria-hidden="true"></i>
            <span class="text-sm font-semibold tracking-wide">${escapeHTML(bannerTitle)}</span>
          </div>
          <span class="font-mono text-xs tabular-nums opacity-90">${escapeHTML(bannerMeta)}</span>
        </div>
        <div class="p-5 sm:p-6 flex flex-col sm:flex-row items-center sm:items-start gap-5">
          <div class="kiosk-avatar-ring is-${tone}">
            ${renderAvatarHTML(member.photo, member.name, 'w-24 h-24 sm:w-28 sm:h-28', 'rounded-[18px]', 'text-2xl')}
          </div>
          <div class="flex-1 w-full min-w-0 space-y-3.5 text-center sm:text-left">
            <div class="space-y-1.5">
              <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <h2 class="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-50 leading-tight truncate">
                  ${escapeHTML(member.name)}
                </h2>
                <span class="badge-area self-center sm:self-auto">
                  <i data-lucide="dumbbell" class="w-3 h-3 text-zinc-400" aria-hidden="true"></i>
                  ${escapeHTML(member.area)}
                </span>
              </div>
              <p class="font-mono text-xs sm:text-sm text-zinc-400 tabular-nums">
                CI ${escapeHTML(member.ci)} · ${escapeHTML(PLANS[member.plan]?.label || member.plan)}
              </p>
            </div>

            ${duplicateBanner}

            <div class="p-3.5 rounded-xl bg-[#09090B] border border-white/[0.08]">
              ${detailHTML}
            </div>
          </div>
        </div>
      </article>
    `;
  }

  refreshIcons(dom.kioskCardHost);
  bindAvatarFallbacks(dom.kioskCardHost);

  const card = $('#active-kiosk-card', dom.kioskCardHost);
  const progressBar = $('#kiosk-autoclear-bar', dom.kioskCardHost);

  // Forzar reflow para disparar transición scale + blur -> nítido
  if (card) {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        card.classList.add('is-visible');
      });
    });
  }

  startAutoClear(progressBar, 6000);
}

function buildPlanDetailHTML(member, status, tone, justDeducted = false) {
  const isSessions = member.plan === 'sesiones12';
  const endText = formatDateShort(member.endDate);

  if (isSessions) {
    const rem = Math.max(0, Number(member.sessionsRemaining ?? 0));
    const daysText =
      status.daysLeft < 0
        ? `Venció hace ${Math.abs(status.daysLeft)} ${Math.abs(status.daysLeft) === 1 ? 'día' : 'días'}`
        : status.daysLeft === 0
          ? 'Vence hoy'
          : `Vence el ${endText} (${status.daysLeft}d)`;

    let note = '';
    if (justDeducted && rem === 0) {
      note = 'Última sesión utilizada · Recordá renovar el plan antes del próximo ingreso.';
    } else if (justDeducted) {
      note = 'Se descontó 1 sesión automáticamente en este ingreso.';
    } else if (rem === 0) {
      note = 'Sin sesiones disponibles. Renová el plan en el Panel Admin.';
    }

    return `
      <div class="space-y-2.5">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <p class="text-sm font-medium text-zinc-100 tabular-nums">
            Sesiones restantes: <span class="font-mono font-semibold">${rem}</span> de 12
          </p>
          <span class="text-xs text-zinc-400 tabular-nums">${escapeHTML(daysText)}</span>
        </div>
        ${renderSessionsGridHTML(rem, tone === 'warning' ? 'warning' : 'allowed', justDeducted)}
        ${note ? `<p class="text-xs ${tone === 'denied' ? 'text-red-400' : tone === 'warning' ? 'text-amber-300' : 'text-zinc-400'}">${escapeHTML(note)}</p>` : ''}
      </div>
    `;
  }

  // Mensual ilimitado
  let message = '';
  let textColor = 'text-emerald-400';
  if (status.daysLeft < 0) {
    const d = Math.abs(status.daysLeft);
    message = d === 1 ? 'Venció hace 1 día' : `Venció hace ${d} días`;
    textColor = 'text-red-400';
  } else if (status.daysLeft === 0) {
    message = 'Tu plan vence hoy';
    textColor = 'text-amber-300';
  } else if (status.daysLeft === 1) {
    message = 'Te queda 1 día';
    textColor = 'text-amber-300';
  } else if (status.daysLeft <= 3) {
    message = `Te quedan ${status.daysLeft} días`;
    textColor = 'text-amber-300';
  } else {
    message = `Te quedan ${status.daysLeft} días`;
    textColor = 'text-emerald-400';
  }

  return `
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="space-y-0.5">
        <p class="text-xs text-zinc-500">Vencimiento del plan</p>
        <p class="text-sm font-medium text-zinc-100 tabular-nums">${escapeHTML(endText)}</p>
      </div>
      <div class="text-left sm:text-right">
        <p class="text-sm font-semibold tabular-nums ${textColor}">${escapeHTML(message)}</p>
        <p class="text-[11px] text-zinc-500">Acceso ilimitado en área habilitada</p>
      </div>
    </div>
  `;
}

function handleKioskCheckIn(rawCI) {
  const ci = String(rawCI || '').replace(/\D/g, '');
  if (!ci) {
    triggerInputShake();
    focusKioskInput();
    return;
  }

  dom.kioskCiInput.value = '';
  const member = state.members.find((m) => m.ci === ci);
  const nowTs = Date.now();
  const timeNowStr = formatTimeHM(nowTs);

  // 1. No existe
  if (!member) {
    playDenied();
    showKioskCard({
      tone: 'denied',
      bannerTitle: 'ACCESO DENEGADO',
      bannerMeta: `CI no encontrado · ${timeNowStr}`,
      member: null,
      unknownCI: ci,
      detailHTML: '',
    });
    return;
  }

  // 2. Protección anti-doble descuento (ya ingresó hoy)
  const existingToday = state.attendance.find(
    (log) => log.memberId === member.id && isSameLocalDay(log.timestamp, nowTs)
  );

  if (existingToday) {
    const statusNow = getMemberStatus(member);
    const alreadyTime = formatTimeHM(existingToday.timestamp);
    playAllowed();
    showKioskCard({
      tone: 'allowed',
      bannerTitle: 'ACCESO PERMITIDO',
      bannerMeta: `Verificado · ${timeNowStr}`,
      member,
      duplicateNotice: `Ingreso ya registrado hoy a las ${alreadyTime} · Sin descuento adicional`,
      detailHTML: buildPlanDetailHTML(member, statusNow, 'allowed', false),
    });
    return;
  }

  // 3. Evaluar estado actual
  const preStatus = getMemberStatus(member);

  if (preStatus.code === 'expired') {
    playDenied();
    showKioskCard({
      tone: 'denied',
      bannerTitle: 'ACCESO DENEGADO',
      bannerMeta: `${preStatus.label} · ${timeNowStr}`,
      member,
      detailHTML: buildPlanDetailHTML(member, preStatus, 'denied', false),
    });
    return;
  }

  // 4. Permitir ingreso (descontar 1 sesión en vivo si es plan 12 sesiones)
  let justDeducted = false;
  if (member.plan === 'sesiones12') {
    member.sessionsRemaining = Math.max(0, Number(member.sessionsRemaining ?? 0) - 1);
    justDeducted = true;
  }

  const isWarningPostEntry =
    preStatus.daysLeft <= 3 ||
    (member.plan === 'sesiones12' && member.sessionsRemaining <= 2);

  const tone = isWarningPostEntry ? 'warning' : 'allowed';
  const bannerTitle = isWarningPostEntry ? 'POR VENCER' : 'ACCESO PERMITIDO';

  let bannerMeta = `Registrado · ${timeNowStr}`;
  if (member.plan === 'sesiones12' && member.sessionsRemaining === 0) {
    bannerMeta = `Última sesión · ${timeNowStr}`;
  } else if (isWarningPostEntry) {
    bannerMeta = `Paso permitido con aviso · ${timeNowStr}`;
  }

  const remainingSummary =
    member.plan === 'sesiones12'
      ? `${member.sessionsRemaining} de 12 sesiones`
      : preStatus.daysLeft === 0
        ? 'Vence hoy'
        : `${preStatus.daysLeft} ${preStatus.daysLeft === 1 ? 'día restante' : 'días restantes'}`;

  state.attendance.unshift({
    id: createId('att'),
    memberId: member.id,
    ci: member.ci,
    name: member.name,
    photo: member.photo || '',
    area: member.area,
    plan: member.plan,
    timestamp: nowTs,
    statusCode: tone,
    remainingSummary,
  });

  persistState();

  if (tone === 'warning') {
    playWarning();
  } else {
    playAllowed();
  }

  const postStatusForView = {
    ...preStatus,
    sessionsRemaining: member.plan === 'sesiones12' ? member.sessionsRemaining : null,
  };

  showKioskCard({
    tone,
    bannerTitle,
    bannerMeta,
    member,
    detailHTML: buildPlanDetailHTML(member, postStatusForView, tone, justDeducted),
  });
}

// ============================================================================
// PANEL ADMIN — KPIs, Directorio y Bitácora
// ============================================================================
function computeKPIs() {
  let activeOrExpiring = 0;
  let expiringCount = 0;

  for (const m of state.members) {
    const st = getMemberStatus(m);
    if (st.code === 'active' || st.code === 'expiring') {
      activeOrExpiring += 1;
    }
    if (st.code === 'expiring') {
      expiringCount += 1;
    }
  }

  const checkinsToday = state.attendance.filter((a) => isSameLocalDay(a.timestamp)).length;
  const revenueMonth = state.payments
    .filter((p) => isCurrentLocalMonth(p.date))
    .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

  return {
    totalMembers: state.members.length,
    activeCount: activeOrExpiring,
    checkinsToday,
    expiringCount,
    revenueMonth,
  };
}

function getFilteredMembers() {
  const q = normalizeText(searchQuery);
  return state.members
    .map((member) => ({ member, status: getMemberStatus(member) }))
    .filter(({ member, status }) => {
      if (statusFilter !== 'all' && status.code !== statusFilter) return false;
      if (areaFilter !== 'all' && member.area !== areaFilter) return false;
      if (q) {
        const matchName = normalizeText(member.name).includes(q);
        const matchCI = member.ci.includes(q.replace(/\D/g, '') || q);
        if (!matchName && !matchCI) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const rank = { expiring: 0, expired: 1, active: 2 };
      return (rank[a.status.code] - rank[b.status.code]) || a.member.name.localeCompare(b.member.name, 'es');
    });
}

function renderAdmin() {
  dom.adminTodayLabel.textContent = formatDateLongToday();

  const kpis = computeKPIs();
  dom.kpiActiveCount.textContent = String(kpis.activeCount);
  dom.kpiTotalLabel.textContent = `de ${kpis.totalMembers}`;
  dom.kpiCheckinsToday.textContent = String(kpis.checkinsToday);
  dom.kpiExpiringCount.textContent = String(kpis.expiringCount);
  dom.kpiRevenueMonth.textContent = formatBs(kpis.revenueMonth);
  dom.badgeCountDirectory.textContent = String(kpis.totalMembers);
  dom.badgeCountLog.textContent = String(kpis.checkinsToday);

  renderMembersTable();
  renderAttendanceTable();
}

function renderMembersTable() {
  const rows = getFilteredMembers();
  dom.membersEmpty.classList.toggle('hidden', rows.length > 0);
  dom.membersTbody.parentElement.classList.toggle('hidden', rows.length === 0);

  if (rows.length === 0) {
    dom.membersTbody.innerHTML = '';
    return;
  }

  dom.membersTbody.innerHTML = rows
    .map(({ member, status }) => {
      const badgeCls =
        status.code === 'active'
          ? 'badge-active'
          : status.code === 'expiring'
            ? 'badge-expiring'
            : 'badge-expired';

      let progressHTML = '';
      if (member.plan === 'sesiones12') {
        const rem = Math.max(0, Number(member.sessionsRemaining ?? 0));
        const pct = Math.min(100, Math.round((rem / 12) * 100));
        const barColor =
          status.code === 'expired'
            ? 'bg-red-500'
            : status.code === 'expiring'
              ? 'bg-amber-500'
              : 'bg-emerald-500';
        progressHTML = `
          <div class="space-y-1.5 min-w-[145px]">
            <div class="flex items-center justify-between gap-2 text-xs">
              <span class="text-zinc-200 font-medium">12 sesiones</span>
              <span class="font-mono text-zinc-400 tabular-nums">${rem}/12</span>
            </div>
            <div class="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
              <div class="h-full ${barColor} rounded-full" style="width:${pct}%"></div>
            </div>
            <p class="text-[11px] text-zinc-500 tabular-nums">Vence ${escapeHTML(formatDateShort(member.endDate))}</p>
          </div>
        `;
      } else {
        const daysLabel =
          status.daysLeft < 0
            ? `Venció hace ${Math.abs(status.daysLeft)}d`
            : status.daysLeft === 0
              ? 'Vence hoy'
              : `${status.daysLeft}d restantes`;
        const daysCls =
          status.code === 'expired'
            ? 'text-red-400'
            : status.code === 'expiring'
              ? 'text-amber-400'
              : 'text-zinc-400';
        progressHTML = `
          <div class="space-y-0.5 min-w-[145px]">
            <p class="text-xs text-zinc-200 font-medium">Mensual Ilimitado</p>
            <p class="text-[11px] ${daysCls} tabular-nums">${escapeHTML(daysLabel)} · ${escapeHTML(formatDateShort(member.endDate))}</p>
          </div>
        `;
      }

      return `
        <tr>
          <td data-primary="true">
            <div class="flex items-center gap-3 min-w-0">
              ${renderAvatarHTML(member.photo, member.name, 'w-9 h-9', 'rounded-xl', 'text-xs')}
              <div class="min-w-0">
                <p class="font-medium text-zinc-100 truncate">${escapeHTML(member.name)}</p>
                <p class="text-xs text-zinc-500 font-mono tabular-nums">Cel. ${escapeHTML(member.phone)}</p>
              </div>
            </div>
          </td>
          <td data-label="CI">
            <span class="font-mono text-xs text-zinc-300 tabular-nums">${escapeHTML(member.ci)}</span>
          </td>
          <td data-label="Área">
            <span class="badge-area">${escapeHTML(member.area)}</span>
          </td>
          <td data-label="Plan">
            ${progressHTML}
          </td>
          <td data-label="Estado">
            <span class="badge-status ${badgeCls}">
              <span class="w-1.5 h-1.5 rounded-full bg-current" aria-hidden="true"></span>
              ${escapeHTML(status.label)}
            </span>
          </td>
          <td data-actions="true">
            <div class="flex items-center justify-end gap-1.5">
              <button
                type="button"
                class="btn-tactile btn-ghost-hover inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-[#18181B] border border-white/[0.08] text-xs font-medium text-emerald-400"
                data-action="renew"
                data-id="${escapeHTML(member.id)}"
                title="Renovar 30 días / recargar 12 sesiones"
              >
                <i data-lucide="refresh-cw" class="w-3.5 h-3.5" aria-hidden="true"></i>
                <span>Renovar</span>
              </button>
              <button
                type="button"
                class="btn-tactile btn-ghost-hover inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#18181B] border border-white/[0.08] text-zinc-400"
                data-action="edit"
                data-id="${escapeHTML(member.id)}"
                aria-label="Editar ${escapeHTML(member.name)}"
                title="Editar socio"
              >
                <i data-lucide="pencil" class="w-3.5 h-3.5" aria-hidden="true"></i>
              </button>
              <button
                type="button"
                class="btn-tactile inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#18181B] border border-white/[0.08] text-zinc-400 hover:text-red-400 hover:border-red-500/30"
                data-action="delete"
                data-id="${escapeHTML(member.id)}"
                aria-label="Eliminar ${escapeHTML(member.name)}"
                title="Eliminar socio"
              >
                <i data-lucide="trash-2" class="w-3.5 h-3.5" aria-hidden="true"></i>
              </button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');

  refreshIcons(dom.membersTbody);
  bindAvatarFallbacks(dom.membersTbody);

  $$('[data-action]', dom.membersTbody).forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      const action = btn.dataset.action;
      if (action === 'renew') renewMember(id);
      if (action === 'edit') openMemberDrawer(id);
      if (action === 'delete') promptDeleteMember(id);
    });
  });
}

function renderAttendanceTable() {
  const todayLogs = state.attendance
    .filter((entry) => isSameLocalDay(entry.timestamp))
    .sort((a, b) => b.timestamp - a.timestamp);

  dom.attendanceEmpty.classList.toggle('hidden', todayLogs.length > 0);
  dom.attendanceTbody.parentElement.classList.toggle('hidden', todayLogs.length === 0);

  if (todayLogs.length === 0) {
    dom.attendanceTbody.innerHTML = '';
    return;
  }

  dom.attendanceTbody.innerHTML = todayLogs
    .map((entry) => {
      const statusDot = entry.statusCode === 'warning' ? 'bg-amber-400' : 'bg-emerald-400';
      return `
        <tr>
          <td data-label="Hora">
            <div class="inline-flex items-center gap-2">
              <span class="w-1.5 h-1.5 rounded-full ${statusDot}" aria-hidden="true"></span>
              <span class="font-mono text-xs text-zinc-200 tabular-nums">${escapeHTML(formatTimeHMS(entry.timestamp))}</span>
            </div>
          </td>
          <td data-primary="true">
            <div class="flex items-center gap-3 min-w-0">
              ${renderAvatarHTML(entry.photo, entry.name, 'w-8 h-8', 'rounded-lg', 'text-[11px]')}
              <div class="min-w-0">
                <p class="font-medium text-zinc-100 truncate">${escapeHTML(entry.name)}</p>
                <p class="text-xs text-zinc-500 font-mono tabular-nums">CI ${escapeHTML(entry.ci)}</p>
              </div>
            </div>
          </td>
          <td data-label="Área">
            <span class="badge-area">${escapeHTML(entry.area)}</span>
          </td>
          <td data-label="Plan">
            <span class="text-xs text-zinc-300">${escapeHTML(PLANS[entry.plan]?.shortLabel || entry.plan)}</span>
          </td>
          <td data-label="Saldo">
            <span class="text-xs font-mono tabular-nums ${entry.statusCode === 'warning' ? 'text-amber-300' : 'text-zinc-300'}">
              ${escapeHTML(entry.remainingSummary)}
            </span>
          </td>
        </tr>
      `;
    })
    .join('');

  bindAvatarFallbacks(dom.attendanceTbody);
}

// ============================================================================
// Acciones de Socio: Renovar en 1 clic, Eliminar y Reiniciar Demo
// ============================================================================
function renewMember(memberId) {
  const member = state.members.find((m) => m.id === memberId);
  if (!member) return;

  const today = toLocalISODate(new Date());
  if (member.plan === 'sesiones12') {
    member.startDate = today;
    member.endDate = addDaysISO(today, 30);
    member.sessionsTotal = 12;
    member.sessionsRemaining = 12;
  } else {
    const baseDate = member.endDate >= today ? member.endDate : today;
    if (member.endDate < today) {
      member.startDate = today;
    }
    member.endDate = addDaysISO(baseDate, 30);
  }

  const amount = Number(member.amount) || getSuggestedPrice(member.area, member.plan);
  state.payments.push({
    id: createId('pay'),
    memberId: member.id,
    memberName: member.name,
    amount,
    date: today,
    type: 'renovation',
  });

  persistState();
  renderAdmin();

  toast({
    type: 'success',
    title: 'Plan renovado',
    description: `${member.name} · ${formatBs(amount)} · Vence ${formatDateShort(member.endDate)}`,
  });
}

function openConfirmModal({ title, message, acceptLabel, tone = 'danger', onConfirm }) {
  dom.confirmTitle.textContent = title;
  dom.confirmMessage.textContent = message;
  dom.confirmAcceptBtn.textContent = acceptLabel;

  if (tone === 'danger') {
    dom.confirmIconBox.className = 'w-9 h-9 rounded-xl bg-red-500/12 border border-red-500/25 flex items-center justify-center text-red-400 shrink-0';
    dom.confirmAcceptBtn.className = 'btn-tactile h-9 px-4 rounded-lg bg-red-500 text-white text-xs font-semibold hover:bg-red-400';
  } else {
    dom.confirmIconBox.className = 'w-9 h-9 rounded-xl bg-amber-500/12 border border-amber-500/25 flex items-center justify-center text-amber-400 shrink-0';
    dom.confirmAcceptBtn.className = 'btn-tactile h-9 px-4 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400';
  }

  confirmCallback = onConfirm;
  dom.confirmDialog.showModal();
}

function promptDeleteMember(memberId) {
  const member = state.members.find((m) => m.id === memberId);
  if (!member) return;

  openConfirmModal({
    title: 'Eliminar socio',
    message: `¿Querés eliminar a ${member.name} (CI ${member.ci}) del directorio? Esta acción no se puede deshacer.`,
    acceptLabel: 'Eliminar',
    tone: 'danger',
    onConfirm: () => {
      state.members = state.members.filter((m) => m.id !== memberId);
      persistState();
      renderAdmin();
      toast({
        type: 'info',
        title: 'Socio eliminado',
        description: `${member.name} fue quitado del sistema.`,
      });
    },
  });
}

function promptResetDemo() {
  openConfirmModal({
    title: 'Reiniciar demo',
    message: 'Se restaurarán los 10 socios iniciales, las 4 asistencias simuladas de hoy y la recaudación original del mes.',
    acceptLabel: 'Reiniciar ahora',
    tone: 'warning',
    onConfirm: () => {
      state = resetState();
      statusFilter = 'all';
      areaFilter = 'all';
      searchQuery = '';
      dom.searchMembers.value = '';
      dom.filterArea.value = 'all';
      syncStatusFilterChips();
      clearKioskCard();
      renderAdmin();
      toast({
        type: 'success',
        title: 'Demo restaurada',
        description: 'Datos precargados restablecidos al estado inicial.',
      });
    },
  });
}

// ============================================================================
// Drawer de Registro / Edición (Subida de foto + Cámara web)
// ============================================================================
function updatePhotoPreview(metaText = null) {
  const displayName = dom.memberName.value.trim() || 'Socio';
  if (pendingPhotoDataUrl) {
    dom.photoPreviewBox.innerHTML = `<img src="${escapeHTML(pendingPhotoDataUrl)}" alt="Vista previa" class="w-full h-full object-cover">`;
    dom.btnRemovePhoto.classList.remove('hidden');
    if (metaText) {
      dom.photoMeta.textContent = metaText;
    } else if (pendingPhotoDataUrl.startsWith('data:image/')) {
      const approxKB = Math.max(1, Math.round((pendingPhotoDataUrl.length * 0.75) / 1024));
      dom.photoMeta.textContent = `Foto comprimida lista (~${approxKB} KB en localStorage).`;
    } else {
      dom.photoMeta.textContent = 'Retrato actual cargado.';
    }
  } else {
    dom.photoPreviewBox.innerHTML = `<span class="avatar-fallback w-full h-full text-lg">${escapeHTML(getInitials(displayName))}</span>`;
    dom.btnRemovePhoto.classList.add('hidden');
    dom.photoMeta.textContent = 'Sin foto cargada · se mostrarán iniciales si no subís una.';
  }
}

function stopWebcam() {
  if (webcamStream) {
    webcamStream.getTracks().forEach((track) => track.stop());
    webcamStream = null;
  }
  dom.webcamVideo.srcObject = null;
  dom.webcamContainer.classList.add('hidden');
}

async function openWebcam() {
  if (!navigator.mediaDevices?.getUserMedia) {
    toast({
      type: 'error',
      title: 'Cámara no disponible',
      description: 'Este navegador no soporta captura desde cámara web.',
    });
    return;
  }

  try {
    stopWebcam();
    webcamStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 480 } },
      audio: false,
    });
    dom.webcamVideo.srcObject = webcamStream;
    dom.webcamContainer.classList.remove('hidden');
  } catch {
    toast({
      type: 'warning',
      title: 'Sin acceso a cámara',
      description: 'Revisá los permisos del navegador o subí una imagen desde tu dispositivo.',
    });
  }
}

function updateEndDatePreview() {
  const start = dom.memberStartDate.value;
  if (!start) {
    dom.memberEndPreview.textContent = '';
    return;
  }
  const end = addDaysISO(start, 30);
  dom.memberEndPreview.textContent = `Vence el ${formatDateShort(end)} (+30 días)`;
}

function syncSuggestedAmount() {
  if (amountManuallyEdited) return;
  dom.memberAmount.value = String(getSuggestedPrice(dom.memberArea.value, dom.memberPlan.value));
}

function clearCustomCiError() {
  dom.memberCi.setCustomValidity('');
  dom.errMemberCi.classList.remove('custom-error-visible');
  $('span', dom.errMemberCi).textContent = 'Ingresá un CI numérico válido (5 a 12 dígitos).';
}

function openMemberDrawer(memberId = null, prefillCI = '') {
  stopWebcam();
  dom.memberForm.reset();
  clearCustomCiError();
  editingMemberId = memberId;
  pendingPhotoDataUrl = '';

  const today = toLocalISODate(new Date());

  if (memberId) {
    const member = state.members.find((m) => m.id === memberId);
    if (!member) return;
    dom.drawerTitle.textContent = 'Editar Socio';
    dom.btnSaveLabel.textContent = 'Guardar cambios';
    dom.memberIdInput.value = member.id;
    dom.memberCi.value = member.ci;
    dom.memberPhone.value = member.phone;
    dom.memberName.value = member.name;
    dom.memberArea.value = member.area;
    dom.memberPlan.value = member.plan;
    dom.memberStartDate.value = member.startDate;
    dom.memberAmount.value = String(member.amount || getSuggestedPrice(member.area, member.plan));
    amountManuallyEdited = true;
    pendingPhotoDataUrl = member.photo || '';

    const isSessions = member.plan === 'sesiones12';
    dom.sessionsEditWrapper.classList.toggle('hidden', !isSessions);
    dom.memberSessions.value = String(isSessions ? (member.sessionsRemaining ?? 12) : 12);
  } else {
    dom.drawerTitle.textContent = 'Nuevo Socio';
    dom.btnSaveLabel.textContent = 'Guardar Socio';
    dom.memberIdInput.value = '';
    dom.memberCi.value = prefillCI;
    dom.memberArea.value = 'Pesas / Gym';
    dom.memberPlan.value = 'mensual';
    dom.memberStartDate.value = today;
    amountManuallyEdited = false;
    syncSuggestedAmount();
    dom.sessionsEditWrapper.classList.add('hidden');
    dom.memberSessions.value = '12';
  }

  updatePhotoPreview();
  updateEndDatePreview();
  refreshIcons(dom.memberDrawer);
  dom.memberDrawer.showModal();
}

function handleMemberSubmit(event) {
  event.preventDefault();
  clearCustomCiError();

  const ci = dom.memberCi.value.replace(/\D/g, '');
  dom.memberCi.value = ci;

  // Validar CI único
  const duplicate = state.members.find((m) => m.ci === ci && m.id !== editingMemberId);
  if (duplicate) {
    dom.memberCi.setCustomValidity('CI duplicado');
    $('span', dom.errMemberCi).textContent = `Este CI ya pertenece a ${duplicate.name}.`;
    dom.errMemberCi.classList.add('custom-error-visible');
  }

  if (!dom.memberForm.checkValidity()) {
    const firstInvalid = $(':invalid', dom.memberForm);
    firstInvalid?.focus();
    return;
  }

  const name = dom.memberName.value.trim();
  const phone = dom.memberPhone.value.replace(/\D/g, '');
  const area = dom.memberArea.value;
  const plan = dom.memberPlan.value;
  const startDate = dom.memberStartDate.value;
  const endDate = addDaysISO(startDate, 30);
  const amount = Math.max(1, Math.round(Number(dom.memberAmount.value) || getSuggestedPrice(area, plan)));

  if (editingMemberId) {
    const member = state.members.find((m) => m.id === editingMemberId);
    if (!member) return;

    member.ci = ci;
    member.name = name;
    member.phone = phone;
    member.area = area;
    member.plan = plan;
    member.startDate = startDate;
    member.endDate = endDate;
    member.amount = amount;
    member.photo = pendingPhotoDataUrl;
    if (plan === 'sesiones12') {
      const clamped = Math.min(12, Math.max(0, Math.round(Number(dom.memberSessions.value ?? 12))));
      member.sessionsTotal = 12;
      member.sessionsRemaining = clamped;
    } else {
      member.sessionsTotal = null;
      member.sessionsRemaining = null;
    }

    persistState();
    renderAdmin();
    closeTopLayer(dom.memberDrawer);
    toast({
      type: 'success',
      title: 'Socio actualizado',
      description: `${name} · CI ${ci}`,
    });
  } else {
    const newMember = {
      id: createId('m'),
      ci,
      name,
      phone,
      area,
      plan,
      startDate,
      endDate,
      sessionsTotal: plan === 'sesiones12' ? 12 : null,
      sessionsRemaining: plan === 'sesiones12' ? 12 : null,
      amount,
      photo: pendingPhotoDataUrl,
    };

    state.members.unshift(newMember);
    state.payments.push({
      id: createId('pay'),
      memberId: newMember.id,
      memberName: newMember.name,
      amount,
      date: startDate,
      type: 'new',
    });

    persistState();
    renderAdmin();
    closeTopLayer(dom.memberDrawer);
    toast({
      type: 'success',
      title: 'Socio registrado',
      description: `${name} (CI ${ci}) ya puede ingresar desde el Kiosco.`,
    });
  }
}

// ============================================================================
// Sincronización de filtros
// ============================================================================
function syncStatusFilterChips() {
  $$('[data-status-filter]').forEach((chip) => {
    chip.setAttribute('aria-pressed', String(chip.dataset.statusFilter === statusFilter));
  });
}

// ============================================================================
// Inicialización y Eventos
// ============================================================================
function bindEvents() {
  // Navegación principal
  dom.tabModeKiosk.addEventListener('click', () => setView('kiosk'));
  dom.tabModeAdmin.addEventListener('click', () => setView('admin'));

  // Audio mute
  dom.btnToggleMute.addEventListener('click', () => {
    const nowMuted = toggleMuted();
    syncMuteUI();
    toast({
      type: 'info',
      title: nowMuted ? 'Audio silenciado' : 'Audio activado',
      description: nowMuted ? 'No se reproducirán tonos en recepción.' : 'Tonos de acceso habilitados.',
      duration: 2400,
    });
  });

  // Formulario Kiosco
  dom.kioskForm.addEventListener('submit', (e) => {
    e.preventDefault();
    handleKioskCheckIn(dom.kioskCiInput.value);
  });

  // Si empieza a teclear otro CI, cancelar la auto-limpieza de inmediato
  dom.kioskCiInput.addEventListener('input', () => {
    const clean = dom.kioskCiInput.value.replace(/\D/g, '');
    if (clean !== dom.kioskCiInput.value) {
      dom.kioskCiInput.value = clean;
    }
    if (isCardShowing && clean.length > 0) {
      cancelAutoClear();
    }
  });

  // Foco automático permanente y captura de teclado numérico en Modo Kiosco
  document.addEventListener('keydown', (e) => {
    if (currentView !== 'kiosk' || anyDialogOpen()) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (e.key === 'Escape' && isCardShowing) {
      clearKioskCard();
      dom.kioskCiInput.value = '';
      focusKioskInput();
      return;
    }

    if (/^[0-9]$/.test(e.key) && document.activeElement !== dom.kioskCiInput) {
      if (isCardShowing) cancelAutoClear();
      dom.kioskCiInput.focus({ preventScroll: true });
    }
  });

  dom.viewKiosk.addEventListener('click', (e) => {
    if (e.target.closest('button, a, input, select')) return;
    focusKioskInput();
  });

  // Panel Admin
  dom.adminTabDirectory.addEventListener('click', () => setAdminTab('directory'));
  dom.adminTabLog.addEventListener('click', () => setAdminTab('log'));

  dom.btnNewMember.addEventListener('click', () => openMemberDrawer(null));
  dom.btnResetDemo.addEventListener('click', promptResetDemo);

  dom.kpiExpiringBtn.addEventListener('click', () => {
    setAdminTab('directory');
    statusFilter = 'expiring';
    syncStatusFilterChips();
    renderMembersTable();
  });

  dom.searchMembers.addEventListener('input', () => {
    searchQuery = dom.searchMembers.value;
    renderMembersTable();
  });

  dom.filterArea.addEventListener('change', () => {
    areaFilter = dom.filterArea.value;
    renderMembersTable();
  });

  $$('[data-status-filter]').forEach((chip) => {
    chip.addEventListener('click', () => {
      statusFilter = chip.dataset.statusFilter;
      syncStatusFilterChips();
      renderMembersTable();
    });
  });

  dom.btnClearFilters.addEventListener('click', () => {
    searchQuery = '';
    statusFilter = 'all';
    areaFilter = 'all';
    dom.searchMembers.value = '';
    dom.filterArea.value = 'all';
    syncStatusFilterChips();
    renderMembersTable();
  });

  // Drawer de socio
  dom.btnCloseDrawer.addEventListener('click', () => closeTopLayer(dom.memberDrawer));
  dom.btnCancelDrawer.addEventListener('click', () => closeTopLayer(dom.memberDrawer));
  dom.memberDrawer.addEventListener('close', () => {
    stopWebcam();
    dom.memberDrawer.returnValue = '';
  });

  dom.memberForm.addEventListener('submit', handleMemberSubmit);
  dom.memberCi.addEventListener('input', () => {
    dom.memberCi.value = dom.memberCi.value.replace(/\D/g, '');
    clearCustomCiError();
  });
  dom.memberPhone.addEventListener('input', () => {
    dom.memberPhone.value = dom.memberPhone.value.replace(/\D/g, '');
  });
  dom.memberName.addEventListener('input', () => {
    if (!pendingPhotoDataUrl) updatePhotoPreview();
  });

  dom.memberArea.addEventListener('change', syncSuggestedAmount);
  dom.memberPlan.addEventListener('change', () => {
    syncSuggestedAmount();
    const isSessions = dom.memberPlan.value === 'sesiones12';
    dom.sessionsEditWrapper.classList.toggle('hidden', !editingMemberId || !isSessions);
  });
  dom.memberStartDate.addEventListener('change', updateEndDatePreview);
  dom.memberAmount.addEventListener('input', () => {
    amountManuallyEdited = true;
  });

  // Subida de fotografía con compresión automática en Canvas
  dom.memberPhotoFile.addEventListener('change', async () => {
    const file = dom.memberPhotoFile.files?.[0];
    if (!file) return;
    try {
      stopWebcam();
      const dataUrl = await compressImageToDataURL(file, 240, 0.75);
      pendingPhotoDataUrl = dataUrl;
      updatePhotoPreview();
      toast({
        type: 'success',
        title: 'Foto lista',
        description: 'Imagen redimensionada y comprimida a 240×240 px.',
        duration: 2400,
      });
    } catch {
      toast({
        type: 'error',
        title: 'No se pudo procesar la foto',
        description: 'Probá con una imagen JPG, PNG o WebP válida.',
      });
    } finally {
      dom.memberPhotoFile.value = '';
    }
  });

  // Cámara web
  dom.btnOpenWebcam.addEventListener('click', openWebcam);
  dom.btnCancelWebcam.addEventListener('click', stopWebcam);
  dom.btnCaptureWebcam.addEventListener('click', async () => {
    try {
      const dataUrl = await compressImageToDataURL(dom.webcamVideo, 240, 0.75);
      pendingPhotoDataUrl = dataUrl;
      stopWebcam();
      updatePhotoPreview();
      toast({
        type: 'success',
        title: 'Foto capturada',
        description: 'Guardada y comprimida para el carnet del socio.',
        duration: 2400,
      });
    } catch {
      toast({
        type: 'error',
        title: 'Error al capturar',
        description: 'No se pudo tomar la fotografía desde la cámara.',
      });
    }
  });

  dom.btnRemovePhoto.addEventListener('click', () => {
    pendingPhotoDataUrl = '';
    updatePhotoPreview();
  });

  // Modal de confirmación
  dom.confirmDialog.addEventListener('close', () => {
    const result = dom.confirmDialog.returnValue;
    dom.confirmDialog.returnValue = '';
    const cb = confirmCallback;
    confirmCallback = null;
    if (result === 'confirm' && typeof cb === 'function') {
      cb();
    }
  });
}

function init() {
  setupDialogFallbacks();
  syncMuteUI();
  updateClock();
  setInterval(updateClock, 1000);
  renderQuickTestBar();
  bindEvents();
  refreshIcons();
  focusKioskInput();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

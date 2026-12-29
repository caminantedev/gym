/**
 * FORJA Gym — Datos, persistencia en localStorage, utilidades de fecha local
 * (Bolivia UTC-4) y compresión automática de fotografías en Canvas.
 */

export const STORAGE_KEY = 'forja_gym_demo_v1';
export const MUTE_STORAGE_KEY = 'forja_gym_muted_v1';

export const AREAS = [
  'Pesas / Gym',
  'Spinning',
  'Funcional',
  'Full Access',
];

export const PLANS = {
  mensual: {
    id: 'mensual',
    label: 'Mensual Ilimitado',
    shortLabel: 'Mensual',
    durationDays: 30,
    totalSessions: null,
  },
  sesiones12: {
    id: 'sesiones12',
    label: '3x Semana — 12 sesiones',
    shortLabel: '12 sesiones',
    durationDays: 30,
    totalSessions: 12,
  },
};

export const SUGGESTED_PRICES = {
  'Pesas / Gym': { mensual: 250, sesiones12: 190 },
  Spinning: { mensual: 260, sesiones12: 200 },
  Funcional: { mensual: 270, sesiones12: 210 },
  'Full Access': { mensual: 340, sesiones12: 260 },
};

export const QUICK_TEST_CASES = [
  { ci: '8421950', label: 'Activo · Mensual', area: 'Pesas', tone: 'emerald' },
  { ci: '7319042', label: '8/12 · Descuenta 1', area: 'Spinning', tone: 'emerald' },
  { ci: '6194820', label: '1/12 · Última sesión', area: 'Full Access', tone: 'amber' },
  { ci: '5082714', label: 'Vencido por fecha', area: 'Pesas', tone: 'red' },
  { ci: '9246103', label: '0/12 · Sin sesiones', area: 'Spinning', tone: 'red' },
];

const MONTHS_SHORT_ES = [
  'ene', 'feb', 'mar', 'abr', 'may', 'jun',
  'jul', 'ago', 'sep', 'oct', 'nov', 'dic',
];

/**
 * Convierte un Date a cadena YYYY-MM-DD usando exclusivamente hora local
 * para evitar desfases UTC en Bolivia (UTC-4).
 */
export function toLocalISODate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parsea YYYY-MM-DD a Date en medianoche local.
 */
export function parseLocalISODate(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  return new Date(y, m - 1, d);
}

/**
 * Suma o resta días calendario a una fecha ISO local.
 */
export function addDaysISO(isoDate, days) {
  const dt = parseLocalISODate(isoDate);
  dt.setDate(dt.getDate() + days);
  return toLocalISODate(dt);
}

/**
 * Días enteros de diferencia respecto a hoy local:
 * < 0 vencido, 0 vence hoy, > 0 días restantes.
 */
export function diffDaysFromToday(isoDate) {
  const today = parseLocalISODate(toLocalISODate(new Date()));
  const target = parseLocalISODate(isoDate);
  const msPerDay = 86400000;
  return Math.round((target.getTime() - today.getTime()) / msPerDay);
}

/**
 * Determina si dos timestamps (ms o ISO) corresponden al mismo día local.
 */
export function isSameLocalDay(tsA, tsB = Date.now()) {
  const a = new Date(tsA);
  const b = new Date(tsB);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * Determina si una fecha ISO (YYYY-MM-DD) o timestamp cae en el mes local actual.
 */
export function isCurrentLocalMonth(value, ref = new Date()) {
  const dt =
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? parseLocalISODate(value)
      : new Date(value);
  return dt.getFullYear() === ref.getFullYear() && dt.getMonth() === ref.getMonth();
}

export function formatDateShort(isoDate) {
  const dt = parseLocalISODate(isoDate);
  const day = dt.getDate();
  const mon = MONTHS_SHORT_ES[dt.getMonth()];
  const year = dt.getFullYear();
  return `${day} ${mon} ${year}`;
}

export function formatDateLongToday() {
  try {
    return new Intl.DateTimeFormat('es-BO', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date());
  } catch {
    return formatDateShort(toLocalISODate());
  }
}

export function formatTimeHM(ts) {
  const dt = new Date(ts);
  const h = String(dt.getHours()).padStart(2, '0');
  const m = String(dt.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function formatTimeHMS(ts = Date.now()) {
  const dt = new Date(ts);
  const h = String(dt.getHours()).padStart(2, '0');
  const m = String(dt.getMinutes()).padStart(2, '0');
  const s = String(dt.getSeconds()).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export function formatBs(amount) {
  const n = Math.round(Number(amount) || 0);
  const formatted = n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `Bs. ${formatted}`;
}

export function getSuggestedPrice(area, planId) {
  return SUGGESTED_PRICES[area]?.[planId] ?? 250;
}

export function normalizeText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function getInitials(fullName) {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'FG';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

/**
 * Genera un id único ligero compatible con todos los navegadores.
 */
export function createId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Evaluación pura del estado actual de un socio.
 */
export function getMemberStatus(member) {
  const daysLeft = diffDaysFromToday(member.endDate);
  const isSessionsPlan = member.plan === 'sesiones12';
  const sessionsTotal = isSessionsPlan ? 12 : null;
  const sessionsRemaining = isSessionsPlan
    ? Math.max(0, Number(member.sessionsRemaining ?? 0))
    : null;

  if (daysLeft < 0) {
    const daysAgo = Math.abs(daysLeft);
    return {
      code: 'expired',
      label: 'Vencido',
      reason:
        daysAgo === 1
          ? 'Plan vencido hace 1 día'
          : `Plan vencido hace ${daysAgo} días`,
      daysLeft,
      sessionsTotal,
      sessionsRemaining,
    };
  }

  if (isSessionsPlan && sessionsRemaining <= 0) {
    return {
      code: 'expired',
      label: 'Sin sesiones',
      reason: 'Sin sesiones disponibles (0 de 12)',
      daysLeft,
      sessionsTotal,
      sessionsRemaining: 0,
    };
  }

  if (daysLeft <= 3 || (isSessionsPlan && sessionsRemaining <= 2)) {
    let reason = 'Plan por vencer';
    if (isSessionsPlan && sessionsRemaining === 1) {
      reason = 'Última sesión disponible';
    } else if (isSessionsPlan && sessionsRemaining === 2) {
      reason = 'Solo quedan 2 sesiones';
    } else if (daysLeft === 0) {
      reason = 'Vence hoy';
    } else if (daysLeft === 1) {
      reason = 'Vence mañana';
    } else {
      reason = `Vence en ${daysLeft} días`;
    }

    return {
      code: 'expiring',
      label: 'Por vencer',
      reason,
      daysLeft,
      sessionsTotal,
      sessionsRemaining,
    };
  }

  return {
    code: 'active',
    label: 'Activo',
    reason: 'Plan vigente',
    daysLeft,
    sessionsTotal,
    sessionsRemaining,
  };
}

/**
 * Timestamp seguro dentro del día local actual (nunca en el día anterior ni futuro).
 */
function timestampTodayMinutesAgo(minutesAgo) {
  const now = Date.now();
  const startOfDay = new Date();
  startOfDay.setHours(0, 5, 0, 0);
  const candidate = now - minutesAgo * 60000;
  return Math.max(startOfDay.getTime(), candidate);
}

/**
 * Crea el estado inicial realista con 10 socios bolivianos/latinoamericanos,
 * fechas dinámicas relativas a hoy y 4 asistencias previas del día.
 * Nota: Los 5 socios de QUICK_TEST_CASES quedan sin ingreso previo hoy para que
 * cada chip demuestre su comportamiento exacto al primer clic.
 */
export function createInitialState() {
  const today = toLocalISODate(new Date());

  const members = [
    {
      id: 'm_01',
      ci: '8421950',
      name: 'Mateo Mamani Quispe',
      phone: '71548290',
      area: 'Pesas / Gym',
      plan: 'mensual',
      startDate: addDaysISO(today, -12),
      endDate: addDaysISO(today, 18),
      sessionsTotal: null,
      sessionsRemaining: null,
      amount: 250,
      photo: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=240&h=240&q=80',
    },
    {
      id: 'm_02',
      ci: '7319042',
      name: 'Valentina Rojas Mendoza',
      phone: '76429108',
      area: 'Spinning',
      plan: 'sesiones12',
      startDate: addDaysISO(today, -11),
      endDate: addDaysISO(today, 19),
      sessionsTotal: 12,
      sessionsRemaining: 8,
      amount: 200,
      photo: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=240&h=240&q=80',
    },
    {
      id: 'm_03',
      ci: '6194820',
      name: 'Santiago Choque Vargas',
      phone: '68415230',
      area: 'Full Access',
      plan: 'sesiones12',
      startDate: addDaysISO(today, -24),
      endDate: addDaysISO(today, 6),
      sessionsTotal: 12,
      sessionsRemaining: 1,
      amount: 260,
      photo: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=240&h=240&q=80',
    },
    {
      id: 'm_04',
      ci: '5082714',
      name: 'Camila Flores Torrico',
      phone: '72984105',
      area: 'Pesas / Gym',
      plan: 'mensual',
      startDate: addDaysISO(today, -35),
      endDate: addDaysISO(today, -5),
      sessionsTotal: null,
      sessionsRemaining: null,
      amount: 250,
      photo: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?auto=format&fit=crop&w=240&h=240&q=80',
    },
    {
      id: 'm_05',
      ci: '9246103',
      name: 'Diego Arancibia Paredes',
      phone: '70194822',
      area: 'Spinning',
      plan: 'sesiones12',
      startDate: addDaysISO(today, -21),
      endDate: addDaysISO(today, 9),
      sessionsTotal: 12,
      sessionsRemaining: 0,
      amount: 200,
      photo: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=240&h=240&q=80',
    },
    {
      id: 'm_06',
      ci: '4873219',
      name: 'Lucía Justiniano Saucedo',
      phone: '77302184',
      area: 'Full Access',
      plan: 'mensual',
      startDate: addDaysISO(today, -28),
      endDate: addDaysISO(today, 2),
      sessionsTotal: null,
      sessionsRemaining: null,
      amount: 340,
      photo: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=240&h=240&q=80',
    },
    {
      id: 'm_07',
      ci: '7654321',
      name: 'Sebastián Terrazas Peña',
      phone: '69520147',
      area: 'Funcional',
      plan: 'mensual',
      startDate: addDaysISO(today, -6),
      endDate: addDaysISO(today, 24),
      sessionsTotal: null,
      sessionsRemaining: null,
      amount: 270,
      photo: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=240&h=240&q=80',
    },
    {
      id: 'm_08',
      ci: '6839104',
      name: 'Sofía Mercado Villarroel',
      phone: '74819203',
      area: 'Funcional',
      plan: 'sesiones12',
      startDate: addDaysISO(today, -19),
      endDate: addDaysISO(today, 11),
      sessionsTotal: 12,
      sessionsRemaining: 2,
      amount: 210,
      photo: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=240&h=240&q=80',
    },
    {
      id: 'm_09',
      ci: '5412890',
      name: 'Andrés Zeballos Calderón',
      phone: '71894025',
      area: 'Full Access',
      plan: 'mensual',
      startDate: addDaysISO(today, -18),
      endDate: addDaysISO(today, 12),
      sessionsTotal: null,
      sessionsRemaining: null,
      amount: 340,
      photo: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=240&h=240&q=80',
    },
    {
      id: 'm_10',
      ci: '8109475',
      name: 'Mariana Gutiérrez Salazar',
      phone: '67341982',
      area: 'Pesas / Gym',
      plan: 'mensual',
      startDate: addDaysISO(today, -42),
      endDate: addDaysISO(today, -12),
      sessionsTotal: null,
      sessionsRemaining: null,
      amount: 250,
      photo: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=240&h=240&q=80',
    },
  ];

  // 4 asistencias simuladas de hoy (solo socios #6, #7, #8, #9)
  const attendance = [
    {
      id: 'a_01',
      memberId: 'm_07',
      ci: '7654321',
      name: 'Sebastián Terrazas Peña',
      photo: members[6].photo,
      area: 'Funcional',
      plan: 'mensual',
      timestamp: timestampTodayMinutesAgo(28),
      statusCode: 'allowed',
      remainingSummary: '24 días restantes',
    },
    {
      id: 'a_02',
      memberId: 'm_08',
      ci: '6839104',
      name: 'Sofía Mercado Villarroel',
      photo: members[7].photo,
      area: 'Funcional',
      plan: 'sesiones12',
      timestamp: timestampTodayMinutesAgo(74),
      statusCode: 'warning',
      remainingSummary: '2 de 12 sesiones',
    },
    {
      id: 'a_03',
      memberId: 'm_06',
      ci: '4873219',
      name: 'Lucía Justiniano Saucedo',
      photo: members[5].photo,
      area: 'Full Access',
      plan: 'mensual',
      timestamp: timestampTodayMinutesAgo(132),
      statusCode: 'warning',
      remainingSummary: '2 días restantes',
    },
    {
      id: 'a_04',
      memberId: 'm_09',
      ci: '5412890',
      name: 'Andrés Zeballos Calderón',
      photo: members[8].photo,
      area: 'Full Access',
      plan: 'mensual',
      timestamp: timestampTodayMinutesAgo(195),
      statusCode: 'allowed',
      remainingSummary: '12 días restantes',
    },
  ];

  // Pagos del mes actual en Bs. (siempre coherentes con el mes en que se abra la demo)
  const now = new Date();
  const safeDay = (offsetBack) => {
    const d = Math.max(1, now.getDate() - offsetBack);
    return toLocalISODate(new Date(now.getFullYear(), now.getMonth(), d));
  };

  const payments = [
    { id: 'p_01', memberId: 'm_01', memberName: 'Mateo Mamani Quispe', amount: 250, date: safeDay(12), type: 'renovation' },
    { id: 'p_02', memberId: 'm_02', memberName: 'Valentina Rojas Mendoza', amount: 200, date: safeDay(11), type: 'new' },
    { id: 'p_03', memberId: 'm_03', memberName: 'Santiago Choque Vargas', amount: 260, date: safeDay(20), type: 'renovation' },
    { id: 'p_04', memberId: 'm_05', memberName: 'Diego Arancibia Paredes', amount: 200, date: safeDay(18), type: 'renovation' },
    { id: 'p_05', memberId: 'm_07', memberName: 'Sebastián Terrazas Peña', amount: 270, date: safeDay(6), type: 'new' },
    { id: 'p_06', memberId: 'm_08', memberName: 'Sofía Mercado Villarroel', amount: 210, date: safeDay(15), type: 'renovation' },
    { id: 'p_07', memberId: 'm_09', memberName: 'Andrés Zeballos Calderón', amount: 340, date: safeDay(14), type: 'renovation' },
  ];

  return { members, attendance, payments };
}

/**
 * Carga el estado desde localStorage; si no existe o está dañado, siembra datos iniciales.
 */
export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const fresh = createInitialState();
      saveState(fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      !Array.isArray(parsed.members) ||
      !Array.isArray(parsed.attendance) ||
      !Array.isArray(parsed.payments)
    ) {
      const fresh = createInitialState();
      saveState(fresh);
      return fresh;
    }
    return parsed;
  } catch {
    return createInitialState();
  }
}

/**
 * Guarda el estado en localStorage manejando errores de cuota de forma segura.
 */
export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err };
  }
}

export function resetState() {
  const fresh = createInitialState();
  saveState(fresh);
  return fresh;
}

/**
 * Redimensiona, recorta en cuadrado centrado y comprime cualquier imagen (File, Blob o Video)
 * a máx. 240x240px JPEG calidad 0.75 en Base64 para proteger la cuota de localStorage.
 */
export async function compressImageToDataURL(source, maxSize = 240, quality = 0.75) {
  const canvas = document.createElement('canvas');
  canvas.width = maxSize;
  canvas.height = maxSize;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    throw new Error('No se pudo inicializar el lienzo de compresión.');
  }

  ctx.fillStyle = '#18181B';
  ctx.fillRect(0, 0, maxSize, maxSize);

  const drawCenteredSquare = (media, width, height) => {
    const side = Math.min(width, height);
    const sx = (width - side) / 2;
    const sy = (height - side) / 2;
    ctx.drawImage(media, sx, sy, side, side, 0, 0, maxSize, maxSize);
  };

  if (source instanceof HTMLVideoElement) {
    const w = source.videoWidth || maxSize;
    const h = source.videoHeight || maxSize;
    // Espejar captura frontal para coincidir con la vista previa
    ctx.save();
    ctx.translate(maxSize, 0);
    ctx.scale(-1, 1);
    drawCenteredSquare(source, w, h);
    ctx.restore();
    return canvas.toDataURL('image/jpeg', quality);
  }

  if (typeof createImageBitmap === 'function' && source instanceof Blob) {
    try {
      const bitmap = await createImageBitmap(source);
      drawCenteredSquare(bitmap, bitmap.width, bitmap.height);
      if (typeof bitmap.close === 'function') bitmap.close();
      return canvas.toDataURL('image/jpeg', quality);
    } catch {
      // Fallback a FileReader + Image
    }
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo de imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagen no válido.'));
      img.onload = () => {
        drawCenteredSquare(img, img.naturalWidth || img.width, img.naturalHeight || img.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(source);
  });
}

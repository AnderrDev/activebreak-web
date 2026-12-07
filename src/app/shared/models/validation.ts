// Limits and regular expressions that replicate the API validation (guide §13.1).
export const VALIDATION = {
  user: {
    name: { min: 5, max: 150, pattern: /^[A-Za-zÁÉÍÓÚÜáéíóúüÑñ]+(?:\s[A-Za-zÁÉÍÓÚÜáéíóúüÑñ]+)*$/ },
    email: { max: 150 },
    password: { min: 8, max: 64, pattern: /^(?=.*[A-Za-z])(?=.*\d)\S{8,64}$/ },
  },
  role: {
    name: { min: 3, max: 40, pattern: /^[a-z]+(?:_[a-z]+)*$/ },
    description: { max: 255 },
  },
  organization: {
    name: {
      min: 3,
      max: 120,
      pattern: /^[A-Za-zÁÉÍÓÚÜáéíóúüÑñ0-9][A-Za-zÁÉÍÓÚÜáéíóúüÑñ0-9\s.,&-]*$/,
    },
    taxId: { pattern: /^\d{9}-\d$/ },
    sector: { min: 3, max: 80, pattern: /^[A-Za-zÁÉÍÓÚÜáéíóúüÑñ\s]+$/ },
  },
  breakCategory: {
    name: {
      min: 3,
      max: 60,
      pattern: /^[A-Za-zÁÉÍÓÚÜáéíóúüÑñ]+(?:[\s-][A-Za-zÁÉÍÓÚÜáéíóúüÑñ]+)*$/,
    },
    description: { max: 500 },
  },
  activeBreak: {
    name: {
      min: 3,
      max: 100,
      pattern: /^[A-Za-zÁÉÍÓÚÜáéíóúüÑñ0-9]+(?:[\s.,()-]+[A-Za-zÁÉÍÓÚÜáéíóúüÑñ0-9]+)*[.)]?$/,
    },
    description: { max: 1000 },
    durationMinutes: { min: 1, max: 30 },
  },
  breakVideo: {
    mimeTypes: ['video/mp4', 'video/webm'],
    maxBytes: 50 * 1024 * 1024,
    accept: 'video/mp4,video/webm',
  },
  reminder: {
    frequencyMinutes: { min: 15, max: 240 },
    time: /^([01]\d|2[0-3]):[0-5]\d$/,
    maxActivePerUser: 3,
  },
  activityHistory: {
    actualDurationMinutes: { min: 0, max: 60 },
    marginOverBreakDuration: 5,
    performedAt: /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/,
  },
  goal: {
    targetBreaks: { min: 1, max: 50 },
    maxDays: 7,
    date: /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/,
  },
} as const;

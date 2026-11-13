// Constants + helpers shared by the browser and the server. No server-only imports here.

export const FIELD_TYPES = [
  { type: 'short', label: 'Short answer', icon: 'Aa' },
  { type: 'long', label: 'Paragraph', icon: '¶' },
  { type: 'email', label: 'Email', icon: '@' },
  { type: 'number', label: 'Number', icon: '#' },
  { type: 'date', label: 'Date', icon: '▦' },
  { type: 'radio', label: 'Multiple choice', icon: '◉' },
  { type: 'checkbox', label: 'Checkboxes', icon: '☑' },
  { type: 'dropdown', label: 'Dropdown', icon: '▾' },
  { type: 'rating', label: 'Rating (1–5)', icon: '★' },
];

export const OPTION_TYPES = ['radio', 'checkbox', 'dropdown'];

export const THEME_COLORS = [
  '#6c4cf5', '#2563eb', '#0891b2', '#059669',
  '#d97706', '#e11d48', '#db2777', '#475569',
];

// Storage choices shown to users — no technology names.
export const STORAGE_MODES = [
  {
    value: 'firestore',
    label: 'Centralized Cloud',
    shortLabel: 'Cloud',
    icon: '☁️',
    desc: 'Fast and reliable. Responses are safely stored in the cloud and also synced to your drive.',
  },
  {
    value: 'sheet',
    label: 'Local Drive',
    shortLabel: 'Drive',
    icon: '📁',
    desc: 'Responses go straight to your personal drive. Perfect if you like to own your data.',
  },
];

export const DEFAULT_SETTINGS = {
  acceptResponses: true,
  requireSignin: false,
  oneResponsePerUser: false,
  captcha: false,
  confirmationMessage: 'Thanks! Your response has been recorded.',
  storageMode: 'firestore',
};

export const DEFAULT_THEME = { color: THEME_COLORS[0] };

export function genId(prefix = 'f') {
  return prefix + '_' + Math.random().toString(36).slice(2, 10);
}

export function newField(type = 'short') {
  const field = { id: genId('f'), type, label: '', description: '', required: false };
  if (OPTION_TYPES.includes(type)) field.options = ['Option 1', 'Option 2'];
  return field;
}

export function typeLabel(type) {
  return FIELD_TYPES.find((t) => t.type === type)?.label || type;
}

export function formatDateTime(ms) {
  if (!ms) return '';
  return new Date(ms).toLocaleString(undefined, {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

export function formatDate(ms) {
  if (!ms) return '';
  return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}












// // Constants + helpers shared by the browser and the server. No server-only imports here.

// export const FIELD_TYPES = [
//   { type: 'short', label: 'Short answer', icon: 'Aa' },
//   { type: 'long', label: 'Paragraph', icon: '¶' },
//   { type: 'email', label: 'Email', icon: '@' },
//   { type: 'number', label: 'Number', icon: '#' },
//   { type: 'date', label: 'Date', icon: '▦' },
//   { type: 'radio', label: 'Multiple choice', icon: '◉' },
//   { type: 'checkbox', label: 'Checkboxes', icon: '☑' },
//   { type: 'dropdown', label: 'Dropdown', icon: '▾' },
//   { type: 'rating', label: 'Rating (1–5)', icon: '★' },
// ];

// export const OPTION_TYPES = ['radio', 'checkbox', 'dropdown'];

// export const THEME_COLORS = [
//   '#6c4cf5', '#2563eb', '#0891b2', '#059669',
//   '#d97706', '#e11d48', '#db2777', '#475569',
// ];

// export const STORAGE_MODES = [
//   { value: 'firestore', label: 'Firestore (fast, recommended)', desc: 'Responses stored in our database + mirrored to your Google Sheet.' },
//   { value: 'sheet', label: 'Google Sheet only', desc: 'Responses go straight to your Google Sheet. Saves our storage, but rate-limited.' },
// ];

// export const DEFAULT_SETTINGS = {
//   acceptResponses: true,
//   requireSignin: false,
//   oneResponsePerUser: false,
//   captcha: false,
//   confirmationMessage: 'Thanks! Your response has been recorded.',
//   storageMode: 'firestore', // NEW
// };

// export const DEFAULT_THEME = { color: THEME_COLORS[0] };

// export function genId(prefix = 'f') {
//   return prefix + '_' + Math.random().toString(36).slice(2, 10);
// }

// export function newField(type = 'short') {
//   const field = { id: genId('f'), type, label: '', description: '', required: false };
//   if (OPTION_TYPES.includes(type)) field.options = ['Option 1', 'Option 2'];
//   return field;
// }

// export function typeLabel(type) {
//   return FIELD_TYPES.find((t) => t.type === type)?.label || type;
// }

// export function formatDateTime(ms) {
//   if (!ms) return '';
//   return new Date(ms).toLocaleString(undefined, {
//     day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
//   });
// }

// export function formatDate(ms) {
//   if (!ms) return '';
//   return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
// }





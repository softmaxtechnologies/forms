// Constants + helpers shared by the browser and the server. No server-only imports here.

export const FIELD_TYPES = [
  { type: 'short', label: 'Short answer', icon: 'Aa' },
  { type: 'long', label: 'Paragraph', icon: '¶' },
  { type: 'email', label: 'Email', icon: '@' },
  { type: 'phone', label: 'Phone / WhatsApp', icon: '📞' },
  { type: 'number', label: 'Number', icon: '#' },
  { type: 'date', label: 'Date', icon: '▦' },
  { type: 'time', label: 'Time', icon: '🕒' },
  { type: 'radio', label: 'Multiple choice', icon: '◉' },
  { type: 'checkbox', label: 'Checkboxes', icon: '☑' },
  { type: 'dropdown', label: 'Dropdown', icon: '▾' },
  { type: 'rating', label: 'Rating (1–5)', icon: '★' },
  { type: 'scale', label: 'Linear scale', icon: '📊' },
  { type: 'file', label: 'File upload', icon: '📎' },
  { type: 'location', label: 'Location (Map)', icon: '📍' },
  { type: 'payment', label: 'Collect payment (UPI)', icon: '💳' },
  { type: 'section', label: 'Section header', icon: '📑' },
];

export const FILE_SIZE_PRESETS_MB = [1, 2, 5, 10, 25];
export const FILE_TYPE_PRESETS = [
  { value: 'all', label: 'All files (Images, PDF, Docs, ZIP)' },
  { value: 'image', label: 'Images only (PNG, JPG, WebP)' },
  { value: 'doc', label: 'Documents only (PDF, Word, Excel)' },
];

export const OPTION_TYPES = ['radio', 'checkbox', 'dropdown'];

export const THEME_COLORS = [
  '#6c4cf5', '#2563eb', '#0891b2', '#059669',
  '#d97706', '#e11d48', '#db2777', '#475569',
];

export const FORM_THEMES = [
  {
    key: 'classic',
    name: 'Classic Form',
    badge: 'Default',
    desc: 'Clean Google-Forms style card with top accent stripe.',
  },
  {
    key: 'split',
    name: 'Split Studio',
    badge: 'New Layout',
    desc: 'Left hero sidebar with floating question cards & live progress.',
  },
  {
    key: 'bento',
    name: 'Modern Bento',
    badge: 'Modular',
    desc: 'Structured dual-column bento cards with crisp answer pills.',
  },
  {
    key: 'neon',
    name: 'Cyber Neon',
    badge: 'Futuristic',
    desc: 'Matte black frame with luminous accent borders & pill inputs.',
  },
  {
    key: 'nature',
    name: 'Organic Paper',
    badge: 'Editorial',
    desc: 'Warm stone editorial typography with botanical soft controls.',
  },
  {
    key: 'compact',
    name: 'Enterprise Deck',
    badge: 'Structured',
    desc: 'Crisp corporate intake layout with numbered left rail tags.',
  },
  {
    key: 'exam',
    name: 'Exam Portal',
    badge: 'IIT-JEE / NEET',
    desc: 'Side question number palette box with live timer, mark for review & JEE/NEET CBT workspace.',
  },
  {
    key: 'focused',
    name: 'Step-by-Step',
    badge: 'One-by-One',
    desc: 'Interactive single-question focus mode with progress bar.',
  },
  {
    key: 'minimal',
    name: 'Minimal Paper',
    badge: 'Editorial',
    desc: 'Crisp flat paper aesthetic with sharp borders and clean type.',
  },
  {
    key: 'glass',
    name: 'Modern Glass',
    badge: 'Gradient',
    desc: 'Vibrant tinted backdrop with frosted-glass question cards.',
  },
  {
    key: 'dark',
    name: 'Midnight Dark',
    badge: 'Dark UI',
    desc: 'High-contrast matte black & grey theme.',
  },
];

// Storage choices shown to users — no technology names.
export const STORAGE_MODES = [
  {
    value: 'sheet',
    label: 'Local Storage',
    shortLabel: 'Local',
    icon: '📁',
    desc: 'Default mode. Answers save straight to your personal Local Drive and stay synced.',
  },
  {
    value: 'firestore',
    label: 'Cloud Save',
    shortLabel: 'Cloud',
    icon: '☁️',
    desc: 'Fast and reliable. Answers save safely in the cloud and also sync to your drive.',
  },
];

export const DEFAULT_SETTINGS = {
  acceptResponses: true,
  requireSignin: false,
  oneResponsePerUser: false,
  captcha: false,
  confirmationMessage: 'Thanks! Your response has been recorded.',
  storageMode: 'sheet',
};

export const DEFAULT_THEME = { color: THEME_COLORS[0], style: 'classic' };

export function genId(prefix = 'f') {
  return prefix + '_' + Math.random().toString(36).slice(2, 10);
}

export function newField(type = 'short') {
  const field = {
    id: genId(type === 'section' ? 'sec' : 'f'),
    type,
    label: type === 'section' ? 'Section Title' : '',
    description: '',
    required: false,
  };
  if (OPTION_TYPES.includes(type)) field.options = ['Option 1', 'Option 2'];
  if (type === 'file') {
    field.maxSizeMb = 5;
    field.allowedFileTypes = 'all';
  }
  if (type === 'scale') {
    field.scaleMax = 5;
    field.scaleMinLabel = 'Low';
    field.scaleMaxLabel = 'High';
  }
  if (type === 'location') {
    field.locationMode = 'any';
  }
  if (type === 'payment') {
    field.upiId = '';
    field.payeeName = '';
    field.paymentNote = '';
    field.amountMode = 'fixed';
    field.amount = 100;
    field.proofMode = 'either';
  }
  return field;
}

export function buildFormUpiUri({ upiId, payeeName, amount, note }) {
  const pa = String(upiId || '').trim();
  if (!pa) return '';
  const pn = String(payeeName || 'Softmax Forms').trim().slice(0, 60) || 'Softmax Forms';
  const num = Number(amount);
  const params = new URLSearchParams({
    pa,
    pn,
    cu: 'INR',
  });
  if (Number.isFinite(num) && num > 0) {
    params.set('am', num.toFixed(2));
  }
  const tn = String(note || '').trim().slice(0, 60);
  if (tn) params.set('tn', tn);
  return `upi://pay?${params.toString()}`;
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

// export const DEFAULT_THEME = { color: THEME_COLORS[0], style: 'classic' };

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





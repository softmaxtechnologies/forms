// Tiny fetch wrapper for the browser. Automatically attaches the Firebase ID token.
import { getAuthInstance } from './firebase';

export async function apiFetch(path, { method = 'GET', body, auth = true, raw = false } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  if (auth) {
    const user = getAuthInstance().currentUser;
    if (user) headers.Authorization = `Bearer ${await user.getIdToken()}`;
  }

  const res = await fetch(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  if (raw) return res;

  const rawText = await res.text().catch(() => '');
  let data = {};
  try {
    data = rawText ? JSON.parse(rawText) : {};
  } catch {
    data = {};
  }
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.fields = data.fields;
    err.captcha = data.captcha;
    throw err;
  }
  return data;
}

export async function uploadFormData(path, formData, { auth = true } = {}) {
  const headers = {};
  if (auth) {
    const user = getAuthInstance().currentUser;
    if (user) headers.Authorization = `Bearer ${await user.getIdToken()}`;
  }

  const res = await fetch(path, {
    method: 'POST',
    headers,
    body: formData,
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Upload failed');
    err.status = res.status;
    throw err;
  }
  return data;
}

/** Fetch an authenticated API file as { blob, name }. */
export async function fetchExportBlob(path, fallbackName = 'download') {
  const res = await apiFetch(path, { raw: true });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Download failed');
  }
  const blob = await res.blob();
  const disposition = res.headers.get('content-disposition') || '';
  const match = disposition.match(/filename="?([^";]+)"?/);
  const name = match ? match[1] : fallbackName;
  return { blob, name };
}

/** Download a file from an authenticated API route and fire a browser notification. */
export async function downloadFile(path, fallbackName = 'download') {
  const { blob, name } = await fetchExportBlob(path, fallbackName);

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);

  if (typeof window !== 'undefined' && 'Notification' in window) {
    const showNote = () => {
      try {
        new Notification('Softmax Forms · Download Complete', {
          body: `${name} has been downloaded.`,
          icon: '/logo.png',
        });
      } catch {
        /* ignore notification errors */
      }
    };
    if (Notification.permission === 'granted') showNote();
    else if (Notification.permission === 'default') {
      Notification.requestPermission().then((p) => {
        if (p === 'granted') showNote();
      }).catch(() => {});
    }
  }
  return name;
}

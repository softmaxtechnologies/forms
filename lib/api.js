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

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Request failed');
    err.status = res.status;
    err.fields = data.fields;
    err.captcha = data.captcha;
    throw err;
  }
  return data;
}

/** Download a file from an authenticated API route. */
export async function downloadFile(path, fallbackName = 'download') {
  const res = await apiFetch(path, { raw: true });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Download failed');
  }
  const blob = await res.blob();
  const disposition = res.headers.get('content-disposition') || '';
  const match = disposition.match(/filename="?([^";]+)"?/);
  const name = match ? match[1] : fallbackName;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

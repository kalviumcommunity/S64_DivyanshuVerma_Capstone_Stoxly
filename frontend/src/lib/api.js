export const API_BASE_URL = import.meta.env?.VITE_REACT_APP_BACKEND_URL || 'http://localhost:5000';

// JSON in, JSON out, with the session cookie. Failures throw an Error with the server's message, and `signedOut` when the session is over.
export async function api(path, { method = 'GET', body } = {}) {
  let response;
  try {
    response = await fetch(API_BASE_URL + path, {
      method,
      credentials: 'include',
      headers: body && { 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error("Can't reach the server. Check your connection and try again.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const signedOut = response.status === 401 || response.status === 403;
    const message = data?.error || (signedOut ? 'You have been signed out. Sign in again.' : 'Something went wrong on the server. Try again.');
    throw Object.assign(new Error(message), { signedOut });
  }
  return data;
}

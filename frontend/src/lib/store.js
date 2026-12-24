// Browser storage throws when a visitor blocks it. Then nothing is remembered, and everything still works.
export function recall(key, storage = 'localStorage') {
  try { return JSON.parse(window[storage].getItem(key)); } catch { return null; }
}
export function keep(key, value, storage = 'localStorage') {
  try { window[storage].setItem(key, JSON.stringify(value)); } catch { /* not remembered */ }
}

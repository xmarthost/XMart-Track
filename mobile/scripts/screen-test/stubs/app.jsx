export const getBase = () => 'https://server';
export async function api(path) { globalThis.calls.push(['GET', path]); return globalThis.mock(path, 'GET'); }
export async function apiJson(path, method, body) { globalThis.calls.push([method, path, body]); return globalThis.mock(path, method, body); }
export const useApp = () => globalThis.appState;
export async function loadVoiceCars() { return null; }
export async function saveVoiceCars() {}
export async function syncVoiceCars() {}
export async function loadAlertCars() { return null; }
export async function saveAlertCars() {}
export async function syncAlertCars() {}

import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!doctype html><div id=root></div>');
globalThis.window = dom.window; globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import VoiceAlerts from '../../src/app/voice-alerts.jsx';
import VoiceCars from '../../src/components/VoiceCars.jsx';

const errors = [];
const origError = console.error;
console.error = (...a) => { errors.push(a.map(String).join(' ')); };
const devices = { 1: { id: 1, name: 'LEA-19-961', uniqueId: '1' }, 2: { id: 2, name: 'LE 8720', uniqueId: '2' } };
let state;
const reset = (admin, cloudOk) => {
  globalThis.calls = []; globalThis.played = []; globalThis.spokenTexts = [];
  state = { attrs: { 'xm.road.off': 'seatBelt' }, serverOff: ['newCity'] };
  globalThis.mock = (path, method, body) => {
    if (path === 'api/server' && method === 'GET') return { id: 1, attributes: { 'xm.voice.default': 'overspeed,geofenceEnter' } };
    if (path === 'api/server') return body;
    if (path === 'api/xmart/road/features') return { off: state.serverOff };
    if (path === 'api/xmart/road/settings' && method === 'GET') return { serverOff: state.serverOff, trafficKey: '', hasTrafficKey: false };
    if (path === 'api/xmart/road/settings') { state.saved = body; return null; }
    if (path === 'api/xmart/voice/cloud' && method === 'GET') return { provider: 'uplift', hasKey: true, voice: 'v_ur_1', region: '', keys: [{ id: 'k1', hint: '…aaaa', paused: true, error: 'quota' }, { id: 'k2', hint: '…bbbb', paused: false, error: null }], saved: { files: 12, bytes: 2097152 } };
    if (path === 'api/xmart/voice/cloud/saved' && method === 'DELETE') { state.cleared = true; return { deleted: 12 }; }
    if (path === 'api/xmart/voice/cloud') { state.cloudPut = body; return null; }
    if (path === 'api/xmart/voice/cloud/voices') return [{ name: 'v_ur_1', label: 'Ayesha', gender: 'female' }];
    if (path === 'api/xmart/voice/cloud/preview') return cloudOk ? { ok: true, text: 'x', url: 'api/xmart/voice/audio/a.mp3' } : { ok: false, text: 'آگے کیمرہ ہے', error: 'No credit' };
    if (path.startsWith('api/users/')) return body;
    if (path === 'api/xmart/dealer/voice-reset') return { changed: 2 };
    throw new Error('unexpected ' + method + ' ' + path);
  };
  const user = { id: 5, administrator: admin, attributes: { ...state.attrs } };
  globalThis.appState = { user, setUser: (u) => { globalThis.appState.user = u; }, devices, fleet: null };
};
const root = createRoot(document.getElementById('root'));
const text = () => document.body.textContent;
const flush = async () => { for (let i = 0; i < 5; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const check = (cond, msg) => { if (!cond) { console.log('FAIL:', msg); process.exitCode = 1; } else console.log('ok  :', msg); };
const button = (label) => [...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === label || b.textContent.trim().endsWith(label));

// ---- customer ----
reset(false, true);
await act(async () => root.render(React.createElement(VoiceAlerts)));
await flush();
check(text().includes('My vehicles'), 'customer: My vehicles card');
check(text().includes('Safe City camera ahead') && text().includes('Vehicle moving at night'), 'customer: road alerts in the list');
check(!text().includes('Welcome to a new city'), 'customer: alert switched off by admin (new city) is hidden');
check(['Daily summary', 'Toll plaza', 'Speed breaker', 'Railway', 'School', 'Dangerous turn', 'Fog', 'Long drive', 'Harsh', 'Maintenance', 'Token tax', 'Usual trip'].every((s) => !text().includes(s)), 'customer: removed alerts are gone');
const nightRow = [...document.querySelectorAll('input[type=checkbox]')].find((b) => b.closest('div')?.parentElement?.textContent.includes('Vehicle moving at night'));
check(!nightRow || !nightRow.checked, 'customer: night alert off by default');
check(!text().includes('Online Urdu') && !text().includes('Language') && !text().includes('Push to all') && !text().includes('Warn before'), 'customer: no voice settings / options');
check(!document.querySelector('button[aria-label^="Hear"]'), 'customer: no speaker buttons');
check(!text().includes('I drive this car') && !text().includes('Driver mode'), 'customer: no I drive this car / driver mode');
const boxes = [...document.querySelectorAll('input[type=checkbox]')];
check(boxes.length > 10, `customer: ${boxes.length} switches`);
// harsh is off for this user: find a switch that's unchecked and toggle it on
await act(async () => { const off = boxes.filter((b) => !b.checked).pop(); off.click(); });
await flush();
const put = calls.find((c) => c[0] === 'PUT' && c[1] === 'api/users/5');
check(put, 'customer: switch saves the account');
check(text().indexOf('Alert length') >= 0 && text().indexOf('Alert length') < text().indexOf('My vehicles'), 'customer: Alert length at the top');
await act(async () => button('Short').click());
await flush();
const stylePut = calls.filter((c) => c[0] === 'PUT' && c[1] === 'api/users/5').pop();
check(stylePut && stylePut[2].attributes['xm.voiceStyle'] === 'short', 'customer: short alerts saved for the account');
check(text().includes('Ignition on.'), 'customer: short example shown');
await act(async () => root.render(null));

// ---- admin, AI voice works ----
reset(true, true);
await act(async () => root.render(React.createElement(VoiceAlerts)));
await flush();
check(text().includes('Alerts for all accounts') && text().includes('Welcome to a new city'), 'admin: full list incl. new city');
check(text().includes('Ayesha') && text().includes('Change'), 'admin: chosen AI voice folded with Change');
check(!text().includes('Language'), 'admin: no Language card');
check(!text().includes('Try with a vehicle'), 'admin: no Try with a vehicle');
check(text().includes('2 keys, 1 without credit'), 'admin: key count and empty key shown');
await act(async () => button('Change').click());
await flush();
check(text().includes('Key 1  …aaaa') && text().includes('No credit') && text().includes('Key 2  …bbbb'), 'admin: key list');
await act(async () => button('Remove key 1').click());
await flush();
check(state.cloudPut && state.cloudPut.removeKeys[0] === 'k1' && state.cloudPut.key === '', 'admin: remove key sends its id');
const keyInput = [...document.querySelectorAll('input')].find((i) => i.placeholder === 'Add another API key (backup)');
check(keyInput, 'admin: add another key field');
check(text().includes('Saved sounds: 12 (2.0 MB)'), 'admin: saved sounds shown');
await act(async () => button('Delete saved sounds (record again)').click());
await flush();
check(!state.cleared, 'admin: delete asks first');
await act(async () => button('Yes, delete them').click());
await flush();
check(state.cleared && text().includes('12 saved sounds deleted'), 'admin: saved sounds deleted');
check(!text().includes('Driver mode') && !text().includes('My GPS'), 'admin: no driver mode');
check(text().includes('Road data'), 'admin: road data link');
const speakers = document.querySelectorAll('button[aria-label^="Hear"]');
check(speakers.length >= 15, `admin: ${speakers.length} speakers`);
await act(async () => button('Hear Safe City camera ahead').click());
await flush();
const prev = calls.find((c) => c[1] === 'api/xmart/voice/cloud/preview');
check(prev && prev[2].type === 'camera' && prev[2].voice === 'v_ur_1', 'admin: camera speaker asks the AI voice');
check(played.includes('https://server/api/xmart/voice/audio/a.mp3'), 'admin: AI mp3 played');
await act(async () => button('Hear Overspeed')?.click());
await flush();
check(calls.filter((c) => c[1] === 'api/xmart/voice/cloud/preview').length >= 1, 'admin: vehicle alert speaker');
check(text().indexOf('Alert length') >= 0 && text().indexOf('Alert length') < text().indexOf('Alerts for all accounts'), 'admin: Alert length at the top');
await act(async () => button('Short').click());
await flush();
await act(async () => button('Hear Safe City camera ahead').click());
await flush();
check(calls.filter((c) => c[1] === 'api/xmart/voice/cloud/preview').pop()[2].style === 'short', 'admin: speaker plays the short alert');
await act(async () => button('Save for all accounts').click());
await flush();
check(state.saved && Array.isArray(state.saved.serverOff), 'admin: road switches saved to road settings');
check(calls.filter((c) => c[0] === 'PUT' && c[1] === 'api/server').pop()[2].attributes['xm.voice.style'] === 'short', 'admin: short saved for all accounts');
check(calls.some((c) => c[0] === 'PUT' && c[1] === 'api/server'), 'admin: server attributes saved');
await act(async () => button('Push to all').click());
await flush();
check(calls.some((c) => c[1] === 'api/xmart/dealer/voice-reset'), 'admin: push to all');
await act(async () => button('Open road data').click());
check(globalThis.pushed === '/road-admin', 'admin: opens road data');
await act(async () => root.render(null));

// ---- admin, AI voice fails -> phone voice with the text + reason ----
reset(true, false);
await act(async () => root.render(React.createElement(VoiceAlerts)));
await flush();
await act(async () => button('Hear Welcome to a new city').click());
await flush();
check(spokenTexts.includes('آگے کیمرہ ہے'), 'admin: AI failed -> phone speaks the server text');
check(text().includes('No credit'), 'admin: reason shown');
await act(async () => root.render(null));

// ---- Notification Settings: vehicles whose notifications this phone gets ----
reset(false, true);
await act(async () => root.render(React.createElement(VoiceCars, { kind: 'alerts', user: globalThis.appState.user, devices })));
await flush();
check(text().includes('Vehicles on this phone') && text().includes('All vehicles'), 'alerts: picker shown, all by default');
const lastButton = (label) => [...document.querySelectorAll('button')].filter((b) => b.getAttribute('aria-label') === label || b.textContent.trim().endsWith(label)).pop();
await act(async () => lastButton('Choose vehicles').click());
await flush();
await act(async () => lastButton('All vehicles').click());
await flush();
await act(async () => lastButton('Save').click());
await flush();
check(text().includes('Choose at least one vehicle.'), 'alerts: cannot save with no vehicle');
await act(async () => lastButton('LE 8720').click());
await flush();
await act(async () => lastButton('Save').click());
await flush();
check(text().includes('notifications of 1 vehicle only') && text().includes('LE 8720'), 'alerts: one vehicle saved');
await act(async () => root.render(null));

console.error = origError;
const real = errors.filter((e) => !/act\(|not wrapped/.test(e));
check(real.length === 0, 'no React errors' + (real.length ? ': ' + real.slice(0, 3).join(' | ') : ''));
process.exit(process.exitCode || 0);

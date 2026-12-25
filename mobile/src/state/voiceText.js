import * as Speech from 'expo-speech';

// The lines the phone speaks for voice alerts (the server sends the same words for real alerts,
// see XmartVoice.java). Urdu script for an Urdu voice, the same words in Devanagari for a Hindi voice
// (phones without an Urdu voice still speak Urdu), and English.
export const VOICE_TYPES = [
  { key: 'overspeed', label: 'Overspeed (says the speed)' },
  { key: 'geofenceEnter', label: 'Entered a geofence' },
  { key: 'geofenceExit', label: 'Left a geofence' },
  { key: 'ignitionOn', label: 'Engine started' },
  { key: 'ignitionOff', label: 'Engine stopped' },
  { key: 'alarm', label: 'Alarms (SOS, power cut, vibration, ...)' },
];

export const sampleText = (type, name = 'LEA-4521') => {
  switch (type) {
    case 'overspeed':
      return {
        ur: `محترم صارف، آپ کی گاڑی ${name} کی رفتار 95 کلومیٹر فی گھنٹہ ہے، جو مقررہ حد 80 سے زیادہ ہے۔ براہ کرم رفتار کم کریں۔`,
        hi: `मोहतरम सारिफ़, आपकी गाड़ी ${name} की रफ़्तार 95 किलोमीटर फ़ी घंटा है, जो मुक़र्ररा हद 80 से ज़्यादा है। बराए करम रफ़्तार कम करें।`,
        en: `Attention. Vehicle ${name} is driving at 95 kilometres per hour, above the limit of 80. Please slow down.`,
      };
    case 'geofenceEnter':
      return {
        ur: `توجہ فرمائیں، گاڑی ${name} Office میں داخل ہو گئی ہے۔`,
        hi: `तवज्जो फ़रमाएं, गाड़ी ${name} Office में दाख़िल हो गई है।`,
        en: `Attention. Vehicle ${name} has entered Office.`,
      };
    case 'geofenceExit':
      return {
        ur: `توجہ فرمائیں، گاڑی ${name} Office سے باہر نکل گئی ہے۔`,
        hi: `तवज्जो फ़रमाएं, गाड़ी ${name} Office से बाहर निकल गई है।`,
        en: `Attention. Vehicle ${name} has left Office.`,
      };
    case 'ignitionOn':
      return { ur: `گاڑی ${name} کا انجن اسٹارٹ ہو گیا ہے۔`, hi: `गाड़ी ${name} का इंजन स्टार्ट हो गया है।`, en: `Vehicle ${name}: engine started.` };
    case 'ignitionOff':
      return { ur: `گاڑی ${name} کا انجن بند ہو گیا ہے۔`, hi: `गाड़ी ${name} का इंजन बंद हो गया है।`, en: `Vehicle ${name}: engine stopped.` };
    default:
      return {
        ur: `خبردار! گاڑی ${name} پر بجلی کٹنے کا الارم آیا ہے۔`,
        hi: `ख़बरदार! गाड़ी ${name} पर बिजली कटने का अलार्म आया है।`,
        en: `Warning! Vehicle ${name}: power cut alarm.`,
      };
  }
};

// which voice this phone has: 'ur', 'hi' or 'en' (the same choice the background service makes)
export async function phoneVoice(language) {
  if (language === 'en') return 'en';
  try {
    const voices = await Speech.getAvailableVoicesAsync();
    const has = (code) => voices.some((v) => String(v.language || '').toLowerCase().replace('_', '-').startsWith(code));
    if (has('ur')) return 'ur';
    if (has('hi')) return 'hi';
  } catch {
    // no voice list: try Urdu
    return 'ur';
  }
  return 'en';
}

const LOCALES = { ur: 'ur-PK', hi: 'hi-IN', en: 'en-US' };

export async function speakSample(type, language) {
  const voice = await phoneVoice(language);
  const text = sampleText(type)[voice];
  Speech.stop();
  Speech.speak(text, { language: LOCALES[voice], rate: 0.95 });
  return voice;
}

// every Urdu / Hindi / English voice on this phone, to choose from (Voice Alerts screen)
export async function phoneVoices() {
  try {
    const voices = await Speech.getAvailableVoicesAsync();
    const code = (v) => String(v.language || '').toLowerCase().replace('_', '-').slice(0, 2);
    const order = { ur: 0, hi: 1, en: 2 };
    return voices
      .filter((v) => code(v) in order && (code(v) !== 'en' || /-(us|gb|in)/i.test(String(v.language).replace('_', '-'))))
      .map((v) => ({ id: v.identifier, name: v.name || v.identifier, language: v.language, lang: code(v), quality: v.quality }))
      .sort((a, b) => order[a.lang] - order[b.lang] || String(a.language).localeCompare(String(b.language)) || a.name.localeCompare(b.name));
  } catch {
    return [];
  }
}

// one sample line in a chosen voice
export function speakWithVoice(type, voice) {
  const text = sampleText(type)[voice.lang === 'ur' || voice.lang === 'hi' ? voice.lang : 'en'];
  Speech.stop();
  Speech.speak(text, { voice: voice.id, language: voice.language, rate: 0.95 });
}

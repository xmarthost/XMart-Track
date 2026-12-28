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
  { key: 'alarm', label: 'Alarms (SOS, power cut, vibration, towing, ...)' },
  { key: 'offline', label: 'Vehicle went offline' },
];
// every type is on when nothing was chosen (same as the server, XmartVoice.ALL)
export const ALL_TYPES = VOICE_TYPES.map((t) => t.key);

const LETTERS = {
  ur: ['اے', 'بی', 'سی', 'ڈی', 'اِی', 'ایف', 'جی', 'ایچ', 'آئی', 'جے', 'کے', 'ایل', 'ایم', 'این', 'او', 'پی', 'کیو', 'آر', 'ایس', 'ٹی', 'یو', 'وی', 'ڈبلیو', 'ایکس', 'وائی', 'زیڈ'],
  hi: ['ए', 'बी', 'सी', 'डी', 'ई', 'एफ़', 'जी', 'एच', 'आई', 'जे', 'के', 'एल', 'एम', 'एन', 'ओ', 'पी', 'क्यू', 'आर', 'एस', 'टी', 'यू', 'वी', 'डबल्यू', 'एक्स', 'वाई', 'ज़ेड'],
};

// a vehicle number as people say it, calmly (same rules as the server, XmartVoice.spoken): "LEA-19-961" →
// "L E A, 19, 961" (letters one by one, each number group as a number, a short pause between, no "minus");
// "ADV-082" → "A D V, 0 8 2"; names without a number stay as they are
const DIGITS = {
  ur: ['صفر', 'ایک', 'دو', 'تین', 'چار', 'پانچ', 'چھ', 'سات', 'آٹھ', 'نو'],
  hi: ['शून्य', 'एक', 'दो', 'तीन', 'चार', 'पाँच', 'छह', 'सात', 'आठ', 'नौ'],
  en: ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'],
};

export const spoken = (name, language) => {
  const text = String(name || '').trim();
  if (!text) return '';
  if (!/\d/.test(text)) return text.replace(/[-_/#]+/g, ' ').replace(/\s+/g, ' ');
  const pause = language === 'ur' ? '، ' : ', ';
  return text
    .replace(/[-_/.#,:]+/g, ' ')
    .replace(/([A-Za-z])(?=\d)|(\d)(?=[A-Za-z])/g, '$1$2 ')
    .trim()
    .split(/\s+/)
    .map((token) => {
      if (/^[A-Za-z]{1,4}$/.test(token)) {
        return [...token.toUpperCase()].map((c) => (LETTERS[language] ? LETTERS[language][c.charCodeAt(0) - 65] : c)).join(' ');
      }
      if (/^\d+$/.test(token)) return [...token].map((d) => (DIGITS[language] || DIGITS.en)[Number(d)]).join(' ');
      return token;
    })
    .join(pause);
};

// the same lines the server sends (XmartVoice.java), announcement style
export const sampleText = (type, vehicle = 'LEA-4521', place = 'Home', speed = 95, limit = 80) => {
  // the geofence name with short pauses, or nothing when it is not known
  const pur = place ? `، ${place}،` : '';
  const phi = place ? `, ${place},` : '';
  const pen = place ? `, ${place}` : '';
  const ur = spoken(vehicle, 'ur');
  const hi = spoken(vehicle, 'hi');
  const en = spoken(vehicle, 'en');
  switch (type) {
    case 'overspeed':
      return {
        ur: `توجہ فرمائیں! گاڑی، ${ur}، ابھی ${speed} کلومیٹر فی گھنٹہ کی رفتار سے چل رہی ہے${limit ? `، جبکہ مقررہ حد ${limit} کلومیٹر فی گھنٹہ ہے` : ''}۔ براہِ کرم رفتار کم کیجیے۔`,
        hi: `तवज्जो फ़रमाइए! गाड़ी, ${hi}, इस वक़्त ${speed} किलोमीटर फ़ी घंटा की रफ़्तार से चल रही है${limit ? `, जबकि मुक़र्ररा हद ${limit} किलोमीटर फ़ी घंटा है` : ''}। बराए करम रफ़्तार कम कीजिए।`,
        en: `Attention please. Vehicle, ${en}, is now driving at ${speed} kilometres per hour${limit ? `, while the limit is ${limit}` : ''}. Please slow down.`,
      };
    case 'geofenceEnter':
      return {
        ur: `توجہ فرمائیں! گاڑی، ${ur}، جیو فینس${pur} میں داخل ہو چکی ہے۔`,
        hi: `तवज्जो फ़रमाइए! गाड़ी, ${hi}, जियो फ़ेंस${phi} में दाख़िल हो चुकी है।`,
        en: `Attention please. Vehicle ${en} has entered the geofence${pen}.`,
      };
    case 'geofenceExit':
      return {
        ur: `توجہ فرمائیں! گاڑی، ${ur}، جیو فینس${pur} سے باہر نکل چکی ہے۔`,
        hi: `तवज्जो फ़रमाइए! गाड़ी, ${hi}, जियो फ़ेंस${phi} से बाहर निकल चुकी है।`,
        en: `Attention please. Vehicle ${en} has left the geofence${pen}.`,
      };
    case 'ignitionOn':
      return {
        ur: `اطلاع: گاڑی، ${ur}، کا انجن اسٹارٹ کر دیا گیا ہے۔`,
        hi: `इत्तिला: गाड़ी, ${hi}, का इंजन स्टार्ट कर दिया गया है।`,
        en: `Notice. Vehicle ${en}: the engine has been started.`,
      };
    case 'ignitionOff':
      return {
        ur: `اطلاع: گاڑی، ${ur}، کا انجن بند کر دیا گیا ہے۔`,
        hi: `इत्तिला: गाड़ी, ${hi}, का इंजन बंद कर दिया गया है।`,
        en: `Notice. Vehicle ${en}: the engine has been switched off.`,
      };
    case 'offline':
      return {
        ur: `اطلاع: گاڑی، ${ur}، کا رابطہ منقطع ہو گیا ہے۔ ٹریکر آف لائن ہے۔`,
        hi: `इत्तिला: गाड़ी, ${hi}, का राब्ता मुनक़ते हो गया है। ट्रैकर ऑफ़लाइन है।`,
        en: `Notice. Vehicle ${en} has gone offline.`,
      };
    default:
      return {
        ur: `خبردار! گاڑی، ${ur}، سے بجلی کٹنے کا الارم موصول ہوا ہے۔ براہِ کرم فوری توجہ دیجیے۔`,
        hi: `ख़बरदार! गाड़ी, ${hi}, से बिजली कटने का अलार्म मौसूल हुआ है। बराए करम फ़ौरन तवज्जो दीजिए।`,
        en: `Warning! Vehicle ${en} reports a power cut alarm. Please check at once.`,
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

// normal speed (0.85 sounded too slow)
const RATE = 1.0;

const LOCALES = { ur: 'ur-PK', hi: 'hi-IN', en: 'en-US' };

export async function speakSample(type, language, vehicle) {
  const voice = await phoneVoice(language);
  const text = sampleText(type, vehicle || undefined)[voice];
  Speech.stop();
  Speech.speak(text, { language: LOCALES[voice], rate: RATE });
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
export function speakWithVoice(type, voice, vehicle) {
  const text = sampleText(type, vehicle || undefined)[voice.lang === 'ur' || voice.lang === 'hi' ? voice.lang : 'en'];
  Speech.stop();
  Speech.speak(text, { voice: voice.id, language: voice.language, rate: RATE });
}

// any sentence (e.g. a road alert sample from the server) in the chosen phone voice, else the phone's Urdu voice
export function speakText(text, voice) {
  if (!text) return;
  Speech.stop();
  Speech.speak(text, voice ? { voice: voice.id, language: voice.language, rate: RATE } : { language: LOCALES.ur, rate: RATE });
}

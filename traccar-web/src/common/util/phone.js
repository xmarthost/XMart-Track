// Phone numbers are saved in the international format (+923001234567) because WhatsApp needs it.
// The SMS gateway sends to Pakistani mobile numbers only. The same rules are on the server (XmartPhone).
export const PREFIX = '+92 ';

// "03001234567", "3001234567", "+92 0300 1234567", "0092300..." -> "+923001234567"; "" when nothing typed
export function intlPhone(value) {
  let digits = String(value || '').replace(/[^0-9]/g, '');
  if (!digits || digits === '92') return '';
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (digits.startsWith('0')) digits = `92${digits.slice(1)}`;
  else if (digits.length === 10 && digits.startsWith('3')) digits = `92${digits}`;
  if (digits.startsWith('920')) digits = `92${digits.slice(3)}`; // "+92 0300..." typed after the prefix
  return `+${digits}`;
}

export const isPakMobile = (number) => /^\+923\d{9}$/.test(intlPhone(number));

// shown as "+92 300 1234567"
export function prettyPhone(number) {
  const n = intlPhone(number);
  const m = /^\+92(\d{3})(\d{7})$/.exec(n);
  return m ? `+92 ${m[1]} ${m[2]}` : n;
}

// a saved list "923001234567,+923331234567 03451234567" -> ["+923001234567", ...]
export function phoneList(value) {
  const parts = String(value || '').split(/[,;\n]+/);
  const out = [];
  parts.forEach((part) => {
    const many = part.replace(/[^0-9]/g, '').length > 13 ? part.trim().split(/\s+/) : [part];
    many.forEach((it) => {
      const n = intlPhone(it);
      if (n && !out.includes(n)) out.push(n);
    });
  });
  return out;
}

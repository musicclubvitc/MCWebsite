export const DEFAULT_CORE_TENURE = '2026-2027';

export const DEFAULT_MEMBER_INSTRUMENTS = [
  'Vocals (Western)',
  'Vocals (Carnatic / Classical)',
  'Electric Guitar',
  'Acoustic Guitar',
  'Bass Guitar',
  'Drums / Percussion',
  'Keyboard / Synth',
  'Violin / Strings',
  'Flute / Wind',
  'Sound Production / Mixing'
];

/**
 * Parses a comma-separated instrument string or array into a clean array of instrument names,
 * stripping any packed [META]...[/META] payload.
 */
export const parseInstrumentsList = (val) => {
  if (Array.isArray(val)) {
    return val.map(v => String(v || '').trim()).filter(Boolean);
  }
  if (!val || typeof val !== 'string') return [];
  const cleaned = val.replace(/\[META\][\s\S]*?\[\/META\]/g, '').trim();
  if (!cleaned) return [];
  return cleaned.split(',').map(s => s.trim()).filter(Boolean);
};

/**
 * Packs areaOfInterest and contactNumber into [META]...[/META] JSON payload.
 */
export const packProfileMeta = ({ areaOfInterest = '', contactNumber = '' }) => {
  const cleanArea = String(areaOfInterest || '').trim();
  const cleanContact = String(contactNumber || '').trim();
  if (!cleanArea && !cleanContact) return '';
  return `[META]${JSON.stringify({ areaOfInterest: cleanArea, contactNumber: cleanContact })}[/META]`;
};

/**
 * Combines instruments list and [META] payload into the profiles.instrument text column
 * so no extra database columns are required.
 */
export const packInstrumentWithMeta = (instruments, { areaOfInterest = '', contactNumber = '' } = {}) => {
  const instStr = parseInstrumentsList(instruments).join(', ');
  const metaStr = packProfileMeta({ areaOfInterest, contactNumber });
  if (instStr && metaStr) return `${instStr} ${metaStr}`;
  return instStr || metaStr || '';
};

/**
 * Unpacks areaOfInterest and contactNumber from a Supabase profile row
 * (checks dedicated columns if present, then instrument, then legacy year_of_study).
 */
export const unpackProfileMeta = (row) => {
  let areaOfInterest = row?.area_of_interest || '';
  let contactNumber = row?.contact_number || '';

  for (const raw of [row?.instrument, row?.year_of_study]) {
    if (typeof raw === 'string' && raw.includes('[META]')) {
      const match = raw.match(/\[META\]([\s\S]*?)\[\/META\]/);
      if (match) {
        try {
          const parsed = JSON.parse(match[1]);
          if (!areaOfInterest && parsed.areaOfInterest) areaOfInterest = parsed.areaOfInterest;
          if (!contactNumber && parsed.contactNumber) contactNumber = parsed.contactNumber;
        } catch {
          // Ignore malformed meta
        }
      }
    }
  }

  return { areaOfInterest, contactNumber };
};

/**
 * Parses a comma-separated core tenure string or array into up to 2 unique tenure labels.
 */
export const parseTenuresList = (val) => {
  const rawList = Array.isArray(val)
    ? val
    : (typeof val === 'string' ? val.split(',') : []);
  const seen = new Set();
  const result = [];
  for (const item of rawList) {
    const clean = String(item || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
    if (result.length >= 2) break;
  }
  return result;
};

/**
 * Normalizes club role so default members are "Core" while customized admin/board positions are preserved.
 */
export const normalizeClubRole = (rawRole) => {
  const r = String(rawRole || '').trim();
  if (!r || r === 'Member' || r === 'Musician') return 'Core';
  return r;
};

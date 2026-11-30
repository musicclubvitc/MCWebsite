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
 * Parses a comma-separated instrument string or array into a clean array of instrument names.
 */
export const parseInstrumentsList = (val) => {
  if (Array.isArray(val)) {
    return val.map(v => String(v || '').trim()).filter(Boolean);
  }
  if (!val || typeof val !== 'string') return [];
  return val.split(',').map(s => s.trim()).filter(Boolean);
};

/**
 * Packs areaOfInterest and contactNumber into year_of_study text column for schema-safe persistence.
 */
export const packProfileMeta = ({ areaOfInterest = '', contactNumber = '' }) => {
  const cleanArea = String(areaOfInterest || '').trim();
  const cleanContact = String(contactNumber || '').trim();
  if (!cleanArea && !cleanContact) return '';
  return `[META]${JSON.stringify({ areaOfInterest: cleanArea, contactNumber: cleanContact })}[/META]`;
};

/**
 * Unpacks areaOfInterest and contactNumber from a Supabase profile row.
 */
export const unpackProfileMeta = (row) => {
  let areaOfInterest = row?.area_of_interest || '';
  let contactNumber = row?.contact_number || '';

  const raw = row?.year_of_study || '';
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

  return { areaOfInterest, contactNumber };
};

/**
 * Normalizes club role so default members are "Core" while customized admin/board positions are preserved.
 */
export const normalizeClubRole = (rawRole) => {
  const r = String(rawRole || '').trim();
  if (!r || r === 'Member' || r === 'Musician') return 'Core';
  return r;
};

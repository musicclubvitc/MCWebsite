/**
 * Utility to normalize photo and image URLs across the website.
 * Automatically converts Google Drive share/view/file links into high-speed CDN image URLs.
 */
export function formatImageUrl(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim().replace(/^['"]|['"]$/g, '');

  if (trimmed.includes('drive.google.com') || trimmed.includes('docs.google.com')) {
    // Pattern 1: https://drive.google.com/file/d/FILE_ID/view or /u/0/d/FILE_ID
    const driveFileMatch = trimmed.match(/\/d\/([a-zA-Z0-9_-]+)/);
    if (driveFileMatch && driveFileMatch[1]) {
      return `https://lh3.googleusercontent.com/d/${driveFileMatch[1]}`;
    }

    // Pattern 2: https://drive.google.com/open?id=FILE_ID or /uc?id=FILE_ID or thumbnail?id=FILE_ID
    const driveIdMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (driveIdMatch && driveIdMatch[1]) {
      return `https://lh3.googleusercontent.com/d/${driveIdMatch[1]}`;
    }
  }

  return trimmed;
}

/**
 * Returns higher-resolution URL for lightboxes and full-screen modals.
 */
export function getHighResImageUrl(url) {
  const formatted = formatImageUrl(url);
  if (formatted.includes('lh3.googleusercontent.com/d/')) {
    return formatted.includes('=') ? formatted : `${formatted}=w2048`;
  }
  return formatted;
}

/**
 * Parses a gallery photo date string (DD-MM-YYYY, DD/MM/YYYY, DDMMYYYY, YYYY-MM-DD, or legacy text)
 * into a UTC timestamp for newest-first sorting.
 */
export function parseGalleryDateToTimestamp(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return 0;
  const s = dateStr.trim();

  // DD-MM-YYYY or DD/MM/YYYY
  const dmyMatch = s.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (dmyMatch) {
    const [, dd, mm, yyyy] = dmyMatch;
    return Date.UTC(Number(yyyy), Number(mm) - 1, Number(dd));
  }

  // DDMMYYYY (8 digits)
  const compactMatch = s.match(/^(\d{2})(\d{2})(\d{4})$/);
  if (compactMatch) {
    const [, dd, mm, yyyy] = compactMatch;
    return Date.UTC(Number(yyyy), Number(mm) - 1, Number(dd));
  }

  // YYYY-MM-DD
  const isoMatch = s.match(/^(\d{4})[-/](\d{2})[-/](\d{2})$/);
  if (isoMatch) {
    const [, yyyy, mm, dd] = isoMatch;
    return Date.UTC(Number(yyyy), Number(mm) - 1, Number(dd));
  }

  // Year-only fallback (e.g. "2026")
  if (/^\d{4}$/.test(s)) {
    return Date.UTC(Number(s), 0, 1);
  }

  const parsed = Date.parse(s);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Converts a stored gallery date (DD-MM-YYYY, YYYY-MM-DD, etc.) into YYYY-MM-DD for <input type="date">.
 */
export function toDateInputValue(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return '';
  const s = dateStr.trim();

  const dmyMatch = s.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (dmyMatch) {
    const [, dd, mm, yyyy] = dmyMatch;
    return `${yyyy}-${mm}-${dd}`;
  }

  const compactMatch = s.match(/^(\d{2})(\d{2})(\d{4})$/);
  if (compactMatch) {
    const [, dd, mm, yyyy] = compactMatch;
    return `${yyyy}-${mm}-${dd}`;
  }

  const isoMatch = s.match(/^(\d{4})[-/](\d{2})[-/](\d{2})$/);
  if (isoMatch) {
    const [, yyyy, mm, dd] = isoMatch;
    return `${yyyy}-${mm}-${dd}`;
  }

  return '';
}

/**
 * Converts a <input type="date"> value (YYYY-MM-DD) into DD-MM-YYYY for CMS storage.
 */
export function fromDateInputValue(isoStr) {
  if (!isoStr || typeof isoStr !== 'string') return '';
  const match = isoStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return isoStr;
  const [, yyyy, mm, dd] = match;
  return `${dd}-${mm}-${yyyy}`;
}

/**
 * Returns today's date formatted as DD-MM-YYYY.
 */
export function getTodayDDMMYYYY() {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

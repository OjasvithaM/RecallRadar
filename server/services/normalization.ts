const UNIT_ALIASES: Array<{ pattern: RegExp; convert: (num: number) => string }> = [
  {
    pattern: /(\d+(?:\.\d+)?)\s*(?:liters?|litres?|l)\b/gi,
    convert: (num) => `${Math.round(num * 1000)}ml`,
  },
  {
    pattern: /(\d+(?:\.\d+)?)\s*(?:milliliters?|millilitres?|ml)\b/gi,
    convert: (num) => `${Math.round(num)}ml`,
  },
  {
    pattern: /(\d+(?:\.\d+)?)\s*(?:kilograms?|kgs?|kg)\b/gi,
    convert: (num) => `${Math.round(num * 1000)}g`,
  },
  {
    pattern: /(\d+(?:\.\d+)?)\s*(?:grams?|gm|g)\b/gi,
    convert: (num) => `${Math.round(num)}g`,
  },
  {
    pattern: /(\d+(?:\.\d+)?)\s*(?:fluid\s*ounces?|fl\s*oz)\b/gi,
    convert: (num) => `${Math.round(num * 29.5735)}ml`,
  },
  {
    pattern: /(\d+(?:\.\d+)?)\s*(?:ounces?|oz)\b/gi,
    convert: (num) => `${Math.round(num * 28.3495)}g`,
  },
];

const NOISE_WORDS = new Set(['the', 'and', 'for', 'with', 'pack', 'unit', 'item', 'product']);

export function isUnknownValue(value: string | null | undefined): boolean {
  if (!value) return true;
  const trimmed = value.trim().toLowerCase();
  return (
    trimmed === '' ||
    trimmed === 'unknown' ||
    trimmed === 'n/a' ||
    trimmed === 'na' ||
    trimmed === 'none' ||
    trimmed === 'null' ||
    trimmed === 'not specified' ||
    trimmed === 'unavailable'
  );
}

/**
 * Standardizes identifiers WITHOUT stripping meaningful leading zeros.
 * Removes spaces/hyphens only for canonical comparison while keeping exact digit sequences.
 */
export function normalizeIdentifier(value: string | null | undefined): string {
  if (isUnknownValue(value)) return '';
  return String(value).trim().toUpperCase().replace(/[\s_-]+/g, '');
}

/**
 * Normalizes barcode/GTIN strings while preserving leading zeros (critical for EAN-13 / GTIN-14).
 */
export function normalizeBarcode(value: string | null | undefined): string {
  if (isUnknownValue(value)) return '';
  const digitsOnly = String(value).trim().replace(/[^0-9A-Za-z]/g, '').toUpperCase();
  return digitsOnly;
}

/**
 * Extracts and canonicalizes package size/volume (e.g., "1 L", "1.0 Liter", "1000 ml" -> "1000ml").
 */
export function normalizePackageSize(text: string | null | undefined): string {
  if (isUnknownValue(text)) return '';
  const raw = String(text).toLowerCase();
  for (const rule of UNIT_ALIASES) {
    rule.pattern.lastIndex = 0;
    const match = rule.pattern.exec(raw);
    if (match && match[1]) {
      const numeric = Number.parseFloat(match[1]);
      if (Number.isFinite(numeric) && numeric > 0) {
        return rule.convert(numeric);
      }
    }
  }
  return '';
}

/**
 * Normalizes product names and descriptions for comparison:
 * - Lowercases
 * - Standardizes units inline
 * - Removes punctuation & redundant whitespace
 * - Strips generic filler words
 */
export function normalizeProductText(text: string | null | undefined): string {
  if (isUnknownValue(text)) return '';
  let normalized = String(text).toLowerCase();

  for (const rule of UNIT_ALIASES) {
    rule.pattern.lastIndex = 0;
    normalized = normalized.replace(rule.pattern, (_full, numStr) => {
      const num = Number.parseFloat(numStr);
      return Number.isFinite(num) ? ` ${rule.convert(num)} ` : ' ';
    });
  }

  normalized = normalized
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const tokens = normalized.split(' ').filter((t) => t.length > 0 && !NOISE_WORDS.has(t));
  return tokens.join(' ');
}

export function normalizeBatchToken(batch: string | null | undefined): string {
  if (isUnknownValue(batch)) return '';
  return String(batch)
    .trim()
    .toUpperCase()
    .replace(/^(BATCH|LOT|NO\.?)[\s:#_-]*/i, '')
    .replace(/[#\s_-]+/g, '');
}

export type ByteValidationResult =
  | { valid: true; value: number; normalized: string }
  | { valid: false; value: null };

const ASCII_BYTE_DIGITS_PATTERN = /^[0-9]{1,3}$/;

export function parseChannelValue(raw: string): ByteValidationResult {
  if (!ASCII_BYTE_DIGITS_PATTERN.test(raw)) {
    return { valid: false, value: null };
  }

  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0 || value > 255) {
    return { valid: false, value: null };
  }

  return {
    valid: true,
    value,
    normalized: String(value),
  };
}

export function isAllowedByteInput(raw: string): boolean {
  if (raw === '') {
    return true;
  }

  return parseChannelValue(raw).valid;
}

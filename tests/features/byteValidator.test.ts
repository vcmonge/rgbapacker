import { describe, expect, it } from 'vitest';
import {
  isAllowedByteInput,
  parseChannelValue,
} from '../../src/features/channel-mapping/byteValidator';

describe('byteValidator', () => {
  describe('parseChannelValue', () => {
    it('accepts valid byte strings and normalizes leading zeros', () => {
      expect(parseChannelValue('0')).toEqual({ valid: true, value: 0, normalized: '0' });
      expect(parseChannelValue('000')).toEqual({ valid: true, value: 0, normalized: '0' });
      expect(parseChannelValue('007')).toEqual({ valid: true, value: 7, normalized: '7' });
      expect(parseChannelValue('42')).toEqual({ valid: true, value: 42, normalized: '42' });
      expect(parseChannelValue('255')).toEqual({ valid: true, value: 255, normalized: '255' });
    });

    it('rejects empty, out-of-range, negative, non-numeric, padded, decimal, and non-ASCII inputs', () => {
      const invalidInputs = [
        '',
        '256',
        '-1',
        'abc',
        '12 ',
        ' 12',
        '0000',
        '1.5',
        '\u0661\u0662', // Arabic-Indic digits
        '\uFF11\uFF12', // Fullwidth digits
      ];

      for (const input of invalidInputs) {
        expect(parseChannelValue(input), `expected "${input}" to be invalid`).toEqual({
          valid: false,
          value: null,
        });
      }
    });
  });

  describe('isAllowedByteInput', () => {
    it('allows empty string while editing and valid byte strings', () => {
      expect(isAllowedByteInput('')).toBe(true);
      expect(isAllowedByteInput('0')).toBe(true);
      expect(isAllowedByteInput('007')).toBe(true);
      expect(isAllowedByteInput('000')).toBe(true);
      expect(isAllowedByteInput('255')).toBe(true);
    });

    it('rejects invalid byte inputs', () => {
      const disallowedInputs = [
        '256',
        '-1',
        'abc',
        '12 ',
        ' 12',
        '0000',
        '1.5',
        '\u0661\u0662',
        '\uFF11\uFF12',
      ];

      for (const input of disallowedInputs) {
        expect(isAllowedByteInput(input), `expected "${input}" to be disallowed`).toBe(false);
      }
    });
  });
});

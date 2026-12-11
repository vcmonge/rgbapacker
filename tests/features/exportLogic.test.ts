import { describe, expect, it } from 'vitest';
import {
  getAvailableExportFormats,
  getExportButtonLabel,
  normalizeFilenameForFormat,
  resolveNextExportState,
} from '../../src/features/export/export.logic';

describe('export.logic', () => {
  describe('getAvailableExportFormats', () => {
    it('returns only PNG when alpha is excluded', () => {
      expect(getAvailableExportFormats(false)).toEqual(['PNG']);
    });

    it('returns PNG and TGA when alpha is included', () => {
      expect(getAvailableExportFormats(true)).toEqual(['PNG', 'TGA']);
    });
  });

  describe('getExportButtonLabel', () => {
    it('returns the expected label for each export format', () => {
      expect(getExportButtonLabel('PNG')).toBe('Export PNG');
      expect(getExportButtonLabel('TGA')).toBe('Export Targa 32-bit');
    });
  });

  describe('normalizeFilenameForFormat', () => {
    it('replaces an existing extension to match the target format', () => {
      expect(normalizeFilenameForFormat('packed_texture.png', 'TGA')).toBe('packed_texture.tga');
      expect(normalizeFilenameForFormat('packed_texture.tga', 'PNG')).toBe('packed_texture.png');
      expect(normalizeFilenameForFormat('albedo.webp', 'TGA')).toBe('albedo.tga');
    });

    it('appends the target extension when none is present', () => {
      expect(normalizeFilenameForFormat('packed_texture', 'PNG')).toBe('packed_texture.png');
      expect(normalizeFilenameForFormat('packed_texture', 'TGA')).toBe('packed_texture.tga');
    });

    it('falls back to the default basename when the input is empty or whitespace', () => {
      expect(normalizeFilenameForFormat('', 'PNG')).toBe('packed_texture.png');
      expect(normalizeFilenameForFormat('   ', 'TGA')).toBe('packed_texture.tga');
    });
  });

  describe('resolveNextExportState', () => {
    it('auto-selects TGA and updates filename extension when alpha transitions from false to true', () => {
      const next = resolveNextExportState(false, true, {
        filename: 'packed_texture.png',
        format: 'PNG',
      });

      expect(next).toEqual({
        filename: 'packed_texture.tga',
        format: 'TGA',
      });
    });

    it('switches back to PNG and updates filename extension when alpha transitions from true to false', () => {
      const next = resolveNextExportState(true, false, {
        filename: 'packed_texture.tga',
        format: 'TGA',
      });

      expect(next).toEqual({
        filename: 'packed_texture.png',
        format: 'PNG',
      });
    });

    it('preserves the current state when alpha inclusion is unchanged', () => {
      const rgbState = { filename: 'custom.png', format: 'PNG' as const };
      expect(resolveNextExportState(false, false, rgbState)).toBe(rgbState);

      const rgbaPngState = { filename: 'custom.png', format: 'PNG' as const };
      expect(resolveNextExportState(true, true, rgbaPngState)).toBe(rgbaPngState);

      const rgbaTgaState = { filename: 'custom.tga', format: 'TGA' as const };
      expect(resolveNextExportState(true, true, rgbaTgaState)).toBe(rgbaTgaState);
    });
  });
});

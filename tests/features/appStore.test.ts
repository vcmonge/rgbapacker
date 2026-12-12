import { describe, expect, it, vi } from 'vitest';
import {
  createAppStore,
  deriveIncludeAlpha,
  hasClearableState,
} from '../../src/shared/store/appStore';
import type { ChannelMapping, ChannelMappings, ImageSourceMeta } from '../../src/shared/types';

function makeSource(overrides: Partial<ImageSourceMeta> = {}): ImageSourceMeta {
  return {
    sourceId: 'src-1',
    name: 'metallic.png',
    width: 64,
    height: 64,
    mode: 'RGBA',
    availableChannels: ['R', 'G', 'B', 'A'],
    size: 1024,
    lastModified: 1700000000000,
    warnings: [],
    ...overrides,
  };
}

function makeMappingsWithA(aMapping: Partial<ChannelMapping>): ChannelMappings {
  return {
    R: {
      outputChannel: 'R',
      sourceType: 'channel',
      sourceId: null,
      sourceChannel: null,
      constant: null,
    },
    G: {
      outputChannel: 'G',
      sourceType: 'channel',
      sourceId: null,
      sourceChannel: null,
      constant: null,
    },
    B: {
      outputChannel: 'B',
      sourceType: 'channel',
      sourceId: null,
      sourceChannel: null,
      constant: null,
    },
    A: {
      outputChannel: 'A',
      sourceType: 'channel',
      sourceId: null,
      sourceChannel: null,
      constant: null,
      ...aMapping,
    },
  };
}

describe('appStore', () => {
  describe('deriveIncludeAlpha', () => {
    it('returns false when channel A is channel or grayscale with no sourceId', () => {
      expect(
        deriveIncludeAlpha(makeMappingsWithA({ sourceType: 'channel', sourceId: null })),
      ).toBe(false);
      expect(
        deriveIncludeAlpha(makeMappingsWithA({ sourceType: 'grayscale', sourceId: null })),
      ).toBe(false);
    });

    it('returns true when channel A has a sourceId or uses constant sourceType', () => {
      expect(
        deriveIncludeAlpha(
          makeMappingsWithA({ sourceType: 'channel', sourceId: 'src-1', sourceChannel: 'A' }),
        ),
      ).toBe(true);
      expect(
        deriveIncludeAlpha(makeMappingsWithA({ sourceType: 'grayscale', sourceId: 'src-1' })),
      ).toBe(true);
      expect(
        deriveIncludeAlpha(
          makeMappingsWithA({ sourceType: 'constant', sourceId: null, constant: 255 }),
        ),
      ).toBe(true);
      expect(
        deriveIncludeAlpha(
          makeMappingsWithA({ sourceType: 'constant', sourceId: null, constant: null }),
        ),
      ).toBe(true);
    });
  });

  describe('createAppStore', () => {
    it('manages adding, selecting, and removing sources', () => {
      const store = createAppStore();
      const first = makeSource({ sourceId: 'src-1', name: 'first.png' });
      const second = makeSource({ sourceId: 'src-2', name: 'second.png' });

      store.addSource(first);
      store.addSource(second);
      expect(store.getState().sources).toEqual([first, second]);

      store.selectSource('src-1');
      expect(store.getState().selectedSourceId).toBe('src-1');

      store.removeSource('src-1');
      expect(store.getState().sources).toEqual([second]);
      expect(store.getState().selectedSourceId).toBeNull();

      // Removing a non-existent source is a no-op
      const before = store.getState();
      store.removeSource('missing-id');
      expect(store.getState()).toBe(before);
    });

    it('auto-selects TGA and updates filename extension when channel A is assigned for the first time', () => {
      const store = createAppStore();
      const source = makeSource({ sourceId: 'src-a' });
      store.addSource(source);

      expect(store.getIncludeAlpha()).toBe(false);
      expect(store.getState().exportSettings).toEqual({
        filename: 'packed_texture.png',
        format: 'PNG',
      });

      store.setChannelMapping('A', {
        outputChannel: 'A',
        sourceType: 'channel',
        sourceId: 'src-a',
        sourceChannel: 'A',
        constant: null,
      });

      expect(store.getIncludeAlpha()).toBe(true);
      expect(store.getState().exportSettings).toEqual({
        filename: 'packed_texture.tga',
        format: 'TGA',
      });
    });

    it('switches back to PNG and updates filename extension when channel A is cleared', () => {
      const store = createAppStore();

      store.setChannelMapping('A', {
        outputChannel: 'A',
        sourceType: 'constant',
        sourceId: null,
        sourceChannel: null,
        constant: 128,
      });
      expect(store.getIncludeAlpha()).toBe(true);
      expect(store.getState().exportSettings).toEqual({
        filename: 'packed_texture.tga',
        format: 'TGA',
      });

      store.setChannelMapping('A', {
        outputChannel: 'A',
        sourceType: 'channel',
        sourceId: null,
        sourceChannel: null,
        constant: null,
      });

      expect(store.getIncludeAlpha()).toBe(false);
      expect(store.getState().exportSettings).toEqual({
        filename: 'packed_texture.png',
        format: 'PNG',
      });
    });

    it('switches back to PNG and clears mapping when the source assigned to channel A is removed', () => {
      const store = createAppStore();
      const source = makeSource({ sourceId: 'src-alpha' });
      store.addSource(source);

      store.setChannelMapping('A', {
        outputChannel: 'A',
        sourceType: 'channel',
        sourceId: 'src-alpha',
        sourceChannel: 'R',
        constant: null,
      });
      expect(store.getIncludeAlpha()).toBe(true);
      expect(store.getState().exportSettings.format).toBe('TGA');

      store.removeSource('src-alpha');

      expect(store.getIncludeAlpha()).toBe(false);
      expect(store.getState().mappings.A.sourceId).toBeNull();
      expect(store.getState().mappings.A.sourceChannel).toBeNull();
      expect(store.getState().exportSettings).toEqual({
        filename: 'packed_texture.png',
        format: 'PNG',
      });
    });

    it('rejects setExportFormat(TGA) when includeAlpha is false and allows it when true', () => {
      const store = createAppStore();
      const listener = vi.fn();
      store.subscribe(listener);

      store.setExportFormat('TGA');
      expect(store.getState().exportSettings).toEqual({
        filename: 'packed_texture.png',
        format: 'PNG',
      });
      expect(listener).not.toHaveBeenCalled();

      store.setChannelMapping('A', {
        outputChannel: 'A',
        sourceType: 'constant',
        sourceId: null,
        sourceChannel: null,
        constant: 255,
      });
      expect(store.getState().exportSettings.format).toBe('TGA');

      store.setExportFormat('PNG');
      expect(store.getState().exportSettings).toEqual({
        filename: 'packed_texture.png',
        format: 'PNG',
      });

      store.setExportFormat('TGA');
      expect(store.getState().exportSettings).toEqual({
        filename: 'packed_texture.tga',
        format: 'TGA',
      });
    });

    it('notifies subscribers with next and previous state and supports unsubscribing', () => {
      const store = createAppStore();
      const listener = vi.fn();
      const unsubscribe = store.subscribe(listener);

      const initialState = store.getState();
      store.setExportFilename('custom_pack.png');

      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener).toHaveBeenCalledWith(store.getState(), initialState);

      unsubscribe();
      store.setExportFilename('another_pack.png');
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('appends timestamped log entries with incrementing IDs', () => {
      const store = createAppStore();

      store.appendLog('info', 'Loaded: metallic.png');
      store.appendLog('warning', 'Warning: metallic.png is already loaded.');

      const { logs } = store.getState();
      expect(logs).toHaveLength(2);
      expect(logs[0]).toMatchObject({
        id: 1,
        level: 'info',
        message: 'Loaded: metallic.png',
      });
      expect(logs[0]?.timestamp).toMatch(/^\d{2}:\d{2}:\d{2}$/);
      expect(logs[1]).toMatchObject({
        id: 2,
        level: 'warning',
        message: 'Warning: metallic.png is already loaded.',
      });
      expect(logs[1]?.timestamp).toMatch(/^\d{2}:\d{2}:\d{2}$/);
    });

    it('detects clearable state and resets sources, mappings, export settings, preview, and logs', () => {
      const store = createAppStore();
      expect(hasClearableState(store.getState())).toBe(false);

      // No-op when already in clean initial state
      const listener = vi.fn();
      store.subscribe(listener);
      store.clearAll();
      expect(listener).not.toHaveBeenCalled();

      const source = makeSource({ sourceId: 'src-clear' });
      store.addSource(source);
      store.selectSource('src-clear');
      store.setChannelMapping('R', {
        outputChannel: 'R',
        sourceType: 'channel',
        sourceId: 'src-clear',
        sourceChannel: 'R',
        constant: null,
      });
      store.setChannelMapping('G', {
        outputChannel: 'G',
        sourceType: 'constant',
        sourceId: null,
        sourceChannel: null,
        constant: 128,
      });
      store.setChannelMapping('A', {
        outputChannel: 'A',
        sourceType: 'constant',
        sourceId: null,
        sourceChannel: null,
        constant: 255,
      });
      store.setExportFilename('custom_output.tga');
      store.setPreviewPending('Waiting for channel B');
      store.appendLog('info', 'Loaded: metallic.png');

      expect(hasClearableState(store.getState())).toBe(true);
      expect(store.getIncludeAlpha()).toBe(true);

      store.clearAll();

      const cleared = store.getState();
      expect(hasClearableState(cleared)).toBe(false);
      expect(store.getIncludeAlpha()).toBe(false);
      expect(cleared.sources).toEqual([]);
      expect(cleared.selectedSourceId).toBeNull();
      expect(cleared.mappings).toEqual({
        R: {
          outputChannel: 'R',
          sourceType: 'channel',
          sourceId: null,
          sourceChannel: null,
          constant: null,
        },
        G: {
          outputChannel: 'G',
          sourceType: 'channel',
          sourceId: null,
          sourceChannel: null,
          constant: null,
        },
        B: {
          outputChannel: 'B',
          sourceType: 'channel',
          sourceId: null,
          sourceChannel: null,
          constant: null,
        },
        A: {
          outputChannel: 'A',
          sourceType: 'channel',
          sourceId: null,
          sourceChannel: null,
          constant: null,
        },
      });
      expect(cleared.exportSettings).toEqual({
        filename: 'packed_texture.png',
        format: 'PNG',
      });
      expect(cleared.preview).toEqual({ status: 'empty' });
      expect(cleared.logs).toEqual([]);

      // Logs alone also count as clearable state
      store.appendLog('warning', 'Warning: invalid file');
      expect(hasClearableState(store.getState())).toBe(true);
      store.clearAll();
      expect(store.getState().logs).toEqual([]);
      expect(hasClearableState(store.getState())).toBe(false);
    });
  });
});

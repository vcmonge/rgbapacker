import { DEFAULT_EXPORT_FILENAME, OUTPUT_CHANNELS } from '../constants';
import type {
  ChannelMapping,
  ChannelMappings,
  ExportFormat,
  ImageSourceMeta,
  LogEntry,
  LogLevel,
  OutputChannel,
  PreviewData,
} from '../types';

export interface ExportSettingsState {
  filename: string;
  format: ExportFormat;
}

export interface PreviewState {
  status: 'empty' | 'pending' | 'ready';
  message?: string;
  data?: PreviewData;
}

export interface AppState {
  sources: readonly ImageSourceMeta[];
  selectedSourceId: string | null;
  mappings: ChannelMappings;
  exportSettings: ExportSettingsState;
  preview: PreviewState;
  logs: readonly LogEntry[];
}

export type AppStoreListener = (state: AppState, prevState: AppState) => void;

export interface AppStore {
  getState(): AppState;
  getIncludeAlpha(): boolean;
  subscribe(listener: AppStoreListener): () => void;
  addSource(meta: ImageSourceMeta): void;
  removeSource(sourceId: string): void;
  clearAll(): void;
  selectSource(sourceId: string | null): void;
  setChannelMapping(channel: OutputChannel, mapping: ChannelMapping): void;
  setExportFilename(filename: string): void;
  setExportFormat(format: ExportFormat): void;
  setPreviewEmpty(): void;
  setPreviewPending(message: string): void;
  setPreviewReady(data: PreviewData): void;
  appendLog(level: LogLevel, message: string): void;
}

const DEFAULT_EXPORT_BASENAME = 'packed_texture';
const TRAILING_EXTENSION_PATTERN = /\.[^./\\]+$/;

export function deriveIncludeAlpha(mappings: ChannelMappings): boolean {
  return mappings.A.sourceType === 'constant' || Boolean(mappings.A.sourceId);
}

export function hasClearableState(state: AppState): boolean {
  if (state.sources.length > 0 || state.selectedSourceId !== null) {
    return true;
  }

  for (const channel of OUTPUT_CHANNELS) {
    const mapping = state.mappings[channel];
    if (
      mapping.sourceType !== 'channel' ||
      mapping.sourceId !== null ||
      mapping.sourceChannel !== null ||
      mapping.constant !== null
    ) {
      return true;
    }
  }

  if (
    state.exportSettings.filename !== DEFAULT_EXPORT_FILENAME ||
    state.exportSettings.format !== 'PNG'
  ) {
    return true;
  }

  if (state.preview.status !== 'empty') {
    return true;
  }

  return state.logs.length > 0;
}

export function normalizeFilenameExtension(filename: string, format: ExportFormat): string {
  const targetExtension = format === 'TGA' ? '.tga' : '.png';
  const trimmed = filename.trim();
  const base = trimmed.length > 0 ? trimmed : DEFAULT_EXPORT_BASENAME;

  if (TRAILING_EXTENSION_PATTERN.test(base)) {
    const stem = base.replace(TRAILING_EXTENSION_PATTERN, '');
    return `${stem.length > 0 ? stem : DEFAULT_EXPORT_BASENAME}${targetExtension}`;
  }

  return `${base}${targetExtension}`;
}

function createInitialMapping(outputChannel: OutputChannel): ChannelMapping {
  return {
    outputChannel,
    sourceType: 'channel',
    sourceId: null,
    sourceChannel: null,
    constant: null,
  };
}

function createInitialMappings(): ChannelMappings {
  return {
    R: createInitialMapping('R'),
    G: createInitialMapping('G'),
    B: createInitialMapping('B'),
    A: createInitialMapping('A'),
  };
}

function createInitialState(): AppState {
  return {
    sources: [],
    selectedSourceId: null,
    mappings: createInitialMappings(),
    exportSettings: {
      filename: DEFAULT_EXPORT_FILENAME,
      format: 'PNG',
    },
    preview: {
      status: 'empty',
    },
    logs: [],
  };
}

function formatLogTimestamp(date: Date): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
}

export function createAppStore(): AppStore {
  let state: AppState = createInitialState();
  let nextLogId = 1;
  const listeners = new Set<AppStoreListener>();

  function setState(nextState: AppState): void {
    const prevState = state;
    state = nextState;
    for (const listener of [...listeners]) {
      listener(state, prevState);
    }
  }

  return {
    getState(): AppState {
      return state;
    },

    getIncludeAlpha(): boolean {
      return deriveIncludeAlpha(state.mappings);
    },

    subscribe(listener: AppStoreListener): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    addSource(meta: ImageSourceMeta): void {
      setState({
        ...state,
        sources: [...state.sources, meta],
      });
    },

    removeSource(sourceId: string): void {
      const nextSources = state.sources.filter((source) => source.sourceId !== sourceId);
      if (nextSources.length === state.sources.length) {
        return;
      }

      const prevIncludeAlpha = deriveIncludeAlpha(state.mappings);
      let mappingsChanged = false;
      const nextMappings: ChannelMappings = { ...state.mappings };

      for (const channel of OUTPUT_CHANNELS) {
        const current = state.mappings[channel];
        if (current.sourceId === sourceId) {
          nextMappings[channel] = {
            ...current,
            sourceId: null,
            sourceChannel: null,
          };
          mappingsChanged = true;
        }
      }

      const finalMappings = mappingsChanged ? nextMappings : state.mappings;
      const nextIncludeAlpha = deriveIncludeAlpha(finalMappings);
      let nextExportSettings = state.exportSettings;

      if (prevIncludeAlpha && !nextIncludeAlpha) {
        nextExportSettings = {
          filename: normalizeFilenameExtension(state.exportSettings.filename, 'PNG'),
          format: 'PNG',
        };
      }

      setState({
        ...state,
        sources: nextSources,
        selectedSourceId: state.selectedSourceId === sourceId ? null : state.selectedSourceId,
        mappings: finalMappings,
        exportSettings: nextExportSettings,
      });
    },

    clearAll(): void {
      if (!hasClearableState(state)) {
        return;
      }

      setState(createInitialState());
    },

    selectSource(sourceId: string | null): void {
      if (state.selectedSourceId === sourceId) {
        return;
      }

      setState({
        ...state,
        selectedSourceId: sourceId,
      });
    },

    setChannelMapping(channel: OutputChannel, mapping: ChannelMapping): void {
      const prevIncludeAlpha = deriveIncludeAlpha(state.mappings);
      const nextMappings: ChannelMappings = {
        ...state.mappings,
        [channel]: {
          ...mapping,
          outputChannel: channel,
        },
      };
      const nextIncludeAlpha = deriveIncludeAlpha(nextMappings);

      let nextExportSettings = state.exportSettings;
      if (!prevIncludeAlpha && nextIncludeAlpha) {
        nextExportSettings = {
          filename: normalizeFilenameExtension(state.exportSettings.filename, 'TGA'),
          format: 'TGA',
        };
      } else if (prevIncludeAlpha && !nextIncludeAlpha) {
        nextExportSettings = {
          filename: normalizeFilenameExtension(state.exportSettings.filename, 'PNG'),
          format: 'PNG',
        };
      }

      setState({
        ...state,
        mappings: nextMappings,
        exportSettings: nextExportSettings,
      });
    },

    setExportFilename(filename: string): void {
      if (state.exportSettings.filename === filename) {
        return;
      }

      setState({
        ...state,
        exportSettings: {
          ...state.exportSettings,
          filename,
        },
      });
    },

    setExportFormat(format: ExportFormat): void {
      const includeAlpha = deriveIncludeAlpha(state.mappings);
      if (format === 'TGA' && !includeAlpha) {
        return;
      }

      const nextFilename = normalizeFilenameExtension(state.exportSettings.filename, format);
      if (state.exportSettings.format === format && state.exportSettings.filename === nextFilename) {
        return;
      }

      setState({
        ...state,
        exportSettings: {
          filename: nextFilename,
          format,
        },
      });
    },

    setPreviewEmpty(): void {
      setState({
        ...state,
        preview: {
          status: 'empty',
        },
      });
    },

    setPreviewPending(message: string): void {
      setState({
        ...state,
        preview: {
          status: 'pending',
          message,
        },
      });
    },

    setPreviewReady(data: PreviewData): void {
      setState({
        ...state,
        preview: {
          status: 'ready',
          data,
        },
      });
    },

    appendLog(level: LogLevel, message: string): void {
      const entry: LogEntry = {
        id: nextLogId++,
        timestamp: formatLogTimestamp(new Date()),
        level,
        message,
      };

      setState({
        ...state,
        logs: [...state.logs, entry],
      });
    },
  };
}

export const appStore = createAppStore();

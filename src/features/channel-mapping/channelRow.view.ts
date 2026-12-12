import { clearElement, el } from '../../shared/dom/elements';
import type {
  ChannelMapping,
  ChannelName,
  ImageSourceMeta,
  OutputChannel,
} from '../../shared/types';
import { isAllowedByteInput, parseChannelValue } from './byteValidator';
import { filterSourcesForMode } from './sourceFilter';

export type ChannelRowMode = 'channel' | 'grayscale' | 'black' | 'white' | 'custom';

export interface ChannelRowView {
  readonly element: HTMLElement;
  sync(mapping: ChannelMapping, sources: readonly ImageSourceMeta[]): void;
  destroy(): void;
}

const MODE_OPTIONS: ReadonlyArray<{ value: ChannelRowMode; label: string }> = [
  { value: 'channel', label: 'Image channel' },
  { value: 'grayscale', label: 'Image grayscale' },
  { value: 'black', label: 'Black' },
  { value: 'white', label: 'White' },
  { value: 'custom', label: 'Custom value' },
];

function deriveUiMode(mapping: ChannelMapping, currentUiMode: ChannelRowMode | null): ChannelRowMode {
  if (mapping.sourceType === 'channel') {
    return 'channel';
  }
  if (mapping.sourceType === 'grayscale') {
    return 'grayscale';
  }

  if (currentUiMode === 'custom') {
    return 'custom';
  }
  if (currentUiMode === 'black' && mapping.constant === 0) {
    return 'black';
  }
  if (currentUiMode === 'white' && mapping.constant === 255) {
    return 'white';
  }

  if (mapping.constant === 0) {
    return 'black';
  }
  if (mapping.constant === 255) {
    return 'white';
  }
  return 'custom';
}

function pickSourceChannel(
  availableChannels: readonly ChannelName[],
  preferredChannel: ChannelName | null,
  outputChannel: OutputChannel,
): ChannelName | null {
  if (preferredChannel && availableChannels.includes(preferredChannel)) {
    return preferredChannel;
  }
  if (availableChannels.includes(outputChannel)) {
    return outputChannel;
  }
  return availableChannels[0] ?? null;
}

export function createChannelRowView(
  channel: OutputChannel,
  onMappingChange: (channel: OutputChannel, mapping: ChannelMapping) => void,
): ChannelRowView {
  let currentSources: readonly ImageSourceMeta[] = [];
  let currentMapping: ChannelMapping = {
    outputChannel: channel,
    sourceType: 'channel',
    sourceId: null,
    sourceChannel: null,
    constant: null,
  };
  let uiMode: ChannelRowMode = 'channel';
  let lastSelectedSourceChannel: ChannelName | null = null;
  let lastValidCustomInput = '';
  let renderedSourcesKey = '';
  let renderedChannelsKey = '';

  const modeSelectId = `channel-mode-${channel}`;

  const indicator = el('span', {
    className: `channel-indicator channel-indicator--${channel}`,
    'aria-hidden': 'true',
  });

  const label = el(
    'label',
    {
      className: 'channel-row-label',
      htmlFor: modeSelectId,
    },
    [indicator, `${channel}:`],
  );

  const modeSelect = el(
    'select',
    {
      id: modeSelectId,
      className: 'channel-mode-select',
      'aria-label': `Channel ${channel} mode`,
    },
    MODE_OPTIONS.map((option) => el('option', { value: option.value }, option.label)),
  );

  const sourceSelect = el('select', {
    className: 'channel-source-select',
    'aria-label': `Channel ${channel} source image`,
  });

  const sourceChannelSelect = el('select', {
    className: 'channel-source-channel-select',
    'aria-label': `Channel ${channel} source channel`,
  });

  const customInput = el('input', {
    type: 'text',
    className: 'channel-custom-input',
    inputMode: 'numeric',
    maxLength: 3,
    placeholder: '0 - 255',
    'aria-label': `Channel ${channel} custom value`,
  });

  const controls = el('div', { className: 'channel-row-controls' }, [
    modeSelect,
    sourceSelect,
    sourceChannelSelect,
    customInput,
  ]);

  const row = el(
    'div',
    {
      className: 'channel-row',
      dataset: { channel },
    },
    [label, controls],
  );

  function renderSourceOptions(sources: readonly ImageSourceMeta[]): void {
    const nextKey = sources
      .map((source) => `${source.sourceId}:${source.name}:${source.width}x${source.height}`)
      .join('|');
    if (nextKey === renderedSourcesKey && sourceSelect.options.length > 0) {
      return;
    }

    renderedSourcesKey = nextKey;
    clearElement(sourceSelect);
    sourceSelect.appendChild(el('option', { value: '' }, 'No image'));

    for (const source of sources) {
      sourceSelect.appendChild(
        el('option', { value: source.sourceId }, `${source.name} (${source.width}x${source.height})`),
      );
    }
  }

  function renderSourceChannelOptions(source: ImageSourceMeta | undefined): void {
    const nextKey = source ? source.availableChannels.join(',') : '__none__';
    if (nextKey === renderedChannelsKey && sourceChannelSelect.options.length > 0) {
      sourceChannelSelect.disabled = !source;
      return;
    }

    renderedChannelsKey = nextKey;
    clearElement(sourceChannelSelect);

    if (!source) {
      sourceChannelSelect.appendChild(el('option', { value: '' }, '-'));
      sourceChannelSelect.disabled = true;
      return;
    }

    for (const availableChannel of source.availableChannels) {
      sourceChannelSelect.appendChild(
        el('option', { value: availableChannel }, availableChannel),
      );
    }
    sourceChannelSelect.disabled = false;
  }

  function updateSourceChannelAccent(): void {
    const selectedChannel = sourceChannelSelect.value;
    if (
      uiMode === 'channel' &&
      !sourceChannelSelect.disabled &&
      (selectedChannel === 'R' ||
        selectedChannel === 'G' ||
        selectedChannel === 'B' ||
        selectedChannel === 'A')
    ) {
      sourceChannelSelect.dataset.sourceChannel = selectedChannel;
    } else {
      delete sourceChannelSelect.dataset.sourceChannel;
    }
  }

  function updateVisibility(): void {
    const showSource = uiMode === 'channel' || uiMode === 'grayscale';
    const showSourceChannel = uiMode === 'channel';
    const showCustomInput = uiMode === 'custom';

    sourceSelect.hidden = !showSource;
    sourceChannelSelect.hidden = !showSourceChannel;
    customInput.hidden = !showCustomInput;
    updateSourceChannelAccent();
  }

  function handleModeChange(): void {
    const nextMode = modeSelect.value as ChannelRowMode;
    uiMode = nextMode;
    updateVisibility();

    if (nextMode === 'black') {
      onMappingChange(channel, {
        outputChannel: channel,
        sourceType: 'constant',
        sourceId: null,
        sourceChannel: null,
        constant: 0,
      });
      return;
    }

    if (nextMode === 'white') {
      onMappingChange(channel, {
        outputChannel: channel,
        sourceType: 'constant',
        sourceId: null,
        sourceChannel: null,
        constant: 255,
      });
      return;
    }

    if (nextMode === 'custom') {
      const parsed = parseChannelValue(customInput.value);
      if (parsed.valid) {
        customInput.removeAttribute('aria-invalid');
        onMappingChange(channel, {
          outputChannel: channel,
          sourceType: 'constant',
          sourceId: null,
          sourceChannel: null,
          constant: parsed.value,
        });
      } else {
        customInput.setAttribute('aria-invalid', 'true');
        onMappingChange(channel, {
          outputChannel: channel,
          sourceType: 'constant',
          sourceId: null,
          sourceChannel: null,
          constant: null,
        });
      }
      return;
    }

    const compatibleSources = filterSourcesForMode(currentSources, nextMode);
    const existingSource = currentMapping.sourceId
      ? compatibleSources.find((source) => source.sourceId === currentMapping.sourceId)
      : undefined;

    if (nextMode === 'grayscale') {
      onMappingChange(channel, {
        outputChannel: channel,
        sourceType: 'grayscale',
        sourceId: existingSource ? existingSource.sourceId : null,
        sourceChannel: null,
        constant: null,
      });
      return;
    }

    const nextSourceChannel = existingSource
      ? pickSourceChannel(
          existingSource.availableChannels,
          lastSelectedSourceChannel ?? currentMapping.sourceChannel,
          channel,
        )
      : null;

    if (nextSourceChannel) {
      lastSelectedSourceChannel = nextSourceChannel;
    }

    onMappingChange(channel, {
      outputChannel: channel,
      sourceType: 'channel',
      sourceId: existingSource ? existingSource.sourceId : null,
      sourceChannel: nextSourceChannel,
      constant: null,
    });
  }

  function handleSourceChange(): void {
    if (uiMode !== 'channel' && uiMode !== 'grayscale') {
      return;
    }

    const nextSourceId = sourceSelect.value || null;
    const compatibleSources = filterSourcesForMode(currentSources, uiMode);
    const selectedSource = nextSourceId
      ? compatibleSources.find((source) => source.sourceId === nextSourceId)
      : undefined;

    if (uiMode === 'grayscale') {
      onMappingChange(channel, {
        outputChannel: channel,
        sourceType: 'grayscale',
        sourceId: selectedSource ? selectedSource.sourceId : null,
        sourceChannel: null,
        constant: null,
      });
      return;
    }

    if (!selectedSource) {
      onMappingChange(channel, {
        outputChannel: channel,
        sourceType: 'channel',
        sourceId: null,
        sourceChannel: null,
        constant: null,
      });
      return;
    }

    const nextSourceChannel = pickSourceChannel(
      selectedSource.availableChannels,
      lastSelectedSourceChannel ?? currentMapping.sourceChannel,
      channel,
    );
    if (nextSourceChannel) {
      lastSelectedSourceChannel = nextSourceChannel;
    }

    onMappingChange(channel, {
      outputChannel: channel,
      sourceType: 'channel',
      sourceId: selectedSource.sourceId,
      sourceChannel: nextSourceChannel,
      constant: null,
    });
  }

  function handleSourceChannelChange(): void {
    const nextSourceChannel = (sourceChannelSelect.value || null) as ChannelName | null;
    if (nextSourceChannel) {
      lastSelectedSourceChannel = nextSourceChannel;
    }
    updateSourceChannelAccent();

    onMappingChange(channel, {
      outputChannel: channel,
      sourceType: 'channel',
      sourceId: currentMapping.sourceId,
      sourceChannel: nextSourceChannel,
      constant: null,
    });
  }

  function handleCustomInput(): void {
    const raw = customInput.value;
    if (!isAllowedByteInput(raw)) {
      customInput.value = lastValidCustomInput;
      return;
    }

    lastValidCustomInput = raw;
    if (raw === '') {
      customInput.setAttribute('aria-invalid', 'true');
      onMappingChange(channel, {
        outputChannel: channel,
        sourceType: 'constant',
        sourceId: null,
        sourceChannel: null,
        constant: null,
      });
      return;
    }

    const parsed = parseChannelValue(raw);
    if (parsed.valid) {
      customInput.removeAttribute('aria-invalid');
      onMappingChange(channel, {
        outputChannel: channel,
        sourceType: 'constant',
        sourceId: null,
        sourceChannel: null,
        constant: parsed.value,
      });
    }
  }

  function handleCustomBlur(): void {
    const raw = customInput.value;
    if (raw === '') {
      customInput.setAttribute('aria-invalid', 'true');
      return;
    }

    const parsed = parseChannelValue(raw);
    if (parsed.valid) {
      if (customInput.value !== parsed.normalized) {
        customInput.value = parsed.normalized;
      }
      lastValidCustomInput = parsed.normalized;
      customInput.removeAttribute('aria-invalid');
    } else {
      customInput.setAttribute('aria-invalid', 'true');
    }
  }

  modeSelect.addEventListener('change', handleModeChange);
  sourceSelect.addEventListener('change', handleSourceChange);
  sourceChannelSelect.addEventListener('change', handleSourceChannelChange);
  customInput.addEventListener('input', handleCustomInput);
  customInput.addEventListener('blur', handleCustomBlur);

  function sync(mapping: ChannelMapping, sources: readonly ImageSourceMeta[]): void {
    currentMapping = mapping;
    currentSources = sources;
    uiMode = deriveUiMode(mapping, uiMode);

    if (mapping.sourceChannel) {
      lastSelectedSourceChannel = mapping.sourceChannel;
    } else if (sources.length === 0) {
      lastSelectedSourceChannel = null;
    }

    modeSelect.value = uiMode;
    const compatibleSources =
      uiMode === 'channel' || uiMode === 'grayscale'
        ? filterSourcesForMode(sources, uiMode)
        : [];
    renderSourceOptions(compatibleSources);

    const selectedSource = mapping.sourceId
      ? compatibleSources.find((source) => source.sourceId === mapping.sourceId)
      : undefined;

    sourceSelect.value = selectedSource ? selectedSource.sourceId : '';
    renderSourceChannelOptions(selectedSource);

    if (selectedSource) {
      const validChannel =
        mapping.sourceChannel && selectedSource.availableChannels.includes(mapping.sourceChannel)
          ? mapping.sourceChannel
          : (selectedSource.availableChannels[0] ?? '');
      sourceChannelSelect.value = validChannel;
    } else {
      sourceChannelSelect.value = '';
    }

    if (uiMode === 'custom') {
      if (mapping.constant === null) {
        if (customInput.value !== '') {
          customInput.value = '';
        }
        lastValidCustomInput = '';
        customInput.setAttribute('aria-invalid', 'true');
      } else {
        const currentParsed = parseChannelValue(customInput.value);
        if (!currentParsed.valid || currentParsed.value !== mapping.constant) {
          const normalized = String(mapping.constant);
          customInput.value = normalized;
          lastValidCustomInput = normalized;
        }
        customInput.removeAttribute('aria-invalid');
      }
    } else if (mapping.constant === null) {
      if (customInput.value !== '') {
        customInput.value = '';
      }
      lastValidCustomInput = '';
      customInput.removeAttribute('aria-invalid');
    }

    updateVisibility();
  }

  function destroy(): void {
    modeSelect.removeEventListener('change', handleModeChange);
    sourceSelect.removeEventListener('change', handleSourceChange);
    sourceChannelSelect.removeEventListener('change', handleSourceChannelChange);
    customInput.removeEventListener('input', handleCustomInput);
    customInput.removeEventListener('blur', handleCustomBlur);
  }

  return {
    element: row,
    sync,
    destroy,
  };
}

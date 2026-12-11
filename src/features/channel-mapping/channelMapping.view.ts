import { OUTPUT_CHANNELS } from '../../shared/constants';
import { el } from '../../shared/dom/elements';
import type { AppStore } from '../../shared/store/appStore';
import type { ChannelMapping, OutputChannel } from '../../shared/types';
import { createChannelRowView, type ChannelRowView } from './channelRow.view';
import './channelMapping.css';

export interface ChannelMappingFeature {
  readonly element: HTMLElement;
  destroy(): void;
}

export function createChannelMappingView(store: AppStore): ChannelMappingFeature {
  const handleMappingChange = (channel: OutputChannel, mapping: ChannelMapping): void => {
    store.setChannelMapping(channel, mapping);
  };

  const rows = new Map<OutputChannel, ChannelRowView>();
  const rowElements: HTMLElement[] = [];

  for (const channel of OUTPUT_CHANNELS) {
    const row = createChannelRowView(channel, handleMappingChange);
    rows.set(channel, row);
    rowElements.push(row.element);
  }

  const header = el('div', { className: 'panel-header' }, [
    el('h2', { className: 'panel-title' }, 'Channel Mapping'),
  ]);

  const list = el('div', { className: 'channel-mapping-list' }, rowElements);

  const element = el(
    'section',
    {
      className: 'panel channel-mapping-panel',
      'aria-label': 'Channel Mapping',
    },
    [header, list],
  );

  const initialState = store.getState();
  for (const channel of OUTPUT_CHANNELS) {
    rows.get(channel)?.sync(initialState.mappings[channel], initialState.sources);
  }

  const unsubscribe = store.subscribe((state, prevState) => {
    const sourcesChanged = state.sources !== prevState.sources;
    const mappingsChanged = state.mappings !== prevState.mappings;

    if (!sourcesChanged && !mappingsChanged) {
      return;
    }

    for (const channel of OUTPUT_CHANNELS) {
      if (sourcesChanged || state.mappings[channel] !== prevState.mappings[channel]) {
        rows.get(channel)?.sync(state.mappings[channel], state.sources);
      }
    }
  });

  function destroy(): void {
    unsubscribe();
    for (const row of rows.values()) {
      row.destroy();
    }
  }

  return {
    element,
    destroy,
  };
}

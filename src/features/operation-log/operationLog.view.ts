import { clearElement, el } from '../../shared/dom/elements';
import type { AppStore } from '../../shared/store/appStore';
import type { LogEntry } from '../../shared/types';

export interface OperationLogView {
  element: HTMLElement;
  destroy: () => void;
}

function createLogEntryElement(entry: LogEntry): HTMLLIElement {
  return el(
    'li',
    {
      className: `operation-log-entry operation-log-entry--${entry.level}`,
      'data-log-id': String(entry.id),
    },
    [
      el('span', { className: 'operation-log-timestamp' }, `[${entry.timestamp}] `),
      entry.message,
    ],
  );
}

export function createOperationLogView(store: AppStore): OperationLogView {
  const consoleEl = el('ul', {
    className: 'operation-log-console',
    role: 'log',
    tabIndex: 0,
    'aria-live': 'polite',
    'aria-relevant': 'additions text',
    'aria-label': 'Operation log entries',
  });

  const panelEl = el(
    'section',
    {
      className: 'panel operation-log-panel',
      'aria-label': 'Operation Log',
    },
    [
      el('div', { className: 'panel-header' }, [
        el('h2', { className: 'panel-title' }, 'Operation Log'),
      ]),
      el('div', { className: 'operation-log-body' }, [consoleEl]),
    ],
  );

  let renderedCount = 0;

  function scrollToBottom(): void {
    consoleEl.scrollTop = consoleEl.scrollHeight;
  }

  function appendEntries(entries: readonly LogEntry[]): void {
    if (entries.length === 0) {
      return;
    }

    const fragment = document.createDocumentFragment();
    for (const entry of entries) {
      fragment.appendChild(createLogEntryElement(entry));
    }

    consoleEl.appendChild(fragment);
    scrollToBottom();
  }

  function syncLogs(logs: readonly LogEntry[]): void {
    if (logs.length < renderedCount) {
      clearElement(consoleEl);
      renderedCount = 0;
    }

    if (logs.length === renderedCount) {
      return;
    }

    const newEntries = logs.slice(renderedCount);
    renderedCount = logs.length;
    appendEntries(newEntries);
  }

  syncLogs(store.getState().logs);

  const unsubscribe = store.subscribe((state, prevState) => {
    if (state.logs === prevState.logs) {
      return;
    }

    syncLogs(state.logs);
  });

  return {
    element: panelEl,
    destroy: () => {
      unsubscribe();
    },
  };
}

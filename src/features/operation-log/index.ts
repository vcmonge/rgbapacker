import './operationLog.css';
import type { AppStore } from '../../shared/store/appStore';
import { createOperationLogView } from './operationLog.view';

export function createOperationLogFeature(store: AppStore): {
  element: HTMLElement;
  destroy: () => void;
} {
  return createOperationLogView(store);
}

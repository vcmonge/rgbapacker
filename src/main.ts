import './shared/styles/tokens.css';
import './shared/styles/base.css';
import { createAppShell } from './app/AppShell';
import { WorkerClient } from './app/workerClient';
import { createAppStore } from './shared/store/appStore';

const root = document.getElementById('app');

if (!root) {
  throw new Error('Root element #app not found.');
}

const store = createAppStore();
const workerClient = new WorkerClient();
const appShell = createAppShell(store, workerClient);

root.appendChild(appShell.element);

window.addEventListener('beforeunload', () => {
  appShell.destroy();
  workerClient.dispose();
});

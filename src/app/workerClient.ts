import type { EncodedImage, ExportSettings } from '../shared/types/export';
import type { ImageSourceMeta, PreviewData } from '../shared/types/image';
import type { ChannelMappings } from '../shared/types/mapping';
import type { WorkerRequest, WorkerResponse } from '../shared/types/worker';

export type PreviewResult =
  | { kind: 'ready'; data: PreviewData }
  | { kind: 'validation'; message: string }
  | { kind: 'stale' };

export type ExportResult =
  | { kind: 'ready'; image: EncodedImage }
  | { kind: 'validation'; message: string };

interface PendingRequest<T> {
  resolve: (value: T) => void;
  reject: (reason: Error) => void;
}

export class WorkerClient {
  private readonly worker: Worker;
  private disposed = false;
  private nextRequestId = 1;
  private latestPreviewRequestId = 0;

  private readonly pendingLoads = new Map<number, PendingRequest<ImageSourceMeta>>();
  private readonly pendingPreviews = new Map<number, PendingRequest<PreviewResult>>();
  private readonly pendingExports = new Map<number, PendingRequest<ExportResult>>();

  constructor() {
    this.worker = new Worker(
      new URL('../worker/processing.worker.ts', import.meta.url),
      { type: 'module' },
    );

    this.worker.addEventListener('message', this.handleMessage);
    this.worker.addEventListener('error', this.handleError);
    this.worker.addEventListener('messageerror', this.handleMessageError);
  }

  public async loadSource(file: File, sourceId: string): Promise<ImageSourceMeta> {
    this.assertNotDisposed();

    const buffer = await file.arrayBuffer();
    this.assertNotDisposed();

    const requestId = this.allocateRequestId();

    return new Promise<ImageSourceMeta>((resolve, reject) => {
      this.pendingLoads.set(requestId, { resolve, reject });

      const request: WorkerRequest = {
        type: 'LOAD_SOURCE',
        requestId,
        sourceId,
        fileName: file.name,
        size: file.size,
        lastModified: file.lastModified,
        buffer,
      };

      this.postRequest(request, [buffer]);
    });
  }

  public removeSource(sourceId: string): void {
    if (this.disposed) {
      return;
    }

    const request: WorkerRequest = {
      type: 'REMOVE_SOURCE',
      sourceId,
    };

    this.postRequest(request);
  }

  public clearSources(): void {
    if (this.disposed) {
      return;
    }

    this.latestPreviewRequestId = this.allocateRequestId();
    for (const [pendingId, pending] of this.pendingPreviews) {
      pending.resolve({ kind: 'stale' });
      this.pendingPreviews.delete(pendingId);
    }

    const request: WorkerRequest = {
      type: 'CLEAR_SOURCES',
    };

    this.postRequest(request);
  }

  public buildPreview(
    mappings: ChannelMappings,
    includeAlpha: boolean,
  ): Promise<PreviewResult> {
    this.assertNotDisposed();

    const requestId = this.allocateRequestId();
    this.latestPreviewRequestId = requestId;

    // Resolve any superseded preview requests immediately as stale.
    for (const [pendingId, pending] of this.pendingPreviews) {
      pending.resolve({ kind: 'stale' });
      this.pendingPreviews.delete(pendingId);
    }

    return new Promise<PreviewResult>((resolve, reject) => {
      this.pendingPreviews.set(requestId, { resolve, reject });

      const request: WorkerRequest = {
        type: 'BUILD_PREVIEW',
        requestId,
        mappings,
        includeAlpha,
      };

      this.postRequest(request);
    });
  }

  public exportImage(
    mappings: ChannelMappings,
    settings: ExportSettings,
  ): Promise<ExportResult> {
    this.assertNotDisposed();

    const requestId = this.allocateRequestId();

    return new Promise<ExportResult>((resolve, reject) => {
      this.pendingExports.set(requestId, { resolve, reject });

      const request: WorkerRequest = {
        type: 'EXPORT_IMAGE',
        requestId,
        mappings,
        settings,
      };

      this.postRequest(request);
    });
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }

    this.disposed = true;
    this.worker.removeEventListener('message', this.handleMessage);
    this.worker.removeEventListener('error', this.handleError);
    this.worker.removeEventListener('messageerror', this.handleMessageError);
    this.worker.terminate();

    this.rejectAllPending(new Error('Worker client has been disposed.'));
  }

  private allocateRequestId(): number {
    const id = this.nextRequestId;
    this.nextRequestId += 1;
    return id;
  }

  private assertNotDisposed(): void {
    if (this.disposed) {
      throw new Error('Worker client has been disposed.');
    }
  }

  private postRequest(request: WorkerRequest, transfer?: Transferable[]): void {
    if (transfer && transfer.length > 0) {
      this.worker.postMessage(request, transfer);
    } else {
      this.worker.postMessage(request);
    }
  }

  private readonly handleMessage = (event: MessageEvent<WorkerResponse>): void => {
    const response = event.data;

    switch (response.type) {
      case 'SOURCE_LOADED': {
        const pending = this.pendingLoads.get(response.requestId);
        if (!pending) {
          return;
        }
        this.pendingLoads.delete(response.requestId);
        pending.resolve(response.meta);
        return;
      }

      case 'SOURCE_ERROR': {
        const pending = this.pendingLoads.get(response.requestId);
        if (!pending) {
          return;
        }
        this.pendingLoads.delete(response.requestId);
        pending.reject(new Error(response.message));
        return;
      }

      case 'PREVIEW_READY': {
        const pending = this.pendingPreviews.get(response.requestId);
        if (!pending) {
          return;
        }
        this.pendingPreviews.delete(response.requestId);

        if (response.requestId !== this.latestPreviewRequestId) {
          pending.resolve({ kind: 'stale' });
          return;
        }

        pending.resolve({
          kind: 'ready',
          data: {
            width: response.width,
            height: response.height,
            mode: response.mode,
            planes: response.planes,
          },
        });
        return;
      }

      case 'PREVIEW_VALIDATION': {
        const pending = this.pendingPreviews.get(response.requestId);
        if (!pending) {
          return;
        }
        this.pendingPreviews.delete(response.requestId);

        if (response.requestId !== this.latestPreviewRequestId) {
          pending.resolve({ kind: 'stale' });
          return;
        }

        pending.resolve({
          kind: 'validation',
          message: response.message,
        });
        return;
      }

      case 'EXPORT_READY': {
        const pending = this.pendingExports.get(response.requestId);
        if (!pending) {
          return;
        }
        this.pendingExports.delete(response.requestId);
        pending.resolve({
          kind: 'ready',
          image: {
            filename: response.filename,
            mimeType: response.mimeType,
            bytes: response.bytes,
          },
        });
        return;
      }

      case 'EXPORT_VALIDATION': {
        const pending = this.pendingExports.get(response.requestId);
        if (!pending) {
          return;
        }
        this.pendingExports.delete(response.requestId);
        pending.resolve({
          kind: 'validation',
          message: response.message,
        });
        return;
      }

      case 'WORKER_ERROR': {
        const error = new Error(response.message);

        const pendingLoad = this.pendingLoads.get(response.requestId);
        if (pendingLoad) {
          this.pendingLoads.delete(response.requestId);
          pendingLoad.reject(error);
          return;
        }

        const pendingPreview = this.pendingPreviews.get(response.requestId);
        if (pendingPreview) {
          this.pendingPreviews.delete(response.requestId);
          if (response.requestId !== this.latestPreviewRequestId) {
            pendingPreview.resolve({ kind: 'stale' });
          } else {
            pendingPreview.reject(error);
          }
          return;
        }

        const pendingExport = this.pendingExports.get(response.requestId);
        if (pendingExport) {
          this.pendingExports.delete(response.requestId);
          pendingExport.reject(error);
        }
        return;
      }
    }
  };

  private readonly handleError = (event: ErrorEvent): void => {
    const message =
      event.message || 'Image processing worker encountered an unexpected error.';
    this.rejectAllPending(new Error(message));
  };

  private readonly handleMessageError = (): void => {
    this.rejectAllPending(
      new Error('Failed to deserialize response from image processing worker.'),
    );
  };

  private rejectAllPending(error: Error): void {
    for (const pending of this.pendingLoads.values()) {
      pending.reject(error);
    }
    this.pendingLoads.clear();

    for (const pending of this.pendingPreviews.values()) {
      pending.reject(error);
    }
    this.pendingPreviews.clear();

    for (const pending of this.pendingExports.values()) {
      pending.reject(error);
    }
    this.pendingExports.clear();
  }
}

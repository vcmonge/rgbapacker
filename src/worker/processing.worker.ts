import { ExportError, ValidationError } from '../pipeline/core/errors';
import { buildPreview } from '../pipeline/workflows/buildPreview.pipeline';
import { exportImage } from '../pipeline/workflows/exportImage.pipeline';
import { ingestImage } from '../pipeline/workflows/ingestImage.pipeline';
import type { ImageSourceMeta, RawImageBuffer } from '../shared/types/image';
import type { WorkerRequest, WorkerResponse } from '../shared/types/worker';

interface WorkerScope {
  postMessage(message: WorkerResponse, transfer?: Transferable[]): void;
  addEventListener(
    type: 'message',
    listener: (event: MessageEvent<WorkerRequest>) => void,
  ): void;
}

const workerScope = self as unknown as WorkerScope;
const sourceRegistry = new Map<string, RawImageBuffer>();

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

async function handleLoadSource(
  request: Extract<WorkerRequest, { type: 'LOAD_SOURCE' }>,
): Promise<void> {
  try {
    const raw = await ingestImage({
      sourceId: request.sourceId,
      fileName: request.fileName,
      buffer: request.buffer,
    });

    sourceRegistry.set(raw.sourceId, raw);

    const meta: ImageSourceMeta = {
      sourceId: raw.sourceId,
      name: raw.name,
      width: raw.width,
      height: raw.height,
      mode: raw.mode,
      availableChannels: [...raw.availableChannels],
      size: request.size,
      lastModified: request.lastModified,
      warnings: [...raw.warnings],
    };

    workerScope.postMessage({
      type: 'SOURCE_LOADED',
      requestId: request.requestId,
      meta,
    });
  } catch (error) {
    workerScope.postMessage({
      type: 'SOURCE_ERROR',
      requestId: request.requestId,
      sourceId: request.sourceId,
      fileName: request.fileName,
      message: getErrorMessage(error),
    });
  }
}

async function handleBuildPreview(
  request: Extract<WorkerRequest, { type: 'BUILD_PREVIEW' }>,
): Promise<void> {
  try {
    const preview = await buildPreview({
      mappings: request.mappings,
      sources: sourceRegistry,
      includeAlpha: request.includeAlpha,
    });

    const { planes } = preview;
    const transferables: Transferable[] = [];
    for (const plane of [planes.result, planes.R, planes.G, planes.B, planes.A]) {
      if (plane) {
        transferables.push(plane.buffer);
      }
    }

    workerScope.postMessage(
      {
        type: 'PREVIEW_READY',
        requestId: request.requestId,
        width: preview.width,
        height: preview.height,
        mode: preview.mode,
        planes,
      },
      transferables,
    );
  } catch (error) {
    if (error instanceof ValidationError) {
      workerScope.postMessage({
        type: 'PREVIEW_VALIDATION',
        requestId: request.requestId,
        message: error.message,
      });
      return;
    }

    workerScope.postMessage({
      type: 'WORKER_ERROR',
      requestId: request.requestId,
      message: getErrorMessage(error),
    });
  }
}

async function handleExportImage(
  request: Extract<WorkerRequest, { type: 'EXPORT_IMAGE' }>,
): Promise<void> {
  try {
    const encoded = await exportImage({
      mappings: request.mappings,
      sources: sourceRegistry,
      settings: request.settings,
    });

    workerScope.postMessage(
      {
        type: 'EXPORT_READY',
        requestId: request.requestId,
        filename: encoded.filename,
        mimeType: encoded.mimeType,
        bytes: encoded.bytes,
      },
      [encoded.bytes.buffer],
    );
  } catch (error) {
    if (error instanceof ValidationError || error instanceof ExportError) {
      workerScope.postMessage({
        type: 'EXPORT_VALIDATION',
        requestId: request.requestId,
        message: error.message,
      });
      return;
    }

    workerScope.postMessage({
      type: 'WORKER_ERROR',
      requestId: request.requestId,
      message: getErrorMessage(error),
    });
  }
}

async function handleMessage(request: WorkerRequest): Promise<void> {
  switch (request.type) {
    case 'LOAD_SOURCE':
      await handleLoadSource(request);
      return;
    case 'REMOVE_SOURCE':
      sourceRegistry.delete(request.sourceId);
      return;
    case 'CLEAR_SOURCES':
      sourceRegistry.clear();
      return;
    case 'BUILD_PREVIEW':
      await handleBuildPreview(request);
      return;
    case 'EXPORT_IMAGE':
      await handleExportImage(request);
      return;
  }
}

workerScope.addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
  void handleMessage(event.data);
});

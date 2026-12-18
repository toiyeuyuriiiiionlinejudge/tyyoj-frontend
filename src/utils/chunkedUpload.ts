/**
 * @file Re-exports the multi-file adaptive parallel chunked uploader while keeping
 * backwards-compatible imports for Media Library and Problem Test-Data uploaders.
 */

export {
  useParallelChunkUploader as useChunkedUpload,
  useParallelChunkUploader,
  IncrementalSha256,
  chooseAdaptiveChunkSize,
  nextAdaptiveConcurrency,
  sha256HexBuffer,
  type ChunkedUploadTask,
  type StartChunkedUploadOptions,
  type UploadStatus,
} from './parallelChunkUploader';

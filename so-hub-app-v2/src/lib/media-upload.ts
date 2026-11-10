import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { File, FileMode } from 'expo-file-system';
import { fetch as expoFetch } from 'expo/fetch';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { ApiClient, ApiError } from './api-client';
import { API_URL } from './data';

const api = new ApiClient(API_URL);
const MiB = 1024 ** 2;
const maxFileSize = 5 * 1024 ** 3;
const multipartThreshold = 64 * MiB;
const hashChunkSize = MiB;
export type UploadProgress = { stage: 'hashing' | 'uploading'; progress: number };
type ProgressCallback = (progress: UploadProgress) => void;
type UploadTicket = { key?: string; uploadUrl?: string; uploadId?: string; partSize?: number; reused?: boolean; url?: string };

export const isUploadedMedia = (url: string) => url.startsWith('r2://');
export async function resolveUploadedMedia(url: string, token: string): Promise<string> {
  return (await api.request<{ url: string }>(`/uploads/read?key=${encodeURIComponent(url.slice(5))}`, { token })).url;
}

function checkAbort(signal: AbortSignal) {
  if (!signal.aborted) return;
  const error = new Error('Upload cancelled.');
  error.name = 'AbortError';
  throw error;
}

// Large completion requests can take longer than the normal JSON API timeout.
// The caller's AbortSignal controls every request in the upload sequence.
async function uploadRequest<T>(path: string, body: unknown, token: string, signal: AbortSignal): Promise<T> {
  checkAbort(signal);
  if (!API_URL) throw new ApiError("Can't reach server");
  let response: Response;
  try {
    response = await expoFetch(`${API_URL}/api/v2${path}`, {
      method: 'POST', signal,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (error) { checkAbort(signal); throw new ApiError("Can't reach server"); }
  const result = await response.json().catch(() => null) as { error?: string } | null;
  checkAbort(signal);
  if (response.status >= 500) throw new ApiError("Can't reach server", response.status);
  if (!response.ok) throw new ApiError(result?.error || `Upload request failed (${response.status}).`, response.status);
  if (!result) throw new ApiError('The API returned an invalid upload response.');
  return result as T;
}

async function storageUpload(url: string, body: BodyInit, contentType: string, signal: AbortSignal): Promise<Response> {
  checkAbort(signal);
  let response: Response;
  try { response = await expoFetch(url, { method: 'PUT', body, headers: { 'Content-Type': contentType }, signal }); }
  catch (error) { checkAbort(signal); throw new ApiError("Can't reach server"); }
  checkAbort(signal);
  if (response.status >= 500) throw new ApiError("Can't reach server", response.status);
  return response;
}

async function hashFile(file: File, size: number, signal: AbortSignal, onProgress?: ProgressCallback): Promise<string> {
  const hash = sha256.create();
  const handle = file.open(FileMode.ReadOnly);
  let read = 0;
  onProgress?.({ stage: 'hashing', progress: 0 });
  try {
    while (read < size) {
      checkAbort(signal);
      const bytes = await handle.readBytes(Math.min(hashChunkSize, size - read));
      checkAbort(signal);
      if (!bytes.byteLength) throw new Error('The selected file changed or could not be read. Please choose it again.');
      hash.update(bytes);
      read += bytes.byteLength;
      onProgress?.({ stage: 'hashing', progress: read / size });
      // SHA256 is incremental; yield between chunks so progress and cancellation remain responsive.
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
    checkAbort(signal);
    if (file.size !== size) throw new Error('The selected file changed. Please choose it again.');
    return bytesToHex(hash.digest());
  } finally { handle.close(); hash.destroy(); }
}

export async function pickAndUpload(type: 'image' | 'video', token: string, signal: AbortSignal, onProgress?: ProgressCallback): Promise<string | null> {
  if (signal.aborted) return null;
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: type === 'image' ? ['images'] : ['videos'], allowsEditing: false, quality: 1 });
  if (picked.canceled || signal.aborted) return null;
  const asset = picked.assets[0];
  if (!asset) return null;
  let uri = asset.uri;
  let converted = false;
  if (type === 'image' && (asset.mimeType === 'image/heic' || asset.mimeType === 'image/heif' || /\.hei[cf]$/i.test(asset.fileName || uri))) {
    const image = await ImageManipulator.manipulateAsync(uri, [], { format: ImageManipulator.SaveFormat.JPEG, compress: 0.9 });
    checkAbort(signal);
    uri = image.uri; converted = true;
  }
  const file = new File(uri);
  const extensions: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm' };
  const extension = (asset.fileName || asset.uri).split('.').pop()?.toLowerCase() || '';
  const contentType = converted ? 'image/jpeg' : asset.mimeType || extensions[extension] || file.type;
  const size = file.size;
  if (!Number.isSafeInteger(size) || size < 1 || size > maxFileSize) throw new Error('Choose an image or video up to 5 GB.');
  const digest = await hashFile(file, size, signal, onProgress);
  const ticket = await uploadRequest<UploadTicket>('/uploads', { type, contentType, size, sha256: digest }, token, signal);
  if (ticket.url) {
    onProgress?.({ stage: 'uploading', progress: 1 });
    return ticket.url;
  }
  if (!ticket.key || ticket.reused) throw new Error('The API returned an invalid upload reference. Please try again.');
  try {
    onProgress?.({ stage: 'uploading', progress: 0 });
    const parts: { ETag: string; PartNumber: number }[] = [];
    if (ticket.uploadId) {
      const partSize = ticket.partSize;
      if (!partSize || !Number.isSafeInteger(partSize) || partSize < 5 * MiB || partSize > 64 * MiB) throw new Error('The API returned an unsupported upload chunk size.');
      const handle = file.open(FileMode.ReadOnly);
      try {
        for (let offset = 0, partNumber = 1; offset < size; partNumber++) {
          checkAbort(signal);
          const length = Math.min(partSize, size - offset);
          handle.offset = offset;
          // Expo File.slice currently reads the entire file before slicing. A file
          // handle bounds memory to a single upload part, even for multi-GB videos.
          const bytes = await handle.readBytes(length);
          checkAbort(signal);
          if (bytes.byteLength !== length) throw new Error('The selected file changed. Please choose it again.');
          const part = await uploadRequest<{ uploadUrl: string }>('/uploads/part', { key: ticket.key, uploadId: ticket.uploadId, partNumber }, token, signal);
          if (!part.uploadUrl) throw new Error('The API did not return an upload URL.');
          const response = await storageUpload(part.uploadUrl, bytes, contentType, signal);
          if (!response.ok) throw new Error(`Upload part ${partNumber} failed. Please try again.`);
          const ETag = response.headers.get('etag');
          if (!ETag) throw new Error('Storage did not confirm the uploaded part. Please try again.');
          parts.push({ ETag, PartNumber: partNumber });
          offset += length;
          onProgress?.({ stage: 'uploading', progress: offset / size });
          await new Promise<void>((resolve) => setTimeout(resolve, 0));
        }
      } finally { handle.close(); }
    } else {
      if (!ticket.uploadUrl || size >= multipartThreshold) throw new Error('The API did not prepare a multipart upload for this file.');
      const uploaded = await storageUpload(ticket.uploadUrl, file, contentType, signal);
      if (!uploaded.ok) throw new Error('Upload failed. Please try again.');
    }
    checkAbort(signal);
    const completed = await uploadRequest<{ url: string }>('/uploads/complete', {
      key: ticket.key, contentType, size, sha256: digest,
      ...(ticket.uploadId ? { uploadId: ticket.uploadId, parts } : {}),
    }, token, signal);
    if (!completed.url) throw new Error('Storage did not confirm this upload. Please try again.');
    onProgress?.({ stage: 'uploading', progress: 1 });
    return completed.url;
  } catch (error) {
    const cleanup = new AbortController();
    const timer = setTimeout(() => cleanup.abort(), 5000);
    try { await uploadRequest('/uploads/abort', { key: ticket.key, uploadId: ticket.uploadId }, token, cleanup.signal); } catch {}
    finally { clearTimeout(timer); }
    throw error;
  }
}

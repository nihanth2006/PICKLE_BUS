import { Platform } from 'react-native';
import {
  formatFileSize,
  MAX_CHAT_IMAGE_BYTES,
  MAX_CHAT_PDF_BYTES,
  validateChatAttachmentUpload,
} from './newBusinessChatRules';

export interface PickedChatFile {
  kind: 'image' | 'pdf';
  fileName: string;
  mimeType: string;
  size: number;
  bytes: Uint8Array;
  previewUrl?: string | null;
}

export interface PickFileResult {
  ok: boolean;
  cancelled?: boolean;
  file?: PickedChatFile;
  error?: string;
}

/**
 * Picks an image (JPG/JPEG/PNG/WEBP, max 10 MB) or PDF (max 25 MB) as raw binary bytes.
 * Validates actual file magic bytes and size immediately on the client before any upload.
 */
export async function pickChatAttachment(
  kind: 'image' | 'pdf' | 'any'
): Promise<PickFileResult> {
  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    return {
      ok: false,
      error: 'Direct binary file selection is enabled in the web preview runtime.',
    };
  }

  return new Promise<PickFileResult>((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = false;
    input.accept =
      kind === 'image'
        ? '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp'
        : kind === 'pdf'
        ? '.pdf,application/pdf'
        : '.jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf';

    let settled = false;
    const finish = (result: PickFileResult) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(result);
    };

    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) {
        finish({ ok: false, cancelled: true });
        return;
      }

      const expectedKind = kind === 'any' ? undefined : kind;
      const limitBytes =
        expectedKind === 'image'
          ? MAX_CHAT_IMAGE_BYTES
          : expectedKind === 'pdf'
          ? MAX_CHAT_PDF_BYTES
          : MAX_CHAT_PDF_BYTES;

      if (file.size > limitBytes) {
        const limitLabel = expectedKind === 'image' ? '10 MB' : '25 MB';
        finish({
          ok: false,
          error: `"${file.name}" (${formatFileSize(file.size)}) exceeds the ${limitLabel} upload limit.`,
        });
        return;
      }

      try {
        const arrayBuffer = await file.arrayBuffer();
        const bytes = new Uint8Array(arrayBuffer);
        const validation = validateChatAttachmentUpload({
          bytes,
          fileName: file.name,
          mimeType: file.type,
          expectedKind,
        });

        if (!validation.ok || !validation.kind || !validation.normalizedMime) {
          finish({
            ok: false,
            error: validation.error || 'Unsupported file format.',
          });
          return;
        }

        const previewUrl =
          validation.kind === 'image' && typeof URL !== 'undefined'
            ? URL.createObjectURL(file)
            : null;

        finish({
          ok: true,
          file: {
            kind: validation.kind,
            fileName: file.name,
            mimeType: validation.normalizedMime,
            size: bytes.length,
            bytes,
            previewUrl,
          },
        });
      } catch (err: any) {
        finish({
          ok: false,
          error: err?.message || 'Unable to read selected file.',
        });
      }
    };

    input.oncancel = () => finish({ ok: false, cancelled: true });

    input.style.position = 'fixed';
    input.style.opacity = '0';
    input.style.pointerEvents = 'none';
    input.style.left = '-9999px';
    document.body.appendChild(input);
    input.click();
  });
}

export function revokePickedPreviewUrl(url?: string | null) {
  if (url && typeof URL !== 'undefined' && url.startsWith('blob:')) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore revoke errors
    }
  }
}

/**
 * Triggers a clean browser download without using window.open/window.alert (iframe-safe).
 */
export function triggerAttachmentDownload(signedUrl: string, fileName?: string | null) {
  if (Platform.OS !== 'web' || typeof document === 'undefined' || !signedUrl) return;
  try {
    const link = document.createElement('a');
    link.href = signedUrl;
    if (fileName) {
      link.download = fileName;
    }
    link.rel = 'noopener noreferrer';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
  } catch {
    // Fallback silently
  }
}

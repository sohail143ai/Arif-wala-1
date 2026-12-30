/**
 * Resizes and compresses an uploaded image file to a lightweight JPEG data URL
 * so document thumbnails and driver selfies persist cleanly in localStorage.
 */
export function compressImageFile(
  file: File,
  maxDim = 640,
  quality = 0.7
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Captures a single mirrored JPEG frame from a live front-camera video element.
 */
export function captureVideoFrame(video: HTMLVideoElement, maxDim = 480, quality = 0.78): string {
  const vw = video.videoWidth || 480;
  const vh = video.videoHeight || 480;
  const scale = Math.min(1, maxDim / Math.max(vw, vh));
  const width = Math.max(1, Math.round(vw * scale));
  const height = Math.max(1, Math.round(vh * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.translate(width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
}

export interface CompressedBase64Result {
  dataBase64: string;
  dataUrl: string;
  contentType: 'image/jpeg';
  sizeBytes: number;
}

function estimateBase64Bytes(base64: string): number {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

/**
 * Re-encodes any image data URL as JPEG, stepping down dimensions & quality
 * so the resulting binary payload fits safely under Firestore's 1 MiB doc limit.
 */
export function compressDataUrlToMaxBytes(
  sourceDataUrl: string,
  maxBinaryBytes = 650 * 1024,
  initialMaxDim = 1280
): Promise<CompressedBase64Result> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('Could not decode image for compression.'));
    img.onload = () => {
      const dims = [initialMaxDim, 1024, 800, 640, 480];
      const qualities = [0.82, 0.72, 0.6, 0.48, 0.36];
      for (const maxDim of dims) {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round((img.width || 1) * scale));
        const height = Math.max(1, Math.round((img.height || 1) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        for (const q of qualities) {
          const dataUrl = canvas.toDataURL('image/jpeg', q);
          const commaIdx = dataUrl.indexOf(',');
          const dataBase64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
          const sizeBytes = estimateBase64Bytes(dataBase64);
          if (sizeBytes > 0 && sizeBytes <= maxBinaryBytes && dataBase64.length <= 920000) {
            resolve({
              dataBase64,
              dataUrl,
              contentType: 'image/jpeg',
              sizeBytes,
            });
            return;
          }
        }
      }
      reject(new Error('Image is still too large after compression. Please retake the photo.'));
    };
    img.src = sourceDataUrl;
  });
}

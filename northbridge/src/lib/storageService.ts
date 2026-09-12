// NorthBridge: Cloudflare R2 Storage Service
// Handles client-side image optimization (WebP downscaling) and secure uploads
// via Supabase Edge Function 'r2-upload'.

import { supabase } from './supabaseClient';

export interface ImageOptimizationOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  mimeType?: 'image/webp' | 'image/jpeg';
}

export interface UploadResult {
  publicUrl: string;
  key: string;
  size: number;
}

/**
 * Optimizes and resizes an image client-side before uploading.
 * Converts heavy JPG/PNG files (often 5-10MB from phones) into lightweight WebP (~150-300KB)
 * without visible quality loss, saving user bandwidth and R2 storage space.
 */
export async function optimizeImage(
  file: File,
  options: ImageOptimizationOptions = {}
): Promise<Blob> {
  const {
    maxWidth = 1920,
    maxHeight = 1080,
    quality = 0.85,
    mimeType = 'image/webp',
  } = options;

  // If already a small SVG or GIF, don't re-compress on canvas (preserves animation/vectors)
  if (file.type === 'image/svg+xml' || file.type === 'image/gif') {
    return file;
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Failed to parse image data.'));
      img.onload = () => {
        let { width, height } = img;

        // Calculate proportional scale down
        if (width > maxWidth || height > maxHeight) {
          const ratio = Math.min(maxWidth / width, maxHeight / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          // Fallback to original if 2D context fails
          return resolve(file);
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve(blob);
            } else {
              // Canvas failed to export blob, fallback to original file
              resolve(file);
            }
          },
          mimeType,
          quality
        );
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Uploads an image file to Cloudflare R2 via the Supabase Edge Function 'r2-upload'.
 * @param file The File object from an <input type="file">
 * @param folder Subfolder name in R2 (e.g. 'builds', 'products')
 * @returns UploadResult containing the public CDN URL
 */
export async function uploadImageToR2(
  file: File,
  folder: 'builds' | 'products' | 'general' = 'builds'
): Promise<UploadResult> {
  try {
    // 1. Optimize and compress image in browser
    const optimizedBlob = await optimizeImage(file);

    // 2. Prepare multipart form data
    const formData = new FormData();
    const cleanName = file.name.replace(/\.[^/.]+$/, '') + '.webp';
    formData.append('file', optimizedBlob, cleanName);
    formData.append('folder', folder);

    // 3. Upload through Edge Function proxy to R2
    const { data, error } = await supabase.functions.invoke('r2-upload', {
      body: formData,
    });

    if (error) {
      console.error('[storageService] R2 upload error from function:', error);
      throw new Error(error.message || 'Failed to upload image to Cloudflare R2.');
    }

    if (!data?.publicUrl) {
      throw new Error(data?.error || 'Invalid response received from upload service.');
    }

    return {
      publicUrl: data.publicUrl,
      key: data.key,
      size: data.size,
    };
  } catch (err: any) {
    console.error('[storageService] Upload failed:', err);
    throw err;
  }
}

/**
 * Deletes an image from Cloudflare R2 by its storage key.
 */
export async function deleteImageFromR2(key: string): Promise<boolean> {
  try {
    const { data, error } = await supabase.functions.invoke(`r2-upload?key=${encodeURIComponent(key)}`, {
      method: 'DELETE',
    });
    if (error || !data?.success) {
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[storageService] Failed to delete image from R2:', err);
    return false;
  }
}

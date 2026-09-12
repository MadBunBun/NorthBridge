// NorthBridge: Cloudflare R2 Storage Service
// Handles client-side image optimization (WebP downscaling) and secure uploads
// via Supabase Edge Function 'r2-upload'.

import { supabase } from './supabaseClient';

export interface ImageOptimizationOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  mimeType?: 'image/webp' | 'image/jpeg';
  cropToAspectRatio?: number; // e.g. 16 / 9
}

export interface UploadResult {
  publicUrl: string;
  key: string;
  size: number;
}

/**
 * Optimizes and resizes an image client-side before uploading.
 * Converts heavy JPG/PNG files into lightweight WebP (~150-300KB).
 * If cropToAspectRatio is provided (e.g. 16/9), automatically center-crops the image
 * so any input ratio (1:1 square, 9:16 vertical, 4:3, etc.) fits the target frame perfectly!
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
    cropToAspectRatio,
  } = options;

  // If already a small SVG or GIF and no crop requested, don't re-compress on canvas
  if ((file.type === 'image/svg+xml' || file.type === 'image/gif') && !cropToAspectRatio) {
    return file;
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Failed to parse image data.'));
      img.onload = () => {
        const naturalW = img.naturalWidth || img.width;
        const naturalH = img.naturalHeight || img.height;

        let sourceX = 0;
        let sourceY = 0;
        let sourceWidth = naturalW;
        let sourceHeight = naturalH;

        // Automatically center-crop to target aspect ratio if requested (e.g. 16:9)
        if (cropToAspectRatio && cropToAspectRatio > 0) {
          const currentRatio = naturalW / naturalH;
          if (currentRatio > cropToAspectRatio) {
            // Source is wider than target ratio -> crop horizontal sides, keep vertical center
            const targetSourceWidth = Math.round(naturalH * cropToAspectRatio);
            sourceX = Math.round((naturalW - targetSourceWidth) / 2);
            sourceWidth = targetSourceWidth;
            sourceHeight = naturalH;
          } else if (currentRatio < cropToAspectRatio) {
            // Source is taller than target ratio (e.g. 1:1, 4:3, 9:16 portrait) -> crop top/bottom
            const targetSourceHeight = Math.round(naturalW / cropToAspectRatio);
            sourceY = Math.round((naturalH - targetSourceHeight) / 2);
            sourceHeight = targetSourceHeight;
            sourceWidth = naturalW;
          }
        }

        // Scale down proportionally if exceeding maxWidth / maxHeight
        let destWidth = sourceWidth;
        let destHeight = sourceHeight;
        if (destWidth > maxWidth || destHeight > maxHeight) {
          const ratio = Math.min(maxWidth / destWidth, maxHeight / destHeight);
          destWidth = Math.round(destWidth * ratio);
          destHeight = Math.round(destHeight * ratio);
        }

        const canvas = document.createElement('canvas');
        canvas.width = destWidth;
        canvas.height = destHeight;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          return resolve(file);
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(
          img,
          sourceX,
          sourceY,
          sourceWidth,
          sourceHeight,
          0,
          0,
          destWidth,
          destHeight
        );

        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve(blob);
            } else {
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
 * Automatically crops any image file to 16:9 and generates a high-quality WebP preview URL.
 */
export async function cropImageTo16by9Preview(file: File): Promise<string> {
  const blob = await optimizeImage(file, {
    maxWidth: 1280,
    maxHeight: 720,
    cropToAspectRatio: 16 / 9,
    quality: 0.9,
    mimeType: 'image/webp',
  });
  return URL.createObjectURL(blob);
}

/**
 * Uploads an image file to Cloudflare R2 via the Supabase Edge Function 'r2-upload'.
 * Automatically crops 'products' images to 16:9 aspect ratio so any image fits cleanly.
 * @param file The File object from an <input type="file">
 * @param folder Subfolder name in R2 (e.g. 'builds', 'products')
 * @param options Optional optimization options
 * @returns UploadResult containing the public CDN URL
 */
export async function uploadImageToR2(
  file: File,
  folder: 'builds' | 'products' | 'general' = 'builds',
  options: ImageOptimizationOptions = {}
): Promise<UploadResult> {
  try {
    // For products, automatically default to 16:9 center crop so non-16:9 photos fit seamlessly
    const effectiveOptions: ImageOptimizationOptions = {
      ...(folder === 'products' ? { cropToAspectRatio: 16 / 9 } : {}),
      ...options,
    };

    // 1. Optimize and compress image in browser
    const optimizedBlob = await optimizeImage(file, effectiveOptions);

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

import * as pdfjs from 'pdfjs-dist';

export interface CropAreaPixels {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Renders a PDF page to a canvas at a high resolution and crops the specified region.
 */
export async function getCroppedImageBlob(
  pdfPage: any,
  cropPixels: CropAreaPixels,
  displayImageWidth: number,
  displayImageHeight: number
): Promise<Blob> {
  // Determine the resolution scale for rendering.
  // The display width/height might be smaller, but we want to render the PDF page at high quality (e.g. scale = 3.0)
  // to get a sharp cropped image.
  const targetScale = 3.0;
  const viewport = pdfPage.getViewport({ scale: targetScale });
  
  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not create 2D canvas context');
  
  // Render the PDF page to the source canvas at high-resolution
  await pdfPage.render({
    canvasContext: context,
    viewport: viewport
  }).promise;

  // Calculate the crop coordinates relative to the high-resolution rendered canvas
  // cropPixels is relative to the cropped image displayed in the UI (displayImageWidth & displayImageHeight)
  const scaleX = canvas.width / displayImageWidth;
  const scaleY = canvas.height / displayImageHeight;

  const cropX = cropPixels.x * scaleX;
  const cropY = cropPixels.y * scaleY;
  const cropW = cropPixels.width * scaleX;
  const cropH = cropPixels.height * scaleY;

  // Create crop canvas
  const cropCanvas = document.createElement('canvas');
  cropCanvas.width = Math.max(1, cropW);
  cropCanvas.height = Math.max(1, cropH);
  
  const cropContext = cropCanvas.getContext('2d');
  if (!cropContext) throw new Error('Could not create 2D crop canvas context');

  // Draw the cropped region
  cropContext.drawImage(
    canvas,
    cropX,
    cropY,
    cropW,
    cropH,
    0,
    0,
    cropCanvas.width,
    cropCanvas.height
  );

  // Convert to Blob
  return new Promise<Blob>((resolve, reject) => {
    cropCanvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Canvas toBlob returned null'));
        }
      },
      'image/png',
      1.0
    );
  });
}

/**
 * Helper to render an entire PDF page at a normal scale and return its Data URL.
 * This is used as the image source for the react-easy-crop tool.
 */
export async function renderPageToDataUrl(pdfPage: any, scale = 1.5): Promise<string> {
  const viewport = pdfPage.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Failed to get 2D context');

  await pdfPage.render({
    canvasContext: context,
    viewport
  }).promise;

  return canvas.toDataURL('image/png');
}

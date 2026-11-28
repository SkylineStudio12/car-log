// Vehicle photo: resized to max 1600 px and stored as a JPEG data URL
// (docs/data-model.md), so it travels inside the JSON backup.
// 1600 px covers the full-width photo panel at 3x on iPhone (~1050 px wide)
// with room for cropping; a typical result is 150-400 KB.
export const PHOTO_MAX = 1600;
// Profile photo: shown at most ~48 pt, so 256 px covers 3x screens.
export const AVATAR_MAX = 256;

export function resizePhoto(file, max = PHOTO_MAX, quality = 0.88) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.round(img.naturalWidth * scale);
      const h = Math.round(img.naturalHeight * scale);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      // JPEG has no transparency: put cut-out PNGs on the page color, not black.
      ctx.fillStyle = '#f2f3f1';
      ctx.fillRect(0, 0, w, h);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Can't read the image."));
    };
    img.src = url;
  });
}

// Vehicle photo: stored as a data URL (docs/data-model.md) so it travels
// inside the JSON backup. Max 1600 px covers the full-width photo on a 3x
// iPhone (~1170 px wide) with room for cropping.
export const PHOTO_MAX = 1600;
// Profile photo: shown at most ~72 pt, so 256 px covers 3x screens.
export const AVATAR_MAX = 256;
// A file already within the size limit is kept byte for byte (no second
// JPEG pass, PNG transparency preserved) if it is not larger than this.
const KEEP_ORIGINAL_BYTES = 3 * 1024 * 1024;
const KEEP_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Can't read the image."));
    };
    img.src = url;
  });
}

function readAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error("Can't read the image."));
    r.readAsDataURL(file);
  });
}

function canvasOf(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return [c, ctx];
}

/**
 * Image file to data URL, at most `max` px on the long side. `alpha` keeps
 * transparency (car cut-outs): WebP where the browser can encode it, else PNG.
 */
export async function resizePhoto(file, max = PHOTO_MAX, quality = 0.9, { alpha = false } = {}) {
  const img = await loadImage(file);
  const sw = img.naturalWidth;
  const sh = img.naturalHeight;
  const scale = Math.min(1, max / Math.max(sw, sh));

  if (scale === 1 && KEEP_TYPES.includes(file.type) && file.size <= KEEP_ORIGINAL_BYTES) {
    return readAsDataURL(file);
  }

  const w = Math.round(sw * scale);
  const h = Math.round(sh * scale);

  // Shrink in halving steps: a single large downscale in Safari skips
  // pixels and leaves jagged, stepped edges.
  let src = img;
  let cw = sw;
  let ch = sh;
  while (cw / 2 >= w && ch / 2 >= h) {
    cw = Math.round(cw / 2);
    ch = Math.round(ch / 2);
    const [c, ctx] = canvasOf(cw, ch);
    ctx.drawImage(src, 0, 0, cw, ch);
    src = c;
  }

  const [out, ctx] = canvasOf(w, h);
  if (alpha) {
    ctx.drawImage(src, 0, 0, w, h);
    const webp = out.toDataURL('image/webp', quality);
    return webp.startsWith('data:image/webp') ? webp : out.toDataURL('image/png');
  }
  // JPEG has no transparency: put cut-out PNGs on the page color, not black.
  ctx.fillStyle = '#f2f3f1';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(src, 0, 0, w, h);
  return out.toDataURL('image/jpeg', quality);
}

/** Pixel size of an image data URL, for showing it in the form. */
export function imageSize(dataUrl) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

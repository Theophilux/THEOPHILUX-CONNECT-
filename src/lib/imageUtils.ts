const AVATAR_MAX_BYTES = 500 * 1024; // 500 KB
const POST_MAX_BYTES = 800 * 1024; // 800 KB

export interface CropParams {
  zoom: number;
  offsetX: number; // -1 to 1 normalized pan
  offsetY: number; // -1 to 1 normalized pan
}

export async function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read the selected image.'));
    img.src = src;
  });
}

export async function cropAndCompressSquareAvatar(
  imageSrc: string,
  crop: CropParams = { zoom: 1, offsetX: 0, offsetY: 0 }
): Promise<{ blob: Blob; previewUrl: string }> {
  const img = await loadImageElement(imageSrc);

  const minSide = Math.min(img.naturalWidth, img.naturalHeight);
  const cropSide = minSide / Math.max(1, crop.zoom);

  const maxOffsetX = (img.naturalWidth - cropSide) / 2;
  const maxOffsetY = (img.naturalHeight - cropSide) / 2;

  const sx = Math.max(
    0,
    Math.min(img.naturalWidth - cropSide, (img.naturalWidth - cropSide) / 2 - crop.offsetX * maxOffsetX)
  );
  const sy = Math.max(
    0,
    Math.min(img.naturalHeight - cropSide, (img.naturalHeight - cropSide) / 2 - crop.offsetY * maxOffsetY)
  );

  const dimensions = [720, 560, 420];
  const qualities = [0.88, 0.78, 0.68, 0.56];

  for (const size of dimensions) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image processing is not supported on this browser.');
    }

    ctx.fillStyle = '#0B0B12';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, sx, sy, cropSide, cropSide, 0, 0, size, size);

    for (const quality of qualities) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((result) => resolve(result), 'image/jpeg', quality)
      );
      if (blob && blob.size <= AVATAR_MAX_BYTES) {
        const previewUrl = URL.createObjectURL(blob);
        return { blob, previewUrl };
      }
    }
  }

  const fallbackCanvas = document.createElement('canvas');
  fallbackCanvas.width = 320;
  fallbackCanvas.height = 320;
  const fCtx = fallbackCanvas.getContext('2d');
  if (!fCtx) throw new Error('Image processing failed.');
  fCtx.drawImage(img, sx, sy, cropSide, cropSide, 0, 0, 320, 320);

  const fallbackBlob = await new Promise<Blob | null>((resolve) =>
    fallbackCanvas.toBlob((result) => resolve(result), 'image/jpeg', 0.5)
  );

  if (!fallbackBlob) {
    throw new Error('Failed to compress avatar image.');
  }

  return {
    blob: fallbackBlob,
    previewUrl: URL.createObjectURL(fallbackBlob),
  };
}

export async function cropAndCompressPostImage(
  imageSrc: string,
  crop: CropParams = { zoom: 1, offsetX: 0, offsetY: 0 }
): Promise<{ blob: Blob; previewUrl: string }> {
  const img = await loadImageElement(imageSrc);

  // Target aspect ratio 4:5 (width / height = 0.8)
  const targetRatio = 4 / 5;
  const naturalRatio = img.naturalWidth / img.naturalHeight;

  let baseCropW: number;
  let baseCropH: number;
  if (naturalRatio > targetRatio) {
    baseCropH = img.naturalHeight;
    baseCropW = baseCropH * targetRatio;
  } else {
    baseCropW = img.naturalWidth;
    baseCropH = baseCropW / targetRatio;
  }

  const cropW = baseCropW / Math.max(1, crop.zoom);
  const cropH = baseCropH / Math.max(1, crop.zoom);

  const maxOffsetX = (img.naturalWidth - cropW) / 2;
  const maxOffsetY = (img.naturalHeight - cropH) / 2;

  const sx = Math.max(
    0,
    Math.min(img.naturalWidth - cropW, (img.naturalWidth - cropW) / 2 - crop.offsetX * maxOffsetX)
  );
  const sy = Math.max(
    0,
    Math.min(img.naturalHeight - cropH, (img.naturalHeight - cropH) / 2 - crop.offsetY * maxOffsetY)
  );

  const widths = [1080, 900, 720];
  const qualities = [0.88, 0.8, 0.7, 0.58];

  for (const width of widths) {
    const height = Math.round(width / targetRatio);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing is not supported on this browser.');

    ctx.fillStyle = '#0B0B12';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, width, height);

    for (const quality of qualities) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((result) => resolve(result), 'image/jpeg', quality)
      );
      if (blob && blob.size <= POST_MAX_BYTES) {
        return { blob, previewUrl: URL.createObjectURL(blob) };
      }
    }
  }

  const fallbackCanvas = document.createElement('canvas');
  fallbackCanvas.width = 640;
  fallbackCanvas.height = 800;
  const fCtx = fallbackCanvas.getContext('2d');
  if (!fCtx) throw new Error('Image processing failed.');
  fCtx.drawImage(img, sx, sy, cropW, cropH, 0, 0, 640, 800);

  const fallbackBlob = await new Promise<Blob | null>((resolve) =>
    fallbackCanvas.toBlob((result) => resolve(result), 'image/jpeg', 0.55)
  );
  if (!fallbackBlob) throw new Error('Failed to compress post image.');

  return { blob: fallbackBlob, previewUrl: URL.createObjectURL(fallbackBlob) };
}

export async function compressStoryImage(
  imageSrc: string
): Promise<{ blob: Blob; previewUrl: string }> {
  const img = await loadImageElement(imageSrc);
  const maxWidth = 1080;
  const maxHeight = 1920;

  const scale = Math.min(1, maxWidth / img.naturalWidth, maxHeight / img.naturalHeight);
  const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
  const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

  const qualities = [0.86, 0.76, 0.65, 0.52];
  for (const quality of qualities) {
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing is not supported on this browser.');

    ctx.drawImage(img, 0, 0, targetW, targetH);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), 'image/jpeg', quality)
    );
    if (blob && blob.size <= POST_MAX_BYTES) {
      return { blob, previewUrl: URL.createObjectURL(blob) };
    }
  }

  const fallbackCanvas = document.createElement('canvas');
  fallbackCanvas.width = Math.round(targetW * 0.75);
  fallbackCanvas.height = Math.round(targetH * 0.75);
  const fCtx = fallbackCanvas.getContext('2d');
  if (!fCtx) throw new Error('Image processing failed.');
  fCtx.drawImage(img, 0, 0, fallbackCanvas.width, fallbackCanvas.height);

  const fallbackBlob = await new Promise<Blob | null>((resolve) =>
    fallbackCanvas.toBlob((result) => resolve(result), 'image/jpeg', 0.55)
  );
  if (!fallbackBlob) throw new Error('Failed to compress story image.');

  return { blob: fallbackBlob, previewUrl: URL.createObjectURL(fallbackBlob) };
}

const CHAT_MAX_BYTES = 600 * 1024; // 600 KB

export async function compressChatImage(
  imageSrc: string
): Promise<{ blob: Blob; previewUrl: string }> {
  const img = await loadImageElement(imageSrc);
  const maxDim = 1280;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
  const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

  const qualities = [0.85, 0.74, 0.62, 0.5];
  for (const quality of qualities) {
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing is not supported on this browser.');

    ctx.drawImage(img, 0, 0, targetW, targetH);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), 'image/jpeg', quality)
    );
    if (blob && blob.size <= CHAT_MAX_BYTES) {
      return { blob, previewUrl: URL.createObjectURL(blob) };
    }
  }

  const fallbackCanvas = document.createElement('canvas');
  fallbackCanvas.width = Math.max(1, Math.round(targetW * 0.7));
  fallbackCanvas.height = Math.max(1, Math.round(targetH * 0.7));
  const fCtx = fallbackCanvas.getContext('2d');
  if (!fCtx) throw new Error('Image processing failed.');
  fCtx.drawImage(img, 0, 0, fallbackCanvas.width, fallbackCanvas.height);

  const fallbackBlob = await new Promise<Blob | null>((resolve) =>
    fallbackCanvas.toBlob((result) => resolve(result), 'image/jpeg', 0.5)
  );
  if (!fallbackBlob) throw new Error('Failed to compress chat image.');

  return { blob: fallbackBlob, previewUrl: URL.createObjectURL(fallbackBlob) };
}

export async function compressClassCover(
  imageSrc: string
): Promise<{ blob: Blob; previewUrl: string }> {
  const img = await loadImageElement(imageSrc);
  const targetRatio = 16 / 9;
  const naturalRatio = img.naturalWidth / img.naturalHeight;

  let cropW = img.naturalWidth;
  let cropH = img.naturalHeight;
  if (naturalRatio > targetRatio) {
    cropW = img.naturalHeight * targetRatio;
  } else {
    cropH = img.naturalWidth / targetRatio;
  }

  const sx = (img.naturalWidth - cropW) / 2;
  const sy = (img.naturalHeight - cropH) / 2;

  const widths = [1200, 960];
  const qualities = [0.85, 0.74, 0.62];
  for (const width of widths) {
    const height = Math.round(width / targetRatio);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing is not supported on this browser.');

    ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, width, height);
    for (const quality of qualities) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((result) => resolve(result), 'image/jpeg', quality)
      );
      if (blob && blob.size <= CHAT_MAX_BYTES) {
        return { blob, previewUrl: URL.createObjectURL(blob) };
      }
    }
  }

  const fallbackCanvas = document.createElement('canvas');
  fallbackCanvas.width = 800;
  fallbackCanvas.height = 450;
  const fCtx = fallbackCanvas.getContext('2d');
  if (!fCtx) throw new Error('Image processing failed.');
  fCtx.drawImage(img, sx, sy, cropW, cropH, 0, 0, 800, 450);

  const fallbackBlob = await new Promise<Blob | null>((resolve) =>
    fallbackCanvas.toBlob((result) => resolve(result), 'image/jpeg', 0.55)
  );
  if (!fallbackBlob) throw new Error('Failed to compress cover image.');

  return { blob: fallbackBlob, previewUrl: URL.createObjectURL(fallbackBlob) };
}

export async function compressProofImage(
  imageSrc: string
): Promise<{ blob: Blob; previewUrl: string }> {
  const img = await loadImageElement(imageSrc);
  const maxDim = 1200;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
  const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

  const qualities = [0.86, 0.76, 0.65, 0.54];
  for (const quality of qualities) {
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing is not supported on this browser.');

    ctx.drawImage(img, 0, 0, targetW, targetH);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), 'image/jpeg', quality)
    );
    if (blob && blob.size <= POST_MAX_BYTES) {
      return { blob, previewUrl: URL.createObjectURL(blob) };
    }
  }

  const fallbackCanvas = document.createElement('canvas');
  fallbackCanvas.width = Math.max(1, Math.round(targetW * 0.72));
  fallbackCanvas.height = Math.max(1, Math.round(targetH * 0.72));
  const fCtx = fallbackCanvas.getContext('2d');
  if (!fCtx) throw new Error('Image processing failed.');
  fCtx.drawImage(img, 0, 0, fallbackCanvas.width, fallbackCanvas.height);

  const fallbackBlob = await new Promise<Blob | null>((resolve) =>
    fallbackCanvas.toBlob((result) => resolve(result), 'image/jpeg', 0.55)
  );
  if (!fallbackBlob) throw new Error('Failed to compress proof image.');

  return { blob: fallbackBlob, previewUrl: URL.createObjectURL(fallbackBlob) };
}

export function getInitials(name?: string | null): string {
  const safeName = typeof name === 'string' ? name : '';
  const parts = safeName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'TC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

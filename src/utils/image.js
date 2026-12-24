/**
 * 手机拍照 / 相册图片自动居中裁剪为 4:3 并压缩至 <= 150KB
 */
export async function compressDishImage(file) {
  if (!file || !file.type?.startsWith('image/')) {
    throw new Error('请选择有效的图片文件');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('图片读取失败，请换一张重试'));
      el.src = objectUrl;
    });

    const targetRatio = 4 / 3;
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    const srcRatio = srcW / srcH;

    let sx = 0;
    let sy = 0;
    let sw = srcW;
    let sh = srcH;
    if (srcRatio > targetRatio) {
      sw = Math.round(srcH * targetRatio);
      sx = Math.round((srcW - sw) / 2);
    } else if (srcRatio < targetRatio) {
      sh = Math.round(srcW / targetRatio);
      sy = Math.round((srcH - sh) / 2);
    }

    const outW = Math.min(640, sw);
    const outH = Math.round(outW / targetRatio);
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FAF7F2';
    ctx.fillRect(0, 0, outW, outH);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

    for (const mime of ['image/webp', 'image/jpeg']) {
      for (const quality of [0.76, 0.62, 0.48]) {
        const dataUrl = canvas.toDataURL(mime, quality);
        if (!dataUrl.startsWith(`data:${mime};base64,`)) break;
        if (Math.ceil((dataUrl.length * 3) / 4) <= 150 * 1024) {
          return dataUrl;
        }
      }
    }
    return canvas.toDataURL('image/jpeg', 0.42);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

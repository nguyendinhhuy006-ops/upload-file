const MAX_SIDE = 840;
const MAX_BYTES = 88_000;

export async function equipmentThumbnail(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("Không đọc được ảnh. Hãy chọn tệp JPEG, PNG hoặc WebP hợp lệ.");
  }
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) {
    bitmap.close();
    throw new Error("Trình duyệt không hỗ trợ nén ảnh.");
  }
  try {
    const longest = Math.max(bitmap.width, bitmap.height);
    for (const [side, quality] of [[MAX_SIDE, 0.82], [MAX_SIDE, 0.64], [640, 0.68], [460, 0.55]]) {
      const scale = Math.min(1, side / longest);
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
      if (blob && blob.size <= MAX_BYTES) {
        return await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(new Error("Không thể lưu ảnh đã nén."));
          reader.readAsDataURL(blob);
        });
      }
    }
  } finally {
    bitmap.close();
  }
  throw new Error("Ảnh vẫn quá lớn sau khi nén. Hãy thử một ảnh khác.");
}

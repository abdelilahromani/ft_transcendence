import sharp from "sharp";

export async function processAvatar(buffer: Buffer): Promise<Buffer> {
  const processedBuffer = await sharp(buffer, { limitInputPixels: 20_000_000 })
    .autoOrient()
    .resize(256, 256, { fit: "cover" })
    .webp({ quality: 80 })
    .toBuffer();

    return processedBuffer;
}
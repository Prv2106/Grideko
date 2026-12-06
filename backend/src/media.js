import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import multer from "multer";
import { HttpError } from "./http.js";

const MIME_EXTENSIONS = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

const EXTENSION_BY_MAGIC = [
  { ext: ".png", bytes: [0x89, 0x50, 0x4e, 0x47] },
  { ext: ".jpg", bytes: [0xff, 0xd8, 0xff] },
  { ext: ".gif", bytes: [0x47, 0x49, 0x46, 0x38] },
];

function extensionForMime(mime) {
  const extension = MIME_EXTENSIONS[mime];
  if (!extension) throw new HttpError(400, `Unsupported image type: ${mime}`);
  return extension;
}

function detectImageExtension(buffer) {
  for (const signature of EXTENSION_BY_MAGIC) {
    if (signature.bytes.every((byte, index) => buffer[index] === byte)) return signature.ext;
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return ".webp";
  }
  return null;
}

export function assertImageBuffer(buffer, mime) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new HttpError(400, "Image payload is empty");
  }
  const extension = detectImageExtension(buffer);
  if (!extension) throw new HttpError(400, "Payload is not a supported image");
  if (mime && MIME_EXTENSIONS[mime] !== extension) {
    throw new HttpError(400, "Image content does not match its declared type");
  }
  return extension;
}

function assertImageFile(file) {
  const descriptor = fs.openSync(file.path, "r");
  try {
    const header = Buffer.alloc(16);
    fs.readSync(descriptor, header, 0, header.length, 0);
    assertImageBuffer(header.subarray(0, 12), file.mimetype);
  } finally {
    fs.closeSync(descriptor);
  }
}

export function writeBuffer(mediaDir, filename, buffer) {
  const destination = path.join(mediaDir, filename);
  const temporary = `${destination}.${randomUUID()}.tmp`;
  fs.writeFileSync(temporary, buffer);
  fs.renameSync(temporary, destination);
  return destination;
}

export function createUploader(mediaDir, maxFileBytes) {
  const storage = multer.diskStorage({
    destination: (_req, _file, callback) => callback(null, mediaDir),
    filename: (_req, file, callback) => {
      callback(null, `card-${randomUUID()}${extensionForMime(file.mimetype)}`);
    },
  });

  return multer({
    storage,
    limits: { fileSize: maxFileBytes },
    fileFilter: (_req, file, callback) => {
      if (!MIME_EXTENSIONS[file.mimetype]) {
        callback(new HttpError(400, `Unsupported image type: ${file.mimetype}`));
        return;
      }
      callback(null, true);
    },
  });
}

/** Validates uploaded files and removes them if their content is not an image. */
export function validateUploadedFiles(files) {
  const list = Array.isArray(files) ? files : files ? [files] : [];
  for (const file of list) {
    try {
      assertImageFile(file);
    } catch (error) {
      for (const uploaded of list) fs.rmSync(uploaded.path, { force: true });
      throw error;
    }
  }
  return list;
}

export function saveBase64Image(mediaDir, imageBase64) {
  const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([a-z0-9+/=]+)$/i.exec(imageBase64);
  if (!match) throw new HttpError(400, "Invalid image data URL");
  const buffer = Buffer.from(match[2], "base64");
  const extension = assertImageBuffer(buffer, match[1]);
  const filename = `card-${randomUUID()}${extension}`;
  writeBuffer(mediaDir, filename, buffer);
  return `/media/${filename}`;
}

export function mediaFilePath(mediaDir, imagePath) {
  if (typeof imagePath !== "string" || !imagePath.startsWith("/media/")) {
    throw new Error(`Invalid media path: ${imagePath}`);
  }
  return path.join(mediaDir, path.basename(imagePath));
}

export function removeMediaFile(mediaDir, imagePath) {
  if (typeof imagePath !== "string" || !imagePath.startsWith("/media/")) return;
  const filePath = mediaFilePath(mediaDir, imagePath);
  // The cached thumbnail (see thumbs.js) goes with its original.
  for (const target of [filePath, path.join(mediaDir, "thumbs", `${path.basename(filePath)}.jpg`)]) {
    try {
      fs.unlinkSync(target);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
}

export { extensionForMime };

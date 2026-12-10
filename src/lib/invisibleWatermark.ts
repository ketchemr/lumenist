import crypto from "crypto";
import sharp from "sharp";

const BLOCK = 8;
const PAYLOAD_BYTES = 16; // 14-byte UTF-8 text + 2-byte CRC16
const TOTAL_BITS = PAYLOAD_BYTES * 8; // 128 bits

// Mid-frequency native 8x8 DCT pair (2,3) vs (3,2):
// No coarse upscaling -> eliminates visible low-frequency ripples in dark/smooth skies
// while yielding ~51 dB PSNR (visually indistinguishable from original).
const P1 = 2 * 8 + 3;
const P2 = 3 * 8 + 2;

const COS = Array.from({ length: 8 }, (_, u) =>
  Array.from({ length: 8 }, (_, x) =>
    Math.cos(((2 * x + 1) * u * Math.PI) / 16)
  )
);
const C = Array.from({ length: 8 }, (_, u) => (u === 0 ? Math.SQRT1_2 : 1));

export interface WatermarkConfig {
  enabled: boolean;
  text: string;
  strength: number;
  key: string;
  minWidth: number;
  cacheTag: string;
}

export function getWatermarkConfig(): WatermarkConfig {
  const text = (process.env.INVISIBLE_WATERMARK_TEXT || "").trim().slice(0, 14);
  if (!text) {
    return {
      enabled: false,
      text: "",
      strength: 9,
      key: "lumenist-wm-v1",
      minWidth: 600,
      cacheTag: "",
    };
  }

  const rawStrength = parseInt(process.env.INVISIBLE_WATERMARK_STRENGTH || "", 10);
  const strength =
    Number.isFinite(rawStrength) && rawStrength >= 4 && rawStrength <= 20
      ? rawStrength
      : 9;

  const key = (process.env.INVISIBLE_WATERMARK_KEY || "lumenist-wm-v1").trim();

  const rawMinW = parseInt(process.env.INVISIBLE_WATERMARK_MIN_WIDTH || "", 10);
  const minWidth =
    Number.isFinite(rawMinW) && rawMinW >= 150 && rawMinW <= 2048
      ? rawMinW
      : 600;

  const cacheTag =
    "_wm2_" +
    crypto
      .createHash("sha256")
      .update(`v2|${text}|${strength}|${key}`)
      .digest("hex")
      .slice(0, 8);

  return {
    enabled: true,
    text,
    strength,
    key,
    minWidth,
    cacheTag,
  };
}

function dct2d(block: Float64Array): Float64Array {
  const out = new Float64Array(64);
  for (let u = 0; u < 8; u++) {
    for (let v = 0; v < 8; v++) {
      let sum = 0;
      for (let x = 0; x < 8; x++) {
        const cx = COS[u][x];
        const row = x * 8;
        for (let y = 0; y < 8; y++) {
          sum += block[row + y] * cx * COS[v][y];
        }
      }
      out[u * 8 + v] = 0.25 * C[u] * C[v] * sum;
    }
  }
  return out;
}

function idct2d(coeff: Float64Array): Float64Array {
  const out = new Float64Array(64);
  for (let x = 0; x < 8; x++) {
    for (let y = 0; y < 8; y++) {
      let sum = 0;
      for (let u = 0; u < 8; u++) {
        const cu = C[u] * COS[u][x];
        const row = u * 8;
        for (let v = 0; v < 8; v++) {
          sum += cu * C[v] * COS[v][y] * coeff[row + v];
        }
      }
      out[x * 8 + y] = 0.25 * sum;
    }
  }
  return out;
}

function crc16(buf: Buffer): number {
  let crc = 0xffff;
  for (const byte of buf) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) {
      crc =
        crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc;
}

function encodePayload(text: string): Buffer {
  const raw = Buffer.alloc(14, 0x20);
  Buffer.from(text, "utf8").copy(raw, 0, 0, 14);
  const crc = crc16(raw);
  const out = Buffer.alloc(PAYLOAD_BYTES);
  raw.copy(out, 0);
  out.writeUInt16BE(crc, 14);
  return out;
}

function decodePayload(buf: Buffer): { text: string; valid: boolean } {
  const raw = buf.subarray(0, 14);
  const storedCrc = buf.readUInt16BE(14);
  const computedCrc = crc16(raw);
  return {
    text: raw.toString("utf8").trim(),
    valid: storedCrc === computedCrc,
  };
}

function getKeyHash(key: string): number {
  return crypto.createHash("sha256").update(key).digest().readUInt32BE(0);
}

function bitIndexForBlock(bx: number, by: number, keyHash: number): number {
  return (((bx * 73856093) ^ (by * 19349663) ^ keyHash) >>> 0) % TOTAL_BITS;
}

function extractFromRawRgb(
  rgb: Buffer,
  width: number,
  height: number,
  key: string
): { text: string; valid: boolean } {
  const keyHash = getKeyHash(key);
  const cols = Math.floor(width / BLOCK);
  const rows = Math.floor(height / BLOCK);
  const votes = new Float64Array(TOTAL_BITS);
  const blockBuf = new Float64Array(64);

  for (let by = 0; by < rows; by++) {
    for (let bx = 0; bx < cols; bx++) {
      let sum = 0;
      for (let y = 0; y < 8; y++) {
        const ro = ((by * 8 + y) * width + bx * 8) * 3;
        for (let x = 0; x < 8; x++) {
          const i = ro + x * 3;
          const lum = 0.299 * rgb[i] + 0.587 * rgb[i + 1] + 0.114 * rgb[i + 2];
          blockBuf[y * 8 + x] = lum;
          sum += lum;
        }
      }
      const mean = sum / 64;
      if (mean < 6 || mean > 249) continue;

      const coeff = dct2d(blockBuf);
      const diff = coeff[P1] - coeff[P2];
      votes[bitIndexForBlock(bx, by, keyHash)] += Math.max(-10, Math.min(10, diff));
    }
  }

  const out = Buffer.alloc(PAYLOAD_BYTES);
  for (let i = 0; i < PAYLOAD_BYTES; i++) {
    let byte = 0;
    for (let b = 0; b < 8; b++) {
      byte = (byte << 1) | (votes[i * 8 + b] >= 0 ? 1 : 0);
    }
    out[i] = byte;
  }

  return decodePayload(out);
}

/**
 * Embeds a native 8x8 mid-frequency invisible DCT watermark (~51 dB PSNR)
 * onto an already-resized raw sRGB buffer (3 channels).
 * Skips embedding if a valid matching watermark is already present.
 */
export async function applyInvisibleWatermarkToRaw(
  rgb: Buffer,
  width: number,
  height: number,
  config: WatermarkConfig
): Promise<Buffer> {
  if (!config.enabled || !config.text || width < 128 || height < 128) {
    return rgb;
  }

  const existing = extractFromRawRgb(rgb, width, height, config.key);
  if (existing.valid && existing.text === config.text) {
    return rgb;
  }

  const keyHash = getKeyHash(config.key);
  const payload = encodePayload(config.text);
  const bits: number[] = [];
  for (let i = 0; i < PAYLOAD_BYTES; i++) {
    for (let b = 7; b >= 0; b--) {
      bits.push((payload[i] >> b) & 1);
    }
  }

  const cols = Math.floor(width / BLOCK);
  const rows = Math.floor(height / BLOCK);
  const blockBuf = new Float64Array(64);
  const maxDelta = config.strength * 1.2;

  for (let by = 0; by < rows; by++) {
    for (let bx = 0; bx < cols; bx++) {
      let sum = 0;
      for (let y = 0; y < 8; y++) {
        const ro = ((by * 8 + y) * width + bx * 8) * 3;
        for (let x = 0; x < 8; x++) {
          const i = ro + x * 3;
          const lum = 0.299 * rgb[i] + 0.587 * rgb[i + 1] + 0.114 * rgb[i + 2];
          blockBuf[y * 8 + x] = lum;
          sum += lum;
        }
      }
      const mean = sum / 64;
      if (mean < 6 || mean > 249) continue;

      const bit = bits[bitIndexForBlock(bx, by, keyHash)];
      const coeff = dct2d(blockBuf);
      const diff = coeff[P1] - coeff[P2];
      const targetSign = bit === 1 ? 1 : -1;
      const desired = targetSign * config.strength;

      let deltaCoeff = 0;
      if (targetSign > 0 && diff < desired) {
        deltaCoeff = (desired - diff) / 2;
      } else if (targetSign < 0 && diff > desired) {
        deltaCoeff = (desired - diff) / 2;
      }
      if (deltaCoeff === 0) continue;

      deltaCoeff = Math.max(-maxDelta, Math.min(maxDelta, deltaCoeff));

      const dCoeff = new Float64Array(64);
      dCoeff[P1] = deltaCoeff;
      dCoeff[P2] = -deltaCoeff;
      const dSpatial = idct2d(dCoeff);

      for (let y = 0; y < 8; y++) {
        const ro = ((by * 8 + y) * width + bx * 8) * 3;
        for (let x = 0; x < 8; x++) {
          const i = ro + x * 3;
          const d = dSpatial[y * 8 + x];
          rgb[i] = Math.max(0, Math.min(255, Math.round(rgb[i] + d)));
          rgb[i + 1] = Math.max(0, Math.min(255, Math.round(rgb[i + 1] + d)));
          rgb[i + 2] = Math.max(0, Math.min(255, Math.round(rgb[i + 2] + d)));
        }
      }
    }
  }

  return rgb;
}

export async function extractInvisibleWatermark(
  imageInput: Buffer | string,
  key: string = "lumenist-wm-v1"
): Promise<{ text: string; valid: boolean }> {
  const { data: rgb, info } = await sharp(imageInput)
    .toColorspace("srgb")
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return extractFromRawRgb(rgb, info.width, info.height, key);
}

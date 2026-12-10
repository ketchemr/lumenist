import crypto from "crypto";
import sharp from "sharp";

const GRID = 256;
const BLOCK = 8;
const BLOCKS_PER_SIDE = GRID / BLOCK; // 32
const TOTAL_BLOCKS = BLOCKS_PER_SIDE * BLOCKS_PER_SIDE; // 1024
const PAYLOAD_BYTES = 16; // 14-byte UTF-8 text + 2-byte CRC16
const TOTAL_BITS = PAYLOAD_BYTES * 8; // 128 bits (8 redundant blocks per bit)

// Lower-mid frequency DCT pair (1,2) vs (2,1) — survives WebP/JPEG compression & downscaling
const P1 = 1 * 8 + 2;
const P2 = 2 * 8 + 1;

const COS = Array.from({ length: 8 }, (_, u) =>
  Array.from({ length: 8 }, (_, x) =>
    Math.cos(((2 * x + 1) * u * Math.PI) / 16)
  )
);
const C = Array.from({ length: 8 }, (_, u) => (u === 0 ? Math.SQRT1_2 : 1));

const blockOrderCache = new Map<string, number[]>();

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
      strength: 18,
      key: "lumenist-wm-v1",
      minWidth: 400,
      cacheTag: "",
    };
  }

  const rawStrength = parseInt(process.env.INVISIBLE_WATERMARK_STRENGTH || "", 10);
  const strength =
    Number.isFinite(rawStrength) && rawStrength >= 6 && rawStrength <= 30
      ? rawStrength
      : 18;

  const key = (process.env.INVISIBLE_WATERMARK_KEY || "lumenist-wm-v1").trim();

  const rawMinW = parseInt(process.env.INVISIBLE_WATERMARK_MIN_WIDTH || "", 10);
  const minWidth =
    Number.isFinite(rawMinW) && rawMinW >= 150 && rawMinW <= 2048
      ? rawMinW
      : 400;

  const cacheTag =
    "_wm" +
    crypto
      .createHash("sha256")
      .update(`${text}|${strength}|${key}`)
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

function getBlockOrder(key: string): number[] {
  const cached = blockOrderCache.get(key);
  if (cached) return cached;

  const indices = Array.from({ length: TOTAL_BLOCKS }, (_, i) => i);
  let seed = crypto.createHash("sha256").update(key).digest();
  let pos = 0;
  function nextUint32(): number {
    if (pos + 4 > seed.length) {
      seed = crypto.createHash("sha256").update(seed).digest();
      pos = 0;
    }
    const val = seed.readUInt32BE(pos);
    pos += 4;
    return val;
  }
  for (let i = indices.length - 1; i > 0; i--) {
    const j = nextUint32() % (i + 1);
    const tmp = indices[i];
    indices[i] = indices[j];
    indices[j] = tmp;
  }
  blockOrderCache.set(key, indices);
  return indices;
}

function extractFromGrayGrid(
  grayGrid: Buffer,
  key: string
): { text: string; valid: boolean } {
  const order = getBlockOrder(key);
  const votes = new Float64Array(TOTAL_BITS);
  const blockBuf = new Float64Array(64);

  for (let k = 0; k < TOTAL_BLOCKS; k++) {
    const blockIdx = order[k];
    const bitIdx = k % TOTAL_BITS;
    const bx = (blockIdx % BLOCKS_PER_SIDE) * BLOCK;
    const by = Math.floor(blockIdx / BLOCKS_PER_SIDE) * BLOCK;

    for (let y = 0; y < 8; y++) {
      const srcRow = (by + y) * GRID + bx;
      for (let x = 0; x < 8; x++) {
        blockBuf[y * 8 + x] = grayGrid[srcRow + x];
      }
    }

    const coeff = dct2d(blockBuf);
    const diff = coeff[P1] - coeff[P2];
    votes[bitIdx] += Math.max(-25, Math.min(25, diff));
  }

  const out = Buffer.alloc(PAYLOAD_BYTES);
  for (let i = 0; i < PAYLOAD_BYTES; i++) {
    let byte = 0;
    for (let b = 0; b < 8; b++) {
      const bit = votes[i * 8 + b] >= 0 ? 1 : 0;
      byte = (byte << 1) | bit;
    }
    out[i] = byte;
  }

  return decodePayload(out);
}

/**
 * Embeds a scale-normalized invisible DCT watermark onto an already-resized
 * raw sRGB buffer (3 channels). If the image already carries a valid matching
 * watermark, returns the buffer unchanged to avoid double-watermarking.
 */
export async function applyInvisibleWatermarkToRaw(
  rgb: Buffer,
  width: number,
  height: number,
  config: WatermarkConfig
): Promise<Buffer> {
  if (!config.enabled || !config.text || width < 64 || height < 64) {
    return rgb;
  }

  const grayGrid = await sharp(rgb, { raw: { width, height, channels: 3 } })
    .resize(GRID, GRID, { fit: "fill", kernel: sharp.kernel.lanczos3 })
    .greyscale()
    .raw()
    .toBuffer();

  // Skip if a valid matching watermark is already present
  const existing = extractFromGrayGrid(grayGrid, config.key);
  if (existing.valid && existing.text === config.text) {
    return rgb;
  }

  const payload = encodePayload(config.text);
  const bits: number[] = [];
  for (let i = 0; i < PAYLOAD_BYTES; i++) {
    for (let b = 7; b >= 0; b--) {
      bits.push((payload[i] >> b) & 1);
    }
  }

  const order = getBlockOrder(config.key);
  const deltaGrid = new Float32Array(GRID * GRID);
  const blockBuf = new Float64Array(64);

  for (let k = 0; k < TOTAL_BLOCKS; k++) {
    const blockIdx = order[k];
    const bit = bits[k % TOTAL_BITS];
    const bx = (blockIdx % BLOCKS_PER_SIDE) * BLOCK;
    const by = Math.floor(blockIdx / BLOCKS_PER_SIDE) * BLOCK;

    for (let y = 0; y < 8; y++) {
      const srcRow = (by + y) * GRID + bx;
      for (let x = 0; x < 8; x++) {
        blockBuf[y * 8 + x] = grayGrid[srcRow + x];
      }
    }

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

    const maxDelta = config.strength * 1.5;
    deltaCoeff = Math.max(-maxDelta, Math.min(maxDelta, deltaCoeff));

    const dCoeff = new Float64Array(64);
    dCoeff[P1] = deltaCoeff;
    dCoeff[P2] = -deltaCoeff;
    const dSpatial = idct2d(dCoeff);

    for (let y = 0; y < 8; y++) {
      const dstRow = (by + y) * GRID + bx;
      for (let x = 0; x < 8; x++) {
        deltaGrid[dstRow + x] = dSpatial[y * 8 + x];
      }
    }
  }

  const scaleX = (GRID - 1) / Math.max(1, width - 1);
  const scaleY = (GRID - 1) / Math.max(1, height - 1);

  for (let y = 0; y < height; y++) {
    const gy = y * scaleY;
    const y0 = Math.floor(gy);
    const y1 = Math.min(GRID - 1, y0 + 1);
    const fy = gy - y0;
    const row0 = y0 * GRID;
    const row1 = y1 * GRID;

    for (let x = 0; x < width; x++) {
      const gx = x * scaleX;
      const x0 = Math.floor(gx);
      const x1 = Math.min(GRID - 1, x0 + 1);
      const fx = gx - x0;

      const d00 = deltaGrid[row0 + x0];
      const d10 = deltaGrid[row0 + x1];
      const d01 = deltaGrid[row1 + x0];
      const d11 = deltaGrid[row1 + x1];
      const d =
        (d00 * (1 - fx) + d10 * fx) * (1 - fy) +
        (d01 * (1 - fx) + d11 * fx) * fy;

      const idx = (y * width + x) * 3;
      rgb[idx] = Math.max(0, Math.min(255, Math.round(rgb[idx] + d)));
      rgb[idx + 1] = Math.max(0, Math.min(255, Math.round(rgb[idx + 1] + d)));
      rgb[idx + 2] = Math.max(0, Math.min(255, Math.round(rgb[idx + 2] + d)));
    }
  }

  return rgb;
}

#!/usr/bin/env node
/**
 * Zero-dependency Headless Chrome PNG -> High-Definition Animated GIF89a Builder
 * Renders all 6 split-screen battle chapters of `assets/promo-60s-player.html`
 * via local Chrome/Edge headless into crisp 1120x630 frames and encodes `assets/vs-comparison-demo.gif`.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PLAYER_HTML = path.join(ROOT, 'assets', 'promo-60s-player.html');
const OUT_GIF_ZH = path.join(ROOT, 'assets', 'vs-comparison-demo.gif');
const OUT_GIF_EN = path.join(ROOT, 'assets', 'vs-comparison-demo.en.gif');

function findBrowser() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error('No local Chrome/Edge binary found for headless frame capture.');
}

// --- Minimal Pure-JS PNG Decoder (8-bit RGB / RGBA) ---
function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePng(buf) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) {
    if (buf[i] !== sig[i]) throw new Error('Invalid PNG signature');
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let colorType = 6;
  const idatChunks = [];

  while (offset < buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const data = buf.subarray(offset + 8, offset + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      const bitDepth = data[8];
      colorType = data[9];
      if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2)) {
        throw new Error(`Unsupported PNG format bitDepth=${bitDepth} colorType=${colorType}`);
      }
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + len;
  }

  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const recon = new Uint8Array(height * stride);

  let inOff = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[inOff++];
    const rowOff = y * stride;
    const prevOff = (y - 1) * stride;
    for (let x = 0; x < stride; x++) {
      const byte = raw[inOff++];
      const left = x >= bpp ? recon[rowOff + x - bpp] : 0;
      const up = y > 0 ? recon[prevOff + x] : 0;
      const upLeft = y > 0 && x >= bpp ? recon[prevOff + x - bpp] : 0;
      let val = byte;
      if (filter === 1) val = (byte + left) & 0xff;
      else if (filter === 2) val = (byte + up) & 0xff;
      else if (filter === 3) val = (byte + ((left + up) >> 1)) & 0xff;
      else if (filter === 4) val = (byte + paethPredictor(left, up, upLeft)) & 0xff;
      recon[rowOff + x] = val;
    }
  }

  const rgb = new Uint8Array(width * height * 3);
  for (let i = 0, j = 0; i < width * height; i++, j += bpp) {
    rgb[i * 3] = recon[j];
    rgb[i * 3 + 1] = recon[j + 1];
    rgb[i * 3 + 2] = recon[j + 2];
  }
  return { width, height, rgb };
}

// --- Adaptive 256-Color Median-Cut Palette Quantizer ---
function quantizeFrame256(rgb, pixelCount) {
  // Build 15-bit RGB555 histogram (32768 buckets) for instant exact clustering
  const hist = new Uint32Array(32768);
  for (let i = 0; i < pixelCount; i++) {
    const r = rgb[i * 3] >> 3;
    const g = rgb[i * 3 + 1] >> 3;
    const b = rgb[i * 3 + 2] >> 3;
    hist[(r << 10) | (g << 5) | b]++;
  }

  const colors = [];
  for (let c = 0; c < 32768; c++) {
    if (hist[c] > 0) {
      colors.push({
        c,
        r: ((c >> 10) & 31) * 8 + 4,
        g: ((c >> 5) & 31) * 8 + 4,
        b: (c & 31) * 8 + 4,
        count: hist[c]
      });
    }
  }

  let boxes = [colors];
  while (boxes.length < 256) {
    let bestIdx = -1;
    let bestScore = 0;
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      if (box.length <= 1) continue;
      let rMin = 255, rMax = 0, gMin = 255, gMax = 0, bMin = 255, bMax = 0, pop = 0;
      for (const item of box) {
        if (item.r < rMin) rMin = item.r;
        if (item.r > rMax) rMax = item.r;
        if (item.g < gMin) gMin = item.g;
        if (item.g > gMax) gMax = item.g;
        if (item.b < bMin) bMin = item.b;
        if (item.b > bMax) bMax = item.b;
        pop += item.count;
      }
      const span = Math.max(rMax - rMin, gMax - gMin, bMax - bMin);
      const score = span * Math.sqrt(pop);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    if (bestIdx === -1) break;

    const target = boxes[bestIdx];
    let rMin = 255, rMax = 0, gMin = 255, gMax = 0, bMin = 255, bMax = 0;
    for (const item of target) {
      if (item.r < rMin) rMin = item.r;
      if (item.r > rMax) rMax = item.r;
      if (item.g < gMin) gMin = item.g;
      if (item.g > gMax) gMax = item.g;
      if (item.b < bMin) bMin = item.b;
      if (item.b > bMax) bMax = item.b;
    }
    const rSpan = rMax - rMin, gSpan = gMax - gMin, bSpan = bMax - bMin;
    const axis = rSpan >= gSpan && rSpan >= bSpan ? 'r' : gSpan >= bSpan ? 'g' : 'b';
    target.sort((a, b) => a[axis] - b[axis]);

    let total = 0;
    for (const item of target) total += item.count;
    let acc = 0;
    let split = 1;
    for (let i = 0; i < target.length - 1; i++) {
      acc += target[i].count;
      if (acc >= total / 2) {
        split = i + 1;
        break;
      }
    }
    boxes.splice(bestIdx, 1, target.slice(0, split), target.slice(split));
  }

  const palette = new Uint8Array(256 * 3);
  const lut = new Uint8Array(32768);
  const palCount = boxes.length;

  for (let i = 0; i < palCount; i++) {
    let rSum = 0, gSum = 0, bSum = 0, wSum = 0;
    for (const item of boxes[i]) {
      rSum += item.r * item.count;
      gSum += item.g * item.count;
      bSum += item.b * item.count;
      wSum += item.count;
    }
    palette[i * 3] = Math.round(rSum / wSum);
    palette[i * 3 + 1] = Math.round(gSum / wSum);
    palette[i * 3 + 2] = Math.round(bSum / wSum);
  }

  // Map every used RGB555 bucket to nearest palette entry
  for (let c = 0; c < 32768; c++) {
    if (hist[c] === 0) continue;
    const r = ((c >> 10) & 31) * 8 + 4;
    const g = ((c >> 5) & 31) * 8 + 4;
    const b = (c & 31) * 8 + 4;
    let best = 0;
    let bestDist = Infinity;
    for (let p = 0; p < palCount; p++) {
      const dr = r - palette[p * 3];
      const dg = g - palette[p * 3 + 1];
      const db = b - palette[p * 3 + 2];
      const d = dr * dr + dg * dg + db * db;
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    lut[c] = best;
  }

  const indexed = new Uint8Array(pixelCount);
  for (let i = 0; i < pixelCount; i++) {
    const c = ((rgb[i * 3] >> 3) << 10) | ((rgb[i * 3 + 1] >> 3) << 5) | (rgb[i * 3 + 2] >> 3);
    indexed[i] = lut[c];
  }

  return { palette, indexed };
}

// --- Pure-JS GIF89a LZW Encoder ---
function lzwEncode(indexed) {
  const minCodeSize = 8;
  const clearCode = 256;
  const eoiCode = 257;
  const outBytes = [];
  let bitBuf = 0;
  let bitCount = 0;

  function emit(code, size) {
    bitBuf |= code << bitCount;
    bitCount += size;
    while (bitCount >= 8) {
      outBytes.push(bitBuf & 0xff);
      bitBuf >>= 8;
      bitCount -= 8;
    }
  }

  let codeSize = minCodeSize + 1;
  let nextCode = 258;
  // Fast flat dictionary table: parent * 256 + suffix -> code
  const dict = new Int32Array(4096 * 256).fill(-1);

  emit(clearCode, codeSize);
  let prefix = indexed[0];

  for (let i = 1; i < indexed.length; i++) {
    const k = indexed[i];
    const key = (prefix << 8) | k;
    const hit = dict[key];
    if (hit !== -1) {
      prefix = hit;
    } else {
      emit(prefix, codeSize);
      if (nextCode < 4096) {
        dict[key] = nextCode++;
        if (nextCode > (1 << codeSize) && codeSize < 12) {
          codeSize++;
        }
      } else {
        emit(clearCode, codeSize);
        dict.fill(-1);
        codeSize = minCodeSize + 1;
        nextCode = 258;
      }
      prefix = k;
    }
  }

  emit(prefix, codeSize);
  emit(eoiCode, codeSize);
  if (bitCount > 0) outBytes.push(bitBuf & 0xff);

  // Pack into GIF sub-blocks (max 255 bytes each)
  const chunks = [Buffer.from([minCodeSize])];
  for (let i = 0; i < outBytes.length; i += 255) {
    const slice = outBytes.slice(i, i + 255);
    chunks.push(Buffer.from([slice.length, ...slice]));
  }
  chunks.push(Buffer.from([0])); // Block terminator
  return Buffer.concat(chunks);
}

function encodeAnimatedGif(width, height, frames, delayCs = 450) {
  const parts = [];
  // Header + Logical Screen Descriptor (no global color table; each frame uses local 256-color table for max fidelity!)
  const header = Buffer.alloc(13);
  header.write('GIF89a', 0, 'ascii');
  header.writeUInt16LE(width, 6);
  header.writeUInt16LE(height, 8);
  header[10] = 0x70; // No GCT, 8-bit color resolution
  header[11] = 0;
  header[12] = 0;
  parts.push(header);

  // Netscape 2.0 Infinite Loop Extension
  parts.push(Buffer.from([0x21, 0xff, 0x0b, ...Buffer.from('NETSCAPE2.0', 'ascii'), 0x03, 0x01, 0x00, 0x00, 0x00]));

  for (const frame of frames) {
    // Graphic Control Extension (delay in centiseconds, e.g. 450 = 4.5s per chapter)
    const gce = Buffer.alloc(8);
    gce[0] = 0x21;
    gce[1] = 0xf9;
    gce[2] = 0x04;
    gce[3] = 0x04; // Do not dispose (overwrite full frame)
    gce.writeUInt16LE(delayCs, 4);
    gce[6] = 0;
    gce[7] = 0;
    parts.push(gce);

    // Image Descriptor with Local Color Table (256 colors -> size bits = 7 -> 0x87)
    const desc = Buffer.alloc(10);
    desc[0] = 0x2c;
    desc.writeUInt16LE(0, 1);
    desc.writeUInt16LE(0, 3);
    desc.writeUInt16LE(width, 5);
    desc.writeUInt16LE(height, 7);
    desc[9] = 0x87;
    parts.push(desc);

    parts.push(Buffer.from(frame.palette));
    parts.push(lzwEncode(frame.indexed));
  }

  parts.push(Buffer.from([0x3b])); // GIF Trailer
  return Buffer.concat(parts);
}

function buildGifForLang(browser, tmpDir, lang, outPath) {
  const width = 1120;
  const height = 630;
  const frames = [];
  for (let scene = 0; scene < 6; scene++) {
    const pngPath = path.join(tmpDir, `scene-${lang}-${scene}.png`);
    const url = `${pathToFileURL(PLAYER_HTML).href}?capture=1&lang=${lang}&scene=${scene}`;
    execFileSync(
      browser,
      [
        '--headless',
        '--disable-gpu',
        '--hide-scrollbars',
        '--force-device-scale-factor=1',
        `--window-size=${width},${height}`,
        `--screenshot=${pngPath}`,
        url
      ],
      { stdio: 'ignore' }
    );
    const pngBuf = fs.readFileSync(pngPath);
    const decoded = decodePng(pngBuf);
    const quantized = quantizeFrame256(decoded.rgb, decoded.width * decoded.height);
    frames.push({ width: decoded.width, height: decoded.height, ...quantized });
  }
  const gifBuf = encodeAnimatedGif(frames[0].width, frames[0].height, frames, 450);
  fs.writeFileSync(outPath, gifBuf);
  return { outPath, bytes: gifBuf.length, scenes: frames.length };
}

function main() {
  const browser = findBrowser();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ultrasde-gif-'));
  try {
    const zh = buildGifForLang(browser, tmpDir, 'zh', OUT_GIF_ZH);
    const en = buildGifForLang(browser, tmpDir, 'en', OUT_GIF_EN);
    console.log(JSON.stringify({ ok: true, zh, en }, null, 2));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main();

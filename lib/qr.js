// Pure JavaScript ISO-18004 QR Code SVG generator (zero dependencies, runtime safe).
// Supports UTF-8 / byte mode with Error Correction Level M (Types 1..15).

const GF_EXP = new Array(256);
const GF_LOG = new Array(256);
for (let i = 0; i < 8; i++) GF_EXP[i] = 1 << i;
for (let i = 8; i < 256; i++) {
  GF_EXP[i] = GF_EXP[i - 4] ^ GF_EXP[i - 5] ^ GF_EXP[i - 6] ^ GF_EXP[i - 8];
}
for (let i = 0; i < 255; i++) GF_LOG[GF_EXP[i]] = i;

function gfExp(n) {
  let x = n;
  while (x < 0) x += 255;
  while (x >= 256) x -= 255;
  return GF_EXP[x];
}

function gfLog(n) {
  if (n < 1) throw new Error('gfLog(' + n + ')');
  return GF_LOG[n];
}

class Poly {
  constructor(num, shift) {
    let offset = 0;
    while (offset < num.length && num[offset] === 0) offset++;
    this.num = new Array(num.length - offset + shift);
    for (let i = 0; i < num.length - offset; i++) this.num[i] = num[i + offset];
    for (let i = num.length - offset; i < this.num.length; i++) this.num[i] = 0;
  }
  get length() { return this.num.length; }
  get(i) { return this.num[i]; }
  multiply(other) {
    const out = new Array(this.length + other.length - 1).fill(0);
    for (let i = 0; i < this.length; i++) {
      for (let j = 0; j < other.length; j++) {
        out[i + j] ^= gfExp(gfLog(this.get(i)) + gfLog(other.get(j)));
      }
    }
    return new Poly(out, 0);
  }
  mod(other) {
    if (this.length - other.length < 0) return this;
    const ratio = gfLog(this.get(0)) - gfLog(other.get(0));
    const num = this.num.slice();
    for (let i = 0; i < other.length; i++) {
      num[i] ^= gfExp(gfLog(other.get(i)) + ratio);
    }
    return new Poly(num, 0).mod(other);
  }
}

// RS blocks for ECC Level M, Types 1..15: [count, total, data, ...]
const RS_BLOCKS_M = [
  [1, 26, 16],
  [1, 44, 28],
  [1, 70, 44],
  [2, 50, 32],
  [2, 67, 43],
  [4, 43, 27],
  [4, 49, 31],
  [2, 60, 38, 2, 61, 39],
  [3, 58, 36, 2, 59, 37],
  [4, 69, 43, 1, 70, 44],
  [1, 80, 50, 4, 81, 51],
  [6, 58, 36, 2, 59, 37],
  [8, 59, 37, 1, 60, 38],
  [4, 64, 40, 5, 65, 41],
  [5, 65, 41, 5, 66, 42],
];

const PATTERN_POS = [
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
  [6, 30, 54],
  [6, 32, 58],
  [6, 34, 62],
  [6, 26, 46, 66],
  [6, 26, 48, 70],
];

function expandRsBlocks(typeNum) {
  const row = RS_BLOCKS_M[typeNum - 1];
  const out = [];
  for (let i = 0; i < row.length; i += 3) {
    const count = row[i];
    const totalCount = row[i + 1];
    const dataCount = row[i + 2];
    for (let j = 0; j < count; j++) out.push({ totalCount, dataCount });
  }
  return out;
}

function bchDigit(data) {
  let d = 0;
  let v = data;
  while (v !== 0) {
    d++;
    v >>>= 1;
  }
  return d;
}

function bchTypeInfo(data) {
  const g15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | 1;
  const g15Mask = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | 1;
  let d = data << 10;
  while (bchDigit(d) - bchDigit(g15) >= 0) d ^= g15 << (bchDigit(d) - bchDigit(g15));
  return ((data << 10) | d) ^ g15Mask;
}

function bchTypeNumber(data) {
  const g18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | 1;
  let d = data << 12;
  while (bchDigit(d) - bchDigit(g18) >= 0) d ^= g18 << (bchDigit(d) - bchDigit(g18));
  return (data << 12) | d;
}

function errorCorrectPoly(len) {
  let a = new Poly([1], 0);
  for (let i = 0; i < len; i++) a = a.multiply(new Poly([1, gfExp(i)], 0));
  return a;
}

function encodeBytes(text) {
  if (typeof TextEncoder !== 'undefined') return Array.from(new TextEncoder().encode(text));
  const out = [];
  for (let i = 0; i < text.length; i++) out.push(text.charCodeAt(i) & 0xff);
  return out;
}

export function generateQrMatrix(text) {
  const bytes = encodeBytes(String(text || ''));
  let typeNum = 1;
  for (; typeNum <= RS_BLOCKS_M.length; typeNum++) {
    const blocks = expandRsBlocks(typeNum);
    const capBits = blocks.reduce((a, b) => a + b.dataCount, 0) * 8;
    const lenBits = typeNum < 10 ? 8 : 16;
    if (4 + lenBits + bytes.length * 8 <= capBits) break;
  }
  if (typeNum > RS_BLOCKS_M.length) typeNum = RS_BLOCKS_M.length;

  const blocks = expandRsBlocks(typeNum);
  const totalData = blocks.reduce((a, b) => a + b.dataCount, 0);
  const totalBits = totalData * 8;

  const buf = [];
  const putBits = (num, len) => {
    for (let i = 0; i < len; i++) {
      const bit = ((num >>> (len - i - 1)) & 1) === 1;
      const idx = Math.floor(buf.length / 8);
      if (buf.length % 8 === 0) buf.push(0);
      if (bit) {
        const bIdx = buf.length - 1;
        // use bit array instead for simplicity
      }
      void idx;
    }
  };
  void putBits;

  const bits = [];
  const push = (num, len) => {
    for (let i = 0; i < len; i++) bits.push(((num >>> (len - i - 1)) & 1) === 1);
  };
  push(4, 4); // 8-bit byte mode
  push(bytes.length, typeNum < 10 ? 8 : 16);
  for (const b of bytes) push(b, 8);
  if (bits.length + 4 <= totalBits) push(0, 4);
  while (bits.length % 8 !== 0) bits.push(false);
  let padIdx = 0;
  while (bits.length < totalBits) {
    push(padIdx % 2 === 0 ? 0xec : 0x11, 8);
    padIdx++;
  }

  const byteBuf = new Array(totalData).fill(0);
  for (let i = 0; i < totalData; i++) {
    let val = 0;
    for (let b = 0; b < 8; b++) if (bits[i * 8 + b]) val |= 1 << (7 - b);
    byteBuf[i] = val;
  }

  let offset = 0;
  let maxDc = 0;
  let maxEc = 0;
  const dcData = [];
  const ecData = [];

  for (let r = 0; r < blocks.length; r++) {
    const dc = blocks[r].dataCount;
    const ec = blocks[r].totalCount - dc;
    maxDc = Math.max(maxDc, dc);
    maxEc = Math.max(maxEc, ec);

    const dcItem = byteBuf.slice(offset, offset + dc);
    offset += dc;
    dcData.push(dcItem);

    const rsPoly = errorCorrectPoly(ec);
    const modPoly = new Poly(dcItem, rsPoly.length - 1).mod(rsPoly);
    const ecItem = new Array(rsPoly.length - 1).fill(0);
    for (let i = 0; i < ecItem.length; i++) {
      const mIdx = i + modPoly.length - ecItem.length;
      ecItem[i] = mIdx >= 0 ? modPoly.get(mIdx) : 0;
    }
    ecData.push(ecItem);
  }

  const codewords = [];
  for (let i = 0; i < maxDc; i++) {
    for (let r = 0; r < blocks.length; r++) if (i < dcData[r].length) codewords.push(dcData[r][i]);
  }
  for (let i = 0; i < maxEc; i++) {
    for (let r = 0; r < blocks.length; r++) if (i < ecData[r].length) codewords.push(ecData[r][i]);
  }

  const size = typeNum * 4 + 17;

  function buildGrid(maskPat) {
    const m = Array.from({ length: size }, () => new Array(size).fill(null));
    const probe = (row, col) => {
      for (let r = -1; r <= 7; r++) {
        if (row + r < 0 || row + r >= size) continue;
        for (let c = -1; c <= 7; c++) {
          if (col + c < 0 || col + c >= size) continue;
          m[row + r][col + c] =
            (0 <= r && r <= 6 && (c === 0 || c === 6)) ||
            (0 <= c && c <= 6 && (r === 0 || r === 6)) ||
            (2 <= r && r <= 4 && 2 <= c && c <= 4);
        }
      }
    };
    probe(0, 0);
    probe(size - 7, 0);
    probe(0, size - 7);

    const pos = PATTERN_POS[typeNum - 1];
    for (const r0 of pos) {
      for (const c0 of pos) {
        if (m[r0][c0] !== null) continue;
        for (let r = -2; r <= 2; r++) {
          for (let c = -2; c <= 2; c++) {
            m[r0 + r][c0 + c] = r === -2 || r === 2 || c === -2 || c === 2 || (r === 0 && c === 0);
          }
        }
      }
    }

    for (let i = 8; i < size - 8; i++) {
      if (m[i][6] === null) m[i][6] = i % 2 === 0;
      if (m[6][i] === null) m[6][i] = i % 2 === 0;
    }

    // ECC M = 0
    const infoBits = bchTypeInfo((0 << 3) | maskPat);
    for (let i = 0; i < 15; i++) {
      const mod = ((infoBits >> i) & 1) === 1;
      if (i < 6) m[i][8] = mod;
      else if (i < 8) m[i + 1][8] = mod;
      else m[size - 15 + i][8] = mod;
      if (i < 8) m[8][size - i - 1] = mod;
      else if (i < 9) m[8][15 - i] = mod;
      else m[8][15 - i - 1] = mod;
    }
    m[size - 8][8] = true;

    if (typeNum >= 7) {
      const tBits = bchTypeNumber(typeNum);
      for (let i = 0; i < 18; i++) {
        const mod = ((tBits >> i) & 1) === 1;
        m[Math.floor(i / 3)][(i % 3) + size - 11] = mod;
        m[(i % 3) + size - 11][Math.floor(i / 3)] = mod;
      }
    }

    let inc = -1;
    let row = size - 1;
    let bitIndex = 7;
    let byteIndex = 0;
    const maskFn = (i, j) => {
      switch (maskPat) {
        case 0: return (i + j) % 2 === 0;
        case 1: return i % 2 === 0;
        case 2: return j % 3 === 0;
        case 3: return (i + j) % 3 === 0;
        case 4: return (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0;
        case 5: return ((i * j) % 2) + ((i * j) % 3) === 0;
        case 6: return (((i * j) % 2) + ((i * j) % 3)) % 2 === 0;
        default: return (((i * j) % 3) + ((i + j) % 2)) % 2 === 0;
      }
    };

    for (let col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (;;) {
        for (let c = 0; c < 2; c++) {
          if (m[row][col - c] === null) {
            let dark = false;
            if (byteIndex < codewords.length) dark = ((codewords[byteIndex] >>> bitIndex) & 1) === 1;
            if (maskFn(row, col - c)) dark = !dark;
            m[row][col - c] = dark;
            bitIndex--;
            if (bitIndex === -1) {
              byteIndex++;
              bitIndex = 7;
            }
          }
        }
        row += inc;
        if (row < 0 || row >= size) {
          row -= inc;
          inc = -inc;
          break;
        }
      }
    }
    return m;
  }

  let bestGrid = null;
  let bestScore = Infinity;
  for (let pat = 0; pat < 8; pat++) {
    const g = buildGrid(pat);
    let score = 0;
    let dark = 0;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (g[r][c]) dark++;
        if (r < size - 1 && c < size - 1) {
          const sum = (g[r][c] ? 1 : 0) + (g[r + 1][c] ? 1 : 0) + (g[r][c + 1] ? 1 : 0) + (g[r + 1][c + 1] ? 1 : 0);
          if (sum === 0 || sum === 4) score += 3;
        }
      }
    }
    score += Math.abs((100 * dark) / (size * size) - 50) * 2;
    if (score < bestScore) {
      bestScore = score;
      bestGrid = g;
    }
  }
  return bestGrid;
}

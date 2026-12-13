/**
 * Dependency-free QR encoder for certificate verification links.
 * QR Code Model 2, version 5, error correction level L, mask pattern 0.
 * Version 5-L supports up to 106 UTF-8 bytes.
 */
export function createQrMatrix(value: string): boolean[][] {
  const bytes = Array.from(new TextEncoder().encode(value))
  if (bytes.length > 106) throw new Error('Certificate verification URL is too long for the QR encoder.')

  const dataCodewords = 108
  const errorCodewords = 26
  const bits: number[] = []
  const appendBits = (number: number, length: number) => {
    for (let i = length - 1; i >= 0; i -= 1) bits.push((number >>> i) & 1)
  }
  appendBits(0b0100, 4)
  appendBits(bytes.length, 8)
  for (const byte of bytes) appendBits(byte, 8)
  for (let i = 0; i < Math.min(4, dataCodewords * 8 - bits.length); i += 1) bits.push(0)
  while (bits.length % 8 !== 0) bits.push(0)

  const data: number[] = []
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0
    for (let j = 0; j < 8; j += 1) byte = (byte << 1) | bits[i + j]
    data.push(byte)
  }
  for (let pad = 0; data.length < dataCodewords; pad += 1) data.push(pad % 2 === 0 ? 0xec : 0x11)

  const multiply = (x: number, y: number): number => {
    let result = 0
    let a = x
    let b = y
    while (b > 0) {
      if ((b & 1) !== 0) result ^= a
      b >>>= 1
      a <<= 1
      if ((a & 0x100) !== 0) a ^= 0x11d
    }
    return result
  }

  let generator = [1]
  let root = 1
  for (let i = 0; i < errorCodewords; i += 1) {
    const next = new Array<number>(generator.length + 1).fill(0)
    for (let j = 0; j < generator.length; j += 1) {
      next[j] ^= generator[j]
      next[j + 1] ^= multiply(generator[j], root)
    }
    generator = next
    root = multiply(root, 2)
  }
  const divisor = generator.slice(1)
  const remainder = new Array<number>(errorCodewords).fill(0)
  for (const byte of data) {
    const factor = byte ^ remainder[0]
    remainder.shift()
    remainder.push(0)
    for (let i = 0; i < errorCodewords; i += 1) remainder[i] ^= multiply(divisor[i], factor)
  }
  const codewords = [...data, ...remainder]

  const size = 37
  const matrix = Array.from({ length: size }, () => new Array<boolean>(size).fill(false))
  const reserved = Array.from({ length: size }, () => new Array<boolean>(size).fill(false))
  const setFunction = (row: number, col: number, dark: boolean) => {
    if (row < 0 || row >= size || col < 0 || col >= size) return
    matrix[row][col] = dark
    reserved[row][col] = true
  }
  const finder = (top: number, left: number) => {
    for (let row = -1; row <= 7; row += 1) {
      for (let col = -1; col <= 7; col += 1) {
        const r = top + row
        const c = left + col
        const inside = row >= 0 && row <= 6 && col >= 0 && col <= 6
        const dark = inside && (
          row === 0 || row === 6 || col === 0 || col === 6 ||
          (row >= 2 && row <= 4 && col >= 2 && col <= 4)
        )
        setFunction(r, c, dark)
      }
    }
  }
  finder(0, 0)
  finder(0, size - 7)
  finder(size - 7, 0)

  for (let row = -2; row <= 2; row += 1) {
    for (let col = -2; col <= 2; col += 1) {
      setFunction(30 + row, 30 + col, Math.max(Math.abs(row), Math.abs(col)) !== 1)
    }
  }
  for (let i = 8; i < size - 8; i += 1) {
    setFunction(6, i, i % 2 === 0)
    setFunction(i, 6, i % 2 === 0)
  }

  const formatData = 0b01000
  let formatRemainder = formatData
  for (let i = 0; i < 10; i += 1) {
    formatRemainder = (formatRemainder << 1) ^ ((formatRemainder >>> 9) * 0x537)
  }
  const formatBits = ((formatData << 10) | formatRemainder) ^ 0x5412
  for (let i = 0; i < 15; i += 1) {
    const bit = ((formatBits >>> i) & 1) !== 0
    if (i < 6) setFunction(i, 8, bit)
    else if (i === 6) setFunction(7, 8, bit)
    else if (i === 7) setFunction(8, 8, bit)
    else if (i === 8) setFunction(8, 7, bit)
    else setFunction(8, 14 - i, bit)

    if (i < 8) setFunction(8, size - 1 - i, bit)
    else setFunction(size - 15 + i, 8, bit)
  }
  setFunction(size - 8, 8, true)

  let bitIndex = 0
  let upward = true
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let vertical = 0; vertical < size; vertical += 1) {
      const row = upward ? size - 1 - vertical : vertical
      for (let offset = 0; offset < 2; offset += 1) {
        const col = right - offset
        if (reserved[row][col]) continue
        let bit = bitIndex < codewords.length * 8
          ? (codewords[bitIndex >>> 3] >>> (7 - (bitIndex & 7))) & 1
          : 0
        if ((row + col) % 2 === 0) bit ^= 1
        matrix[row][col] = bit !== 0
        bitIndex += 1
      }
    }
    upward = !upward
  }
  return matrix
}

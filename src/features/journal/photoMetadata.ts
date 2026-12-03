/**
 * What a photo says about when and where it was taken — read on the device.
 * A nearby place replaces the place on a past journal entry; an empty date
 * is filled in. The person can change both afterwards.
 *
 * Privacy: this reads the photo file locally. Nothing read here is uploaded:
 * photos are re-encoded through a canvas before upload (memories/api.ts),
 * which keeps only pixels — EXIF, including GPS, never leaves the device.
 * Only the date and place left in the form are saved.
 *
 * JPEG, and HEIC / HEIF (the Exif item in the file). DateTimeOriginal and GPS
 * latitude / longitude. A photo whose metadata the browser or the person
 * removed simply yields nothing, and the flow continues without a place.
 */

export type PhotoMetadata = {
  /** `YYYY-MM-DD` as the camera recorded it (its own local date). */
  takenOn: string | null
  /** Camera-local `YYYY-MM-DDTHH:mm:ss`, when the EXIF clock time is present. */
  takenAt: string | null
  coords: { lat: number; lng: number } | null
}

const NOTHING: PhotoMetadata = { takenOn: null, takenAt: null, coords: null }
/** Enough to see the container and a normal EXIF segment. */
const HEAD_BYTES = 64 * 1024
/** A thumbnail can push the GPS tags past the first read; never pull more than this. */
const EXIF_CAP = 2 * 1024 * 1024

export async function readPhotoMetadata(file: Blob): Promise<PhotoMetadata> {
  try {
    const head = new DataView(await file.slice(0, Math.min(file.size, HEAD_BYTES)).arrayBuffer())
    if (head.byteLength >= 12 && head.getUint32(4) === 0x66747970) return await readHeifMetadata(file)
    const need = exifSegmentEnd(head)
    const view =
      need !== null && need > head.byteLength
        ? new DataView(await file.slice(0, Math.min(file.size, need, EXIF_CAP)).arrayBuffer())
        : head
    return parseExif(view)
  } catch {
    return NOTHING // the file could not be read at all
  }
}

/**
 * Where the JPEG's Exif APP1 ends, when that segment is not fully in `view`.
 * `null` means the bytes already in hand are enough to parse (or there is no Exif).
 */
function exifSegmentEnd(view: DataView): number | null {
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return null
  let offset = 2
  while (offset + 4 <= view.byteLength) {
    const marker = view.getUint16(offset)
    if ((marker & 0xff00) !== 0xff00 || marker === 0xffd9 || marker === 0xffda) return null
    const length = view.getUint16(offset + 2)
    if (length < 2) return null
    const end = offset + 2 + length
    if (marker === 0xffe1) {
      const looksExif =
        offset + 10 > view.byteLength || (view.getUint32(offset + 4) === 0x45786966 && view.getUint16(offset + 8) === 0)
      if (looksExif) return end > view.byteLength ? end : null
    }
    if (end > view.byteLength) return end
    offset = end
  }
  return null
}

/** Parse EXIF out of the start of a JPEG. Never throws: damaged or truncated data yields nothing. Exported for tests. */
export function parseExif(view: DataView): PhotoMetadata {
  try {
    return parseJpeg(view)
  } catch {
    return NOTHING
  }
}

function parseJpeg(view: DataView): PhotoMetadata {
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return NOTHING
  let offset = 2
  while (offset + 4 <= view.byteLength) {
    const marker = view.getUint16(offset)
    const length = view.getUint16(offset + 2)
    if ((marker & 0xff00) !== 0xff00 || length < 2) return NOTHING
    // APP1 carrying "Exif\0\0"
    if (marker === 0xffe1 && view.getUint32(offset + 4) === 0x45786966 && view.getUint16(offset + 8) === 0) {
      return parseTiff(view, offset + 10)
    }
    if (marker === 0xffda) return NOTHING // image data begins: no EXIF before it
    offset += 2 + length
  }
  return NOTHING
}

function parseTiff(view: DataView, tiff: number): PhotoMetadata {
  const little = view.getUint16(tiff) === 0x4949
  const u16 = (at: number) => view.getUint16(at, little)
  const u32 = (at: number) => view.getUint32(at, little)
  if (u16(tiff + 2) !== 42) return NOTHING

  /** The tags of one IFD: tag → offset of its 12-byte entry. */
  const ifd = (start: number) => {
    const entries = new Map<number, number>()
    if (start <= 0 || tiff + start + 2 > view.byteLength) return entries
    const count = u16(tiff + start)
    for (let i = 0; i < count; i++) {
      const entry = tiff + start + 2 + i * 12
      if (entry + 12 > view.byteLength) break
      entries.set(u16(entry), entry)
    }
    return entries
  }
  const valueOffset = (entry: number, bytes: number) => (bytes <= 4 ? entry + 8 : tiff + u32(entry + 8))
  const ascii = (entry: number) => {
    const count = u32(entry + 4)
    const at = valueOffset(entry, count)
    let text = ''
    for (let i = 0; i < count && at + i < view.byteLength; i++) {
      const code = view.getUint8(at + i)
      if (code === 0) break
      text += String.fromCharCode(code)
    }
    return text
  }
  const rationals = (entry: number) => {
    const count = u32(entry + 4)
    const at = valueOffset(entry, count * 8)
    const values: number[] = []
    for (let i = 0; i < count && at + i * 8 + 8 <= view.byteLength; i++) {
      const den = u32(at + i * 8 + 4)
      values.push(den === 0 ? 0 : u32(at + i * 8) / den)
    }
    return values
  }

  const root = ifd(u32(tiff + 4))
  let takenOn: string | null = null
  let takenAt: string | null = null
  const exifPointer = root.get(0x8769)
  if (exifPointer !== undefined) {
    const exif = ifd(u32(exifPointer + 8))
    const original = exif.get(0x9003) ?? root.get(0x0132)
    const match = original !== undefined ? /^(\d{4}):(\d{2}):(\d{2})(?:[ T](\d{2}):(\d{2}):(\d{2}))?/.exec(ascii(original)) : null
    if (match && match[1] !== '0000') {
      takenOn = `${match[1]}-${match[2]}-${match[3]}`
      if (match[4] !== undefined) takenAt = `${takenOn}T${match[4]}:${match[5]}:${match[6]}`
    }
  }

  let coords: PhotoMetadata['coords'] = null
  const gpsPointer = root.get(0x8825)
  if (gpsPointer !== undefined) {
    const gps = ifd(u32(gpsPointer + 8))
    const [latRef, lat, lngRef, lng] = [gps.get(1), gps.get(2), gps.get(3), gps.get(4)]
    if (latRef !== undefined && lat !== undefined && lngRef !== undefined && lng !== undefined) {
      const degrees = ([d = 0, m = 0, s = 0]: number[]) => d + m / 60 + s / 3600
      const la = degrees(rationals(lat)) * (ascii(latRef) === 'S' ? -1 : 1)
      const lo = degrees(rationals(lng)) * (ascii(lngRef) === 'W' ? -1 : 1)
      if (Number.isFinite(la) && Number.isFinite(lo) && Math.abs(la) <= 90 && Math.abs(lo) <= 180 && !(la === 0 && lo === 0)) {
        coords = { lat: la, lng: lo }
      }
    }
  }
  return { takenOn, takenAt, coords }
}

/**
 * HEIC / HEIF keep EXIF in an item, not in a JPEG segment. The item's
 * location is read from the file's boxes; only that small slice is loaded.
 */
async function readHeifMetadata(file: Blob): Promise<PhotoMetadata> {
  const meta = await findTopLevelBox(file, 'meta')
  if (!meta || meta.end - meta.start > EXIF_CAP) return NOTHING
  const view = new DataView(await file.slice(meta.start, meta.end).arrayBuffer())
  const content = meta.content - meta.start
  if (content + 4 > view.byteLength) return NOTHING
  const children = childBoxes(view, content + 4, view.byteLength)
  const iinf = children.find((box) => box.type === 'iinf')
  const iloc = children.find((box) => box.type === 'iloc')
  if (!iinf || !iloc) return NOTHING
  const itemId = exifItemId(view, iinf.content, iinf.end)
  if (itemId === null) return NOTHING
  const loc = exifExtent(view, iloc.content, itemId)
  if (!loc || loc.length < 16 || loc.offset < 0 || loc.offset >= file.size) return NOTHING
  const data = new DataView(await file.slice(loc.offset, loc.offset + Math.min(loc.length, EXIF_CAP)).arrayBuffer())
  return metadataFromExifItem(data)
}

function metadataFromExifItem(view: DataView): PhotoMetadata {
  const tiff = 4 + view.getUint32(0)
  if (tiff + 8 <= view.byteLength) {
    const mark = view.getUint16(tiff)
    if (mark === 0x4949 || mark === 0x4d4d) return parseTiff(view, tiff)
  }
  return NOTHING
}

type BoxRange = { type: string; content: number; end: number }

function fourcc(view: DataView, offset: number): string {
  if (offset < 0 || offset + 4 > view.byteLength) return ''
  return String.fromCharCode(view.getUint8(offset), view.getUint8(offset + 1), view.getUint8(offset + 2), view.getUint8(offset + 3))
}

async function findTopLevelBox(file: Blob, wanted: string): Promise<{ start: number; end: number; content: number } | null> {
  let offset = 0
  for (let i = 0; i < 64 && offset + 8 <= file.size; i++) {
    const head = new DataView(await file.slice(offset, Math.min(file.size, offset + 16)).arrayBuffer())
    if (head.byteLength < 8) return null
    const size32 = head.getUint32(0)
    const type = fourcc(head, 4)
    let header = 8
    let size = size32
    if (size32 === 1) {
      if (head.byteLength < 16) return null
      const large = head.getBigUint64(8)
      if (large > BigInt(Number.MAX_SAFE_INTEGER)) return null
      size = Number(large)
      header = 16
    } else if (size32 === 0) {
      size = file.size - offset
    }
    if (!Number.isFinite(size) || size < header) return null
    const end = offset + size
    if (end > file.size || end <= offset) return null
    if (type === wanted) return { start: offset, end, content: offset + header }
    offset = end
  }
  return null
}

function childBoxes(view: DataView, start: number, end: number): BoxRange[] {
  const boxes: BoxRange[] = []
  let p = start
  while (p + 8 <= end && p + 8 <= view.byteLength) {
    const size = view.getUint32(p)
    if (size < 8 || p + size > end) break
    boxes.push({ type: fourcc(view, p + 4), content: p + 8, end: p + size })
    p += size
  }
  return boxes
}

/** Item id whose type is Exif, from an `iinf` full box. */
function exifItemId(view: DataView, content: number, end: number): number | null {
  if (content + 6 > end) return null
  const version = view.getUint8(content)
  let p = content + 4
  const count = version === 0 ? view.getUint16(p) : view.getUint32(p)
  p += version === 0 ? 2 : 4
  for (let i = 0; i < count && p + 8 <= end; i++) {
    const size = view.getUint32(p)
    if (size < 8 || p + size > end) return null
    if (fourcc(view, p + 4) === 'infe' && p + 16 <= end) {
      const entryVersion = view.getUint8(p + 8)
      if (entryVersion === 2 && p + 20 <= end && fourcc(view, p + 16) === 'Exif') return view.getUint16(p + 12)
      if (entryVersion >= 3 && p + 22 <= end && fourcc(view, p + 18) === 'Exif') return view.getUint32(p + 12)
    }
    p += size
  }
  return null
}

/** File offset and length of one iloc item (construction method 0: a file offset). */
function exifExtent(view: DataView, content: number, itemId: number): { offset: number; length: number } | null {
  if (content + 8 > view.byteLength) return null
  const version = view.getUint8(content)
  let p = content + 4
  const sizes = view.getUint8(p)
  const offsetSize = sizes >> 4
  const lengthSize = sizes & 0xf
  const baseByte = view.getUint8(p + 1)
  const baseSize = baseByte >> 4
  const indexSize = version === 1 || version === 2 ? baseByte & 0xf : 0
  p += 2
  const itemCount = version < 2 ? view.getUint16(p) : view.getUint32(p)
  p += version < 2 ? 2 : 4
  const read = (bytes: number) => {
    if (bytes === 0) return 0
    if (p + bytes > view.byteLength || bytes > 8) throw new RangeError('iloc')
    let value = 0
    for (let i = 0; i < bytes; i++) value = value * 256 + view.getUint8(p + i)
    p += bytes
    return value
  }
  for (let i = 0; i < itemCount; i++) {
    const id = read(version < 2 ? 2 : 4)
    const method = version === 1 || version === 2 ? read(2) & 0xf : 0
    read(2)
    const base = read(baseSize)
    const extents = read(2)
    for (let e = 0; e < extents; e++) {
      if (indexSize) read(indexSize)
      const offset = read(offsetSize)
      const length = read(lengthSize)
      if (id === itemId && method === 0 && length > 0) return { offset: base + offset, length }
    }
  }
  return null
}

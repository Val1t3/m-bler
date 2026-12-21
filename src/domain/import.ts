import { z } from 'zod'
import { safeColor } from '@/lib/color'
import { createId } from '@/lib/ids'
import { CATEGORIES } from './catalog'
import { CATEGORY_IDS, SHAPES, type Category } from './furniture-model'
import { normalizeDegrees } from './geometry/math'
import { WALL_TYPES, HALF_WALL_HEIGHT, type WallType } from './wall'
import { SceneSchema, type Scene } from './scene'

export type ImportResult = { ok: true; scene: Scene } | { ok: false; error: string }

/*
 * Imports are tolerant: they accept files exported by m-bler and by the original
 * prototype (French keys and values: `plein`, `assise`, `arm`, `side: 'g'`, `pos`…),
 * coerce numbers, fix colors and drop what cannot be repaired. The result is then
 * validated by SceneSchema, so the store only ever holds a valid scene.
 */

const LEGACY_CATEGORIES: Record<string, Category> = {
  assise: 'seating',
  couchage: 'sleeping',
  rangement: 'storage',
  table: 'table',
  deco: 'decor',
  autre: 'other',
}

const LEGACY_WALL_TYPES: Record<string, WallType> = { plein: 'full', demi: 'half', arrondi: 'curved' }

type Raw = Record<string, unknown>

const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)

/** A finite number from a number or numeric string, else the fallback. */
function num(value: unknown, fallback: number): number {
  if (value === null || value === '' || typeof value === 'boolean') return fallback
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

const clampNum = (value: unknown, fallback: number, min: number, max: number) =>
  Math.min(max, Math.max(min, num(value, fallback)))

/** Keeps ids safe to use in DOM attributes and Konva selectors. */
function cleanId(value: unknown, prefix: string): string {
  const id = String(value ?? '').replace(/[^\w-]/g, '')
  return id || createId(prefix)
}

const point = (v: unknown): [number, number] | null =>
  Array.isArray(v) && v.length >= 2 ? [num(v[0], 0), num(v[1], 0)] : null

function normalizeCategory(value: unknown): Category {
  const s = String(value ?? '')
  if ((CATEGORY_IDS as readonly string[]).includes(s)) return s as Category
  return LEGACY_CATEGORIES[s] ?? 'other'
}

function normalizeModel(raw: Raw): Raw {
  const category = normalizeCategory(raw.category)
  const shape = (SHAPES as readonly string[]).includes(String(raw.shape)) ? raw.shape : 'box'
  const side = raw.returnSide ?? raw.side
  return {
    id: cleanId(raw.id, 'm'),
    name: String(raw.name ?? '').trim() || 'Furniture',
    category,
    shape,
    size: (raw.size as unknown[]).slice(0, 3).map((v) => num(v, 0)),
    seatDepth: num(raw.seatDepth ?? raw.arm, 90),
    returnSide: side === 'left' || side === 'g' ? 'left' : 'right',
    // An invalid color falls back to the category color rather than to gray.
    color: safeColor(raw.color as string) === raw.color ? raw.color : CATEGORIES[category].color,
    link: typeof raw.link === 'string' ? raw.link : '',
  }
}

function normalizeWall(raw: Raw): Raw | null {
  const a = point(raw.a)
  const b = point(raw.b)
  if (!a || !b) return null
  const t = String(raw.type ?? '')
  const type = (WALL_TYPES as readonly string[]).includes(t) ? t : (LEGACY_WALL_TYPES[t] ?? 'full')
  return {
    id: cleanId(raw.id, 'w'),
    type,
    a,
    b,
    thickness: clampNum(raw.thickness ?? raw.t, 10, 2, 60),
    height: clampNum(raw.height ?? raw.h, HALF_WALL_HEIGHT, 1, 600),
    bulge: type === 'curved' ? num(raw.bulge, 0) : 0,
  }
}

function normalizeOpening(raw: Raw): Raw | null {
  if (typeof raw.host !== 'string') return null
  return {
    id: cleanId(raw.id, 'o'),
    type: 'window',
    host: raw.host.replace(/[^\w-]/g, ''),
    position: num(raw.position ?? raw.pos, 50),
    width: clampNum(raw.width ?? raw.w, 100, 20, 1000),
    height: clampNum(raw.height ?? raw.h, 120, 20, 600),
    sill: clampNum(raw.sill, 90, 0, 600),
  }
}

/** Normalizes then validates scene data, e.g. from an imported file or localStorage. */
export function parseScene(input: unknown): ImportResult {
  if (
    !isObject(input) ||
    !isObject(input.room) ||
    !Array.isArray(input.room.outline) ||
    input.room.outline.length < 3 ||
    !Array.isArray(input.models) ||
    !Array.isArray(input.layouts) ||
    input.layouts.length === 0 ||
    !input.layouts.every((l) => isObject(l) && Array.isArray(l.instances))
  ) {
    return { ok: false, error: 'room.outline, models or layouts is missing.' }
  }
  const models = input.models.filter(isObject)
  if (models.some((m) => !Array.isArray(m.size) || m.size.length < 3)) {
    return { ok: false, error: 'A piece of furniture has no size [width, depth, height].' }
  }
  const room = input.room
  const layouts = (input.layouts as Raw[]).map((l) => ({
    id: cleanId(l.id, 'l'),
    name: String(l.name ?? '').trim() || 'Layout',
    instances: (l.instances as unknown[]).filter(isObject).map((i) => ({
      id: cleanId(i.id, 'i'),
      modelId: cleanId(i.modelId, 'm'),
      x: num(i.x, 0),
      y: num(i.y, 0),
      rotation: normalizeDegrees(num(i.rotation, 0)),
    })),
  }))
  const candidate = {
    version: 1,
    room: {
      id: cleanId(room.id, 'r'),
      name: String(room.name ?? '').trim().slice(0, 60) || 'Room',
      outline: (room.outline as unknown[]).map(point).filter((p) => p !== null),
      height: num(room.height, 250) || 250,
      walls: (Array.isArray(room.walls) ? room.walls : []).filter(isObject).map(normalizeWall).filter((w) => w !== null),
      openings: (Array.isArray(room.openings) ? room.openings : [])
        .filter(isObject)
        .map(normalizeOpening)
        .filter((o) => o !== null),
    },
    models: models.map(normalizeModel),
    layouts,
    currentLayout: typeof input.currentLayout === 'string' ? cleanId(input.currentLayout, 'l') : layouts[0].id,
  }
  const result = SceneSchema.safeParse(candidate)
  if (!result.success) return { ok: false, error: describeError(result.error) }
  return { ok: true, scene: result.data }
}

/** Parses the text of a JSON file, then the scene it describes. */
export function parseSceneJson(text: string): ImportResult {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch (e) {
    return { ok: false, error: `Invalid JSON: ${(e as Error).message}` }
  }
  return parseScene(data)
}

/** The scene as indented JSON, ready to copy or save to a file. */
export function serializeScene(scene: Scene): string {
  return JSON.stringify(scene, null, 2)
}

function describeError(error: z.ZodError): string {
  const issue = error.issues[0]
  const path = issue.path.join('.')
  return path ? `Invalid value at ${path}: ${issue.message}` : issue.message
}

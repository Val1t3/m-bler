import { z } from 'zod'
import { safeColor } from '@/lib/color'
import { createId } from '@/lib/ids'
import { CATEGORIES } from './catalog'
import { CategorySchema, ShapeSchema, type Category } from './furniture-model'
import { distance, normalizeDegrees } from './geometry/math'
import { fitOpening, hostLength } from './geometry/openings'
import { fitWallInRoom } from './geometry/walls'
import { HingeSchema, MIN_OPENING_WIDTH, OPENING_DEFAULTS, OPENING_LIMITS, ROOM_SIDES, SwingSchema } from './opening'
import { ROOM_LIMITS, rectangleOutline, roomSize } from './room'
import { HALF_WALL_HEIGHT, WALL_LIMITS, WallTypeSchema, type WallType } from './wall'
import { SceneSchema, type Scene } from './scene'

export type ImportResult = { ok: true; scene: Scene } | { ok: false; error: string }

/*
 * Imports are tolerant: they accept files exported by mobler and the short field
 * names of the original prototype (`arm`, `side`, `pos`, `t`, `h`, `w`), coerce
 * numbers, fix colors and drop what cannot be repaired. Values are English only:
 * an unknown category becomes `other` and an unknown wall type `full`. The outline
 * becomes a rectangle from 0,0 with sides clamped to ROOM_LIMITS, an interior wall is
 * brought back inside it (shorter if it has to be), and a window or a door is
 * narrowed and moved to fit in its host wall. References
 * are repaired too: a repeated id gets a fresh one, and what points to nothing (an
 * instance of an unknown model, a window or a door on an unknown wall) is dropped. The result
 * is then validated by SceneSchema, so the store only ever holds a valid scene.
 */

type Raw = Record<string, unknown>

const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)

/** The value if it is an array, else an empty array. */
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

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
  return CategorySchema.safeParse(String(value ?? '')).data ?? 'other'
}

function normalizeModel(raw: Raw) {
  const category = normalizeCategory(raw.category)
  const shape = ShapeSchema.safeParse(raw.shape).data ?? 'box'
  const side = raw.returnSide ?? raw.side
  return {
    id: cleanId(raw.id, 'm'),
    name: String(raw.name ?? '').trim() || 'Furniture',
    category,
    shape,
    // parseScene rejects a missing size with a clear message; if one slipped through,
    // the empty array fails SceneSchema instead of throwing here.
    size: list(raw.size).slice(0, 3).map((v) => num(v, 0)),
    seatDepth: num(raw.seatDepth ?? raw.arm, 90),
    returnSide: side === 'left' ? 'left' : 'right',
    // An invalid color falls back to the category color rather than to gray.
    color: typeof raw.color === 'string' && safeColor(raw.color) === raw.color ? raw.color : CATEGORIES[category].color,
    link: typeof raw.link === 'string' ? raw.link : '',
  }
}

function normalizeWall(raw: Raw) {
  const a = point(raw.a)
  const b = point(raw.b)
  // A wall without length cannot be drawn or selected: drop it.
  if (!a || !b || distance(a, b) < 1) return null
  const type: WallType = WallTypeSchema.safeParse(raw.type).data ?? 'full'
  return {
    id: cleanId(raw.id, 'w'),
    type,
    a,
    b,
    thickness: clampNum(raw.thickness ?? raw.t, 10, WALL_LIMITS.thickness.min, WALL_LIMITS.thickness.max),
    height: clampNum(raw.height ?? raw.h, HALF_WALL_HEIGHT, WALL_LIMITS.height.min, WALL_LIMITS.height.max),
    bulge: type === 'curved' ? num(raw.bulge, 0) : 0,
  }
}

function normalizeOpening(raw: Raw) {
  if (typeof raw.host !== 'string') return null
  const type = raw.type === 'door' ? 'door' : 'window'
  const size = OPENING_DEFAULTS[type]
  const opening = {
    id: cleanId(raw.id, 'o'),
    host: raw.host.replace(/[^\w-]/g, ''),
    position: num(raw.position ?? raw.pos, 50),
    width: clampNum(raw.width ?? raw.w, size.width, OPENING_LIMITS.width.min, OPENING_LIMITS.width.max),
    height: clampNum(raw.height ?? raw.h, size.height, OPENING_LIMITS.height.min, OPENING_LIMITS.height.max),
  }
  if (type === 'window') return { ...opening, type, sill: clampNum(raw.sill, size.sill, OPENING_LIMITS.sill.min, OPENING_LIMITS.sill.max) }
  return {
    ...opening,
    type,
    sill: size.sill,
    hinge: HingeSchema.safeParse(raw.hinge).data ?? 'start',
    swing: SwingSchema.safeParse(raw.swing).data ?? 'right',
  }
}

/**
 * Gives a fresh id to every id already seen, keeping the first occurrence.
 * `reserved` ids are treated as already seen.
 */
function dedupeIds<T extends { id: string }>(items: T[], prefix: string, reserved: readonly string[] = []): T[] {
  const seen = new Set(reserved)
  return items.map((item) => {
    let id = item.id
    while (seen.has(id)) id = createId(prefix)
    seen.add(id)
    return id === item.id ? item : { ...item, id }
  })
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
  const normalizedModels = dedupeIds(models.map(normalizeModel), 'm')
  const modelIds = new Set(normalizedModels.map((m) => m.id))
  const layouts = dedupeIds(
    input.layouts.filter(isObject).map((l) => ({
      id: cleanId(l.id, 'l'),
      name: String(l.name ?? '').trim() || 'Layout',
      instances: list(l.instances).filter(isObject).map((i) => ({
        id: cleanId(i.id, 'i'),
        modelId: cleanId(i.modelId, 'm'),
        x: num(i.x, 0),
        y: num(i.y, 0),
        rotation: normalizeDegrees(num(i.rotation, 0)),
      })),
    })),
    'l',
  ).map((l) => ({
    ...l,
    // An instance of an unknown model cannot be drawn or selected: drop it.
    instances: dedupeIds(
      l.instances.filter((i) => modelIds.has(i.modelId)),
      'i',
    ),
  }))
  // The room sides are reserved, so that a wall id never shadows e0–e3 as a window host.
  const normalizedWalls = dedupeIds(
    list(room.walls)
      .filter(isObject)
      .map(normalizeWall)
      .filter((w) => w !== null),
    'w',
    ROOM_SIDES,
  )
  // The geometry assumes a rectangle from 0,0: rebuild it from the farthest corner.
  const farthest = roomSize({ outline: list(room.outline).map(point).filter((p) => p !== null) })
  const { min, max } = ROOM_LIMITS.side
  const outline = rectangleOutline(clampNum(farthest.length, min, min, max), clampNum(farthest.width, min, min, max))
  const walls = normalizedWalls.map((w) => fitWallInRoom(w, roomSize({ outline })))
  const openings = dedupeIds(
    list(room.openings)
      .filter(isObject)
      .map(normalizeOpening)
      .filter((o) => o !== null),
    'o',
  ).flatMap((o) => {
    const length = hostLength({ outline, walls }, o.host)
    // An unknown host, or a wall too short for the narrowest opening: drop it.
    return length === undefined || length < MIN_OPENING_WIDTH ? [] : [fitOpening(o, length)]
  })
  const requestedLayout = typeof input.currentLayout === 'string' ? cleanId(input.currentLayout, 'l') : ''
  const candidate = {
    version: 1,
    room: {
      id: cleanId(room.id, 'r'),
      name: String(room.name ?? '').trim().slice(0, 60) || 'Room',
      outline,
      height: num(room.height, 250) || 250,
      walls,
      openings,
    },
    models: normalizedModels,
    layouts,
    currentLayout: layouts.some((l) => l.id === requestedLayout) ? requestedLayout : layouts[0].id,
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
    return { ok: false, error: `Invalid JSON: ${e instanceof Error ? e.message : String(e)}` }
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

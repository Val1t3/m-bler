import type { KonvaEventObject, Node } from 'konva/lib/Node'
import { useEffect, useRef, useState } from 'react'
import { round1, type Point } from '@/domain/geometry/math'
import { OPENING_ENDS, createOpening, hostSegment, nearestHost, positionAlong, type HostSegment, type OpeningEnd } from '@/domain/geometry/openings'
import { constrain45, rotationStep, rotationTowards, snapInstance, snapPoint } from '@/domain/geometry/snapping'
import { bulgeInRoom, bulgeTowards, drawWall, pointInRoom, reachableEnd, wallEnds, wallLength } from '@/domain/geometry/walls'
import type { Opening, OpeningType } from '@/domain/opening'
import { roomSize } from '@/domain/room'
import type { Wall, WallType } from '@/domain/wall'
import { useLayoutStore } from '@/store/layout-store'
import { selectHostSegments, selectInstance, selectOpening, selectPlacementPreview, selectWall } from '@/store/selectors'
import { OPENING_TOOL_TYPES, useUiStore, WALL_TOOL_TYPES, type Tool } from '@/store/ui-store'
import { FURNITURE_ID_PREFIX, ROTATE_HANDLE } from './FurnitureShape'
import { OPENING_HANDLE_NAMES, resizeCursor } from './opening-handles'
import { OPENING_ID_PREFIX } from './OpeningShape'
import type { Viewport } from './useViewport'
import { panView, type View } from './viewport'
import { WALL_HANDLES, WALL_HANDLE_NAMES, type WallHandle } from './wall-handles'
import { WALL_ID_PREFIX } from './WallShape'

/** Where the gesture started: the pointer that drives it, and its client coordinates. */
interface Origin {
  pointerId: number
  clientX: number
  clientY: number
}

/** A gesture in progress on the plan: view state, local to the plan. */
type Gesture = Origin &
  (
    | { kind: 'pan'; start: View }
    /** `dx, dy`: from the furniture's center to the grab point, in cm, so the piece does not jump. */
    | { kind: 'move'; id: string; dx: number; dy: number; moved: boolean }
    | { kind: 'rotate'; id: string; moved: boolean }
    /** `wall` is not in the scene yet: it is built on release, if `tool` is still active. `from`: where the press snapped. `drawn`: past the drag threshold. */
    | { kind: 'draw-wall'; tool: Tool; from: Point; wall: Wall; drawn: boolean }
    /** `dx, dy`: from the start of the wall to the grab point, in cm. */
    | { kind: 'move-wall'; id: string; dx: number; dy: number; moved: boolean }
    | { kind: 'reshape-wall'; id: string; handle: WallHandle; moved: boolean }
    /** `along`: from the center of the window or door to the grab point, along its wall, in cm. */
    | { kind: 'move-opening'; id: string; along: number; moved: boolean }
    | { kind: 'resize-opening'; id: string; end: OpeningEnd; moved: boolean }
  )

/** A press that moves less than this, in screen pixels, is a click: it selects without moving or snapping. */
const DRAG_THRESHOLD = 3

/** Distance under which the end of a wall sticks to the end of another one, in screen pixels. */
const WALL_END_RADIUS = 12

/** How far from a wall the window and door tools still reach it: in cm, and at least that many screen pixels. */
const HOST_REACH = { cm: 20, px: 18 }

export type GestureKind = Gesture['kind']

type PointerHandler = (e: KonvaEventObject<PointerEvent>) => void

export interface PlanInteractions {
  handlers: { onPointerDown: PointerHandler; onPointerMove: PointerHandler; onPointerUp: PointerHandler; onPointerCancel: PointerHandler }
  /** For the canvas container: a pointer that lost its capture without a pointerup ends its gesture. */
  onLostPointerCapture: (e: { pointerId: number }) => void
  /** For the canvas container: a piece dragged from the catalog, or a window or door about to be placed, is no longer over the plan. */
  onPointerLeave: () => void
  /** The gesture in progress, if any. */
  gesture: GestureKind | null
  /** The wall being drawn, if any. */
  draftWall: Wall | null
  /** The window or door that a press would place, with their tools. */
  ghostOpening: Opening | null
  cursor: string
}

/** What the pointer is over; null for the background. */
type Hit =
  | { kind: 'rotate-handle' }
  | { kind: 'wall-handle'; handle: WallHandle }
  | { kind: 'opening-handle'; end: OpeningEnd }
  | { kind: 'furniture' | 'wall' | 'opening'; id: string }
  | null

/** Scene id of the group of the given Konva name that holds `target`, if any. */
function groupId(target: Node, name: string, prefix: string): string | undefined {
  const id = target.findAncestor(`.${name}`, true)?.id()
  return id?.startsWith(prefix) ? id.slice(prefix.length) : undefined
}

function hitOf(target: Node): Hit {
  if (target.hasName(ROTATE_HANDLE)) return { kind: 'rotate-handle' }
  const handle = WALL_HANDLES.find((id) => target.hasName(WALL_HANDLE_NAMES[id]))
  if (handle) return { kind: 'wall-handle', handle }
  const end = OPENING_ENDS.find((id) => target.hasName(OPENING_HANDLE_NAMES[id]))
  if (end) return { kind: 'opening-handle', end }
  const instance = groupId(target, 'furniture', FURNITURE_ID_PREFIX)
  if (instance) return { kind: 'furniture', id: instance }
  const opening = groupId(target, 'opening', OPENING_ID_PREFIX)
  if (opening) return { kind: 'opening', id: opening }
  const wall = groupId(target, 'wall', WALL_ID_PREFIX)
  return wall ? { kind: 'wall', id: wall } : null
}

type Hover = NonNullable<Hit>['kind'] | null

/** The handles of a window or door have their own cursor, which follows its wall (see resizeCursor). */
const CURSORS: Record<Exclude<GestureKind, 'resize-opening'>, string> = {
  pan: 'grabbing',
  move: 'grabbing',
  rotate: 'alias',
  'draw-wall': 'crosshair',
  'move-wall': 'grabbing',
  'reshape-wall': 'move',
  'move-opening': 'grabbing',
}
const HOVER_CURSORS: Record<Exclude<NonNullable<Hover>, 'opening-handle'>, string> = {
  furniture: 'grab',
  wall: 'grab',
  opening: 'grab',
  'rotate-handle': 'alias',
  'wall-handle': 'move',
}

/** What stays within reach of the pointer while a building tool is active; the rest is built over. */
function isGrabbable(kind: NonNullable<Hit>['kind'], tool: Tool): boolean {
  if (tool === 'select' || kind === 'wall-handle' || kind === 'opening-handle') return true
  // A second opening in the place of the first one would be of no use.
  return OPENING_TOOL_TYPES[tool] !== undefined && kind === 'opening'
}

/** Aims a piece dragged from the catalog at the pointer (snapped unless Alt is held). False when no catalog drag is in progress. */
function aimCatalogDrop(evt: PointerEvent, viewport: Viewport): boolean {
  const ui = useUiStore.getState()
  if (!ui.catalogDrag) return false
  const layout = useLayoutStore.getState()
  const model = selectPlacementPreview(ui.catalogDrag.source)(layout)
  if (!model) return true
  const p = viewport.clientToWorld(evt.clientX, evt.clientY)
  const at = { x: round1(p.x), y: round1(p.y), rotation: 0 }
  ui.setCatalogDropTarget(evt.altKey ? { x: at.x, y: at.y } : snapInstance(at, model, roomSize(layout.scene.room), ui.gridSize))
  return true
}

/**
 * Where the end of a wall goes for a pointer at `p`: onto the end of another wall or the grid,
 * freely with Alt, or at a 45° angle from `origin` (the other end) with Shift; never out of the room.
 */
function aimWallEnd(evt: PointerEvent, p: Point, scale: number, { origin, wallId }: { origin?: Point; wallId?: string } = {}): Point {
  const grid = useUiStore.getState().gridSize
  const { room } = useLayoutStore.getState().scene
  if (evt.shiftKey && origin) return pointInRoom(constrain45(origin, p, grid), roomSize(room), origin)
  const anchors = wallEnds(room.walls, wallId)
  return pointInRoom(snapPoint(p, { grid, anchors, radius: WALL_END_RADIUS / scale, free: evt.altKey }), roomSize(room))
}

/** The wall that a drag from `a` to `b` would build now. */
function newWall(type: WallType, a: Point, b: Point): Wall {
  const { room } = useLayoutStore.getState().scene
  return drawWall(type, a, b, { ...roomSize(room), height: room.height })
}

/** Snapping of a window or door along its wall: to the grid, unless Alt is held. */
const alongGrid = (evt: PointerEvent) => (evt.altKey ? {} : { grid: useUiStore.getState().gridSize })

/** The window or door that a press at `p` would place in the closest wall, if one is within reach. */
function aimOpening(type: OpeningType, evt: PointerEvent, p: Point, scale: number): Opening | undefined {
  const { room } = useLayoutStore.getState().scene
  const nearest = nearestHost(room, p, Math.max(HOST_REACH.cm, HOST_REACH.px / scale))
  return nearest && createOpening(room, nearest.host, nearest.position, { type, ...alongGrid(evt) })
}

/** Places a window or a door in the wall closest to `p` and selects it. */
function placeOpening(type: OpeningType, evt: PointerEvent, p: Point, scale: number): void {
  const ui = useUiStore.getState()
  const aimed = aimOpening(type, evt, p, scale)
  const id = aimed && useLayoutStore.getState().addOpening(aimed.host, aimed.position, { type })
  if (id) ui.select({ kind: 'opening', id })
  else ui.showFlash(`Click a wall of the room or a full interior wall to place a ${type}.`)
}

/** A window or door of the scene and its wall. */
function hostedOpening(id: string): { opening: Opening; segment: HostSegment } | undefined {
  const layout = useLayoutStore.getState()
  const opening = selectOpening(id)(layout)
  const segment = opening && hostSegment(layout.scene.room, opening.host)
  return segment && { opening, segment }
}

const clearCatalogDrop = () => useUiStore.getState().setCatalogDropTarget(null)

/**
 * Turns pointer gestures on the plan into store actions: click to select, drag a piece of
 * furniture to move it (snapped to the grid and the walls, Alt to place it freely), drag the
 * rotation handle to turn it (15° steps, 90° with Shift, 1° with Alt), drag the background
 * to pan. Interior walls move the same way, and their handles move an end (45° angles with
 * Shift) or bend a curved one. Windows and doors slide along their wall, and their handles change their width.
 * With a wall tool, a drag draws a wall instead; with the window or door tool, a press places one.
 * A drag is one undo step (beginGesture on the first move, endGesture on release).
 * While a piece is dragged from the catalog, the pointer over the plan sets its drop target.
 */
export function usePlanInteractions(viewport: Viewport): PlanInteractions {
  const gestureRef = useRef<Gesture | null>(null)
  const [gesture, setGesture] = useState<GestureKind | null>(null)
  const [hover, setHover] = useState<Hover>(null)
  const [draft, setDraft] = useState<Wall | null>(null)
  const [ghost, setGhost] = useState<Opening | null>(null)
  const tool = useUiStore((s) => s.tool)
  const openingId = useUiStore((s) => (s.selection?.kind === 'opening' ? s.selection.id : undefined))
  const openingCursor = useLayoutStore((s) => {
    const segment = selectHostSegments(s).get(selectOpening(openingId)(s)?.host ?? '')
    return segment ? resizeCursor(segment) : 'default'
  })

  const start = (next: Gesture, e: KonvaEventObject<PointerEvent>) => {
    gestureRef.current = next
    setGesture(next.kind)
    // Keeps the pointer events coming to the canvas when the pointer leaves it mid-drag.
    if (e.evt.target instanceof Element) e.evt.target.setPointerCapture(e.evt.pointerId)
  }

  /** Ends the gesture driven by `pointerId`, closing its undo step if it moved something. */
  const finish = (pointerId: number) => {
    const g = gestureRef.current
    if (!g || pointerId !== g.pointerId) return
    gestureRef.current = null
    setGesture(null)
    setDraft(null)
    if ('moved' in g && g.moved) useLayoutStore.getState().endGesture()
  }

  /** Builds the wall just drawn, unless Escape or another tool cancelled it, or it is too short (a mere click). */
  const buildWall = ({ tool: drawnWith, wall }: Extract<Gesture, { kind: 'draw-wall' }>) => {
    const ui = useUiStore.getState()
    const id = ui.tool === drawnWith ? useLayoutStore.getState().addWall(wall.type, wall.a, wall.b) : undefined
    if (id) ui.select({ kind: 'wall', id })
  }

  // Unmounted mid-drag (e.g. switching to the 3D view with another finger): close the undo step,
  // or the store would ignore undo and stop saving.
  // A catalog drag must not drop onto a plan that is gone.
  useEffect(
    () => () => {
      finish(gestureRef.current?.pointerId ?? -1)
      clearCatalogDrop()
    },
    [],
  )

  const onPointerDown: PointerHandler = (e) => {
    const { evt } = e
    // The same pointer pressing again means its pointerup was lost: end that gesture first.
    finish(evt.pointerId)
    // One gesture at a time: a second finger must not take over a drag that began its undo step.
    if (gestureRef.current) return
    const origin = { pointerId: evt.pointerId, clientX: evt.clientX, clientY: evt.clientY }
    const ui = useUiStore.getState()
    const layout = useLayoutStore.getState()
    const hit = evt.button === 0 ? hitOf(e.target) : null
    setGhost(null)
    const p = viewport.clientToWorld(evt.clientX, evt.clientY)
    const wallType = WALL_TOOL_TYPES[ui.tool]
    const openingType = OPENING_TOOL_TYPES[ui.tool]
    if (hit?.kind === 'wall-handle' && ui.selection?.kind === 'wall') {
      start({ ...origin, kind: 'reshape-wall', id: ui.selection.id, handle: hit.handle, moved: false }, e)
    } else if (evt.button === 0 && wallType) {
      ui.select(null)
      const a = aimWallEnd(evt, [p.x, p.y], viewport.transform.scale)
      start({ ...origin, kind: 'draw-wall', tool: ui.tool, from: a, wall: newWall(wallType, a, a), drawn: false }, e)
    } else if (hit?.kind === 'opening-handle' && ui.selection?.kind === 'opening') {
      start({ ...origin, kind: 'resize-opening', id: ui.selection.id, end: hit.end, moved: false }, e)
    } else if (hit?.kind === 'opening') {
      const hosted = hostedOpening(hit.id)
      if (!hosted) return
      ui.select({ kind: 'opening', id: hit.id })
      const along = positionAlong(hosted.segment, [p.x, p.y]) - hosted.opening.position
      start({ ...origin, kind: 'move-opening', id: hit.id, along, moved: false }, e)
    } else if (evt.button === 0 && openingType) {
      placeOpening(openingType, evt, [p.x, p.y], viewport.transform.scale)
    } else if (hit?.kind === 'rotate-handle' && ui.selection?.kind === 'furniture') {
      start({ ...origin, kind: 'rotate', id: ui.selection.id, moved: false }, e)
    } else if (hit?.kind === 'furniture') {
      const instance = selectInstance(hit.id)(layout)
      if (!instance) return
      ui.select({ kind: 'furniture', id: instance.id })
      start({ ...origin, kind: 'move', id: instance.id, dx: p.x - instance.x, dy: p.y - instance.y, moved: false }, e)
    } else if (hit?.kind === 'wall') {
      const wall = selectWall(hit.id)(layout)
      if (!wall) return
      ui.select({ kind: 'wall', id: wall.id })
      start({ ...origin, kind: 'move-wall', id: wall.id, dx: p.x - wall.a[0], dy: p.y - wall.a[1], moved: false }, e)
    } else {
      if (evt.button === 0 && ui.selection) ui.select(null)
      start({ ...origin, kind: 'pan', start: viewport.view }, e)
    }
    evt.preventDefault()
  }

  const onPointerMove: PointerHandler = (e) => {
    const { evt } = e
    const g = gestureRef.current
    if (!g) {
      if (aimCatalogDrop(evt, viewport)) return
      const over = hitOf(e.target)?.kind ?? null
      setHover(over)
      const type = OPENING_TOOL_TYPES[tool]
      if (!type) return
      const p = viewport.clientToWorld(evt.clientX, evt.clientY)
      const aimed = over && isGrabbable(over, tool) ? undefined : aimOpening(type, evt, [p.x, p.y], viewport.transform.scale)
      setGhost(aimed ?? null)
      return
    }
    if (evt.pointerId !== g.pointerId) return
    if (g.kind === 'pan') {
      viewport.setView(panView(g.start, evt.clientX - g.clientX, evt.clientY - g.clientY, viewport.transform.scale))
      return
    }
    const layout = useLayoutStore.getState()
    const { scale } = viewport.transform
    const p = viewport.clientToWorld(evt.clientX, evt.clientY)
    const isClick = Math.hypot(evt.clientX - g.clientX, evt.clientY - g.clientY) < DRAG_THRESHOLD
    if (g.kind === 'draw-wall') {
      // A shaky click near the middle of a grid square would otherwise draw a wall one square long.
      if (!g.drawn && isClick) return
      g.drawn = true
      const b = aimWallEnd(evt, [p.x, p.y], scale, { origin: g.from })
      g.wall = { ...newWall(g.wall.type, g.from, b), id: g.wall.id }
      setDraft(g.wall)
      return
    }
    if (!g.moved) {
      if (isClick) return
      layout.beginGesture()
      g.moved = true
    }
    switch (g.kind) {
      case 'move':
        layout.moveInstance(g.id, p.x - g.dx, p.y - g.dy, evt.altKey ? {} : { grid: useUiStore.getState().gridSize })
        return
      case 'rotate': {
        const instance = selectInstance(g.id)(layout)
        if (!instance) return
        const target = rotationTowards(instance, [p.x, p.y], rotationStep({ shift: evt.shiftKey, alt: evt.altKey }))
        layout.rotateInstance(g.id, target - instance.rotation)
        return
      }
      case 'move-wall': {
        const a = aimWallEnd(evt, [p.x - g.dx, p.y - g.dy], scale, { wallId: g.id })
        layout.moveWall(g.id, a[0], a[1])
        return
      }
      case 'reshape-wall': {
        const wall = selectWall(g.id)(layout)
        if (!wall) return
        // The store refuses a wall that is too short: its end then stays where it was.
        if (g.handle === 'bulge') {
          const bent = { ...wall, bulge: bulgeTowards(wall, [p.x, p.y], evt.altKey) }
          layout.updateWall(g.id, { bulge: bulgeInRoom(bent, roomSize(layout.scene.room)) })
        } else {
          const aimed = aimWallEnd(evt, [p.x, p.y], scale, { origin: g.handle === 'a' ? wall.b : wall.a, wallId: g.id })
          layout.updateWall(g.id, { [g.handle]: reachableEnd(wall, g.handle, aimed, roomSize(layout.scene.room)) })
        }
        return
      }
      case 'move-opening': {
        const hosted = hostedOpening(g.id)
        if (hosted) layout.moveOpening(g.id, positionAlong(hosted.segment, [p.x, p.y]) - g.along, alongGrid(evt))
        return
      }
      case 'resize-opening': {
        const hosted = hostedOpening(g.id)
        if (hosted) layout.resizeOpening(g.id, g.end, positionAlong(hosted.segment, [p.x, p.y]), alongGrid(evt))
        return
      }
      default: {
        const unknown: never = g
        return unknown
      }
    }
  }

  const onPointerUp: PointerHandler = (e) => {
    const g = gestureRef.current
    finish(e.evt.pointerId)
    if (g?.kind === 'draw-wall' && g.pointerId === e.evt.pointerId) buildWall(g)
  }

  const idleCursor = tool === 'select' ? 'default' : 'crosshair'
  const cursorOver = (over: NonNullable<Hover>) => (over === 'opening-handle' ? openingCursor : HOVER_CURSORS[over])
  const hoverCursor = hover && isGrabbable(hover, tool) ? cursorOver(hover) : idleCursor
  const cursorDuring = (kind: GestureKind) => (kind === 'resize-opening' ? openingCursor : CURSORS[kind])
  return {
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: (e) => finish(e.evt.pointerId) },
    onLostPointerCapture: (e) => finish(e.pointerId),
    onPointerLeave: () => {
      clearCatalogDrop()
      setGhost(null)
    },
    gesture,
    // Escape goes back to the select tool, which gives up the wall being drawn.
    draftWall: draft && WALL_TOOL_TYPES[tool] === draft.type && wallLength(draft) >= 1 ? draft : null,
    ghostOpening: ghost && OPENING_TOOL_TYPES[tool] === ghost.type ? ghost : null,
    cursor: gesture ? cursorDuring(gesture) : hoverCursor,
  }
}

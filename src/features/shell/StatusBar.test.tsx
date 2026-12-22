import { act, render, screen } from '@testing-library/react'
import type { Scene } from '@/domain/scene'
import { useLayoutStore } from '@/store/layout-store'
import { useUiStore } from '@/store/ui-store'
import { StatusBar } from './StatusBar'

const initialLayout = useLayoutStore.getState()
const initialUi = useUiStore.getState()

/** A 400 × 300 room with two 100 × 50 boxes, apart and inside the walls. */
const testScene = (): Scene => ({
  version: 1,
  room: { id: 'r', name: 'Room', outline: [[0, 0], [400, 0], [400, 300], [0, 300]], height: 250, walls: [], openings: [] },
  models: [
    { id: 'box', name: 'Box', category: 'other', shape: 'box', size: [100, 50, 80], seatDepth: 90, returnSide: 'right', color: '#123456', link: '' },
  ],
  layouts: [
    {
      id: 'l',
      name: 'Current',
      instances: [
        { id: 'a', modelId: 'box', x: 100, y: 100, rotation: 0 },
        { id: 'b', modelId: 'box', x: 300, y: 200, rotation: 0 },
      ],
    },
  ],
  currentLayout: 'l',
})

beforeEach(() => {
  localStorage.clear()
  useLayoutStore.setState({ ...initialLayout, scene: testScene() }, true)
  useUiStore.setState(initialUi, true)
})

afterEach(() => vi.useRealTimers())

describe('StatusBar', () => {
  it('counts the placed furniture, the conflicts and the free floor', () => {
    render(<StatusBar />)
    expect(screen.getByText(/placed/)).toHaveTextContent('2 pieces placed')
    expect(screen.getByText(/in conflict/)).toHaveTextContent('0 in conflict')
    expect(screen.getByText(/Free floor/)).toHaveTextContent('Free floor ≈ 11 m² of 12 m²')
    expect(screen.queryByText(/interior wall/)).not.toBeInTheDocument()
  })

  it('flags conflicts and shows the walls, windows and doors once there are some', () => {
    const scene = testScene()
    const [first, ...others] = scene.layouts[0].instances
    useLayoutStore.setState({
      scene: {
        ...scene,
        room: {
          ...scene.room,
          walls: [{ id: 'w', type: 'full', a: [0, 100], b: [100, 100], thickness: 10, height: 250, bulge: 0 }],
          openings: [
            { id: 'o', type: 'window', host: 'e0', position: 100, width: 80, height: 120, sill: 90 },
            { id: 'd', type: 'door', host: 'e1', position: 100, width: 83, height: 204, sill: 0, hinge: 'start', swing: 'left' },
          ],
        },
        layouts: [{ ...scene.layouts[0], instances: [{ ...first, x: -100 }, ...others] }],
      },
    })
    render(<StatusBar />)
    expect(screen.getByText(/in conflict/)).toHaveTextContent('1 in conflict')
    expect(screen.getByText(/interior wall/)).toHaveTextContent('1 interior wall')
    expect(screen.getByText(/window/)).toHaveTextContent('1 window')
    expect(screen.getByText(/door/)).toHaveTextContent('1 door')
  })

  it('says "piece" for a single one', () => {
    const scene = testScene()
    useLayoutStore.setState({ scene: { ...scene, layouts: [{ ...scene.layouts[0], instances: scene.layouts[0].instances.slice(1) }] } })
    render(<StatusBar />)
    expect(screen.getByText(/placed/)).toHaveTextContent('1 piece placed')
  })

  it('shows a flash message for five seconds', () => {
    vi.useFakeTimers()
    render(<StatusBar />)
    act(() => useUiStore.getState().showFlash('Too big'))
    expect(screen.getByRole('status')).toHaveTextContent('Too big')
    act(() => vi.advanceTimersByTime(4900))
    expect(screen.getByRole('status')).toHaveTextContent('Too big')
    act(() => vi.advanceTimersByTime(100))
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })
})

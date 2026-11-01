import { useCallback, useEffect, useLayoutEffect, useRef, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'

const PAD = 20
const MIN_K = 0.2
const MAX_K = 2.5
const DRAG_PX = 4
const KEY_PAN = 60
const KEY_ZOOM = 1.25

type View = { k: number; x: number; y: number }
type Size = { width: number; height: number }
export type Area = { x: number; y: number; w: number; h: number }

/**
 * Pan and zoom for the tree, written straight to the world's transform so a drag never re-renders the tree. Until the
 * person pans or zooms, the view fits the tree as it grows (all of it, its width, or on a phone its height with the
 * first columns in view); `Fit` hands it back.
 * Drag or one finger pans, two fingers or Ctrl and the wheel zoom, the wheel pans until the tree's edge and then
 * scrolls the page.
 */
export function useViewport(size: Size, fill: 'contain' | 'width' | 'height', view0: string) {
  const frame = useRef<HTMLDivElement>(null)
  const world = useRef<HTMLDivElement>(null)
  const view = useRef<View>({ k: 1, x: 0, y: 0 })
  const moved = useRef(false)
  const pointing = useRef(false)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const drag = useRef({ distance: 0, swallowClick: false })
  const sizeRef = useRef(size)
  useLayoutEffect(() => {
    sizeRef.current = size
  })

  const frameSize = useCallback(() => ({ vw: frame.current?.clientWidth ?? 0, vh: frame.current?.clientHeight ?? 0 }), [frame])

  const clamp = useCallback((v: View): View => {
    const { vw, vh } = frameSize()
    const w = sizeRef.current.width * v.k
    const h = sizeRef.current.height * v.k
    const range = (span: number, room: number) => (span + 2 * PAD <= room ? [PAD, room - span - PAD] : [room - span - PAD, PAD])
    const [x0, x1] = range(w, vw)
    const [y0, y1] = range(h, vh)
    return { k: v.k, x: Math.min(Math.max(v.x, Math.min(x0, x1)), Math.max(x0, x1)), y: Math.min(Math.max(v.y, Math.min(y0, y1)), Math.max(y0, y1)) }
  }, [frameSize])

  const apply = useCallback((v: View) => {
    view.current = clamp(v)
    const { k, x, y } = view.current
    if (world.current) world.current.style.transform = `translate(${x}px, ${y}px) scale(${k})`
  }, [clamp, world])

  const fit = useCallback(() => {
    const { vw, vh } = frameSize()
    const { width, height } = sizeRef.current
    if (vw === 0 || width === 0) return
    const byWidth = (vw - 2 * PAD) / width
    const byHeight = (vh - 2 * PAD) / height
    const k = Math.min(1, fill === 'contain' ? Math.min(byWidth, byHeight) : fill === 'height' ? Math.max(byWidth, byHeight) : byWidth)
    const h = height * k
    moved.current = false
    apply({ k, x: fill === 'height' ? PAD : (vw - width * k) / 2, y: fill === 'contain' && h + 2 * PAD < vh ? (vh - h) / 2 : PAD })
  }, [apply, fill, frameSize])

  const zoom = useCallback((factor: number, at?: { x: number; y: number }) => {
    const { vw, vh } = frameSize()
    const v = view.current
    const k = Math.min(MAX_K, Math.max(MIN_K, v.k * factor))
    const p = at ?? { x: vw / 2, y: vh / 2 }
    moved.current = true
    apply({ k, x: p.x - ((p.x - v.x) * k) / v.k, y: p.y - ((p.y - v.y) * k) / v.k })
  }, [apply, frameSize])

  const pan = useCallback((dx: number, dy: number) => {
    moved.current = true
    apply({ ...view.current, x: view.current.x + dx, y: view.current.y + dy })
  }, [apply])

  /**
   * Brings an area of the tree into view, as when a node gets keyboard focus or a new step lands below the fold. Following
   * new steps stops once the person moves the view, and waits while they point into it, so a node never slides from
   * under the pointer.
   */
  const reveal = useCallback((area: Area, onlyIfFollowing = false) => {
    if (onlyIfFollowing && (moved.current || pointing.current)) return
    const { vw, vh } = frameSize()
    const { k, x, y } = view.current
    const left = area.x * k + x
    const top = area.y * k + y
    const dx = left < PAD ? PAD - left : left + area.w * k > vw - PAD ? vw - PAD - (left + area.w * k) : 0
    const dy = top < PAD ? PAD - top : top + area.h * k > vh - PAD ? vh - PAD - (top + area.h * k) : 0
    if (dx !== 0 || dy !== 0) apply({ k, x: x + dx, y: y + dy })
  }, [apply, frameSize])

  // Another view of the tree (all agents, or one) starts fitted again.
  useEffect(() => {
    moved.current = false
  }, [view0])

  useEffect(() => {
    if (moved.current) apply(view.current)
    else fit()
  }, [size.width, size.height, fit, apply, view0])

  useEffect(() => {
    const el = frame.current
    if (!el) return
    const resize = new ResizeObserver(() => (moved.current ? apply(view.current) : fit()))
    resize.observe(el)
    function wheel(e: WheelEvent) {
      const box = el!.getBoundingClientRect()
      if (e.ctrlKey) {
        e.preventDefault()
        zoom(Math.exp(-e.deltaY * 0.01), { x: e.clientX - box.left, y: e.clientY - box.top })
        return
      }
      const before = view.current
      apply({ ...before, x: before.x - e.deltaX, y: before.y - e.deltaY })
      if (view.current.x !== before.x || view.current.y !== before.y) {
        moved.current = true
        e.preventDefault()
      }
    }
    // Focus moving to a node scrolls even an overflow-hidden frame; the transform does the moving instead.
    const unscroll = () => {
      el.scrollTop = 0
      el.scrollLeft = 0
    }
    el.addEventListener('wheel', wheel, { passive: false })
    el.addEventListener('scroll', unscroll)
    return () => {
      resize.disconnect()
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('scroll', unscroll)
    }
  }, [frame, apply, fit, zoom])

  const handlers = {
    onPointerEnter() {
      pointing.current = true
    },
    onPointerLeave() {
      pointing.current = false
    },
    onPointerDown(e: PointerEvent<HTMLDivElement>) {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pointers.current.size === 1) drag.current = { distance: 0, swallowClick: false }
    },
    onPointerMove(e: PointerEvent<HTMLDivElement>) {
      const last = pointers.current.get(e.pointerId)
      if (!last) return
      const now = { x: e.clientX, y: e.clientY }
      if (pointers.current.size === 2) {
        const [a, b] = [...pointers.current.entries()]
        const other = a[0] === e.pointerId ? b[1] : a[1]
        const before = Math.hypot(last.x - other.x, last.y - other.y)
        const after = Math.hypot(now.x - other.x, now.y - other.y)
        const box = frame.current!.getBoundingClientRect()
        if (before > 0) zoom(after / before, { x: (now.x + other.x) / 2 - box.left, y: (now.y + other.y) / 2 - box.top })
        drag.current.swallowClick = true
      } else {
        drag.current.distance += Math.hypot(now.x - last.x, now.y - last.y)
        if (drag.current.distance > DRAG_PX) {
          if (!drag.current.swallowClick) frame.current?.setPointerCapture(e.pointerId)
          drag.current.swallowClick = true
          pan(now.x - last.x, now.y - last.y)
        }
      }
      pointers.current.set(e.pointerId, now)
    },
    onPointerUp(e: PointerEvent<HTMLDivElement>) {
      pointers.current.delete(e.pointerId)
    },
    onPointerCancel(e: PointerEvent<HTMLDivElement>) {
      pointers.current.delete(e.pointerId)
    },
    onClickCapture(e: MouseEvent<HTMLDivElement>) {
      if (!drag.current.swallowClick) return
      drag.current.swallowClick = false
      e.stopPropagation()
      e.preventDefault()
    },
    onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
      if (e.target !== e.currentTarget) return
      const keys: Record<string, () => void> = {
        '+': () => zoom(KEY_ZOOM),
        '=': () => zoom(KEY_ZOOM),
        '-': () => zoom(1 / KEY_ZOOM),
        '0': fit,
        ArrowLeft: () => pan(KEY_PAN, 0),
        ArrowRight: () => pan(-KEY_PAN, 0),
        ArrowUp: () => pan(0, KEY_PAN),
        ArrowDown: () => pan(0, -KEY_PAN),
      }
      const run = keys[e.key]
      if (!run) return
      e.preventDefault()
      run()
    },
  }

  return { frame, world, handlers, fit, zoom, reveal }
}

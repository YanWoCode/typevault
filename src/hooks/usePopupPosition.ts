import { useState, useEffect, useRef, useCallback, type RefObject } from 'react'
import { calculatePopupPosition, getViewport, type Position, type AnchorPosition, type AlignMode } from '../utils'

interface UsePopupPositionOptions {
  /** 弹出面板的 ref */
  popupRef: RefObject<HTMLElement | null>
  /** 锚点元素的 ref (触发元素) */
  anchorRef?: RefObject<HTMLElement | null>
  /** 锚点元素边界 (如果提供了 anchorRef 则会自动获取，也可以直接提供) */
  anchorRect?: { left: number; right: number; top: number; bottom: number; width: number; height: number }
  /** 鼠标位置 (用于右键菜单) */
  cursorPosition?: Position
  /** 期望的弹出位置，默认 'bottom' */
  position?: AnchorPosition
  /** 对齐方式，默认 'start' */
  align?: AlignMode
  /** 与锚点的间距，默认 4 */
  gap?: number
  /** 边缘留白，默认 8 */
  edgePadding?: number
  /** 是否启用，默认 true */
  enabled?: boolean
}

interface UsePopupPositionResult extends Position {
  /** 实际使用的弹出位置 */
  actualPosition: AnchorPosition
  /** 实际使用的对齐方式 */
  actualAlign: AlignMode
  /** 强制重新计算位置 */
  recalculate: () => void
}

/**
 * 自动调整弹出面板位置的 hook
 * 检测视口边界，自动调整弹出方向
 * 
 * @example
 * // 下拉菜单
 * const triggerRef = useRef<HTMLButtonElement>(null)
 * const dropdownRef = useRef<HTMLDivElement>(null)
 * const position = usePopupPosition({ popupRef: dropdownRef, anchorRef: triggerRef })
 * 
 * @example
 * // 右键菜单
 * const menuRef = useRef<HTMLDivElement>(null)
 * const position = usePopupPosition({ 
 *   popupRef: menuRef, 
 *   cursorPosition: { x: e.clientX, y: e.clientY },
 *   position: 'cursor'
 * })
 */
export function usePopupPosition(options: UsePopupPositionOptions): UsePopupPositionResult {
  const {
    popupRef,
    anchorRef,
    anchorRect: providedAnchorRect,
    cursorPosition,
    position = 'bottom',
    align = 'start',
    gap = 4,
    edgePadding = 8,
    enabled = true,
  } = options

  const [result, setResult] = useState<UsePopupPositionResult>({
    x: 0,
    y: 0,
    actualPosition: position,
    actualAlign: align,
    recalculate: () => {},
  })

  // 使用 ref 来避免依赖频繁变化
  const optionsRef = useRef({ position, align, gap, edgePadding, cursorPosition, providedAnchorRect })
  optionsRef.current = { position, align, gap, edgePadding, cursorPosition, providedAnchorRect }

  const calculate = useCallback(() => {
    if (!enabled || !popupRef.current) return

    const popupEl = popupRef.current
    const popupRect = popupEl.getBoundingClientRect()
    const viewport = getViewport()

    // 获取锚点位置
    let anchorRect = optionsRef.current.providedAnchorRect
    if (!anchorRect && anchorRef?.current) {
      anchorRect = anchorRef.current.getBoundingClientRect()
    }

    const calculated = calculatePopupPosition({
      popupSize: { width: popupRect.width, height: popupRect.height },
      anchorRect,
      cursorPosition: optionsRef.current.cursorPosition,
      position: optionsRef.current.position,
      align: optionsRef.current.align,
      gap: optionsRef.current.gap,
      edgePadding: optionsRef.current.edgePadding,
      viewport,
    })

    setResult(prev => ({
      x: calculated.x,
      y: calculated.y,
      actualPosition: calculated.actualPosition,
      actualAlign: calculated.actualAlign,
      recalculate: prev.recalculate,
    }))
  }, [enabled, popupRef, anchorRef])

  // 创建稳定的 recalculate 函数
  const recalculateRef = useRef<() => void>(() => {})
  recalculateRef.current = calculate

  // 初始化时设置 recalculate
  useEffect(() => {
    setResult(prev => ({ ...prev, recalculate: () => recalculateRef.current() }))
  }, [])

  // 当弹出面板显示时计算位置
  useEffect(() => {
    if (!enabled) return

    // 使用 ResizeObserver 监听弹出面板尺寸变化
    const popupEl = popupRef.current
    if (!popupEl) return

    // 立即计算一次
    calculate()

    // 使用 requestAnimationFrame 确保在渲染后计算
    const rafId = requestAnimationFrame(calculate)

    // 监听窗口大小变化
    const handleResize = () => calculate()
    window.addEventListener('resize', handleResize)
    window.addEventListener('scroll', handleResize, true)

    // 使用 ResizeObserver 监听弹出面板内容变化
    let resizeObserver: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        calculate()
      })
      resizeObserver.observe(popupEl)
    }

    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('scroll', handleResize, true)
      resizeObserver?.disconnect()
    }
  }, [enabled, calculate, popupRef])

  // 当鼠标位置或锚点元素变化时重新计算
  useEffect(() => {
    if (enabled) {
      calculate()
    }
  }, [enabled, calculate, cursorPosition?.x, cursorPosition?.y, anchorRef?.current])

  return result
}

/**
 * 简化版：用于右键菜单
 */
export function useContextMenuPosition(
  popupRef: RefObject<HTMLElement | null>,
  cursorPosition: Position | null,
  options?: { edgePadding?: number; enabled?: boolean }
): Position {
  const result = usePopupPosition({
    popupRef,
    cursorPosition: cursorPosition || undefined,
    position: 'cursor',
    edgePadding: options?.edgePadding,
    enabled: options?.enabled ?? !!cursorPosition,
  })

  return { x: result.x, y: result.y }
}

/**
 * 简化版：用于下拉菜单
 */
export function useDropdownPosition(
  popupRef: RefObject<HTMLElement | null>,
  anchorRef: RefObject<HTMLElement | null>,
  options?: {
    position?: 'bottom' | 'top'
    align?: AlignMode
    gap?: number
    edgePadding?: number
    enabled?: boolean
  }
): Position {
  const result = usePopupPosition({
    popupRef,
    anchorRef,
    position: options?.position || 'bottom',
    align: options?.align,
    gap: options?.gap,
    edgePadding: options?.edgePadding,
    enabled: options?.enabled,
  })

  return { x: result.x, y: result.y }
}
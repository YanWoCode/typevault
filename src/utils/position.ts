/**
 * 弹出面板智能定位工具
 * 自动检测视口边界，调整弹出方向和位置
 */

export interface Position {
  x: number
  y: number
}

export interface PopupSize {
  width: number
  height: number
}

export interface ViewportInfo {
  width: number
  height: number
  scrollX: number
  scrollY: number
}

export type AnchorPosition = 'bottom' | 'top' | 'left' | 'right' | 'cursor'
export type AlignMode = 'start' | 'center' | 'end'

export interface CalculatePositionOptions {
  /** 弹出面板尺寸 */
  popupSize: PopupSize
  /** 锚点元素边界 (触发元素的 getBoundingClientRect) */
  anchorRect?: DOMRect | { left: number; right: number; top: number; bottom: number; width: number; height: number }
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
  /** 视口信息 (可选，默认自动获取) */
  viewport?: ViewportInfo
}

export interface CalculatedPosition extends Position {
  /** 实际使用的弹出位置 (可能因空间不足而翻转) */
  actualPosition: AnchorPosition
  /** 实际使用的对齐方式 */
  actualAlign: AlignMode
}

/**
 * 获取当前视口信息
 */
export function getViewport(): ViewportInfo {
  return {
    width: window.innerWidth,
    height: window.innerHeight,
    scrollX: window.scrollX,
    scrollY: window.scrollY,
  }
}

/**
 * 智能计算弹出面板位置
 * 
 * @example
 * // 下拉菜单 (从按钮下方弹出)
 * calculatePopupPosition({
 *   popupSize: { width: 200, height: 150 },
 *   anchorRect: button.getBoundingClientRect(),
 *   position: 'bottom',
 *   align: 'start'
 * })
 * 
 * @example
 * // 右键菜单 (从鼠标位置弹出)
 * calculatePopupPosition({
 *   popupSize: { width: 160, height: 120 },
 *   cursorPosition: { x: e.clientX, y: e.clientY },
 *   position: 'cursor'
 * })
 * 
 * @example
 * // 侧边弹出 (从按钮右侧弹出)
 * calculatePopupPosition({
 *   popupSize: { width: 200, height: 300 },
 *   anchorRect: button.getBoundingClientRect(),
 *   position: 'right',
 *   align: 'start'
 * })
 */
export function calculatePopupPosition(options: CalculatePositionOptions): CalculatedPosition {
  const {
    popupSize,
    anchorRect,
    cursorPosition,
    position = 'bottom',
    align = 'start',
    gap = 4,
    edgePadding = 8,
    viewport = getViewport(),
  } = options

  const { width: popupWidth, height: popupHeight } = popupSize
  const { width: viewportWidth, height: viewportHeight } = viewport

  let x: number
  let y: number
  let actualPosition = position
  let actualAlign = align

  // 1. 计算初始位置
  if (position === 'cursor' && cursorPosition) {
    // 右键菜单模式：从鼠标位置弹出
    x = cursorPosition.x
    y = cursorPosition.y
    // 默认向右下角展开，空间不足时调整
    actualPosition = 'bottom'
  } else if (anchorRect) {
    // 锚点模式：从元素边界弹出
    switch (position) {
      case 'bottom':
        x = align === 'start' ? anchorRect.left :
            align === 'end' ? anchorRect.right - popupWidth :
            anchorRect.left + (anchorRect.width - popupWidth) / 2
        y = anchorRect.bottom + gap
        break
      case 'top':
        x = align === 'start' ? anchorRect.left :
            align === 'end' ? anchorRect.right - popupWidth :
            anchorRect.left + (anchorRect.width - popupWidth) / 2
        y = anchorRect.top - popupHeight - gap
        break
      case 'left':
        x = anchorRect.left - popupWidth - gap
        y = align === 'start' ? anchorRect.top :
            align === 'end' ? anchorRect.bottom - popupHeight :
            anchorRect.top + (anchorRect.height - popupHeight) / 2
        break
      case 'right':
        x = anchorRect.right + gap
        y = align === 'start' ? anchorRect.top :
            align === 'end' ? anchorRect.bottom - popupHeight :
            anchorRect.top + (anchorRect.height - popupHeight) / 2
        break
      default:
        x = anchorRect.left
        y = anchorRect.bottom + gap
    }
  } else {
    // 没有锚点和鼠标位置，返回默认值
    return { x: edgePadding, y: edgePadding, actualPosition: 'bottom', actualAlign: 'start' }
  }

  // 2. 检测边界并翻转位置
  const rightEdge = viewportWidth - edgePadding
  const bottomEdge = viewportHeight - edgePadding

  // 水平方向检测
  if (position === 'bottom' || position === 'top') {
    // 检测右侧是否超出
    if (x + popupWidth > rightEdge) {
      // 尝试右对齐
      if (anchorRect) {
        const rightAlignedX = anchorRect.right - popupWidth
        if (rightAlignedX >= edgePadding) {
          x = rightAlignedX
          actualAlign = 'end'
        } else {
          // 完全放不下，居中或靠左
          x = Math.max(edgePadding, rightEdge - popupWidth)
        }
      } else {
        x = Math.max(edgePadding, rightEdge - popupWidth)
      }
    }
    // 检测左侧是否超出
    if (x < edgePadding) {
      x = edgePadding
    }
  }

  // 垂直方向检测 (bottom/top 模式)
  if (position === 'bottom') {
    if (y + popupHeight > bottomEdge) {
      // 下方空间不足，尝试翻转到上方
      if (anchorRect && anchorRect.top - popupHeight - gap >= edgePadding) {
        y = anchorRect.top - popupHeight - gap
        actualPosition = 'top'
      } else {
        y = Math.max(edgePadding, bottomEdge - popupHeight)
      }
    }
  } else if (position === 'top') {
    if (y < edgePadding) {
      // 上方空间不足，尝试翻转到下方
      if (anchorRect && anchorRect.bottom + gap + popupHeight <= bottomEdge) {
        y = anchorRect.bottom + gap
        actualPosition = 'bottom'
      } else {
        y = edgePadding
      }
    }
  }

  // 侧边弹出检测 (left/right 模式)
  if (position === 'right') {
    if (x + popupWidth > rightEdge) {
      // 右侧空间不足，尝试翻转到左侧
      if (anchorRect && anchorRect.left - popupWidth - gap >= edgePadding) {
        x = anchorRect.left - popupWidth - gap
        actualPosition = 'left'
      } else {
        x = Math.max(edgePadding, rightEdge - popupWidth)
      }
    }
    // 垂直方向调整
    if (y + popupHeight > bottomEdge) {
      y = Math.max(edgePadding, bottomEdge - popupHeight)
    }
    if (y < edgePadding) {
      y = edgePadding
    }
  } else if (position === 'left') {
    if (x < edgePadding) {
      // 左侧空间不足，尝试翻转到右侧
      if (anchorRect && anchorRect.right + gap + popupWidth <= rightEdge) {
        x = anchorRect.right + gap
        actualPosition = 'right'
      } else {
        x = edgePadding
      }
    }
    // 垂直方向调整
    if (y + popupHeight > bottomEdge) {
      y = Math.max(edgePadding, bottomEdge - popupHeight)
    }
    if (y < edgePadding) {
      y = edgePadding
    }
  }

  // 右键菜单模式 (cursor)
  if (position === 'cursor') {
    // 水平：优先右侧，空间不足则左侧
    if (x + popupWidth > rightEdge) {
      x = x - popupWidth
      if (x < edgePadding) {
        x = edgePadding
      }
    }
    // 垂直：优先下方，空间不足则向上调整
    if (y + popupHeight > bottomEdge) {
      y = Math.max(edgePadding, bottomEdge - popupHeight)
    }
    if (y < edgePadding) {
      y = edgePadding
    }
  }

  return { x, y, actualPosition, actualAlign }
}

/**
 * 简化版：从 DOM 元素计算弹出位置
 * 适用于大多数下拉菜单场景
 */
export function calculateDropdownPosition(
  triggerEl: HTMLElement,
  popupEl: HTMLElement,
  options?: {
    position?: 'bottom' | 'top'
    align?: AlignMode
    gap?: number
    edgePadding?: number
  }
): Position {
  const triggerRect = triggerEl.getBoundingClientRect()
  const popupRect = popupEl.getBoundingClientRect()
  
  const result = calculatePopupPosition({
    popupSize: { width: popupRect.width, height: popupRect.height },
    anchorRect: triggerRect,
    position: options?.position || 'bottom',
    align: options?.align || 'start',
    gap: options?.gap ?? 4,
    edgePadding: options?.edgePadding ?? 8,
  })
  
  return { x: result.x, y: result.y }
}

/**
 * 简化版：从鼠标事件计算右键菜单位置
 */
export function calculateContextMenuPosition(
  event: { clientX: number; clientY: number },
  popupSize: PopupSize,
  options?: { edgePadding?: number }
): Position {
  const result = calculatePopupPosition({
    popupSize,
    cursorPosition: { x: event.clientX, y: event.clientY },
    position: 'cursor',
    edgePadding: options?.edgePadding ?? 8,
  })
  
  return { x: result.x, y: result.y }
}

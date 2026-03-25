/**
 * ContextMenu 组件 - 右键菜单
 * 使用统一的智能定位 hook
 */

import { useRef, useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useContextMenuPosition } from '../../hooks'

export interface ContextMenuItem {
  label: string
  icon?: ReactNode
  active?: boolean
  danger?: boolean
  disabled?: boolean
  divider?: boolean
  onClick?: () => void
}

interface ContextMenuProps {
  x: number
  y: number
  items: ContextMenuItem[]
  onClose: () => void
}

function ContextMenu({ x, y, items, onClose }: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null)
  
  // 使用统一的智能定位 hook
  const position = useContextMenuPosition(
    menuRef,
    { x, y },
    { edgePadding: 8 }
  )

  // 点击外部关闭
  useEffect(() => {
    if (!menuRef.current) return

    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose()
      }
    }

    // 延迟添加事件监听，避免立即触发
    const timer = setTimeout(() => {
      document.addEventListener('mousedown', handleClick)
    }, 0)

    return () => {
      clearTimeout(timer)
      document.removeEventListener('mousedown', handleClick)
    }
  }, [onClose])

  // ESC 关闭
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return createPortal(
    <div
      ref={menuRef}
      className="context-menu"
      style={{ left: position.x, top: position.y }}
    >
      {items.map((item, index) => {
        if (item.divider) {
          return <div key={`divider-${index}`} className="menu-divider" />
        }
        return (
          <div
            key={index}
            className={`menu-item ${item.active ? 'active' : ''} ${item.disabled ? 'disabled' : ''} ${item.danger ? 'danger' : ''}`}
            onClick={() => !item.disabled && item.onClick?.()}
          >
            {item.icon && <span className="menu-icon">{item.icon}</span>}
            {item.label}
          </div>
        )
      })}
    </div>,
    document.body
  )
}

export default ContextMenu
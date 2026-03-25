/**
 * Dialog 组件 - 对话框
 * 使用 Portal 渲染到 body 层
 */

import { useEffect, useRef } from 'react'
import Portal from '../common/Portal'
import { CloseIcon } from '../ui/Icons'

interface DialogProps {
  open: boolean
  title: string
  children: React.ReactNode
  footer?: React.ReactNode
  onClose: () => void
  width?: number
}

function Dialog({ open, title, children, footer, onClose, width }: DialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null)

  // ESC 关闭
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) {
        onClose()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  // 点击遮罩关闭
  const handleOverlayClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onClose()
    }
  }

  if (!open) return null

  return (
    <Portal>
      <div className="dialog-overlay" onClick={handleOverlayClick}>
        <div
          ref={dialogRef}
          className="dialog"
          style={width ? { width } : undefined}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="dialog-header">
            <span className="dialog-title">{title}</span>
            <button className="dialog-close" onClick={onClose}><CloseIcon /></button>
          </div>
          <div className="dialog-content">
            {children}
          </div>
          {footer && <div className="dialog-footer">{footer}</div>}
        </div>
      </div>
    </Portal>
  )
}

export default Dialog

/**
 * PreviewSizeControl 组件 - 预览文字 + 字号选择
 * 可复用于顶部工具栏和底部栏
 */

import { useState, useRef } from 'react'

// 预设字号
const PRESET_SIZES = [12, 16, 24, 32, 48, 64, 80, 100]

interface PreviewSizeControlProps {
  previewText: string
  onPreviewChange: (value: string) => void
  fontSize: number
  onFontSizeChange: (value: number) => void
  showDivider?: boolean
  dropup?: boolean  // 向上弹出
}

function PreviewSizeControl({
  previewText,
  onPreviewChange,
  fontSize,
  onFontSizeChange,
  showDivider = true,
  dropup = false,
}: PreviewSizeControlProps) {
  const [showSizePanel, setShowSizePanel] = useState(false)
  const [isEditingSize, setIsEditingSize] = useState(false)
  const [tempSizeInput, setTempSizeInput] = useState(String(fontSize))
  const popupTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const sizeRef = useRef<HTMLDivElement>(null)

  const handleSizeDoubleClick = () => {
    setIsEditingSize(true)
    setTempSizeInput(String(fontSize))
  }

  const handleSizeKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      const newSize = parseInt(tempSizeInput, 10)
      if (newSize >= 12 && newSize <= 120) {
        onFontSizeChange(newSize)
      }
      setIsEditingSize(false)
    } else if (e.key === 'Escape') {
      setTempSizeInput(String(fontSize))
      setIsEditingSize(false)
    }
  }

  const handleSizeBlur = () => {
    const newSize = parseInt(tempSizeInput, 10)
    if (newSize >= 12 && newSize <= 120) {
      onFontSizeChange(newSize)
    } else {
      setTempSizeInput(String(fontSize))
    }
    setIsEditingSize(false)
  }

  return (
    <div className="toolbar-preview-group">
      <div className="toolbar-preview-input-wrapper">
        <textarea
          className="toolbar-preview-input"
          placeholder="预览文字"
          value={previewText}
          onChange={e => onPreviewChange(e.currentTarget.value)}
          rows={2}
        />
      </div>
      {showDivider && <div className="toolbar-divider"></div>}
      <div className="toolbar-size-wrapper" ref={sizeRef}>
        {isEditingSize ? (
          <input 
            className="toolbar-size-input" 
            type="number" 
            min="12" 
            max="120" 
            value={tempSizeInput}
            onChange={e => setTempSizeInput(e.currentTarget.value)}
            onKeyDown={handleSizeKeyDown}
            onBlur={handleSizeBlur}
            autoFocus
          />
        ) : (
          <div 
            className="toolbar-size-display"
            onMouseEnter={() => {
              if (popupTimeoutRef.current) clearTimeout(popupTimeoutRef.current)
              setShowSizePanel(true)
            }}
            onMouseLeave={() => {
              popupTimeoutRef.current = setTimeout(() => setShowSizePanel(false), 100)
            }}
            onDoubleClick={handleSizeDoubleClick}
          >
            {fontSize}
          </div>
        )}
        {showSizePanel && (
          <div 
            className={`popup toolbar-size-dropdown${dropup ? ' dropup' : ''}`}
            onMouseEnter={() => {
              if (popupTimeoutRef.current) clearTimeout(popupTimeoutRef.current)
            }}
            onMouseLeave={() => {
              popupTimeoutRef.current = setTimeout(() => setShowSizePanel(false), 100)
            }}
          >
            {PRESET_SIZES.map(size => (
              <div 
                key={size}
                className={`toolbar-size-option${fontSize === size ? ' active' : ''}`}
                onClick={(e) => {
                  e.stopPropagation()
                  onFontSizeChange(size)
                  setTempSizeInput(String(size))
                  setShowSizePanel(false)
                }}
              >
                {size}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default PreviewSizeControl

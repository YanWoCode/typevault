import React, { useEffect, useRef } from 'react'
import type { DisabledFontInfo } from '../types/font'
import { convertFileSrc } from '@tauri-apps/api/core'

interface DisabledFontListProps {
  disabledFonts: DisabledFontInfo[]
  previewText: string
  fontSize: number
  onEnable: (path: string) => void
}

const DisabledFontList: React.FC<DisabledFontListProps> = ({
  disabledFonts,
  previewText,
  fontSize,
  onEnable
}) => {
  const styleRef = useRef<HTMLStyleElement | null>(null)

  // 动态创建 @font-face 规则
  useEffect(() => {
    if (!styleRef.current) {
      styleRef.current = document.createElement('style')
      styleRef.current.id = 'disabled-fonts-style'
      document.head.appendChild(styleRef.current)
    }

    const fontFaces = disabledFonts.map((font, index) => {
      const fontUrl = convertFileSrc(font.path)
      const fontFamily = `DisabledFont_${index}_${font.file_name.replace(/[^a-zA-Z0-9]/g, '_')}`
      return `@font-face {
        font-family: '${fontFamily}';
        src: url('${fontUrl}');
      }`
    }).join('\n')

    styleRef.current.textContent = fontFaces

    return () => {
      if (styleRef.current) {
        styleRef.current.textContent = ''
      }
    }
  }, [disabledFonts])

  const getFontFamily = (font: DisabledFontInfo, index: number) => {
    return `DisabledFont_${index}_${font.file_name.replace(/[^a-zA-Z0-9]/g, '_')}`
  }

  if (disabledFonts.length === 0) {
    return <div className="empty-state">没有已禁用的字体</div>
  }

  return (
    <div className="font-grid layout-flex">
      {disabledFonts.map((font, index) => (
        <div key={font.path} className="font-card-simple">
          <div 
            className="card-preview"
            style={{ 
              fontFamily: `"${getFontFamily(font, index)}"`,
              fontSize: `${fontSize}px`
            }}
          >
            {previewText || 'TypeVault 字匣'}
          </div>
          <div className="card-meta">
            <div className="card-meta-left">
              <span className="family-name">{font.family_zh || font.family}</span>
              <span className="card-tag-divider">|</span>
              <span className="card-tag">{font.style}</span>
            </div>
            <div className="card-meta-right">
              <button 
                className="card-action-simple"
                onClick={() => onEnable(font.path)}
                title="启用字体"
              >
                <svg viewBox="0 0 24 24" width="16" height="16">
                  <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" fill="currentColor"/>
                </svg>
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

export default DisabledFontList
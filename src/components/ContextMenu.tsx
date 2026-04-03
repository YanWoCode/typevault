/**
 * ContextMenu - 右键菜单组件集合
 * 包含卡片右键菜单、标签右键菜单、一级栏目右键菜单
 */

import React from 'react'
import type { FontInfo } from '../types/font'

// ============ 卡片右键菜单 ============
interface CardContextMenuProps {
  visible: boolean
  position: { x: number; y: number }
  font: FontInfo | null
  isProtected?: boolean
  onClose: () => void
  onCopyName: (name: string) => void
  onCopyPath: (path: string) => void
  onExportFont?: (font: FontInfo) => void
  onToggleProtect?: (font: FontInfo) => void
  onShowDetail?: (font: FontInfo) => void
  onResetWindow?: () => void
  onEnterMinMode?: () => void
}

export function CardContextMenu({
  visible,
  position,
  font,
  isProtected = false,
  onClose,
  onCopyName,
  onCopyPath,
  onExportFont,
  onToggleProtect,
  onShowDetail,
  onResetWindow,
  onEnterMinMode
}: CardContextMenuProps) {
  if (!visible) return null

  return (
    <div
      className="context-menu-overlay"
      onClick={onClose}
      onContextMenu={(e) => { e.preventDefault(); onClose() }}
    >
      <div
        className="context-menu"
        style={{ left: position.x, top: position.y }}
        onClick={e => e.stopPropagation()}
      >
        {/* 第一组：窗口模式 */}
        {onResetWindow && (
          <div
            className="context-menu-item"
            onClick={() => { onResetWindow(); onClose() }}
          >
            窗口模式
          </div>
        )}
        {onEnterMinMode && (
          <div
            className="context-menu-item"
            onClick={() => { onEnterMinMode(); onClose() }}
          >
            边栏模式
          </div>
        )}
        
        {font && (
          <>
            <div className="context-menu-divider" />
            {/* 第二组：复制 */}
            <div
              className="context-menu-item"
              onClick={() => {
                onCopyName(font.family || '')
                onClose()
              }}
            >
              复制字体名称
            </div>
            <div
              className="context-menu-item"
              onClick={() => {
                onCopyPath(font.path || '')
                onClose()
              }}
            >
              复制文件路径
            </div>
            
            <div className="context-menu-divider" />
            {/* 第三组：操作 */}
            {onExportFont && (
              <div
                className="context-menu-item"
                onClick={() => { onExportFont(font); onClose() }}
              >
                导出字体
              </div>
            )}
            {onToggleProtect && (
              <div
                className="context-menu-item"
                onClick={() => { onToggleProtect(font); onClose() }}
              >
                {isProtected ? '取消保护' : '保护字体'}
              </div>
            )}
            {onShowDetail && (
              <div
                className="context-menu-item"
                onClick={() => { onShowDetail(font); onClose() }}
              >
                查看详情
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

// ============ 标签右键菜单 ============
interface TagContextMenuProps {
  visible: boolean
  position: { x: number; y: number }
  onClose: () => void
  onRename: () => void
  onDelete: () => void
}

export function TagContextMenu({
  visible,
  position,
  onClose,
  onRename,
  onDelete
}: TagContextMenuProps) {
  if (!visible) return null

  return (
    <div
      className="context-menu-overlay"
      onClick={onClose}
    >
      <div
        className="context-menu"
        style={{ left: position.x, top: position.y }}
        onClick={e => e.stopPropagation()}
      >
        <div
          className="context-menu-item"
          onClick={() => { onRename(); onClose() }}
        >
          重命名
        </div>
        <div className="context-menu-divider"></div>
        <div
          className="context-menu-item danger"
          onClick={() => onDelete()}
        >
          删除
        </div>
      </div>
    </div>
  )
}

// ============ 一级栏目右键菜单 ============
interface ScriptOption {
  key: string
  label: string
}

interface PrimaryContextMenuProps {
  visible: boolean
  position: { x: number; y: number }
  menuType: string
  scripts: ScriptOption[]
  selectedScripts: string[]
  onClose: () => void
  onToggleScript: (key: string, selected: boolean) => void
  onOpenFavoriteManager: () => void
  onOpenTagManager: () => void
}

export function PrimaryContextMenu({
  visible,
  position,
  menuType,
  scripts,
  selectedScripts,
  onClose,
  onToggleScript,
  onOpenFavoriteManager,
  onOpenTagManager
}: PrimaryContextMenuProps) {
  if (!visible) return null

  return (
    <div
      className="context-menu-overlay"
      onClick={onClose}
    >
      <div
        className="context-menu"
        style={{ left: position.x, top: position.y }}
        onClick={e => e.stopPropagation()}
      >
        {menuType === '全部' && (
          <>
            <div className="context-menu-header">语言筛选</div>
            <div className="context-menu-divider"></div>
            {scripts.map(script => (
              <label
                key={script.key}
                className="context-menu-checkbox"
                onClick={e => e.stopPropagation()}
              >
                <input
                  type="checkbox"
                  checked={selectedScripts.includes(script.key)}
                  onChange={(e) => onToggleScript(script.key, e.target.checked)}
                />
                <span>{script.label}</span>
              </label>
            ))}
          </>
        )}
        {menuType === '收藏' && (
          <div
            className="context-menu-item"
            onClick={() => { onClose(); onOpenFavoriteManager() }}
          >
            收藏管理
          </div>
        )}
        {menuType === '标签' && (
          <div
            className="context-menu-item"
            onClick={() => { onClose(); onOpenTagManager() }}
          >
            标签管理
          </div>
        )}
      </div>
    </div>
  )
}

// ============ 布局右键菜单 ============
interface LayoutContextMenuProps {
  visible: boolean
  position: { x: number; y: number }
  onClose: () => void
  onResetWindow: () => void
  onEnterMinMode?: () => void
}

export function LayoutContextMenu({
  visible,
  position,
  onClose,
  onResetWindow,
  onEnterMinMode
}: LayoutContextMenuProps) {
  if (!visible) return null

  return (
    <div
      className="mini-tip-overlay"
      onClick={onClose}
      onContextMenu={(e) => { e.preventDefault(); onClose() }}
    >
      <div
        className="mini-tip"
        style={{ left: position.x, top: position.y }}
        onClick={e => e.stopPropagation()}
      >
        <div className="mini-tip-item" onClick={() => { onResetWindow(); onClose() }}>
          窗口模式
        </div>
        {onEnterMinMode && (
          <div className="mini-tip-item" onClick={() => { onEnterMinMode(); onClose() }}>
            边栏模式
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * Dialogs - 对话框组件集合
 * 包含导入结果、语言设置、标签管理、免责声明等对话框
 */

import React, { useState } from 'react'
import type { FontInfo } from '../types/font'
import { CloseIcon } from './ui/Icons'

// ============ 免责声明对话框 ============
interface DisclaimerDialogProps {
  visible: boolean
  onAgree: () => void
}

export function DisclaimerDialog({ visible, onAgree }: DisclaimerDialogProps) {
  if (!visible) return null

  const handleExit = () => {
    window.close()
  }

  return (
    <div className="disclaimer-overlay">
      <div className="disclaimer-dialog">
        <div className="disclaimer-header">
          <span className="disclaimer-title">免责声明</span>
        </div>
        <div className="disclaimer-content">
          <p><strong>系统级风险</strong>：本软件涉及系统级字体文件操作，不当使用可能导致系统界面字体丢失、乱码或应用程序显示异常。</p>
          <p><strong>按原样提供</strong>：本软件开发以自用为主，软件按"原样"(AS-IS) 提供，不提供任何形式的明示或暗示担保。</p>
          <p><strong>责任自负</strong>：操作前请自行备份重要数据。因使用本软件导致的任何损失，开发者不承担任何法律责任或经济赔偿责任。</p>
          <p><strong>备份说明</strong>：本软件内置自动备份功能，但不能保证100%恢复成功，建议保留系统级完整备份。</p>
          <p className="disclaimer-note">本软件完全免费，任何收费行为均为第三方冒充，请勿上当。</p>
          <p className="disclaimer-tip">点击"同意并扫描"即表示您已阅读并同意上述条款，应用将开始扫描系统字体。如您不同意，请点击"退出"。</p>
        </div>
        <div className="disclaimer-footer">
          <button className="disclaimer-btn exit" onClick={handleExit}>
            退出
          </button>
          <button className="disclaimer-btn agree" onClick={onAgree}>
            同意并扫描
          </button>
        </div>
      </div>
    </div>
  )
}

// ============ 导入结果对话框 ============
interface ImportResultDialogProps {
  visible: boolean
  result: { success: number; failed: number; message: string } | null
  onClose: () => void
}

export function ImportResultDialog({ visible, result, onClose }: ImportResultDialogProps) {
  if (!visible || !result) return null

  return (
    <div className="import-overlay" onClick={onClose}>
      <div className="confirm-dialog" onClick={e => e.stopPropagation()}>
        <div className="confirm-title">导入结果</div>
        <div className="confirm-content">
          <p>{result.message}</p>
          {result.success > 0 && <p>成功导入: {result.success} 个字体</p>}
          {result.failed > 0 && <p>导入失败: {result.failed} 个字体</p>}
        </div>
        <div className="confirm-actions">
          <button className="action-btn action-btn-auto" onClick={onClose}>确定</button>
        </div>
      </div>
    </div>
  )
}

// ============ 语言设置对话框 ============
interface ScriptOption {
  key: string
  label: string
}

interface LanguageDialogProps {
  visible: boolean
  scripts: ScriptOption[]
  selectedScripts: string[]
  onClose: () => void
  onToggleScript: (key: string, selected: boolean) => void
}

export function LanguageDialog({
  visible,
  scripts,
  selectedScripts,
  onClose,
  onToggleScript
}: LanguageDialogProps) {
  if (!visible) return null

  return (
    <div className="import-overlay" onClick={onClose}>
      <div className="lang-dialog" onClick={e => e.stopPropagation()}>
        <div className="help-header">
          <span className="help-title">语言设置</span>
          <button className="help-close" onClick={onClose}><CloseIcon /></button>
        </div>
        <div className="help-divider"></div>
        <div className="lang-content">
          <div className="lang-desc">选择在卡片上显示的语种标签：</div>
          <div className="lang-options">
            {scripts.map(script => (
              <label key={script.key} className="lang-option">
                <input
                  type="checkbox"
                  checked={selectedScripts.includes(script.key)}
                  onChange={(e) => onToggleScript(script.key, e.target.checked)}
                />
                <span>{script.label}</span>
              </label>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

// ============ 标签选择对话框 ============
interface TagSelectDialogProps {
  visible: boolean
  font: FontInfo | null
  tags: string[]
  fontTags: string[]
  newTagName: string
  onClose: () => void
  onNewTagNameChange: (name: string) => void
  onAddNewTag: (name: string) => void
  onToggleTag: (tag: string) => void
}

export function TagSelectDialog({
  visible,
  font,
  tags,
  fontTags,
  newTagName,
  onClose,
  onNewTagNameChange,
  onAddNewTag,
  onToggleTag
}: TagSelectDialogProps) {
  if (!visible || !font) return null

  const isBatchMode = font.path === '__batch__'

  return (
    <div className="import-overlay" onClick={onClose}>
      <div className="confirm-dialog simple-confirm tag-select-dialog" onClick={e => e.stopPropagation()}>
        <div className="confirm-title">选择标签</div>
        <div className="tag-add-row">
          <input
            type="text"
            className="tag-add-input"
            placeholder="新标签名称"
            value={newTagName}
            onChange={(e) => onNewTagNameChange(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newTagName.trim()) {
                onAddNewTag(newTagName.trim())
              }
            }}
          />
          <button
            className="tag-add-btn"
            onClick={() => {
              if (newTagName.trim()) {
                onAddNewTag(newTagName.trim())
              }
            }}
          >
            添加
          </button>
        </div>
        <div className="tag-list">
          {tags.length === 0 ? (
            <div className="tag-empty">暂无标签，请添加新标签</div>
          ) : (
            tags.map((tag, index) => (
              <label key={index} className="tag-checkbox-item">
                <input
                  type="checkbox"
                  checked={fontTags.includes(tag)}
                  onChange={() => onToggleTag(tag)}
                />
                <span>{tag}</span>
              </label>
            ))
          )}
        </div>
        <div className="confirm-actions">
          <button className="action-btn action-btn-auto" onClick={onClose}>
            {isBatchMode ? '完成' : '保存'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ============ 确认对话框（通用） ============
interface ConfirmDialogProps {
  visible: boolean
  title: string
  content: React.ReactNode
  confirmText?: string
  cancelText?: string
  danger?: boolean
  onClose: () => void
  onConfirm: () => void
}

export function ConfirmDialog({
  visible,
  title,
  content,
  confirmText = '确定',
  cancelText = '取消',
  danger = false,
  onClose,
  onConfirm
}: ConfirmDialogProps) {
  if (!visible) return null

  return (
    <div className="import-overlay" onClick={onClose}>
      <div className="confirm-dialog" onClick={e => e.stopPropagation()}>
        <div className="confirm-title">{title}</div>
        <div className="confirm-content">{content}</div>
        <div className="confirm-actions">
          <button className="action-btn action-btn-cancel" onClick={onClose}>{cancelText}</button>
          <button
            className={`action-btn ${danger ? 'action-btn-danger' : 'action-btn-confirm'}`}
            onClick={() => { onConfirm(); onClose() }}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  )
}

/*
 * TypeVault - FilterBar Component
 * 筛选栏组件 - 显示在内容区顶部，根据侧栏选择显示对应的二级筛选选项
 * Copyright (c) 2026 buyike (TypeVault)
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import React from 'react'
import type { FontInfo } from '../../types/font'
import { fontCategories, getFontCategory } from '../../utils/fontUtils'

interface ScriptOption {
  key: string
  label: string
}

interface FilterBarProps {
  // 当前选中状态
  selectedPrimary: string
  selectedSecondary: string
  selectedSource: string
  // 回调函数
  onSecondaryChange: (value: string) => void
  fonts: FontInfo[]
  tags: string[]
  availableScripts: ScriptOption[]
  isFontFavorite: (font: FontInfo) => boolean
  // 已禁用/已保护模式
  showDisabledOnly?: boolean
  showProtectedOnly?: boolean
  // 最小模式
  minMode?: boolean
}

const FilterBar: React.FC<FilterBarProps> = ({
  selectedPrimary,
  selectedSecondary,
  selectedSource,
  onSecondaryChange,
  fonts,
  tags,
  availableScripts,
  isFontFavorite,
  showDisabledOnly,
  showProtectedOnly,
  minMode = false
}) => {
  // 已禁用/已保护模式：显示标题
  if (showDisabledOnly || showProtectedOnly) {
    return (
      <div className="filter-bar">
        <span className="filter-bar-title">
          {showDisabledOnly ? '已禁用' : '已保护'}
        </span>
      </div>
    )
  }

  // 判断是否显示筛选栏
  const shouldShow = (): boolean => {
    // 全部：显示语种选项
    if (selectedPrimary === '全部' && !selectedSource) {
      return availableScripts.length > 0
    }
    // 系统/用户：显示语种选项（通过 selectedPrimary 或 selectedSource 判断）
    if (selectedPrimary === '系统' || selectedPrimary === '用户' ||
        selectedSource === '系统' || selectedSource === '用户') {
      return availableScripts.length > 0
    }
    // 收藏：有收藏时显示
    if (selectedPrimary === '收藏') {
      return fonts.some(isFontFavorite)
    }
    // 标签：有标签时显示
    if (selectedPrimary === '标签') {
      return tags.length > 0
    }
    return false
  }

  // 获取筛选选项
  const getFilterOptions = (): string[] => {
    // 全部：显示所有实际存在的语种
    if (selectedPrimary === '全部' && !selectedSource) {
      return availableScripts.map(s => s.label)
    }

    // 系统/用户：显示语种（通过 selectedPrimary 或 selectedSource 判断）
    if (selectedPrimary === '系统' || selectedPrimary === '用户' ||
        selectedSource === '系统' || selectedSource === '用户') {
      return availableScripts.map(s => s.label)
    }

    // 收藏：显示字体分类
    if (selectedPrimary === '收藏') {
      const favFonts = fonts.filter(isFontFavorite)
      return fontCategories.filter(cat =>
        favFonts.some(f => getFontCategory(f) === cat)
      )
    }

    // 标签：显示标签列表
    if (selectedPrimary === '标签') {
      return tags
    }

    return []
  }

  // 处理选项点击
  const handleOptionClick = (label: string) => {
    // 点击"全部"或已选中项则取消筛选
    if (label === '全部' || selectedSecondary === label) {
      onSecondaryChange('')
    } else {
      onSecondaryChange(label)
    }
  }

  // 不显示时返回 null
  if (!shouldShow()) {
    return null
  }

  const options = getFilterOptions()

  // 边框模式：显示前4个 + "其他"（三个点）；窗口模式：显示全部
  const maxVisible = minMode ? 4 : options.length
  const visibleOptions = options.slice(0, maxVisible)
  const moreOptions = options.slice(maxVisible)

  // 处理"其他"点击 - 筛选被隐藏的语种
  const handleOtherClick = () => {
    if (selectedSecondary === '__other__') {
      onSecondaryChange('')
    } else {
      onSecondaryChange('__other__')
    }
  }

  return (
    <div className="filter-bar">
      <div className="filter-bar-options">
        {/* 全部选项 */}
        <div
          className={`filter-bar-option${!selectedSecondary ? ' active' : ''}`}
          onClick={() => handleOptionClick('全部')}
        >
          全部
        </div>
        {/* 可见选项 */}
        {visibleOptions.map(opt => (
          <div
            key={opt}
            className={`filter-bar-option${selectedSecondary === opt ? ' active' : ''}`}
            onClick={() => handleOptionClick(opt)}
          >
            {opt}
          </div>
        ))}
        {/* "其他"按钮 - 边框模式且有隐藏选项时显示 */}
        {minMode && moreOptions.length > 0 && (
          <div
            className={`filter-bar-option${selectedSecondary === '__other__' ? ' active' : ''}`}
            onClick={handleOtherClick}
            title={moreOptions.join('、')}
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor">
              <circle cx="2" cy="7" r="1.5"/>
              <circle cx="7" cy="7" r="1.5"/>
              <circle cx="12" cy="7" r="1.5"/>
            </svg>
          </div>
        )}
      </div>
    </div>
  )
}

export default FilterBar
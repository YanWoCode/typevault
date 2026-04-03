/**
 * FontList 组件 - 字体列表（卡片和列表视图）
 */

import { useCallback, useMemo, useEffect, useRef, useState } from 'react'
import { convertFileSrc } from '@tauri-apps/api/core'
import FontCard from '../FontCard/FontCard'
import type { FontInfo, FontGroup, PlatformCapabilities } from '../../types/font'
import type { CompareFont } from '../../hooks/useCompare'
import { getWeightName, SCRIPT_PRIORITY, SCRIPT_NAMES, getLicenseStatus, formatFileSize } from '../../utils/fontUtils'

type ListSortBy = 'name' | 'weight' | 'license' | 'script' | 'size' | 'source' | 'version' | 'format' | 'path'

interface CardDisplayOptions {
  showName: boolean
  showWeight: boolean
  showLicense: boolean
  showScript: boolean
  showSource: boolean
  showCopy: boolean
  showFavorite: boolean
  showCompare: boolean
  showTag: boolean
  showDisable: boolean
  showDelete: boolean
}

interface FontListProps {
  // 字体数据
  fonts: (FontInfo | FontGroup)[]
  processedFonts: (FontInfo | FontGroup)[]
  isLoading: boolean
  // 显示设置
  viewMode: 'card' | 'list'
  previewText: string
  fontSize: number
  familyMode: boolean
  cardDisplayOptions: CardDisplayOptions
  // 筛选状态
  selectedPrimary: string
  searchTerm: string
  debouncedSearch: string
  // 字重选择
  selectedWeightIndex: Record<string, number>
  onSetSelectedWeightIndex: (index: Record<string, number>) => void
  // 下拉状态
  weightDropdownFont: string | null
  weightDropdownUp: boolean
  onSetWeightDropdownFont: (font: string | null) => void
  onSetWeightDropdownUp: (up: boolean) => void
  // 收藏
  favoriteFonts: Set<string>
  onToggleFavorite: (familyKey: string, font?: { preferred_family?: string; family?: string }) => void
  // 保护
  protectedFonts: Set<string>
  onToggleProtect: (familyKey: string, font?: { preferred_family?: string; family?: string }) => void
  // 对比
  compareFonts: CompareFont[]
  onToggleCompare: (font: FontInfo | FontGroup) => void
  // 标签
  fontTags: Record<string, string[]>
  onOpenTagging: (font: FontInfo | FontGroup) => void
  onRemoveTag: (fontPath: string, tagName: string) => void
  // 选择
  selectedFonts: Set<string>
  onSetSelectedFonts: (fonts: Set<string>) => void
  // 单选
  selectedCard: string | null
  onSelectCard: (familyKey: string) => void
  // 禁用
  onDisable: (font: FontInfo) => void
  // 删除
  onDelete: (font: FontInfo) => void
  deleteEnabled: boolean
  // 平台能力
  capabilities?: PlatformCapabilities | null
  // 详情
  onShowDetail: (font: FontInfo) => void
  // 右键菜单
  onContextMenu: (e: React.MouseEvent, font: FontInfo, familyKey: string) => void
  // Tooltip
  showTooltip: (e: React.MouseEvent, text: string) => void
  showTagTooltip: (e: React.MouseEvent, tags: string) => void
  hideTooltip: () => void
  // 列表排序
  listSortBy: ListSortBy
  listSortAsc: boolean
  onSortList: (by: ListSortBy) => void
  // 版权设置
  licenseSettings: Record<string, '免费' | '收费' | '未知'>
  onSetLicense: (fontPath: string, license: '免费' | '收费' | '未知') => void
  // 最小模式
  minMode?: boolean
}

function FontList({
  fonts,
  processedFonts,
  isLoading,
  viewMode,
  previewText,
  fontSize,
  familyMode,
  cardDisplayOptions,
  selectedPrimary,
  searchTerm,
  debouncedSearch,
  selectedWeightIndex,
  onSetSelectedWeightIndex,
  weightDropdownFont,
  weightDropdownUp,
  onSetWeightDropdownFont,
  onSetWeightDropdownUp,
  favoriteFonts,
  onToggleFavorite,
  protectedFonts,
  onToggleProtect,
  compareFonts,
  onToggleCompare,
  fontTags,
  onOpenTagging,
  onRemoveTag,
  selectedFonts,
  onSetSelectedFonts,
  selectedCard,
  onSelectCard,
  onDisable,
  onDelete,
  deleteEnabled,
  capabilities = null,
  onShowDetail,
  onContextMenu,
  showTooltip,
  showTagTooltip,
  hideTooltip,
  listSortBy,
  listSortAsc,
  onSortList,
  licenseSettings,
  onSetLicense,
  minMode = false,
}: FontListProps) {
  const gridRef = useRef<HTMLDivElement>(null)
  const [cardWidth, setCardWidth] = useState<number>(0)

  // 计算列表模式下卡片的统一宽度
  useEffect(() => {
    if (viewMode !== 'card') {
      setCardWidth(0)
      return
    }

    // 使用 Canvas 测量文字宽度
    const measureTextWidth = (text: string, fontSize: number): number => {
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d')
      if (!ctx) return text.length * fontSize * 0.6 // fallback

      ctx.font = `${fontSize}px sans-serif`
      const metrics = ctx.measureText(text)
      return metrics.width
    }

    // 计算卡片宽度
    const calculateCardWidth = () => {
      // 预览文字所需宽度
      const textWidth = measureTextWidth(previewText, fontSize)
      // 最小卡片宽度 = 预览文字 + padding(24px) + 信息区(200px)
      const minCardWidth = textWidth + 24 + 200

      // 使用 gridRef 获取可用宽度
      const availableWidth = gridRef.current?.clientWidth ?? window.innerWidth - 150
      const gap = 12
      const padding = 32 // 左右 padding

      const usableWidth = availableWidth - padding

      // 计算能放多少列（每列至少 450px）
      const minColumnWidth = Math.max(minCardWidth, 450)
      const columnCount = Math.max(1, Math.floor((usableWidth + gap) / (minColumnWidth + gap)))

      // 计算每列实际宽度，填满可用空间
      const actualCardWidth = Math.floor((usableWidth - (columnCount - 1) * gap) / columnCount)

      // 确保最小宽度
      setCardWidth(Math.max(actualCardWidth, 450))
    }

    // 延迟计算，确保 DOM 已渲染
    const timer = setTimeout(calculateCardWidth, 100)

    // 监听窗口变化
    const handleResize = () => calculateCardWidth()
    window.addEventListener('resize', handleResize)

    return () => {
      clearTimeout(timer)
      window.removeEventListener('resize', handleResize)
    }
  }, [viewMode, previewText, fontSize])

  const getFamilyKey = useCallback((font: FontInfo | FontGroup, index: number): string => {
    // 使用 preferred_family 优先（与 App.tsx 中收藏判断逻辑一致）
    return (font as FontGroup).preferred_family || font.family || font.path || String(index)
  }, [])

  const isInCompare = useCallback((font: FontInfo | FontGroup): boolean => {
    const variants = (font as FontGroup).variants || [font]
    const currentFont = variants[0]
    return compareFonts.some(f => f.path === currentFont.path)
  }, [compareFonts])

  // 列表视图排序
  const sortedListFonts = useMemo(() => {
    if (viewMode !== 'list') return processedFonts
    
    return [...processedFonts].sort((a, b) => {
      const aFont = (a as FontGroup).variants?.[0] || a
      const bFont = (b as FontGroup).variants?.[0] || b
      let cmp = 0
      
      switch (listSortBy) {
        case 'name': {
          const aName = aFont.family_zh || aFont.family || ''
          const bName = bFont.family_zh || bFont.family || ''
          cmp = aName.localeCompare(bName, 'zh-CN')
          break
        }
        case 'weight':
          cmp = (aFont.weight || 400) - (bFont.weight || 400)
          break
        case 'license': {
          const aLicense = getLicenseStatus(aFont)
          const bLicense = getLicenseStatus(bFont)
          cmp = aLicense.localeCompare(bLicense)
          break
        }
        case 'script': {
          const aScripts = aFont.scripts || ['Latin']
          const bScripts = bFont.scripts || ['Latin']
          const aScript = SCRIPT_PRIORITY.find(s => aScripts.includes(s)) || 'Latin'
          const bScript = SCRIPT_PRIORITY.find(s => bScripts.includes(s)) || 'Latin'
          cmp = (SCRIPT_NAMES[aScript] || aScript).localeCompare(SCRIPT_NAMES[bScript] || bScript)
          break
        }
        case 'source':
          cmp = (aFont.is_system ? 0 : 1) - (bFont.is_system ? 0 : 1)
          break
        case 'format':
          cmp = (aFont.format || '').localeCompare(bFont.format || '')
          break
        case 'version':
          cmp = (aFont.version || '').localeCompare(bFont.version || '')
          break
        case 'path':
          cmp = (aFont.path || '').localeCompare(bFont.path || '')
          break
        case 'size':
          cmp = (aFont.file_size || 0) - (bFont.file_size || 0)
          break
        default:
          cmp = 0
      }
      
      return listSortAsc ? cmp : -cmp
    })
  }, [processedFonts, listSortBy, listSortAsc, viewMode])

  const renderEmptyState = () => {
    if (isLoading) {
      return <div className="loading-text">正在加载字体...</div>
    }
    if (fonts.length === 0) {
      return <div className="empty-text">暂无字体，点击"扫描"加载系统字体或"导入"添加新字体</div>
    }
    if (processedFonts.length === 0) {
      if (selectedPrimary === '收藏') {
        return <div className="empty-text">暂无收藏</div>
      }
      if (selectedPrimary === '标签') {
        return <div className="empty-text">暂无标签</div>
      }
      if (debouncedSearch) {
        return <div className="empty-text">未找到匹配"{debouncedSearch}"的字体</div>
      }
      return <div className="empty-text">暂无字体</div>
    }
    return null
  }

  // 卡片视图
  if (viewMode === 'card') {
    const cardElements = processedFonts.map((fontGroup, index) => {
      const variants = (fontGroup as FontGroup).variants || [fontGroup]
      // 字族模式用 preferred_family 或 family，非字族模式用 path
      const familyKey = familyMode 
        ? ((fontGroup as FontGroup).preferred_family || fontGroup.family)
        : fontGroup.path
      const currentWeightIndex = selectedWeightIndex[familyKey] ?? 0
      const currentFont = variants[currentWeightIndex] || variants[0]
      
      // 检查收藏状态
      // 字族模式：检查 familyKey、family、preferred_family
      // 非字族模式：同时检查路径和字族名称（因为收藏存储的是字族名称）
      const preferredFamily = (fontGroup as FontGroup).preferred_family
      const isFavoriteCheck = familyMode
        ? (favoriteFonts.has(familyKey) || 
           favoriteFonts.has(fontGroup.family) || 
           !!(preferredFamily && favoriteFonts.has(preferredFamily)))
        : (favoriteFonts.has(familyKey) || 
           favoriteFonts.has(fontGroup.family) || 
           !!(preferredFamily && favoriteFonts.has(preferredFamily)))
      
      // 检查保护状态（类似收藏逻辑）
      const isProtectedCheck = familyMode
        ? (protectedFonts.has(familyKey) || 
           protectedFonts.has(fontGroup.family) || 
           !!(preferredFamily && protectedFonts.has(preferredFamily)))
        : (protectedFonts.has(familyKey) || 
           protectedFonts.has(fontGroup.family) || 
           !!(preferredFamily && protectedFonts.has(preferredFamily)))

      return (
        <FontCard
          key={familyKey}
          font={fontGroup}
          familyKey={familyKey}
          currentWeightIndex={currentWeightIndex}
          previewText={previewText}
          fontSize={fontSize}
          familyMode={familyMode}
          displayOptions={cardDisplayOptions}
          isFavorite={isFavoriteCheck}
          isProtected={isProtectedCheck}
          inCompare={isInCompare(fontGroup)}
          fontTags={fontTags[currentFont.path] || []}
          isSelected={selectedCard === familyKey}
          selectedWeightIndex={selectedWeightIndex}
          onSetSelectedWeightIndex={onSetSelectedWeightIndex}
          onToggleFavorite={() => onToggleFavorite(familyKey, {
            preferred_family: (fontGroup as FontGroup).preferred_family ?? undefined,
            family: fontGroup.family
          })}
          onToggleCompare={() => onToggleCompare(fontGroup)}
          onOpenTagging={() => onOpenTagging(fontGroup)}
          onRemoveTag={(tagName) => onRemoveTag(currentFont.path, tagName)}
          onDisable={() => onDisable(currentFont)}
          onDelete={() => onDelete(currentFont)}
          deleteEnabled={deleteEnabled}
          capabilities={capabilities}
          onContextMenu={(e) => onContextMenu(e, currentFont, familyKey)}
          onSelectBatch={(sel) => {
            const newSet = new Set(selectedFonts)
            if (sel) {
              // 存储路径而不是 familyKey，确保删除时能找到正确文件
              newSet.add(currentFont.path)
            } else {
              newSet.delete(currentFont.path)
            }
            onSetSelectedFonts(newSet)
          }}
          onShowDetail={() => onShowDetail(currentFont)}
          onSelect={() => onSelectCard(familyKey)}
          showTooltip={showTooltip}
          hideTooltip={hideTooltip}
          licenseSettings={licenseSettings}
          onSetLicense={onSetLicense}
          minMode={minMode}
        />
      )
    })

    // 空列表时直接返回空状态，不显示外框
    const emptyContent = renderEmptyState()
    if (emptyContent) {
      return emptyContent
    }

    return (
      <div
        ref={gridRef}
        className="font-grid layout-grid"
        style={{
          '--card-width': `${cardWidth > 0 ? cardWidth : 500}px`
        } as React.CSSProperties}
      >
        {cardElements}
      </div>
    )
  }

  // 列表视图 - 空列表时直接返回空状态，不显示表头
  const listEmptyContent = renderEmptyState()
  if (listEmptyContent) {
    return listEmptyContent
  }

  return (
    <div className="font-list">
      {/* 表头 */}
      <div className="font-list-header">
        <div 
          className={`list-header-name list-sortable ${listSortBy === 'name' ? 'active' : ''}`}
          onClick={() => onSortList('name')}
        >
          名称
          <span className="sort-arrow">{listSortBy === 'name' ? (listSortAsc ? '↑' : '↓') : ''}</span>
        </div>
        <div 
          className={`list-header-col list-col-weight list-sortable ${listSortBy === 'weight' ? 'active' : ''}`}
          onClick={() => onSortList('weight')}
        >
          字重
          <span className="sort-arrow">{listSortBy === 'weight' ? (listSortAsc ? '↑' : '↓') : ''}</span>
        </div>
        <div 
          className={`list-header-col list-col-license list-sortable ${listSortBy === 'license' ? 'active' : ''}`}
          onClick={() => onSortList('license')}
        >
          授权
          <span className="sort-arrow">{listSortBy === 'license' ? (listSortAsc ? '↑' : '↓') : ''}</span>
        </div>
        <div 
          className={`list-header-col list-col-script list-sortable ${listSortBy === 'script' ? 'active' : ''}`}
          onClick={() => onSortList('script')}
        >
          语言
          <span className="sort-arrow">{listSortBy === 'script' ? (listSortAsc ? '↑' : '↓') : ''}</span>
        </div>
        <div 
          className={`list-header-col list-col-source list-sortable ${listSortBy === 'source' ? 'active' : ''}`}
          onClick={() => onSortList('source')}
        >
          来源
          <span className="sort-arrow">{listSortBy === 'source' ? (listSortAsc ? '↑' : '↓') : ''}</span>
        </div>
        <div 
          className={`list-header-col list-col-format list-sortable ${listSortBy === 'format' ? 'active' : ''}`}
          onClick={() => onSortList('format')}
        >
          格式
          <span className="sort-arrow">{listSortBy === 'format' ? (listSortAsc ? '↑' : '↓') : ''}</span>
        </div>
        <div 
          className={`list-header-col list-col-version list-sortable ${listSortBy === 'version' ? 'active' : ''}`}
          onClick={() => onSortList('version')}
        >
          版本
          <span className="sort-arrow">{listSortBy === 'version' ? (listSortAsc ? '↑' : '↓') : ''}</span>
        </div>
        <div 
          className={`list-header-col list-col-path list-sortable ${listSortBy === 'path' ? 'active' : ''}`}
          onClick={() => onSortList('path')}
        >
          路径
          <span className="sort-arrow">{listSortBy === 'path' ? (listSortAsc ? '↑' : '↓') : ''}</span>
        </div>
        <div 
          className={`list-header-col list-col-size list-sortable ${listSortBy === 'size' ? 'active' : ''}`}
          onClick={() => onSortList('size')}
        >
          大小
          <span className="sort-arrow">{listSortBy === 'size' ? (listSortAsc ? '↑' : '↓') : ''}</span>
        </div>
        <div className="list-header-actions">操作</div>
      </div>
      {/* 内容行 */}
      <div className="font-list-body">
        {sortedListFonts.map((fontGroup, index) => {
          const variants = (fontGroup as FontGroup).variants || [fontGroup]
          // 字族模式用 preferred_family 或 family，非字族模式用 path
          const familyKey = familyMode 
            ? ((fontGroup as FontGroup).preferred_family || fontGroup.family)
            : fontGroup.path
          const currentFont = variants[0]
          const displayName = currentFont.family_zh || currentFont.family
          // CSS font-family 优先使用 preferred_family（字体真实名称），并进行 CSS 转义
          const cssFontFamily = (currentFont.preferred_family || currentFont.family)
            .replace(/["]/g, '\\"')  // 转义双引号
            .replace(/[\n\r]/g, '')  // 移除换行符
          
          // PostScript 名称是浏览器识别本地字体的标准方式
          const postscriptName = currentFont.postscript_name?.replace(/["]/g, '\\"').replace(/[\n\r]/g, '') || ''
          
          // 动态加载字体：创建唯一的字体名称
          const uniqueFontName = `typevault-${btoa(currentFont.path).replace(/=/g, '')}`
          
          // CSS font-family fallback 链
          const fontFamilyStyle = postscriptName 
            ? `'${uniqueFontName}', "${postscriptName}", "${cssFontFamily}"`
            : `'${uniqueFontName}', "${cssFontFamily}"`
          
          // 创建 @font-face 规则（仅一次）
          useEffect(() => {
            if (!currentFont.path) return
            const styleId = `font-face-${uniqueFontName}`
            if (document.getElementById(styleId)) return
            
            const fontUrl = convertFileSrc(currentFont.path)
            
            const style = document.createElement('style')
            style.id = styleId
            style.textContent = `
              @font-face {
                font-family: '${uniqueFontName}';
                src: url('${fontUrl}');
                font-display: swap;
              }
            `
            document.head.appendChild(style)
          }, [currentFont.path, uniqueFontName])
          
          const weightBaseName = getWeightName(currentFont.weight)
          // 斜体显示：字重后标注"斜体"
          const weightName = currentFont.is_italic ? `${weightBaseName}斜体` : weightBaseName
          const fontScripts = currentFont.scripts || ['Latin']
          const matchedScript = SCRIPT_PRIORITY.find(s => fontScripts.includes(s)) || 'Latin'
          const displayScript = SCRIPT_NAMES[matchedScript] || matchedScript
          const source = currentFont.is_system ? '系统' : '用户'
          const fileSize = formatFileSize(currentFont.file_size || 0)
          const userLicense = licenseSettings[currentFont.path]
          const license = userLicense || getLicenseStatus(currentFont)
          const version = currentFont.version || '—'
          const formatStr = (currentFont.format || '—').toUpperCase()
          
          // 检查收藏状态
          const preferredFamily = (fontGroup as FontGroup).preferred_family
          const isFavoriteCheck = familyMode
            ? (favoriteFonts.has(familyKey) || 
               favoriteFonts.has(fontGroup.family) || 
               !!(preferredFamily && favoriteFonts.has(preferredFamily)))
            : (favoriteFonts.has(familyKey) || 
               favoriteFonts.has(fontGroup.family) || 
               !!(preferredFamily && favoriteFonts.has(preferredFamily)))
          
          // 检查保护状态
          const isProtectedCheck = familyMode
            ? (protectedFonts.has(familyKey) || 
               protectedFonts.has(fontGroup.family) || 
               !!(preferredFamily && protectedFonts.has(preferredFamily)))
            : (protectedFonts.has(familyKey) || 
               protectedFonts.has(fontGroup.family) || 
               !!(preferredFamily && protectedFonts.has(preferredFamily)))

          return (
            <div 
              key={familyKey}
              className={`font-list-row${selectedCard === familyKey ? ' selected' : ''}`}
              onContextMenu={(e) => onContextMenu(e, currentFont, familyKey)}
            >
              {isProtectedCheck && <span className="protect-corner" title="已保护"></span>}
              <div
                className="list-font-name"
                style={{ fontFamily: fontFamilyStyle }}
                onClick={() => onShowDetail(currentFont)}
                onMouseEnter={(e) => {
                  const el = e.currentTarget
                  if (el.scrollWidth > el.clientWidth) {
                    showTooltip(e, displayName)
                  }
                }}
                onMouseLeave={hideTooltip}
              >
                {displayName}
              </div>
              <div className="list-col list-col-weight">{weightName}</div>
              <div className="list-col list-col-license">
                <span 
                  className="card-tag license-tag clickable"
                  tabIndex={0}
                  onClick={(e) => e.stopPropagation()}
                >
                  {license}
                  <div className="popup license-dropdown-popup">
                    <div
                      className={`popup-item${license === '免费' ? ' active' : ''}`}
                      onClick={(e) => { e.stopPropagation(); onSetLicense(currentFont.path, '免费'); }}
                    >
                      免费
                    </div>
                    <div
                      className={`popup-item${license === '收费' ? ' active' : ''}`}
                      onClick={(e) => { e.stopPropagation(); onSetLicense(currentFont.path, '收费'); }}
                    >
                      收费
                    </div>
                    <div
                      className={`popup-item${license === '未知' ? ' active' : ''}`}
                      onClick={(e) => { e.stopPropagation(); onSetLicense(currentFont.path, '未知'); }}
                    >
                      未知
                    </div>
                  </div>
                </span>
              </div>
              <div className="list-col list-col-script">{displayScript}</div>
              <div className="list-col list-col-source">{source}</div>
              <div className="list-col list-col-format">{formatStr}</div>
              <div className="list-col list-col-version">{version}</div>
              <div className="list-col list-col-path">{currentFont.path}</div>
              <div className="list-col list-col-size">{fileSize}</div>
              <div className="list-actions">
                <button 
                  className={`list-action-btn${isFavoriteCheck ? ' active' : ''}`}
                  onClick={() => onToggleFavorite(familyKey, {
                    preferred_family: (fontGroup as FontGroup).preferred_family ?? undefined,
                    family: fontGroup.family
                  })}
                  onMouseEnter={(e) => showTooltip(e, isFavoriteCheck ? '取消收藏' : '收藏')}
                  onMouseLeave={hideTooltip}
                >
                  <svg width="14" height="14" viewBox="0 0 14 14" fill={isFavoriteCheck ? 'currentColor' : 'none'} stroke="currentColor">
                    <path d="M7 12l-5-4c-1-0.9-1-2.3 0-3.2 0.8-0.7 2-0.7 2.8 0l2.2 1.8 2.2-1.8c0.8-0.7 2-0.7 2.8 0 1 0.9 1 2.3 0 3.2L7 12z"/>
                  </svg>
                </button>
                <button 
                  className={`list-action-btn${(fontTags[currentFont.path]?.length || 0) > 0 ? ' active' : ''}`}
                  onClick={() => {
                    const currentTags = fontTags[currentFont.path] || []
                    if (currentTags.length > 0) {
                      onRemoveTag(currentFont.path, currentTags[0])
                    } else {
                      onOpenTagging(currentFont)
                    }
                  }}
                  onMouseEnter={(e) => {
                    const currentTags = fontTags[currentFont.path] || []
                    showTooltip(e, currentTags.length > 0 ? `${currentTags.join(', ')}（点击移除）` : '添加标签')
                  }}
                  onMouseLeave={hideTooltip}
                >
                  <svg width="14" height="14" viewBox="0 0 14 14" fill={(fontTags[currentFont.path]?.length || 0) > 0 ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1">
                    <path d="M2 1.5h5l5 5-5 5H2V1.5z"/>
                    <circle cx="5" cy="4.5" r="1" fill={(fontTags[currentFont.path]?.length || 0) > 0 ? '#fff' : 'currentColor'}/>
                  </svg>
                </button>
                <button 
                  className={`list-action-btn${isInCompare(fontGroup) ? ' active' : ''}`}
                  onClick={() => onToggleCompare(fontGroup)}
                  onMouseEnter={(e) => showTooltip(e, isInCompare(fontGroup) ? '移出对比' : '加入对比')}
                  onMouseLeave={hideTooltip}
                >
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor">
                    <path d="M3 2v10M7 4v8M11 2v10"/>
                  </svg>
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default FontList

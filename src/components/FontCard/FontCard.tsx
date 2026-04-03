/**
 * FontCard 组件 - 字体卡片
 * 窗口模式(grid)：左边预览 + 右边三行信息
 * 最小模式：上方信息栏（名称+字重左对齐，复制+对比右对齐）+ 下方预览文字
 */

import { useState, useRef, useCallback, useEffect } from 'react'
import { convertFileSrc } from '@tauri-apps/api/core'
import type { FontInfo, FontGroup, PlatformCapabilities } from '../../types/font'
import { getWeightName, SCRIPT_PRIORITY, SCRIPT_NAMES, getLicenseStatus } from '../../utils/fontUtils'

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

interface FontCardProps {
  // 字体数据
  font: FontInfo | FontGroup
  familyKey: string
  currentWeightIndex: number
  selectedWeightIndex: Record<string, number>
  onSetSelectedWeightIndex: (index: Record<string, number>) => void
  // 显示设置
  previewText: string
  fontSize: number
  familyMode: boolean
  displayOptions: CardDisplayOptions
  // 状态
  isFavorite: boolean
  isProtected: boolean
  inCompare: boolean
  fontTags: string[]
  isSelected: boolean
  // 事件处理
  onToggleFavorite: () => void
  onToggleCompare: () => void
  onOpenTagging: () => void
  onRemoveTag: (tagName: string) => void
  onDisable: () => void
  onDelete: () => void
  onContextMenu: (e: React.MouseEvent) => void
  onSelectBatch: (selected: boolean) => void
  onShowDetail: () => void
  onSelect?: () => void
  // Tooltip
  showTooltip: (e: React.MouseEvent, text: string) => void
  hideTooltip: () => void
  // 版权设置
  licenseSettings: Record<string, '免费' | '收费' | '未知'>
  onSetLicense: (fontPath: string, license: '免费' | '收费' | '未知') => void
  // 最小模式
  minMode?: boolean
  // 删除功能
  deleteEnabled?: boolean
  // 平台能力
  capabilities?: PlatformCapabilities | null
}

function FontCard({
  font,
  familyKey,
  currentWeightIndex,
  selectedWeightIndex,
  onSetSelectedWeightIndex,
  previewText,
  fontSize,
  familyMode,
  isFavorite,
  isProtected,
  inCompare,
  fontTags,
  isSelected,
  displayOptions,
  onToggleFavorite,
  onToggleCompare,
  onOpenTagging,
  onRemoveTag,
  onDisable,
  onDelete,
  onContextMenu,
  onSelectBatch,
  onShowDetail,
  onSelect,
  showTooltip,
  hideTooltip,
  licenseSettings,
  onSetLicense,
  minMode = false,
  deleteEnabled = false,
  capabilities = null,
}: FontCardProps) {
  const variants = (font as FontGroup).variants || [font]
  const currentFont = variants[currentWeightIndex] || variants[0]
  const displayName = currentFont.family_zh || currentFont.family
  
  // 字重下拉弹出方向
  const [weightDropUp, setWeightDropUp] = useState(false)
  const weightTriggerRef = useRef<HTMLSpanElement>(null)
  
  // 检测弹出方向
  const checkDropDirection = useCallback(() => {
    if (weightTriggerRef.current) {
      const rect = weightTriggerRef.current.getBoundingClientRect()
      const windowHeight = window.innerHeight
      const spaceBelow = windowHeight - rect.bottom
      const spaceAbove = rect.top
      // 如果下方空间小于 200px 且上方空间更大，则向上弹出
      setWeightDropUp(spaceBelow < 200 && spaceAbove > spaceBelow)
    }
  }, [])

  // CSS font-family 构建策略：
  // 1. uniqueFontName（动态 @font-face 加载）
  // 2. PostScript 名称（浏览器标准匹配，最可靠）
  // 3. preferred_family（字体内部名称）
  // 4. family（fontconfig 名称，作为最后 fallback）
  const rawFontFamily = currentFont.preferred_family || currentFont.family
  const cssFontFamily = rawFontFamily
    .replace(/["]/g, '\\"')  // 转义双引号
    .replace(/[\n\r]/g, '')  // 移除换行符
  
  // PostScript 名称是浏览器识别本地字体的标准方式
  const postscriptName = currentFont.postscript_name?.replace(/["]/g, '\\"').replace(/[\n\r]/g, '') || ''
  
  // 动态加载字体：创建唯一的字体名称，避免冲突
  const pathKey = btoa(encodeURIComponent(currentFont.path)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
  const uniqueFontName = `typevault-${pathKey}`
  
  // 动态创建 @font-face 规则，将本地字体文件注册到浏览器
  useEffect(() => {
    if (!currentFont.path) return
    
    // 检查是否已加载
    const styleId = `font-face-${uniqueFontName}`
    if (document.getElementById(styleId)) return
    
    // 使用 convertFileSrc 转换路径为 WebView 可访问的 URL
    const fontUrl = convertFileSrc(currentFont.path)
    
    // 创建 @font-face 规则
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
  
  // 调试：打印字体名称信息（用于诊断预览问题）
  const isDebugFont = rawFontFamily.includes('文鼎') || currentFont.path.includes('文鼎')
  if (isDebugFont) {
    console.log('[FontCard Debug] 文鼎字体信息:', {
      family: currentFont.family,
      preferred_family: currentFont.preferred_family,
      family_zh: (currentFont as any).family_zh,
      rawFontFamily,
      cssFontFamily,
      uniqueFontName,
      path: currentFont.path,
      // 额外诊断信息
      hasPreferredFamily: !!currentFont.preferred_family,
      hasFamily: !!currentFont.family,
      rawFontFamilyEmpty: !rawFontFamily || rawFontFamily.length === 0
    })
    
    // 检查 @font-face 是否加载成功
    setTimeout(() => {
      const styleEl = document.getElementById(`font-face-${uniqueFontName}`)
      console.log('[FontCard Debug] @font-face 元素:', {
        id: `font-face-${uniqueFontName}`,
        exists: !!styleEl,
        content: styleEl?.textContent?.substring(0, 200)
      })
    }, 1000)
  }
  
  // 字体名称 ref（用于溢出检测）
  const nameRef = useRef<HTMLSpanElement>(null)

  // 字重显示：字族模式下，多字重显示数量，单字重显示名称+斜体
  const weightCount = variants.length
  const weightBaseName = getWeightName(currentFont.weight)
  // 斜体显示：字重后标注"斜体"
  const weightName = (familyMode && weightCount > 1) 
    ? `${weightCount}重` 
    : (currentFont.is_italic ? `${weightBaseName}斜体` : weightBaseName)
  
  // 选择字重
  const handleSelectWeight = (index: number) => {
    onSetSelectedWeightIndex({ ...selectedWeightIndex, [familyKey]: index })
  }
  
  // 语种
  const fontScripts = currentFont.scripts || ['Latin']
  const matchedScript = SCRIPT_PRIORITY.find(s => fontScripts.includes(s)) || 'Latin'
  const displayScript = SCRIPT_NAMES[matchedScript] || matchedScript
  
  // 来源
  const source = currentFont.is_system ? '系统' : '用户'
  
  // 授权：优先用户设置，其次自动检测
  const userLicense = licenseSettings[currentFont.path]
  const license = userLicense || getLicenseStatus(currentFont)
  
  // 版权弹出面板
  const handleLicenseClick = (e: React.MouseEvent) => {
    e.stopPropagation()
  }
  
  const handleSetLicense = (newLicense: '免费' | '收费' | '未知', e: React.MouseEvent) => {
    e.stopPropagation()
    onSetLicense(currentFont.path, newLicense)
    // 关闭弹出面板
    const target = e.currentTarget.closest('.license-tag') as HTMLElement
    if (target) target.blur()
  }

  // 复制字体名称
  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation()
    try {
      await navigator.clipboard.writeText(currentFont.family)
      showTooltip(e, '已复制')
    } catch {
      showTooltip(e, '复制失败')
    }
  }

  // 渲染操作按钮组
  const renderActions = () => (
    <div className="card-actions-simple">
      {displayOptions.showCopy && (
        <button
          className="card-action-simple copy-btn"
          onClick={handleCopy}
          onMouseEnter={(e) => showTooltip(e, '复制名称')}
          onMouseLeave={hideTooltip}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round">
            <rect x="2" y="4" width="8" height="8" rx="1"/>
            <path d="M4 4V2.5a1 1 0 0 1 1-1h6.5a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1H10"/>
          </svg>
        </button>
      )}
      {displayOptions.showFavorite && (
        <button
          className={`card-action-simple favorite-btn${isFavorite ? ' active' : ''}`}
          onClick={(e) => { e.stopPropagation(); onToggleFavorite() }}
          onMouseEnter={(e) => showTooltip(e, isFavorite ? '取消收藏' : '收藏')}
          onMouseLeave={hideTooltip}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill={isFavorite ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1">
            <path d="M7 12.5l-1.1-1C2.4 8.4 1 7.1 1 5.3 1 3.8 2.3 2.5 4 2.5c.9 0 1.8.4 2.4 1.1L7 4.2l.6-.6c.6-.7 1.5-1.1 2.4-1.1 1.7 0 3 1.3 3 2.8 0 1.8-1.4 3.1-4.9 6.2L7 12.5z"/>
          </svg>
        </button>
      )}
      {displayOptions.showTag && (
        <button
          className={`card-action-simple tag-btn${fontTags.length > 0 ? ' active' : ''}`}
          onClick={(e) => { 
            e.stopPropagation()
            if (fontTags.length > 0) {
              // 有标签时移除第一个标签
              onRemoveTag(fontTags[0])
            } else {
              // 没有标签时打开添加面板
              onOpenTagging()
            }
          }}
          onMouseEnter={(e) => showTooltip(e, fontTags.length > 0 ? `${fontTags.join(', ')}（点击移除）` : '添加标签')}
          onMouseLeave={hideTooltip}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill={fontTags.length > 0 ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1">
            <path d="M2 1.5h5l5 5-5 5H2V1.5z"/>
            <circle cx="5" cy="4.5" r="1" fill={fontTags.length > 0 ? '#fff' : 'currentColor'}/>
          </svg>
        </button>
      )}
      {displayOptions.showCompare && (
        <button
          className={`card-action-simple compare-btn${inCompare ? ' active' : ''}`}
          onClick={(e) => { e.stopPropagation(); onToggleCompare() }}
          onMouseEnter={(e) => showTooltip(e, inCompare ? '移出对比' : '加入对比')}
          onMouseLeave={hideTooltip}
        >
          {inCompare ? (
            <svg width="14" height="14" viewBox="0 0 14 14">
              <rect x="2" y="2" width="2" height="10" rx="0.5" fill="currentColor"/>
              <rect x="6" y="4" width="2" height="8" rx="0.5" fill="currentColor"/>
              <rect x="10" y="2" width="2" height="10" rx="0.5" fill="currentColor"/>
            </svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round">
              <path d="M3 2v10"/>
              <path d="M7 4v8"/>
              <path d="M11 2v10"/>
            </svg>
          )}
        </button>
      )}
      {displayOptions.showDisable && (
        <button
          className={`card-action-simple disable-btn${!capabilities?.can_manage_system_fonts && currentFont.is_system ? ' disabled' : ''}`}
          onClick={(e) => {
            e.stopPropagation()
            if (!capabilities?.can_manage_system_fonts && currentFont.is_system) {
              showTooltip(e, '系统字体不能禁用')
              return
            }
            onDisable()
          }}
          onMouseEnter={(e) => showTooltip(e, !capabilities?.can_manage_system_fonts && currentFont.is_system ? '系统字体不能禁用' : '禁用字体')}
          onMouseLeave={hideTooltip}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round">
            <circle cx="7" cy="7" r="5.5"/>
            <path d="M3 3l8 8"/>
          </svg>
        </button>
      )}
      {displayOptions.showDelete && (
        <button
          className={`card-action-simple delete-btn${!capabilities?.can_manage_system_fonts && currentFont.is_system ? ' disabled' : ''}`}
          onClick={(e) => {
            e.stopPropagation()
            if (!capabilities?.can_manage_system_fonts && currentFont.is_system) {
              showTooltip(e, '系统字体不能删除')
              return
            }
            onDelete()
          }}
          onMouseEnter={(e) => showTooltip(e, !capabilities?.can_manage_system_fonts && currentFont.is_system ? '系统字体不能删除' : '删除字体')}
          onMouseLeave={hideTooltip}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round">
            <path d="M2 4h10"/>
            <path d="M5 4V3a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1"/>
            <path d="M4 4v8a1 1 0 0 0 1 1h4a1 1 0 0 0 1-1V4"/>
            <path d="M6 6v5"/>
            <path d="M8 6v5"/>
          </svg>
        </button>
      )}
    </div>
  )

  // 最小模式布局：上方信息栏 + 下方预览文字
  if (minMode) {
    return (
      <div
        className={`font-card-min${isSelected ? ' selected' : ''}`}
        onContextMenu={onContextMenu}
        onClick={onSelect}
      >
        {/* 保护角标 - 卡片右上角 */}
        {isProtected && <span className="protect-corner" title="已保护"></span>}
        {/* 上方信息栏：名称+字重+操作按钮 全部左对齐 */}
        <div className="min-card-header">
          <span
            ref={nameRef}
            className="min-card-name"
            onClick={onShowDetail}
            onMouseEnter={(e) => {
              const el = e.currentTarget
              if (el.scrollWidth > el.clientWidth) {
                showTooltip(e, displayName)
              }
            }}
            onMouseLeave={hideTooltip}
          >{displayName}</span>
          <span 
            ref={weightTriggerRef}
            className={`card-tag weight-trigger${familyMode && weightCount > 1 ? ' clickable' : ''}`}
            tabIndex={familyMode && weightCount > 1 ? 0 : undefined}
            onFocus={checkDropDirection}
          >
            {weightName}
            {familyMode && weightCount > 1 && (
              <div className={`popup weight-dropdown-popup${weightDropUp ? ' dropup' : ''}`}>
                {variants.map((v, idx) => {
                  const vFont = v as FontInfo
                  const vWeightBase = getWeightName(vFont.weight)
                  const vDisplay = vFont.is_italic ? `${vWeightBase}斜体` : vWeightBase
                  return (
                    <div
                      key={idx}
                      className={`popup-item${idx === currentWeightIndex ? ' active' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation()
                        handleSelectWeight(idx)
                        const target = e.currentTarget.closest('.weight-trigger') as HTMLElement
                        if (target) target.blur()
                      }}
                    >
                      {vDisplay}
                    </div>
                  )
                })}
              </div>
            )}
          </span>
          <span
            className="card-tag license-tag clickable"
            tabIndex={0}
            onClick={handleLicenseClick}
          >
            {license}
            <div className="popup license-dropdown-popup">
              <div
                className={`popup-item${license === '免费' ? ' active' : ''}`}
                onClick={(e) => handleSetLicense('免费', e)}
              >
                免费
              </div>
              <div
                className={`popup-item${license === '收费' ? ' active' : ''}`}
                onClick={(e) => handleSetLicense('收费', e)}
              >
                收费
              </div>
              <div
                className={`popup-item${license === '未知' ? ' active' : ''}`}
                onClick={(e) => handleSetLicense('未知', e)}
              >
                未知
              </div>
            </div>
          </span>
          <button
            className="min-card-action"
            onClick={handleCopy}
            onMouseEnter={(e) => showTooltip(e, '复制名称')}
            onMouseLeave={hideTooltip}
          >
            <svg width="12" height="12" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2" y="4" width="8" height="8" rx="1"/>
              <path d="M4 4V2.5a1 1 0 0 1 1-1h6.5a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1H10"/>
            </svg>
          </button>
          <button
            className={`min-card-action${inCompare ? ' active' : ''}`}
            onClick={(e) => { e.stopPropagation(); onToggleCompare() }}
            onMouseEnter={(e) => showTooltip(e, inCompare ? '移出对比' : '加入对比')}
            onMouseLeave={hideTooltip}
          >
            {inCompare ? (
              <svg width="12" height="12" viewBox="0 0 14 14">
                <rect x="2" y="2" width="2" height="10" rx="0.5" fill="currentColor"/>
                <rect x="6" y="4" width="2" height="8" rx="0.5" fill="currentColor"/>
                <rect x="10" y="2" width="2" height="10" rx="0.5" fill="currentColor"/>
              </svg>
            ) : (
              <svg width="12" height="12" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round">
                <path d="M3 2v10"/>
                <path d="M7 4v8"/>
                <path d="M11 2v10"/>
              </svg>
            )}
          </button>
        </div>
        {/* 下方预览文字 */}
        <div
          className="min-card-preview"
          style={{
            fontSize: `${fontSize}px`,
            fontFamily: postscriptName 
              ? `'${uniqueFontName}', "${postscriptName}", "${cssFontFamily}"`
              : `'${uniqueFontName}', "${cssFontFamily}"`,
            fontWeight: currentFont.weight,
            fontStyle: currentFont.is_italic ? 'italic' : 'normal',
          }}
        >
          {previewText}
        </div>
      </div>
    )
  }

  // 窗口模式布局（grid）：左边预览 + 右边三行信息
  return (
    <div 
      className={`font-card-simple${isSelected ? ' selected' : ''}`}
      onContextMenu={onContextMenu}
      onClick={onSelect}
    >
      {/* 保护角标 - 卡片右上角 */}
      {isProtected && <span className="protect-corner" title="已保护"></span>}
      {/* 左边预览区 */}
      <div
        className="card-preview-main"
        style={{
          fontSize: `${fontSize}px`,
          fontFamily: postscriptName 
            ? `'${uniqueFontName}', "${postscriptName}", "${cssFontFamily}"`
            : `'${uniqueFontName}', "${cssFontFamily}"`,
          fontWeight: currentFont.weight,
          fontStyle: currentFont.is_italic ? 'italic' : 'normal',
        }}
      >
        {previewText}
      </div>
      
      {/* 右边信息区 - 三行布局 */}
      <div className="card-info-area">
        {/* 第一行：名称 */}
        <div className="card-row-1">
          <span
            ref={nameRef}
            className="card-name"
            onClick={onShowDetail}
            onMouseEnter={(e) => {
              const el = e.currentTarget
              if (el.scrollWidth > el.clientWidth) {
                showTooltip(e, displayName)
              }
            }}
            onMouseLeave={hideTooltip}
          >{displayName}</span>
        </div>

        {/* 第二行：字重、版权、语言、来源，用|分割 */}
        <div className="card-row-2">
          {displayOptions.showWeight && (
            <span 
              ref={weightTriggerRef}
              className={`card-tag weight-trigger${familyMode && weightCount > 1 ? ' clickable' : ''}`}
              tabIndex={familyMode && weightCount > 1 ? 0 : undefined}
              onFocus={checkDropDirection}
            >
              {weightName}
              {familyMode && weightCount > 1 && (
                <div className={`popup weight-dropdown-popup${weightDropUp ? ' dropup' : ''}`}>
                  {variants.map((v, idx) => {
                    const vFont = v as FontInfo
                    const vWeightBase = getWeightName(vFont.weight)
                    // 斜体显示：字重后标注"斜体"
                    const vDisplay = vFont.is_italic ? `${vWeightBase}斜体` : vWeightBase
                    return (
                      <div
                        key={idx}
                        className={`popup-item${idx === currentWeightIndex ? ' active' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          handleSelectWeight(idx)
                          // 关闭弹出面板
                          const target = e.currentTarget.closest('.weight-trigger') as HTMLElement
                          if (target) target.blur()
                        }}
                      >
                        {vDisplay}
                      </div>
                    )
                  })}
                </div>
              )}
            </span>
          )}
          {displayOptions.showWeight && (displayOptions.showLicense || displayOptions.showScript || displayOptions.showSource) && (
            <span className="card-tag-divider-text">|</span>
          )}
          {displayOptions.showLicense && (
            <span 
              className="card-tag license-tag clickable"
              tabIndex={0}
              onClick={handleLicenseClick}
            >
              {license}
              <div className="popup license-dropdown-popup">
                <div
                  className={`popup-item${license === '免费' ? ' active' : ''}`}
                  onClick={(e) => handleSetLicense('免费', e)}
                >
                  免费
                </div>
                <div
                  className={`popup-item${license === '收费' ? ' active' : ''}`}
                  onClick={(e) => handleSetLicense('收费', e)}
                >
                  收费
                </div>
                <div
                  className={`popup-item${license === '未知' ? ' active' : ''}`}
                  onClick={(e) => handleSetLicense('未知', e)}
                >
                  未知
                </div>
              </div>
            </span>
          )}
          {displayOptions.showLicense && (displayOptions.showScript || displayOptions.showSource) && (
            <span className="card-tag-divider-text">|</span>
          )}
          {displayOptions.showScript && (
            <span className="card-tag">{displayScript}</span>
          )}
          {displayOptions.showScript && displayOptions.showSource && (
            <span className="card-tag-divider-text">|</span>
          )}
          {displayOptions.showSource && (
            <span className="card-tag">{source}</span>
          )}
        </div>
        
        {/* 第三行：操作图标 */}
        <div className="card-row-3">
          {renderActions()}
        </div>
      </div>
    </div>
  )
}

export default FontCard

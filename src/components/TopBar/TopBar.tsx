/**
 * TopBar 组件 - 顶部工具栏
 * 窗口模式：[搜索] [预览文字] [字号] | [收藏] [标签] [禁用] [删除] | [确认] [取消] [反选]
 * 最小模式：[栏目图标...] [置顶][关闭] | [搜索] [字族]
 */

import { PinIcon, MinimizeIcon, MaximizeIcon, CloseIcon, SearchIcon, CloseIcon as CloseIconX } from '../ui/Icons'
import PreviewSizeControl from '../common/PreviewSizeControl'
import { getCurrentWindowSafe } from '../../utils/tauriWindow'

const appWindow = getCurrentWindowSafe()

// 栏目图标组件
const NavIcon = ({ name }: { name: string }) => {
  const icons: Record<string, React.ReactNode> = {
    '全部': <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>,
    '系统': <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>,
    '用户': <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/></svg>,
    '收藏': <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>,
    '标签': <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z"/><circle cx="7" cy="7" r="1.5"/></svg>
  }
  return icons[name] || null
}

interface TopBarProps {
  // 搜索
  searchTerm: string
  onSearchChange: (value: string) => void
  // 预览文字
  previewText: string
  onPreviewChange: (value: string) => void
  // 字号
  fontSize: number
  onFontSizeChange: (value: number) => void
  // 字族模式
  familyMode: boolean
  onToggleFamilyMode: () => void
  // 导入/扫描
  onImport: () => void
  onScan: () => void
  // 窗口控制
  alwaysOnTop: boolean
  onToggleAlwaysOnTop: () => void
  onMaximize: () => void
  // Tooltip
  showTooltip: (e: React.MouseEvent, text: string) => void
  hideTooltip: () => void
  // 最小模式
  minMode?: boolean
  minSidebarItems?: string[]
  selectedPrimary?: string
  selectedSource?: string
  onNavClick?: (name: string) => void
  showFilterBar?: boolean
}

function TopBar({
  searchTerm,
  onSearchChange,
  previewText,
  onPreviewChange,
  fontSize,
  onFontSizeChange,
  familyMode,
  onToggleFamilyMode,
  onImport,
  onScan,
  alwaysOnTop,
  onToggleAlwaysOnTop,
  onMaximize,
  showTooltip,
  hideTooltip,
  minMode = false,
  minSidebarItems = ['系统', '用户', '收藏', '标签'],
  selectedPrimary = '全部',
  selectedSource = '',
  onNavClick,
  showFilterBar = true,
}: TopBarProps) {
  const handleMinimize = () => appWindow.minimize()
  const handleClose = () => appWindow.close()

  // 最小模式布局
  if (minMode) {
    return (
      <header className={`main-top min-top${!showFilterBar ? ' no-filter-bar' : ''}`}>
        {/* 第一行：栏目图标 + 拖拽区域 + 窗口控制 */}
        <div className="min-row-first">
          <div className="min-nav-icons">
            {minSidebarItems.map(name => {
              // 统一用 selectedPrimary 判断选中状态
              const isActive = selectedPrimary === name
              return (
                <div
                  key={name}
                  className={`min-nav-item${isActive ? ' active' : ''}`}
                  onClick={() => onNavClick?.(name)}
                  onMouseEnter={(e) => showTooltip(e, name)}
                  onMouseLeave={hideTooltip}
                >
                  <NavIcon name={name} />
                </div>
              )
            })}
          </div>
          <div className="min-drag-area" data-tauri-drag-region></div>
          <div className="min-window-controls">
            <button
              className={`window-btn${alwaysOnTop ? ' active' : ''}`}
              onClick={onToggleAlwaysOnTop}
              onMouseEnter={(e) => showTooltip(e, alwaysOnTop ? '取消置顶' : '窗口置顶')}
              onMouseLeave={hideTooltip}
            >
              <PinIcon />
            </button>
            <button
              className="window-btn close"
              onClick={handleClose}
              onMouseEnter={(e) => showTooltip(e, '关闭')}
              onMouseLeave={hideTooltip}
            >
              <CloseIcon />
            </button>
          </div>
        </div>
        
        {/* 第二行：搜索框 + 字族开关 组合 */}
        <div className="top-toolbar">
          <div className="toolbar-search-group">
            <div className="toolbar-search-input-wrapper">
              <span className="search-icon"><SearchIcon /></span>
              <input 
                className="toolbar-search-input" 
                placeholder="搜索字体" 
                value={searchTerm} 
                onChange={e => onSearchChange(e.currentTarget.value)}
              />
              {searchTerm && (
                <button className="search-clear-btn" onClick={() => onSearchChange('')}>
                  <CloseIconX />
                </button>
              )}
            </div>
            <div className="toolbar-divider"></div>
            <div 
              className={`toolbar-family-toggle ${familyMode ? 'active' : ''}`}
              onClick={onToggleFamilyMode}
              onMouseEnter={(e) => showTooltip(e, '字族开关')}
              onMouseLeave={hideTooltip}
            >
              {familyMode ? '开' : '关'}
            </div>
          </div>
        </div>
      </header>
    )
  }

  // 窗口模式布局
  return (
    <header className={`main-top${!showFilterBar ? ' no-filter-bar' : ''}`} data-tauri-drag-region>
      {/* 第一行：拖拽区域 + 窗口控制按钮 */}
      <div className="top-row-first">
        <div className="drag-area" data-tauri-drag-region></div>
        <div className="window-controls">
          <button
            className={`window-btn${alwaysOnTop ? ' active' : ''}`}
            onClick={onToggleAlwaysOnTop}
            onMouseEnter={(e) => showTooltip(e, alwaysOnTop ? '取消置顶' : '窗口置顶')}
            onMouseLeave={hideTooltip}
          >
            <PinIcon />
          </button>
          <button
            className="window-btn"
            onClick={handleMinimize}
            onMouseEnter={(e) => showTooltip(e, '最小化')}
            onMouseLeave={hideTooltip}
          >
            <MinimizeIcon />
          </button>
          <button
            className="window-btn"
            onClick={onMaximize}
            onMouseEnter={(e) => showTooltip(e, '最大化')}
            onMouseLeave={hideTooltip}
          >
            <MaximizeIcon />
          </button>
          <button
            className="window-btn close-btn"
            onClick={handleClose}
            onMouseEnter={(e) => showTooltip(e, '关闭')}
            onMouseLeave={hideTooltip}
          >
            <CloseIcon />
          </button>
        </div>
      </div>

      {/* 第二行：工具栏 */}
      <div className="top-toolbar">
        {/* 搜索框 + 字族开关 组合 */}
        <div className="toolbar-search-group">
          <div className="toolbar-search-input-wrapper">
            <span className="search-icon"><SearchIcon /></span>
            <input 
              className="toolbar-search-input" 
              placeholder="搜索字体" 
              value={searchTerm} 
              onChange={e => onSearchChange(e.currentTarget.value)}
            />
            {searchTerm && (
              <button className="search-clear-btn" onClick={() => onSearchChange('')}>
                <CloseIconX />
              </button>
            )}
          </div>
          <div className="toolbar-divider"></div>
          <div 
            className={`toolbar-family-toggle ${familyMode ? 'active' : ''}`}
            onClick={onToggleFamilyMode}
            onMouseEnter={(e) => showTooltip(e, '字族开关')}
            onMouseLeave={hideTooltip}
          >
            {familyMode ? '开' : '关'}
          </div>
        </div>

        {/* 预览文字 + 字号 组合 */}
        <PreviewSizeControl
          previewText={previewText}
          onPreviewChange={onPreviewChange}
          fontSize={fontSize}
          onFontSizeChange={onFontSizeChange}
          showDivider={true}
        />

        {/* 导入/扫描按钮组 */}
        <div className="toolbar-action-group">
          <button 
            className="toolbar-action-btn"
            onClick={onImport}
            onMouseEnter={(e) => showTooltip(e, '导入字体文件')}
            onMouseLeave={hideTooltip}
          >
            导入
          </button>
          <button 
            className="toolbar-action-btn"
            onClick={onScan}
            onMouseEnter={(e) => showTooltip(e, '扫描系统字体')}
            onMouseLeave={hideTooltip}
          >
            扫描
          </button>
        </div>
      </div>
    </header>
  )
}

export default TopBar

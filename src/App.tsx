import { useState, useEffect, useMemo, useCallback, memo, useRef } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { open } from '@tauri-apps/plugin-dialog'
import { getCurrentWindow } from '@tauri-apps/api/window'
import './App.css'

// 获取当前窗口实例
const appWindow = getCurrentWindow()

// 图标组件 - 窗口控制按钮风格（细线扁平，统一基准）
const SettingIcon = () => (
  <svg width="12" height="8" viewBox="0 0 15 10" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M0.5 1h14M0.5 5h14M0.5 9h14" stroke="currentColor" strokeWidth="1"/>
  </svg>
)

const MinimizeIcon = () => (
  <svg width="12" height="8" viewBox="0 0 15 10" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M0.5 5h14" stroke="currentColor" strokeWidth="1"/>
  </svg>
)

const LayoutIcon = () => (
  <svg width="12" height="8" viewBox="0 0 15 10" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="1" y="0.5" width="13" height="9" stroke="currentColor" strokeWidth="1" fill="none"/>
  </svg>
)

const CloseIcon = () => (
  <svg width="12" height="8" viewBox="0 0 15 10" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M2 0.5l11 9M13 0.5l-11 9" stroke="currentColor" strokeWidth="1"/>
  </svg>
)

const SearchIcon = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="5.5" cy="5.5" r="4.5" stroke="currentColor" strokeWidth="1" fill="none"/>
    <path d="M9 9l4 4" stroke="currentColor" strokeWidth="1"/>
  </svg>
)

// 卡片操作图标 - 14x14
const FavoriteIcon = ({ filled }: { filled?: boolean }) => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill={filled ? "currentColor" : "none"} xmlns="http://www.w3.org/2000/svg">
    <path d="M7 12l-5.2-4.5c-1.5-1.3-1.5-3.4 0-4.7 1.2-1 3-1 4.2 0l1 0.9 1-0.9c1.2-1 3-1 4.2 0 1.5 1.3 1.5 3.4 0 4.7L7 12z" stroke="currentColor" strokeWidth="1"/>
  </svg>
)

const CompareIcon = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="1" y="2" width="5" height="10" stroke="currentColor" strokeWidth="1" fill="none"/>
    <rect x="8" y="2" width="5" height="10" stroke="currentColor" strokeWidth="1" fill="none"/>
  </svg>
)

const DisableIcon = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="7" cy="7" r="6" stroke="currentColor" strokeWidth="1"/>
    <path d="M2 12L12 2" stroke="currentColor" strokeWidth="1"/>
  </svg>
)

const DeleteIcon = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M2 4h10M5 4V2h4v2M3 4v8c0 .6.4 1 1 1h6c.6 0 1-.4 1-1V4" stroke="currentColor" strokeWidth="1"/>
  </svg>
)

// 类型定义
interface FontInfo {
  family: string
  preferred_family: string | null
  family_zh: string | null
  style: string
  weight: number
  is_italic: boolean
  path: string
  file_size: number
  is_variable: boolean
  format: string
  postscript_name: string | null
  is_system: boolean
  scripts: string[]
}

interface ScanResult {
  count: number
  fonts: FontInfo[]
  elapsed_ms: number
  errors: string[]
}

interface BackupInfo {
  id: string
  timestamp: string
  original_path: string
  backup_path: string
  family: string | null
  style: string | null
  file_size: number
  file_hash: string
  restored: boolean
}

type FontFilter = 'all' | 'system' | 'user'
type LangFilter = 'all' | 'chinese' | 'english' | 'other'

// 字重名称转换
const getWeightName = (w: number) => w >= 900 ? '黑' : w >= 800 ? '特粗' : w >= 700 ? '粗' : w >= 600 ? '半粗' : w >= 500 ? '中等' : w >= 400 ? '常规' : w >= 300 ? '细' : w >= 200 ? '特细' : '极细'

// 字体卡片组件 - 使用 memo 优化
interface FontCardProps {
  font: FontInfo
  displayName: string
  isFavorite: boolean
  isDisabled: boolean
  isSelected?: boolean
  batchMode?: boolean
  previewText: string
  fontSize: number
  onContextMenu: (e: React.MouseEvent, font: FontInfo) => void
  onToggleFavorite: (path: string) => void
  onAddToCompare: (font: FontInfo) => void
  onToggleFont: (path: string) => void
  onDeleteFont: (font: FontInfo) => void
  onToggleSelection?: (path: string) => void
  showTooltip: (text: string, element: HTMLElement | null) => void
  hideTooltip: () => void
}

const FontCard = memo(function FontCard({
  font,
  displayName,
  isFavorite,
  isDisabled,
  isSelected,
  batchMode,
  previewText,
  fontSize,
  onContextMenu,
  onToggleFavorite,
  onAddToCompare,
  onToggleFont,
  onDeleteFont,
  onToggleSelection,
  showTooltip,
  hideTooltip
}: FontCardProps) {
  const nameRef = useRef<HTMLSpanElement>(null)
  
  return (
    <div 
      className={`font-card ${isDisabled ? 'disabled' : ''} ${isSelected ? 'selected' : ''}`}
      onContextMenu={e => onContextMenu(e, font)}
      onClick={() => batchMode && onToggleSelection?.(font.path)}>
      {batchMode && (
        <div className="card-checkbox">
          <div className={`checkbox ${isSelected ? 'checked' : ''}`}>
            {isSelected && <span className="checkmark">✓</span>}
          </div>
        </div>
      )}
      <div className="card-meta">
        <div className="card-meta-left">
          <span 
            ref={nameRef}
            className="family-name"
            onMouseEnter={() => showTooltip(displayName, nameRef.current)}
            onMouseLeave={hideTooltip}
          >{displayName}</span>
          <span className="weight-label">{getWeightName(font.weight)}{font.is_italic ? ' 斜体' : ''}</span>
        </div>
        <div className="card-meta-right">
          <span className="meta-tag">{font.scripts?.some(s => s === 'Chinese' || s === 'CJK') ? '中文' : '英文'} | {font.is_system ? '系统' : '用户'}</span>
          <div className="card-actions">
            <button className="card-action-btn" onClick={e => { e.stopPropagation(); onToggleFavorite(font.path); }}><FavoriteIcon filled={isFavorite} /></button>
            <button className="card-action-btn" onClick={e => { e.stopPropagation(); onAddToCompare(font); }}><CompareIcon /></button>
          </div>
        </div>
      </div>
      <div className="card-preview" style={{ fontFamily: font.family, fontWeight: font.weight, fontStyle: font.is_italic ? 'italic' : 'normal', fontSize: `${fontSize}px` }}>
        {previewText}
      </div>
    </div>
  )
})

// 字族卡片组件
interface FamilyCardProps {
  name: string
  fontList: FontInfo[]
  selectedIndex: number
  isFavorite: boolean
  isDisabled: boolean
  isSelected?: boolean
  batchMode?: boolean
  previewText: string
  fontSize: number
  onContextMenu: (e: React.MouseEvent, font: FontInfo) => void
  onToggleFavorite: (path: string) => void
  onAddToCompare: (font: FontInfo) => void
  onToggleFont: (path: string) => void
  onDeleteFont: (font: FontInfo) => void
  onWeightClick: (family: string, x: number, y: number) => void
  onToggleSelection?: (path: string) => void
  showTooltip: (text: string, element: HTMLElement | null) => void
  hideTooltip: () => void
}

const FamilyCard = memo(function FamilyCard({
  name,
  fontList,
  selectedIndex,
  isFavorite,
  isDisabled,
  isSelected,
  batchMode,
  previewText,
  fontSize,
  onContextMenu,
  onToggleFavorite,
  onAddToCompare,
  onToggleFont,
  onDeleteFont,
  onWeightClick,
  onToggleSelection,
  showTooltip,
  hideTooltip
}: FamilyCardProps) {
  const font = fontList[selectedIndex] || fontList[0]
  const nameRef = useRef<HTMLSpanElement>(null)
  
  return (
    <div 
      className={`font-card ${isDisabled ? 'disabled' : ''} ${isSelected ? 'selected' : ''}`}
      onContextMenu={e => onContextMenu(e, font)}
      onClick={() => batchMode && onToggleSelection?.(font.path)}>
      {batchMode && (
        <div className="card-checkbox">
          <div className={`checkbox ${isSelected ? 'checked' : ''}`}>
            {isSelected && <span className="checkmark">✓</span>}
          </div>
        </div>
      )}
      <div className="card-meta">
        <div className="card-meta-left">
          <span 
            ref={nameRef}
            className="family-name"
            onMouseEnter={() => showTooltip(name, nameRef.current)}
            onMouseLeave={hideTooltip}
          >{name}</span>
        </div>
        <div className="card-meta-right">
          <span 
            className="meta-tag weight-selector"
            onClick={e => { 
              e.stopPropagation(); 
              const rect = e.currentTarget.getBoundingClientRect();
              onWeightClick(name, rect.left, rect.bottom + 4);
            }}
          >
            {font.scripts?.some(s => s === 'Chinese' || s === 'CJK') ? '中文' : '英文'} | {font.is_system ? '系统' : '用户'} | {fontList.length}重
          </span>
          <div className="card-actions">
            <button className="card-action-btn" onClick={e => { e.stopPropagation(); onToggleFavorite(font.path); }}><FavoriteIcon filled={isFavorite} /></button>
            <button className="card-action-btn" onClick={e => { e.stopPropagation(); onAddToCompare(font); }}><CompareIcon /></button>
          </div>
        </div>
      </div>
      <div className="card-preview" style={{ fontFamily: font.family, fontWeight: font.weight, fontStyle: font.is_italic ? 'italic' : 'normal', fontSize: `${fontSize}px` }}>
        {previewText}
      </div>
    </div>
  )
})

// 虚拟列表网格组件
const CARD_WIDTH = 260
const CARD_HEIGHT = 80
const GAP = 15

interface VirtualFontGridProps {
  familyMode: boolean
  filteredFonts: FontInfo[]
  groupedFonts: Map<string, FontInfo[]>
  familySelectedIndex: { [key: string]: number }
  favoriteFonts: Set<string>
  disabledFonts: Set<string>
  selectedFonts: Set<string>
  batchMode: boolean
  previewText: string
  fontSize: number
  onContextMenu: (e: React.MouseEvent, font: FontInfo) => void
  onToggleFavorite: (path: string) => void
  onAddToCompare: (font: FontInfo) => void
  onToggleFont: (path: string) => void
  onDeleteFont: (font: FontInfo) => void
  onWeightClick: (family: string, x: number, y: number) => void
  onToggleSelection: (path: string) => void
  getDisplayName: (font: FontInfo) => string
  showTooltip: (text: string, element: HTMLElement | null) => void
  hideTooltip: () => void
}

// Cell 渲染组件
const Cell = memo(function Cell({
  item,
  familySelectedIndex,
  favoriteFonts,
  disabledFonts,
  selectedFonts,
  batchMode,
  previewText,
  fontSize,
  onContextMenu,
  onToggleFavorite,
  onAddToCompare,
  onToggleFont,
  onDeleteFont,
  onWeightClick,
  onToggleSelection,
  getDisplayName,
  showTooltip,
  hideTooltip
}: {
  item: { type: 'family'; name: string; fontList: FontInfo[] } | { type: 'font'; font: FontInfo }
  familySelectedIndex: { [key: string]: number }
  favoriteFonts: Set<string>
  disabledFonts: Set<string>
  selectedFonts: Set<string>
  batchMode: boolean
  previewText: string
  fontSize: number
  onContextMenu: (e: React.MouseEvent, font: FontInfo) => void
  onToggleFavorite: (path: string) => void
  onAddToCompare: (font: FontInfo) => void
  onToggleFont: (path: string) => void
  onDeleteFont: (font: FontInfo) => void
  onWeightClick: (family: string, x: number, y: number) => void
  onToggleSelection: (path: string) => void
  getDisplayName: (font: FontInfo) => string
  showTooltip: (text: string, element: HTMLElement | null) => void
  hideTooltip: () => void
}) {
  if (item.type === 'family') {
    const selectedIndex = familySelectedIndex[item.name] ?? 0
    const font = item.fontList[selectedIndex] || item.fontList[0]
    const isFavorite = favoriteFonts.has(font.path)
    const isDisabled = disabledFonts.has(font.path)
    const isSelected = selectedFonts.has(font.path)

    return (
      <FamilyCard
        name={item.name}
        fontList={item.fontList}
        selectedIndex={selectedIndex}
        isFavorite={isFavorite}
        isDisabled={isDisabled}
        isSelected={isSelected}
        batchMode={batchMode}
        previewText={previewText}
        fontSize={fontSize}
        onContextMenu={onContextMenu}
        onToggleFavorite={onToggleFavorite}
        onAddToCompare={onAddToCompare}
        onToggleFont={onToggleFont}
        onDeleteFont={onDeleteFont}
        onWeightClick={onWeightClick}
        onToggleSelection={onToggleSelection}
        showTooltip={showTooltip}
        hideTooltip={hideTooltip}
      />
    )
  } else {
    const font = item.font
    const isFavorite = favoriteFonts.has(font.path)
    const isDisabled = disabledFonts.has(font.path)
    const isSelected = selectedFonts.has(font.path)

    return (
      <FontCard
        font={font}
        displayName={getDisplayName(font)}
        isFavorite={isFavorite}
        isDisabled={isDisabled}
        isSelected={isSelected}
        batchMode={batchMode}
        previewText={previewText}
        fontSize={fontSize}
        onContextMenu={onContextMenu}
        onToggleFavorite={onToggleFavorite}
        onAddToCompare={onAddToCompare}
        onToggleFont={onToggleFont}
        onDeleteFont={onDeleteFont}
        onToggleSelection={onToggleSelection}
        showTooltip={showTooltip}
        hideTooltip={hideTooltip}
      />
    )
  }
})

const VirtualFontGrid = memo(function VirtualFontGrid({
  familyMode,
  filteredFonts,
  groupedFonts,
  familySelectedIndex,
  favoriteFonts,
  disabledFonts,
  selectedFonts,
  batchMode,
  previewText,
  fontSize,
  onContextMenu,
  onToggleFavorite,
  onAddToCompare,
  onToggleFont,
  onDeleteFont,
  onWeightClick,
  onToggleSelection,
  getDisplayName,
  showTooltip,
  hideTooltip
}: VirtualFontGridProps) {
  // 根据模式计算数据
  const items = useMemo(() => {
    if (familyMode) {
      return Array.from(groupedFonts.entries()).map(([name, fontList]) => ({
        type: 'family' as const,
        name,
        fontList
      }))
    } else {
      return filteredFonts.map(font => ({
        type: 'font' as const,
        font
      }))
    }
  }, [familyMode, filteredFonts, groupedFonts])

  return (
    <div className="font-grid">
      {items.map((item) => (
        <Cell
          key={item.type === 'family' ? item.name : item.font.path}
          item={item}
          familySelectedIndex={familySelectedIndex}
          favoriteFonts={favoriteFonts}
          disabledFonts={disabledFonts}
          selectedFonts={selectedFonts}
          batchMode={batchMode}
          previewText={previewText}
          fontSize={fontSize}
          onContextMenu={onContextMenu}
          onToggleFavorite={onToggleFavorite}
          onAddToCompare={onAddToCompare}
          onToggleFont={onToggleFont}
          onDeleteFont={onDeleteFont}
          onWeightClick={onWeightClick}
          onToggleSelection={onToggleSelection}
          getDisplayName={getDisplayName}
          showTooltip={showTooltip}
          hideTooltip={hideTooltip}
        />
      ))}
    </div>
  )
})

// 主组件
function App() {
  // 状态
  const [fonts, setFonts] = useState<FontInfo[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [disabledFonts, setDisabledFonts] = useState<Set<string>>(new Set())
  const [searchTerm, setSearchTerm] = useState('')
  const [backups, setBackups] = useState<BackupInfo[]>([])
  const [fontFilter, setFontFilter] = useState<FontFilter>('all')
  const [langFilter, setLangFilter] = useState<LangFilter>('all')
  const [previewText, setPreviewText] = useState(() => localStorage.getItem('typevault_preview') || '字归其匣，即启即用！')
  const [previewInput, setPreviewInput] = useState(() => localStorage.getItem('typevault_preview') || '字归其匣，即启即用！')
  const [favoriteFonts, setFavoriteFonts] = useState<Set<string>>(new Set())
  const [familyMode, setFamilyMode] = useState(false)
  const [familyModeLoading, setFamilyModeLoading] = useState(false)
  const [batchMode, setBatchMode] = useState(false)
  const [selectedFonts, setSelectedFonts] = useState<Set<string>>(new Set())
  const [compareFonts, setCompareFonts] = useState<FontInfo[]>([])
  const [fontSize, setFontSize] = useState(26)
  const [sliderValue, setSliderValue] = useState(26)
  const [sizeInputValue, setSizeInputValue] = useState('26')
  const [_actionLoading, setActionLoading] = useState<string | null>(null)
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; font: FontInfo | null } | null>(null)
  const [sidebarVisible, setSidebarVisible] = useState(true)
  const [_styleFilter, setStyleFilter] = useState<string>('all')
  const [activeNav, setActiveNav] = useState<string>('all')
  const [editingTag, setEditingTag] = useState<string | null>(null)
  const [tagNames, setTagNames] = useState<{[key: string]: string}>({
    'title': '标题',
    'body': '正文',
    'mono': '等宽',
    'custom': '自定义'
  })
  const [familySelectedIndex, setFamilySelectedIndex] = useState<{[key: string]: number}>({})
  const [weightDropdown, setWeightDropdown] = useState<{family: string, x: number, y: number} | null>(null)
  const [settingsDropdown, setSettingsDropdown] = useState<{x: number, y: number} | null>(null)
  const [tooltip, setTooltip] = useState<{text: string, x: number, y: number} | null>(null)
  const [isScrolling, setIsScrolling] = useState(false)
  const scrollTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const contentAreaRef = useRef<HTMLDivElement | null>(null)

  // tooltip处理函数
  const showTooltip = useCallback((text: string, element: HTMLElement | null) => {
    if (element && element.scrollWidth > element.clientWidth) {
      const rect = element.getBoundingClientRect()
      setTooltip({ text, x: rect.left, y: rect.bottom + 4 })
    }
  }, [])

  const hideTooltip = useCallback(() => {
    setTooltip(null)
  }, [])

  // 优化的字族模式切换 - 使用延迟渲染避免卡顿
  const toggleFamilyMode = useCallback(() => {
    if (familyModeLoading) return // 防止重复点击
    
    setFamilyModeLoading(true)
    // 使用 setTimeout 让 UI 有时间更新
    setTimeout(() => {
      setFamilyMode(prev => !prev)
      // 等待下一帧渲染完成
      requestAnimationFrame(() => {
        setFamilyModeLoading(false)
      })
    }, 50)
  }, [familyModeLoading])

  // 滚动事件处理
  const handleScroll = useCallback(() => {
    setIsScrolling(true)
    if (scrollTimeoutRef.current) {
      clearTimeout(scrollTimeoutRef.current)
    }
    scrollTimeoutRef.current = setTimeout(() => {
      setIsScrolling(false)
    }, 1000)
  }, [])

  // 测试数据
  const mockFonts: FontInfo[] = [
    { family: 'HarmonyOS Sans SC', preferred_family: null, family_zh: '鸿蒙黑体', style: 'Regular', weight: 400, is_italic: false, path: '/tmp/font1.ttf', file_size: 1024000, is_variable: true, format: 'ttf', postscript_name: 'HarmonyOS-Sans-SC', is_system: true, scripts: ['Chinese', 'CJK'] },
    { family: 'HarmonyOS Sans SC', preferred_family: null, family_zh: '鸿蒙黑体', style: 'Medium', weight: 500, is_italic: false, path: '/tmp/font2.ttf', file_size: 1024000, is_variable: true, format: 'ttf', postscript_name: 'HarmonyOS-Sans-SC-Medium', is_system: true, scripts: ['Chinese', 'CJK'] },
    { family: 'HarmonyOS Sans SC', preferred_family: null, family_zh: '鸿蒙黑体', style: 'Bold', weight: 700, is_italic: false, path: '/tmp/font3.ttf', file_size: 1024000, is_variable: true, format: 'ttf', postscript_name: 'HarmonyOS-Sans-SC-Bold', is_system: true, scripts: ['Chinese', 'CJK'] },
    { family: 'Source Han Serif', preferred_family: null, family_zh: '思源宋体', style: 'Regular', weight: 400, is_italic: false, path: '/tmp/font4.ttf', file_size: 2048000, is_variable: false, format: 'otf', postscript_name: 'SourceHanSerif-SC', is_system: false, scripts: ['Chinese', 'CJK'] },
    { family: 'Source Han Serif', preferred_family: null, family_zh: '思源宋体', style: 'Bold', weight: 700, is_italic: false, path: '/tmp/font5.ttf', file_size: 2048000, is_variable: false, format: 'otf', postscript_name: 'SourceHanSerif-SC-Bold', is_system: false, scripts: ['Chinese', 'CJK'] },
    { family: 'Fira Code', preferred_family: null, family_zh: null, style: 'Regular', weight: 400, is_italic: false, path: '/tmp/font6.ttf', file_size: 512000, is_variable: false, format: 'ttf', postscript_name: 'FiraCode', is_system: false, scripts: ['Latin'] },
  ]

  // 初始化 - 使用测试数据
  useEffect(() => {
    // 开发模式使用测试数据
    if (import.meta.env.DEV) {
      setFonts(mockFonts)
    }
    loadDisabledFonts()
    loadFavorites()
  }, [])

  useEffect(() => {
    loadBackups()
  }, [])

  // 预览文字防抖更新 + 保存到 localStorage
  useEffect(() => {
    const timer = setTimeout(() => {
      setPreviewText(previewInput)
      localStorage.setItem('typevault_preview', previewInput)
    }, 300)
    return () => clearTimeout(timer)
  }, [previewInput])

  // 数据加载
  const loadDisabledFonts = async () => {
    try {
      const disabled = await invoke<string[] | null>('get_disabled_fonts')
      setDisabledFonts(new Set(disabled || []))
    } catch (e) {
      console.error('加载禁用字体失败:', e)
    }
  }

  const loadFavorites = () => {
    const saved = localStorage.getItem('typevault_favorites')
    if (saved) setFavoriteFonts(new Set(JSON.parse(saved)))
  }

  const saveFavorites = (favorites: Set<string>) => {
    localStorage.setItem('typevault_favorites', JSON.stringify([...favorites]))
  }

  const loadBackups = async () => {
    try {
      const result = await invoke<BackupInfo[] | null>('query_backups', { filter: { only_not_restored: false } })
      setBackups(result || [])
    } catch (e) {
      console.error('加载备份失败:', e)
    }
  }

  // 扫描
  const scanFonts = async () => {
    setLoading(true)
    setError(null)
    // 强制让 UI 更新显示 loading 状态
    await new Promise(resolve => setTimeout(resolve, 100))
    const startTime = Date.now()
    try {
      const result = await invoke<ScanResult>('scan_fonts')
      setFonts(result.fonts)
    } catch (e) {
      setError(String(e))
    } finally {
      // 确保loading至少显示800ms，让用户能看到提示
      const elapsed = Date.now() - startTime
      const minDisplayTime = 800
      if (elapsed < minDisplayTime) {
        await new Promise(resolve => setTimeout(resolve, minDisplayTime - elapsed))
      }
      setLoading(false)
    }
  }

  // 导入
  const importFonts = async () => {
    try {
      const selected = await open({
        multiple: true,
        filters: [{ name: '字体', extensions: ['ttf', 'otf', 'ttc', 'woff', 'woff2'] }]
      })
      if (selected) {
        const paths = Array.isArray(selected) ? selected : [selected]
        for (const path of paths) {
          await invoke('import_font', { path })
        }
        await scanFonts()
      }
    } catch (e) {
      setError(String(e))
    }
  }

  // 刷新缓存
  const refreshCache = async () => {
    setActionLoading('cache')
    try {
      await invoke('refresh_font_cache')
    } catch (e) {
      setError(String(e))
    } finally {
      setActionLoading(null)
    }
  }

  // 字体操作
  const toggleFont = async (path: string) => {
    setActionLoading(path)
    try {
      if (disabledFonts.has(path)) {
        await invoke('enable_font', { path })
        setDisabledFonts(prev => { const n = new Set(prev); n.delete(path); return n })
      } else {
        await invoke('disable_font', { path })
        setDisabledFonts(prev => new Set(prev).add(path))
      }
    } catch (e) {
      setError(String(e))
    } finally {
      setActionLoading(null)
    }
  }

  const deleteFont = async (font: FontInfo) => {
    if (!confirm(`确定删除 "${font.family}"？`)) return
    setActionLoading(font.path)
    try {
      await invoke('delete_font', { path: font.path, family: font.family, style: font.style })
      setFonts(prev => prev.filter(f => f.path !== font.path))
    } catch (e) {
      setError(String(e))
    } finally {
      setActionLoading(null)
    }
  }

  const backupFont = async (font: FontInfo) => {
    setActionLoading(font.path)
    try {
      await invoke('backup_font', { path: font.path, family: font.family, style: font.style })
      loadBackups()
    } catch (e) {
      setError(String(e))
    } finally {
      setActionLoading(null)
    }
  }

  // 收藏
  const toggleFavorite = (path: string) => {
    setFavoriteFonts(prev => {
      const next = new Set(prev)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      saveFavorites(next)
      return next
    })
  }

  // 对比
  const addToCompare = (font: FontInfo) => {
    if (!compareFonts.some(f => f.path === font.path)) {
      setCompareFonts(prev => [...prev, font])
    }
  }

  // 工具函数
  const getDisplayName = useCallback((font: FontInfo) => {
    // 优先使用中文名，其次 preferred_family，最后 family
    if (font.family_zh) return font.family_zh
    if (font.preferred_family && font.preferred_family !== font.family) return font.preferred_family
    return font.family
  }, [])

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  // 筛选
  const filteredFonts = useMemo(() => fonts.filter(f => {
    if (searchTerm && !f.family.toLowerCase().includes(searchTerm.toLowerCase()) &&
        !f.family_zh?.includes(searchTerm)) return false
    if (fontFilter === 'system' && !f.is_system) return false
    if (fontFilter === 'user' && f.is_system) return false
    const isChinese = !!f.family_zh  // 有中文名称才是中文字体
    const isLatin = !isChinese  // 无中文名称则为英文字体
    if (langFilter === 'chinese' && !isChinese) return false
    if (langFilter === 'english' && !isLatin) return false
    if (langFilter === 'other' && (isChinese || isLatin)) return false
    return true
  }), [fonts, searchTerm, fontFilter, langFilter])

  // 统计
  const stats = useMemo(() => ({
    total: fonts.length,
    system: fonts.filter(f => f.is_system).length,
    user: fonts.filter(f => !f.is_system).length,
    disabled: fonts.filter(f => disabledFonts.has(f.path)).length,
    favorites: favoriteFonts.size,
    backups: backups.length,
    totalSize: fonts.reduce((sum, f) => sum + (f.file_size || 0), 0)
  }), [fonts, disabledFonts, favoriteFonts, backups])

  // 字体风格分类统计
  const styleStats = useMemo(() => {
    let heiti = 0, songti = 0, yuanti = 0, kaiti = 0, xingshu = 0, lishu = 0, shufa = 0, other = 0
    fonts.forEach(f => {
      const name = (f.family + (f.family_zh || '')).toLowerCase()
      if (name.includes('黑') || name.includes('heiti') || name.includes('sans')) {
        heiti++
      } else if (name.includes('宋') || name.includes('song') || name.includes('serif') || name.includes('明')) {
        songti++
      } else if (name.includes('圆') || name.includes('yuan') || name.includes('round')) {
        yuanti++
      } else if (name.includes('楷') || name.includes('kai')) {
        kaiti++
      } else if (name.includes('行')) {
        xingshu++
      } else if (name.includes('隶') || name.includes('li')) {
        lishu++
      } else if (name.includes('书法') || name.includes('手写') || name.includes('calligraphy')) {
        shufa++
      } else {
        other++
      }
    })
    return { heiti, songti, yuanti, kaiti, xingshu, lishu, shufa, other }
  }, [fonts])

  // 按family分组
  const groupedFonts = useMemo(() => {
    const groups = new Map<string, FontInfo[]>()
    filteredFonts.forEach(f => {
      const name = getDisplayName(f)
      if (!groups.has(name)) groups.set(name, [])
      groups.get(name)!.push(f)
    })
    return groups
  }, [filteredFonts, getDisplayName])

  // 批量选择功能 - 必须在 filteredFonts 定义之后
  const selectAllFonts = useCallback(() => {
    setSelectedFonts(new Set(filteredFonts.map(f => f.path)))
  }, [filteredFonts])

  const deselectAllFonts = useCallback(() => {
    setSelectedFonts(new Set())
  }, [])

  const toggleFontSelection = useCallback((path: string) => {
    setSelectedFonts(prev => {
      const next = new Set(prev)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }, [])

  // 批量模式切换时清空选择
  const toggleBatchMode = useCallback(() => {
    if (!batchMode) {
      setBatchMode(true)
    } else {
      setBatchMode(false)
      setSelectedFonts(new Set())
    }
  }, [batchMode])

  // 右键菜单
  const handleContextMenu = (e: React.MouseEvent, font: FontInfo) => {
    e.preventDefault()
    setContextMenu({ x: e.clientX, y: e.clientY, font })
  }

  return (
    <div className="app-layout" onClick={() => { setContextMenu(null); setWeightDropdown(null); setSettingsDropdown(null); }}>
      {/* 左侧导航栏 */}
      {sidebarVisible && (
        <aside className="sidebar" onMouseDown={(e) => { if (e.target === e.currentTarget) appWindow.startDragging(); }}>
          {/* 上固定区 */}
          <div className="sidebar-top">
            {/* 标题 */}
            <div className="sidebar-header" onMouseDown={() => appWindow.startDragging()}>
              <div className="logo">字匣TypeVault</div>
            </div>

            {/* 上分割线 */}
            <div className="sidebar-divider top-divider"></div>

            {/* 全部 */}
            <div className={`nav-item ${activeNav === 'all' ? 'active' : ''}`} onClick={() => { setFontFilter('all'); setLangFilter('all'); setStyleFilter('all'); setActiveNav('all'); }}>
              <span>全部</span>
              <span className="count">{stats.total}</span>
            </div>

            {/* 筛选按钮组 */}
            <div className="filter-group">
              <div className="filter-row">
                <button className={`filter-btn ${fontFilter === 'system' ? 'active' : ''}`} 
                        onClick={() => setFontFilter(fontFilter === 'system' ? 'all' : 'system')}>系统字体</button>
                <button className={`filter-btn ${fontFilter === 'user' ? 'active' : ''}`} 
                        onClick={() => setFontFilter(fontFilter === 'user' ? 'all' : 'user')}>用户字体</button>
              </div>
              <div className="filter-row">
                <button className={`filter-btn ${langFilter === 'chinese' ? 'active' : ''}`} 
                        onClick={() => setLangFilter(langFilter === 'chinese' ? 'all' : 'chinese')}>中文</button>
                <button className={`filter-btn ${langFilter === 'english' ? 'active' : ''}`} 
                        onClick={() => setLangFilter(langFilter === 'english' ? 'all' : 'english')}>英文</button>
                <button className={`filter-btn ${langFilter === 'other' ? 'active' : ''}`} 
                        onClick={() => setLangFilter(langFilter === 'other' ? 'all' : 'other')}>其他</button>
              </div>
            </div>
          </div>

          {/* 中间可拉伸区 */}
          <div className="sidebar-middle">
            {/* 收藏 */}
            <div className={`nav-item sub-group ${activeNav === 'favorites' ? 'active' : ''}`} onClick={() => { setFontFilter('all'); setLangFilter('all'); setStyleFilter('all'); setActiveNav(activeNav === 'favorites' ? 'all' : 'favorites'); }}>
              <span>收藏</span>
              <span className="count">{stats.favorites}</span>
            </div>

            {/* 字体风格分类 */}
            {styleStats.heiti > 0 && (
              <div className={`nav-item sub ${activeNav === 'heiti' ? 'active' : ''}`} onClick={() => { setFontFilter('all'); setLangFilter('all'); setStyleFilter('all'); setActiveNav('heiti'); }}>
                <span>黑体</span>
              </div>
            )}
            {styleStats.songti > 0 && (
              <div className={`nav-item sub ${activeNav === 'songti' ? 'active' : ''}`} onClick={() => { setFontFilter('all'); setLangFilter('all'); setStyleFilter('all'); setActiveNav('songti'); }}>
                <span>宋体</span>
              </div>
            )}
            {styleStats.yuanti > 0 && (
              <div className={`nav-item sub ${activeNav === 'yuanti' ? 'active' : ''}`} onClick={() => { setFontFilter('all'); setLangFilter('all'); setStyleFilter('all'); setActiveNav('yuanti'); }}>
                <span>圆体</span>
              </div>
            )}
            {styleStats.kaiti > 0 && (
              <div className={`nav-item sub ${activeNav === 'kaiti' ? 'active' : ''}`} onClick={() => { setFontFilter('all'); setLangFilter('all'); setStyleFilter('all'); setActiveNav('kaiti'); }}>
                <span>楷体</span>
              </div>
            )}
            {styleStats.xingshu > 0 && (
              <div className={`nav-item sub ${activeNav === 'xingshu' ? 'active' : ''}`} onClick={() => { setFontFilter('all'); setLangFilter('all'); setStyleFilter('all'); setActiveNav('xingshu'); }}>
                <span>行</span>
              </div>
            )}
            {styleStats.lishu > 0 && (
              <div className={`nav-item sub ${activeNav === 'lishu' ? 'active' : ''}`} onClick={() => { setFontFilter('all'); setLangFilter('all'); setStyleFilter('all'); setActiveNav('lishu'); }}>
                <span>隶书</span>
              </div>
            )}
            {styleStats.shufa > 0 && (
              <div className={`nav-item sub ${activeNav === 'shufa' ? 'active' : ''}`} onClick={() => { setFontFilter('all'); setLangFilter('all'); setStyleFilter('all'); setActiveNav('shufa'); }}>
                <span>书法</span>
              </div>
            )}
            {styleStats.other > 0 && (
              <div className={`nav-item sub ${activeNav === 'other-style' ? 'active' : ''}`} onClick={() => { setFontFilter('all'); setLangFilter('all'); setStyleFilter('all'); setActiveNav('other-style'); }}>
                <span>其它</span>
              </div>
            )}

            {/* 标签 */}
            <div className={`nav-item sub-group ${activeNav === 'tags' ? 'active' : ''}`} onClick={() => { setFontFilter('all'); setLangFilter('all'); setStyleFilter('all'); setActiveNav(activeNav === 'tags' ? 'all' : 'tags'); }}>
              <span>标签</span>
              <span className="count">13</span>
            </div>

            {/* 标签子项 */}
            <div className={`nav-item sub ${activeNav === 'tag-title' ? 'active' : ''}`} onClick={() => { setFontFilter('all'); setLangFilter('all'); setStyleFilter('all'); setActiveNav('tag-title'); }}>
              {editingTag === 'title' ? (
                <input className="tag-edit-input" value={tagNames['title']} onChange={(e) => setTagNames({...tagNames, 'title': e.target.value})} onBlur={() => setEditingTag(null)} onKeyDown={(e) => { if (e.key === 'Enter') setEditingTag(null); }} autoFocus />
              ) : (
                <span onDoubleClick={(e) => { e.stopPropagation(); setEditingTag('title'); }}>{tagNames['title']}</span>
              )}
            </div>
            <div className={`nav-item sub ${activeNav === 'tag-body' ? 'active' : ''}`} onClick={() => { setFontFilter('all'); setLangFilter('all'); setStyleFilter('all'); setActiveNav('tag-body'); }}>
              {editingTag === 'body' ? (
                <input className="tag-edit-input" value={tagNames['body']} onChange={(e) => setTagNames({...tagNames, 'body': e.target.value})} onBlur={() => setEditingTag(null)} onKeyDown={(e) => { if (e.key === 'Enter') setEditingTag(null); }} autoFocus />
              ) : (
                <span onDoubleClick={(e) => { e.stopPropagation(); setEditingTag('body'); }}>{tagNames['body']}</span>
              )}
            </div>
            <div className={`nav-item sub ${activeNav === 'tag-mono' ? 'active' : ''}`} onClick={() => { setFontFilter('all'); setLangFilter('all'); setStyleFilter('all'); setActiveNav('tag-mono'); }}>
              {editingTag === 'mono' ? (
                <input className="tag-edit-input" value={tagNames['mono']} onChange={(e) => setTagNames({...tagNames, 'mono': e.target.value})} onBlur={() => setEditingTag(null)} onKeyDown={(e) => { if (e.key === 'Enter') setEditingTag(null); }} autoFocus />
              ) : (
                <span onDoubleClick={(e) => { e.stopPropagation(); setEditingTag('mono'); }}>{tagNames['mono']}</span>
              )}
            </div>
            <div className={`nav-item sub ${activeNav === 'tag-custom' ? 'active' : ''}`} onClick={() => { setFontFilter('all'); setLangFilter('all'); setStyleFilter('all'); setActiveNav('tag-custom'); }}>
              {editingTag === 'custom' ? (
                <input className="tag-edit-input" value={tagNames['custom']} onChange={(e) => setTagNames({...tagNames, 'custom': e.target.value})} onBlur={() => setEditingTag(null)} onKeyDown={(e) => { if (e.key === 'Enter') setEditingTag(null); }} autoFocus />
              ) : (
                <span onDoubleClick={(e) => { e.stopPropagation(); setEditingTag('custom'); }}>{tagNames['custom']}</span>
              )}
            </div>
          </div>

          {/* 下固定区 */}
          <div className="sidebar-bottom">
            {/* 操作按钮 */}
            <div className="sidebar-actions">
              <span className="action-link" onClick={importFonts}>导入</span>
              <span className="divider">|</span>
              <span className="action-link" onClick={refreshCache}>刷新</span>
              <span className="divider">|</span>
              <span className="action-link" onClick={scanFonts}>扫描</span>
              <span className="divider">|</span>
              <span className="action-link" onClick={() => loadBackups()}>备份</span>
            </div>

            {/* 下分割线 */}
            <div className="sidebar-divider bottom-divider"></div>

            {/* 统计信息 */}
            <div className="sidebar-stats">
              <div className="stat-row three-col">
                <span>系统 <strong>{stats.system}</strong></span>
                <span>用户 <strong>{stats.user}</strong></span>
                <span>已禁用 <strong>{stats.disabled}</strong></span>
              </div>
              <div className="stat-row">
                <span>总大小 <strong>{formatSize(stats.totalSize)}</strong></span>
                <span>已备份 <strong>{stats.backups}</strong></span>
              </div>
            </div>
          </div>
        </aside>
      )}

      {/* 右侧主区域 */}
      <main className="main-area">
        {/* 加载动画覆盖层 */}
        {loading && (
          <div className="loading-overlay">
            <div className="loading-spinner"></div>
            <div className="loading-text">正在扫描字体...</div>
          </div>
        )}
        {/* 顶部工具栏 */}
        <header className="top-bar" onMouseDown={(e) => { 
          const target = e.target as HTMLElement;
          if (target.closest('.search-box, .family-toggle, .window-controls') === null) {
            appWindow.startDragging();
          }
        }}>
          <div className="search-box">
            <span className="search-icon-wrap"><SearchIcon /></span>
            <input 
              className="search-input" 
              placeholder="搜索字体" 
              value={searchTerm} 
              onChange={e => setSearchTerm(e.target.value)} 
            />
          </div>
          <div className={`family-toggle ${familyMode ? 'family-on' : 'family-off'} ${familyModeLoading ? 'loading' : ''}`} onClick={toggleFamilyMode}>
            <span className="family-label">字族</span>
            <span className="family-status">{familyModeLoading ? '...' : (familyMode ? '开' : '关')}</span>
          </div>
          <div className="window-controls">
            <button className="window-btn" onClick={(e) => {
              e.stopPropagation();
              const rect = e.currentTarget.getBoundingClientRect();
              setSettingsDropdown(settingsDropdown ? null : { x: rect.left, y: rect.bottom + 4 });
            }}><SettingIcon /></button>
            <button className="window-btn" onClick={() => appWindow.minimize()}><MinimizeIcon /></button>
            <button className="window-btn" onClick={async () => {
              const isMax = await appWindow.isMaximized()
              if (isMax) {
                appWindow.unmaximize()
              } else {
                appWindow.maximize()
              }
            }}><LayoutIcon /></button>
            <button className="window-btn" onClick={() => appWindow.close()}><CloseIcon /></button>
          </div>
        </header>

        {/* 内容区 */}
        <div 
          className={`content-area ${isScrolling ? 'scrolling' : ''}`} 
          ref={contentAreaRef}
          onScroll={handleScroll}
          onWheel={handleScroll}
        >
          {error && <div className="toast error" onClick={() => setError(null)}>{error}</div>}

          {fonts.length === 0 ? (
            <div className="empty-state">
              {loading ? (
                <>
                  <div className="loading-spinner" style={{ width: 48, height: 48, borderWidth: 4 }}></div>
                  <div className="loading-text" style={{ marginTop: 16, fontSize: 14 }}>正在扫描字体...</div>
                </>
              ) : (
                <>
                  <div className="empty-icon">Aa</div>
                  <div className="empty-title">尚未扫描字体</div>
                  <div className="empty-desc">点击下方按钮开始扫描系统字体</div>
                  <button className="scan-btn" onClick={scanFonts}>扫描字体</button>
                </>
              )}
            </div>
          ) : (
            <VirtualFontGrid
              familyMode={familyMode}
              filteredFonts={filteredFonts}
              groupedFonts={groupedFonts}
              familySelectedIndex={familySelectedIndex}
              favoriteFonts={favoriteFonts}
              disabledFonts={disabledFonts}
              selectedFonts={selectedFonts}
              batchMode={batchMode}
              previewText={previewText}
              fontSize={fontSize}
              onContextMenu={handleContextMenu}
              onToggleFavorite={toggleFavorite}
              onAddToCompare={addToCompare}
              onToggleFont={toggleFont}
              onDeleteFont={deleteFont}
              onWeightClick={(family, x, y) => setWeightDropdown(weightDropdown?.family === family ? null : { family, x, y })}
              onToggleSelection={toggleFontSelection}
              getDisplayName={getDisplayName}
              showTooltip={showTooltip}
              hideTooltip={hideTooltip}
            />
          )}
        </div>

        {/* 底部控制栏 */}
        <footer className="bottom-bar">
          <div className="bottom-controls">
            <input 
              type="text"
              className="preview-input"
              value={previewInput}
              onChange={e => setPreviewInput(e.target.value)}
            />
            <div className="font-size-control">
              <input 
                type="range" 
                className="size-slider" 
                min="12" 
                max="48" 
                step="1"
                value={sliderValue} 
                onInput={e => {
                  const v = Number((e.target as HTMLInputElement).value);
                  setSliderValue(v);
                  setFontSize(v);
                  setSizeInputValue(String(v));
                }}
              />
              <div className="size-input-box">
                <input 
                  className="size-input-field" 
                  type="number" 
                  min="12" 
                  max="48" 
                  value={sizeInputValue} 
                  onChange={e => setSizeInputValue(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      const v = Math.min(48, Math.max(12, Number(sizeInputValue) || 26));
                      setFontSize(v);
                      setSliderValue(v);
                      setSizeInputValue(String(v));
                    }
                  }}
                  onBlur={() => {
                    const v = Math.min(48, Math.max(12, Number(sizeInputValue) || 26));
                    setFontSize(v);
                    setSliderValue(v);
                    setSizeInputValue(String(v));
                  }}
                />
                <span className="size-input-label">px</span>
              </div>
            </div>
            <div className="action-btns">
              {batchMode && (
                <>
                  {selectedFonts.size === filteredFonts.length ? (
                    <button className="action-btn" onClick={deselectAllFonts}>取消全选</button>
                  ) : (
                    <button className="action-btn" onClick={selectAllFonts}>全选</button>
                  )}
                  {selectedFonts.size > 0 && (
                    <span className="selected-count">已选 {selectedFonts.size}</span>
                  )}
                </>
              )}
              <button className={`action-btn ${batchMode ? 'active' : ''}`} onClick={toggleBatchMode}>批量</button>
              <button className={`action-btn ${compareFonts.length > 0 ? 'active' : ''}`}>对比</button>
            </div>
          </div>
        </footer>
      </main>

      {/* 右键菜单 */}
      {contextMenu?.font && (
        <div className="context-menu" style={{ left: contextMenu.x, top: contextMenu.y }}>
          <div className="context-header">{getDisplayName(contextMenu.font)}</div>
          <div className="context-item" onClick={() => { toggleFavorite(contextMenu.font!.path); setContextMenu(null) }}>
            {favoriteFonts.has(contextMenu.font.path) ? '取消收藏' : '收藏'}
          </div>
          <div className="context-item" onClick={() => { addToCompare(contextMenu.font!); setContextMenu(null) }}>
            加入对比
          </div>
          <div className="context-divider" />
          <div className="context-item" onClick={() => { backupFont(contextMenu.font!); setContextMenu(null) }}>备份</div>
          <div className="context-item" onClick={() => { toggleFont(contextMenu.font!.path); setContextMenu(null) }}>
            {disabledFonts.has(contextMenu.font.path) ? '启用' : '禁用'}
          </div>
          <div className="context-divider" />
          <div className="context-item danger" onClick={() => { deleteFont(contextMenu.font!); setContextMenu(null) }}>删除</div>
        </div>
      )}

      {/* 字重选择下拉菜单 */}
      {weightDropdown && groupedFonts.get(weightDropdown.family) && (
        <div 
          className="weight-dropdown" 
          style={{ left: weightDropdown.x, top: weightDropdown.y }}
          onClick={e => e.stopPropagation()}
        >
          {groupedFonts.get(weightDropdown.family)!.map((f, idx) => {
            const getWeightName = (w: number) => w >= 900 ? '黑' : w >= 800 ? '特粗' : w >= 700 ? '粗' : w >= 600 ? '半粗' : w >= 500 ? '中等' : w >= 400 ? '常规' : w >= 300 ? '细' : w >= 200 ? '特细' : '极细'
            return (
              <div 
                key={f.path} 
                className={`weight-option ${idx === (familySelectedIndex[weightDropdown.family] ?? 0) ? 'active' : ''}`}
                onClick={() => { 
                  setFamilySelectedIndex({...familySelectedIndex, [weightDropdown.family]: idx}); 
                  setWeightDropdown(null); 
                }}
              >
                {getWeightName(f.weight)} {f.is_italic ? '斜体' : ''}
              </div>
            )
          })}
        </div>
      )}

      {/* 设置面板 */}
      {settingsDropdown && (
        <div
          className="settings-dropdown"
          style={{ left: settingsDropdown.x, top: settingsDropdown.y }}
          onClick={e => e.stopPropagation()}
        >
          <div
            className="settings-option"
            onClick={() => {
              setSidebarVisible(true)
              setSettingsDropdown(null)
            }}
          >
            <span>窗口模式</span>
            {sidebarVisible && <span className="settings-check">✓</span>}
          </div>
          <div
            className="settings-option"
            onClick={() => {
              setSidebarVisible(false)
              setSettingsDropdown(null)
            }}
          >
            <span>边栏模式</span>
            {!sidebarVisible && <span className="settings-check">✓</span>}
          </div>
        </div>
      )}

      {/* 全局tooltip */}
      {tooltip && (
        <div 
          className="font-tooltip"
          style={{ left: tooltip.x, top: tooltip.y }}
        >{tooltip.text}</div>
      )}
    </div>
  )
}

export default App
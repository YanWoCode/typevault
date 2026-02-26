import { useState, useEffect, useRef } from 'react'
import { getCurrentWindow, PhysicalPosition, PhysicalSize } from '@tauri-apps/api/window'
import { open } from '@tauri-apps/plugin-dialog'
import { invoke } from '@tauri-apps/api/core'
import { OverlayScrollbars } from 'overlayscrollbars'
import './App.css'

const appWindow = getCurrentWindow()

// WebKitGTK 拖拽修复 - 处理鼠标事件未释放的问题
const useWebKitDragFix = () => {
  useEffect(() => {
    const handleGlobalMouseUp = () => {
      // 强制触发窗口的 mouseup 事件
      document.body.style.cursor = 'default'
    }
    
    const handleMouseEnter = () => {
      // 鼠标重新进入窗口时重置状态
      document.body.style.cursor = 'default'
    }
    
    document.addEventListener('mouseup', handleGlobalMouseUp, true)
    document.addEventListener('mouseenter', handleMouseEnter, true)
    
    return () => {
      document.removeEventListener('mouseup', handleGlobalMouseUp, true)
      document.removeEventListener('mouseenter', handleMouseEnter, true)
    }
  }, [])
}

// OverlayScrollbars hook
const useOverlayScrollbars = () => {
  const instancesRef = useRef<OverlayScrollbars[]>([])
  
  useEffect(() => {
    // 延迟初始化，确保 DOM 已渲染
    const timer = setTimeout(() => {
      const elements = document.querySelectorAll('.main-content, .sidebar-nav')
      elements.forEach((element) => {
        const isSidebar = element.classList.contains('sidebar-nav')
        try {
          const instance = OverlayScrollbars(element as HTMLElement, {
            scrollbars: {
              theme: isSidebar ? 'os-theme-sidebar' : 'os-theme-custom',
              autoHide: 'scroll',
              autoHideDelay: 800,
              clickScroll: true,
              dragScroll: true,
            },
            overflow: {
              x: 'hidden',
              y: 'scroll',
            },
          })
          instancesRef.current.push(instance)
          console.log('OverlayScrollbars initialized for:', element.className)
        } catch (e) {
          console.error('OverlayScrollbars init error:', e)
        }
      })
    }, 100)
    
    return () => {
      clearTimeout(timer)
      instancesRef.current.forEach((instance) => {
        instance?.destroy()
      })
      instancesRef.current = []
    }
  }, [])
}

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

const FavoriteIcon = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M7 12l-5-4c-1-0.9-1-2.3 0-3.2 0.8-0.7 2-0.7 2.8 0l2.2 1.8 2.2-1.8c0.8-0.7 2-0.7 2.8 0 1 0.9 1 2.3 0 3.2L7 12z" stroke="currentColor" strokeWidth="1" fill="none"/>
  </svg>
)

const CompareIcon = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M3 2v10M7 4v8M11 2v10" stroke="currentColor" strokeWidth="1" strokeLinecap="round"/>
  </svg>
)

// 字重翻译映射
const weightTranslations: Record<string, string> = {
  'Thin': '极细',
  'ExtraLight': '特细',
  'Light': '细体',
  'Regular': '常规',
  'Medium': '中等',
  'SemiBold': '半粗',
  'Semibold': '半粗',
  'Bold': '粗体',
  'ExtraBold': '特粗',
  'Black': '黑体',
  'Heavy': '重体',
  'Italic': '斜体',
  'Oblique': '倾斜',
}

// 翻译字重
const translateWeight = (weight: string): string => {
  return weightTranslations[weight] || weight
}

// 根据字重数值获取名称
const getWeightName = (weightNum: number): string => {
  let name = ''
  if (weightNum <= 100) name = 'Thin'
  else if (weightNum <= 200) name = 'ExtraLight'
  else if (weightNum <= 300) name = 'Light'
  else if (weightNum <= 400) name = 'Regular'
  else if (weightNum <= 500) name = 'Medium'
  else if (weightNum <= 600) name = 'SemiBold'
  else if (weightNum <= 700) name = 'Bold'
  else if (weightNum <= 800) name = 'ExtraBold'
  else name = 'Black'
  
  return translateWeight(name)
}

// 简单拼音排序比较函数
const pinyinCompare = (a: string, b: string): number => {
  return a.localeCompare(b, 'zh-CN')
}

// 判断字体来源类型
const getFontSource = (font: any): { type: 'core' | 'app' | 'system' | 'user'; label: string } => {
  if (!font.is_system) {
    return { type: 'user', label: '用户' }
  }
  
  // 系统核心字体 - 系统UI运行必需的基础字体
  // 只包含最基础的拉丁字体，不包含CJK等大型字体包
  const coreFontPatterns = [
    /^dejavu\s*(sans|serif|mono)$/i,           // DejaVu基础系列
    /^ubuntu\s*(sans|mono)?$/i,                 // Ubuntu系统字体
    /^liberation\s*(sans|serif|mono)$/i,        // Liberation基础系列
    /^noto\s*sans\s*(latin|symbols)?$/i,        // Noto Sans基础拉丁版（不含CJK）
    /^droid\s*(sans|serif|mono)$/i,             // Android基础字体
  ]
  const familyName = font.family || ''
  const isCore = coreFontPatterns.some(p => p.test(familyName))
  if (isCore) {
    return { type: 'core', label: '核心' }
  }
  
  // 应用字体路径关键词
  const appFontPaths = ['wps', 'office', 'libreoffice', 'chrome', 'firefox', 'thunderbird', 'wechat', 'qq', 'deepin', 'dingtalk']
  const fontPath = (font.path || '').toLowerCase()
  if (appFontPaths.some(p => fontPath.includes(p))) {
    return { type: 'app', label: '应用' }
  }
  
  return { type: 'system', label: '系统' }
}

// 已知开源/免费字体列表（SIL OFL 或类似协议）
const openSourceFonts = [
  // 思源系列
  /^source\s*han/i, /^思源/i, /^sourcehan/i, /^noto\s*(sans|serif|mono)\s*(cjk|sc|tc|jp|kr)/i,
  // Noto系列
  /^noto\s*/i,
  // Google Fonts开源字体
  /^roboto/i, /^open\s*sans/i, /^lato/i, /^montserrat/i, /^poppins/i, /^inter/i,
  /^raleway/i, /^nunito/i, /^ubuntu\s*(sans|mono)?$/i, /^playfair/i, /^merriweather/i,
  /^source\s*code\s*pro/i, /^fira\s*(code|sans|mono)/i, /^jetbrains\s*mono/i,
  // 开源中文字体
  /^霞鹜/i, /^lxgw/i, /^更纱/i, /^sarasa/i, /^得意黑/i, /^smiley\s*sans/i,
  /^站酷/i, /^优设/i, /^阿里.*体/i, /^alimama/i, /^alibaba/i,
  /^oppo\s*sans/i, /^harmonyos/i, /^鸿蒙/i,
  // 其他知名开源
  /^dejavu/i, /^liberation/i, /^droid/i, /^charter/i, /^crimson/i,
  // 文泉驿
  /^文泉驿/i, /^wenquanyi/i,
  // 立森
  /^立森/i, /^朱雀/i, /^雀/i,
  // 字体圈
  /^字体圈/i, /^zti/i,
  // 汉仪（部分免费）
  /^汉仪.*免费/i,
  // 方正（部分免费）
  /^方正.*免费/i, /^fz.*free/i,
]

// 判断字体授权状态（内置匹配）
const getLicenseStatusBuiltIn = (font: any): string => {
  const familyName = font.family || ''
  const familyZh = font.family_zh || ''
  const nameToCheck = `${familyName} ${familyZh}`
  
  // 匹配已知开源字体
  if (openSourceFonts.some(p => p.test(nameToCheck))) {
    return '免费'
  }
  
  // 默认未知
  return '未知'
}

// 根据语言筛选字体
const filterFontsByScript = (fonts: any[], scriptLabel: string) => {
  // 语言标签映射
  const labelToScript: Record<string, string> = {
    '中文': 'Chinese', '日文': 'Japanese', '韩文': 'Korean',
    '英文': 'Latin', '俄语': 'Cyrillic', '阿拉伯': 'Arabic',
    '希腊': 'Greek', '藏文': 'Tibetan'
  }
  
  const targetScript = labelToScript[scriptLabel]
  
  // '全部' 或 '其他' 不筛选
  if (!targetScript) {
    if (scriptLabel === '其他') {
      // 其他：筛选不支持常见语言的字体
      const knownScripts = ['Chinese', 'Japanese', 'Korean', 'Latin', 'Cyrillic', 'Arabic', 'Greek', 'Tibetan']
      return fonts.filter(font => {
        const scripts = font.scripts || ['Latin']
        return !scripts.some((s: string) => knownScripts.includes(s))
      })
    }
    return fonts
  }
  
  // 按优先级判断语言（中文 > 日文 > 韩文 > 其他）
  const scriptPriority = ['Chinese', 'Japanese', 'Korean', 'Cyrillic', 'Arabic', 'Greek', 'Tibetan', 'Latin']
  
  return fonts.filter(font => {
    const scripts = font.scripts || ['Latin']
    // 找到该字体的主要语言（按优先级）
    const primaryScript = scriptPriority.find(s => scripts.includes(s)) || 'Latin'
    return primaryScript === targetScript
  })
}

// 对字体进行分组和排序
const processFonts = (fonts: any[], familyMode: boolean, sortMode: 'pinyin' | 'alphabet') => {
  if (!familyMode) {
    // 不分组，直接排序
    return fonts
      .map((font, index) => ({ ...font, originalIndex: index, variants: [font] }))
      .sort((a, b) => {
        const nameA = a.family_zh || a.family
        const nameB = b.family_zh || b.family
        // 用户字体优先
        if (a.is_system !== b.is_system) return a.is_system ? 1 : -1
        return sortMode === 'pinyin' ? pinyinCompare(nameA, nameB) : nameA.localeCompare('en')
      })
  }
  
  // 按字族分组
  const familyMap = new Map<string, any[]>()
  fonts.forEach((font, index) => {
    const familyKey = font.preferred_family || font.family
    if (!familyMap.has(familyKey)) {
      familyMap.set(familyKey, [])
    }
    familyMap.get(familyKey)!.push({ ...font, originalIndex: index })
  })
  
  // 转换为分组数组并排序
  const grouped = Array.from(familyMap.entries()).map(([family, variants]) => {
    const hasUserFont = variants.some(v => !v.is_system)
    const firstVariant = variants.sort((a, b) => a.weight - b.weight)[0]
    return {
      ...firstVariant,
      family,
      variants,
      is_system: !hasUserFont
    }
  })
  
  // 排序：按名称排序，用户字体优先
  return grouped.sort((a, b) => {
    const nameA = a.family_zh || a.family
    const nameB = b.family_zh || b.family
    // 用户字体优先
    if (a.is_system !== b.is_system) return a.is_system ? 1 : -1
    return sortMode === 'pinyin' ? pinyinCompare(nameA, nameB) : nameA.localeCompare('en')
  })
}

function App() {
  // 初始化自定义滚动条
  useOverlayScrollbars()
  
  // WebKitGTK 拖拽修复
  useWebKitDragFix()
  
  const [tags, setTags] = useState(['标题', '正文', '等宽', '画册', '自定义'])
  const [editingTag, setEditingTag] = useState<number | null>(null)
  const [editValue, setEditValue] = useState('')
  const [contextMenuTag, setContextMenuTag] = useState<number | null>(null)
  const [contextMenuPos, setContextMenuPos] = useState({ x: 0, y: 0 })
  const [showScriptMenu, setShowScriptMenu] = useState(false)
  const [scriptMenuPos, setScriptMenuPos] = useState({ x: 0, y: 0 })
  
  // 选择状态
  const [selectedType, setSelectedType] = useState<'primary' | 'secondary'>('primary')
  const [selectedPrimary, setSelectedPrimary] = useState<string>('全部')
  const [selectedSecondary, setSelectedSecondary] = useState<string>('') // 语种选择
  const [selectedSource, setSelectedSource] = useState<string>('') // 来源选择（系统/用户）
  
  // 搜索和字族
  // 搜索防抖
  const [searchTerm, setSearchTerm] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  
  // 从localStorage加载设置
  const [familyMode, setFamilyMode] = useState(() => {
    const saved = localStorage.getItem('typevault_familyMode')
    return saved !== null ? saved === 'true' : true
  })
  const [previewText, setPreviewText] = useState(() => {
    return localStorage.getItem('typevault_previewText') || '字归其匣，即启即用！'
  })
  const [fontSize, setFontSize] = useState(() => {
    const saved = localStorage.getItem('typevault_fontSize')
    return saved ? parseInt(saved, 10) : 26
  })
  const [autoScan, setAutoScan] = useState(() => {
    const saved = localStorage.getItem('typevault_autoScan')
    return saved !== null ? saved === 'true' : false
  })
  
  // 深色模式
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('typevault_darkMode')
    return saved !== null ? saved === 'true' : false
  })
  
  // 搜索防抖效果
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm)
    }, 300)
    return () => clearTimeout(timer)
  }, [searchTerm])
  
  // 保存设置到localStorage
  useEffect(() => {
    localStorage.setItem('typevault_familyMode', String(familyMode))
  }, [familyMode])
  
  useEffect(() => {
    localStorage.setItem('typevault_previewText', previewText)
  }, [previewText])
  
  useEffect(() => {
    localStorage.setItem('typevault_fontSize', String(fontSize))
  }, [fontSize])
  
  useEffect(() => {
    localStorage.setItem('typevault_autoScan', String(autoScan))
  }, [autoScan])
  
  useEffect(() => {
    localStorage.setItem('typevault_darkMode', String(darkMode))
    // 应用主题到 body
    document.body.classList.toggle('dark-mode', darkMode)
  }, [darkMode])
  
  // 启动时自动扫描
  useEffect(() => {
    if (autoScan && fonts.length === 0) {
      scanFonts()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  
  // 字重下拉菜单
  const [weightDropdownFont, setWeightDropdownFont] = useState<string | null>(null)
  const [selectedWeightIndex, setSelectedWeightIndex] = useState<Record<string, number>>({})
  
  // 卡片右键菜单
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; font: any; familyKey: string } | null>(null)
  
  // 字体详情对话框
  const [showFontDetail, setShowFontDetail] = useState(false)
  const [detailFont, setDetailFont] = useState<any>(null)
  
  // 用户自定义授权状态（localStorage 持久化）
  const [userLicenseMap, setUserLicenseMap] = useState<Record<string, string>>(() => {
    const saved = localStorage.getItem('fontbox_user_license')
    return saved ? JSON.parse(saved) : {}
  })
  
  // 保存用户自定义授权状态
  const saveUserLicense = (fontPath: string, license: string) => {
    const newMap = { ...userLicenseMap, [fontPath]: license }
    setUserLicenseMap(newMap)
    localStorage.setItem('fontbox_user_license', JSON.stringify(newMap))
  }
  
  // 获取字体授权状态（优先用户标记）
  const getLicenseStatus = (font: any): string => {
    // 优先使用用户标记
    if (font.path && userLicenseMap[font.path]) {
      return userLicenseMap[font.path]
    }
    // 再使用内置匹配
    return getLicenseStatusBuiltIn(font)
  }
  
  // 排序设置：'pinyin' | 'alphabet'
  const [sortMode, _setSortMode] = useState<'pinyin' | 'alphabet'>('pinyin')
  
  // 批量操作模式
  const [batchMode, setBatchMode] = useState(false)
  const [batchAction, setBatchAction] = useState<'favorite' | 'tag' | 'disable' | 'delete' | null>(null)
  const [selectedFonts, setSelectedFonts] = useState<Set<string>>(new Set())
  
  // 一级栏目右键菜单
  const [showPrimaryMenu, setShowPrimaryMenu] = useState(false)
  const [primaryMenuPos, setPrimaryMenuPos] = useState({ x: 0, y: 0 })
  const [primaryMenuType, setPrimaryMenuType] = useState<string>('')
  
  // 收藏管理对话框
  const [showFavoriteDialog, setShowFavoriteDialog] = useState(false)
  
  // 字体数据
  const [fonts, setFonts] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(false)
  
  // 扫描状态
  const [isScanning, setIsScanning] = useState(false)
  const [showScanDialog, setShowScanDialog] = useState(false)
  const [scanReport, setScanReport] = useState<{ total: number; system: number; user: number; newAdded: number } | null>(null)
  
  // 导入状态
  const [isImporting, setIsImporting] = useState(false)
  const [importResult, setImportResult] = useState<{ success: number; failed: number } | null>(null)
  const [showImportDialog, setShowImportDialog] = useState(false)
  
  // 使用说明对话框
  const [showHelpDialog, setShowHelpDialog] = useState(false)
  
  // 字体统计对话框
  const [showStatsDialog, setShowStatsDialog] = useState(false)
  
  // 开发声明对话框
  const [showDevDialog, setShowDevDialog] = useState(false)
  
  // 权限引导对话框
  const [showPermDialog, setShowPermDialog] = useState(false)
  const [permAction, setPermAction] = useState<'disable' | 'delete'>('disable')
  const [_permStep, _setPermStep] = useState(1) // 当前步骤
  const [hasPermission, setHasPermission] = useState<boolean | null>(() => {
    const saved = localStorage.getItem('typevault_hasPermission')
    return saved !== null ? saved === 'true' : null
  }) // 权限检测结果（从localStorage恢复）
  const [step1Done, setStep1Done] = useState(() => {
    return localStorage.getItem('typevault_hasPermission') === 'true'
  }) // 第一步是否完成（如果之前已有权限则自动完成）
  const [step2Done, setStep2Done] = useState(false) // 第二步是否完成
  const [step3Done, setStep3Done] = useState(false) // 第三步是否完成
  
  // 保存权限状态到localStorage
  useEffect(() => {
    if (hasPermission === true) {
      localStorage.setItem('typevault_hasPermission', 'true')
    }
  }, [hasPermission])
  
  // 字体选择对话框
  const [showFontSelectDialog, setShowFontSelectDialog] = useState(false)
  const [disableableFonts, setDisableableFonts] = useState<any[]>([]) // 可禁用的字体列表
  const [selectedFontPaths, setSelectedFontPaths] = useState<Set<string>>(new Set()) // 选中的字体路径
  const [isDisabling, setIsDisabling] = useState(false) // 是否正在执行禁用
  
  // 操作结果对话框
  const [showResultDialog, setShowResultDialog] = useState(false)
  const [disableResult, setDisableResult] = useState<{ success: boolean; message: string } | null>(null)
  
  // 语言设置对话框
  const [showLangDialog, setShowLangDialog] = useState(false)
  // 可选语种
  const availableScripts = [
    { key: 'Chinese', label: '中文' },
    { key: 'Japanese', label: '日文' },
    { key: 'Korean', label: '韩文' },
    { key: 'Latin', label: '英文' },
    { key: 'Cyrillic', label: '俄语' },
    { key: 'Arabic', label: '阿拉伯' },
    { key: 'Greek', label: '希腊' },
    { key: 'Tibetan', label: '藏文' },
  ]
  const [selectedScripts, setSelectedScripts] = useState<string[]>(['Chinese', 'Latin'])
  
  // 标签管理对话框
  const [showTagDialog, setShowTagDialog] = useState(false)
  const [newTagName, setNewTagName] = useState('')
  
  // 预览设置对话框
  const [showPreviewDialog, setShowPreviewDialog] = useState(false)
  const [tempPreviewText, setTempPreviewText] = useState(() => {
    return localStorage.getItem('typevault_previewText') || '字归其匣，即启即用！'
  })
  const [tempFontSize, setTempFontSize] = useState(() => {
    const saved = localStorage.getItem('typevault_fontSize')
    return saved ? parseInt(saved, 10) : 26
  })
  
  // Tooltip 状态
  const [tooltip, setTooltip] = useState<{ text: string; x: number; y: number } | null>(null)
  
  // 显示tooltip（仅在文字截断时）
  const handleMouseEnter = (e: React.MouseEvent<HTMLSpanElement>, text: string) => {
    const target = e.currentTarget
    if (target.scrollWidth > target.clientWidth) {
      const rect = target.getBoundingClientRect()
      setTooltip({ text, x: rect.left, y: rect.top - 30 })
    }
  }
  
  const handleMouseLeave = () => {
    setTooltip(null)
  }
  
  // 导入字体
  const handleImport = async () => {
    const selected = await open({
      multiple: true,
      filters: [{
        name: '字体文件',
        extensions: ['ttf', 'otf', 'ttc', 'woff', 'woff2', 'eot']
      }]
    })
    
    if (!selected) return
    
    const paths = Array.isArray(selected) ? selected : [selected]
    setIsImporting(true)
    
    try {
      const imported: string[] = await invoke('batch_import_fonts', { sourcePaths: paths })
      setImportResult({ success: imported.length, failed: paths.length - imported.length })
      setShowImportDialog(true)
      // 导入成功后刷新字体列表
      await scanFonts()
    } catch (e) {
      console.error('导入失败:', e)
      setImportResult({ success: 0, failed: paths.length })
      setShowImportDialog(true)
    } finally {
      setIsImporting(false)
    }
  }
  
  // 扫描字体
  const scanFonts = async () => {
    // 显示扫描中提示
    setIsScanning(true)
    setShowScanDialog(true)
    setScanReport(null)
    setIsLoading(true)
    
    try {
      const result = await invoke<{ 
        fonts: any[]; 
        count: number;
        stats?: { system_fonts: number; user_fonts: number };
        elapsed_ms: number;
      }>('scan_fonts')
      
      const newFonts = result.fonts || []
      const prevCount = fonts.length
      setFonts(newFonts)
      
      // 计算扫描报告
      const systemFonts = result.stats?.system_fonts ?? newFonts.filter(f => f.is_system).length
      const userFonts = result.stats?.user_fonts ?? newFonts.filter(f => !f.is_system).length
      
      setScanReport({
        total: result.count || newFonts.length,
        system: systemFonts,
        user: userFonts,
        newAdded: Math.max(0, newFonts.length - prevCount)
      })
      
      // 5秒后自动关闭对话框
      setTimeout(() => {
        setShowScanDialog(false)
      }, 5000)
    } catch (e) {
      console.error('扫描字体失败:', e)
      setShowScanDialog(false)
    } finally {
      setIsLoading(false)
      setIsScanning(false)
    }
  }
  
  // 一键禁用字体 - 打开权限申请对话框
  const handleDisableFonts = async () => {
    setPermAction('disable')
    
    // 检查是否之前已获得权限
    const savedPermission = localStorage.getItem('typevault_hasPermission')
    if (savedPermission === 'true') {
      // 有权限记录，直接进入字体选择
      setHasPermission(true)
      setStep1Done(true)
      // 直接进入字体选择阶段
      await handleProceedToSelect()
    } else {
      // 没有权限记录，显示权限申请对话框
      _setPermStep(1)
      setHasPermission(null)
      setStep1Done(false)
      setStep2Done(false)
      setStep3Done(false)
      setShowPermDialog(true)
    }
  }
  
  // 一键删除字体 - 打开权限申请对话框
  const handleDeleteFonts = async () => {
    setPermAction('delete')
    
    // 检查是否之前已获得权限
    const savedPermission = localStorage.getItem('typevault_hasPermission')
    if (savedPermission === 'true') {
      // 有权限记录，直接进入字体选择
      setHasPermission(true)
      setStep1Done(true)
      // 直接进入字体选择阶段
      await handleProceedToSelect()
    } else {
      // 没有权限记录，显示权限申请对话框
      _setPermStep(1)
      setHasPermission(null)
      setStep1Done(false)
      setStep2Done(false)
      setStep3Done(false)
      setShowPermDialog(true)
    }
  }
  
  // 第一步：检测管理员权限
  const handleStep1Auth = async () => {
    try {
      const hasPerm = await invoke<boolean>('check_font_permission')
      setHasPermission(hasPerm)
      if (hasPerm) {
        setStep1Done(true)
      }
    } catch (e) {
      console.error('权限检测失败:', e)
      setHasPermission(false)
    }
  }
  
  // 获取权限（弹出系统授权对话框）
  const handleRequestPermission = async () => {
    try {
      const result = await invoke<{ success: boolean; message: string }>('request_font_permission')
      if (result.success) {
        setHasPermission(true)
        setStep1Done(true)
      }
    } catch (e) {
      console.error('获取权限失败:', e)
      alert(`获取权限失败: ${e}`)
    }
  }
  
  // 第一步手动完成（当用户已经用 sudo 启动时）
  const handleStep1ManualDone = () => {
    setStep1Done(true)
  }
  
  // 第二步：磐石防护
  const handleStep2Done = () => {
    setStep2Done(true)
  }
  
  // 第三步：其他安全防护
  const handleStep3Done = () => {
    setStep3Done(true)
  }
  
  // 进入字体选择阶段
  const handleProceedToSelect = async () => {
    setShowPermDialog(false)
    setIsDisabling(true)
    try {
      // 获取可禁用的字体列表
      const fonts = await invoke<any[]>('get_disableable_fonts')
      if (!fonts || fonts.length === 0) {
        // 没有可禁用的字体，显示恭喜消息
        setDisableResult({
          success: true,
          message: '恭喜！您系统中的字体都是有用字体，无需禁用。\n\n每个字体都在正常使用中，系统处于最佳状态。'
        })
        setShowResultDialog(true)
      } else {
        setDisableableFonts(fonts)
        // 默认全选
        setSelectedFontPaths(new Set(fonts.map((f: any) => f.path)))
        setShowFontSelectDialog(true)
      }
    } catch (e) {
      console.error('获取字体列表失败:', e)
      setDisableResult({
        success: false,
        message: `获取字体列表失败: ${e}`
      })
      setShowResultDialog(true)
    } finally {
      setIsDisabling(false)
    }
  }
  
  // 切换字体选择
  const toggleFontSelection = (path: string) => {
    const newSet = new Set(selectedFontPaths)
    if (newSet.has(path)) {
      newSet.delete(path)
    } else {
      newSet.add(path)
    }
    setSelectedFontPaths(newSet)
  }
  
  // 全选/取消全选
  const toggleSelectAll = () => {
    if (selectedFontPaths.size === disableableFonts.length) {
      setSelectedFontPaths(new Set())
    } else {
      setSelectedFontPaths(new Set(disableableFonts.map(f => f.path)))
    }
  }
  
  // 确认执行禁用/删除
  const handleConfirmDisable = async () => {
    if (selectedFontPaths.size === 0) {
      return
    }
    
    setIsDisabling(true)
    try {
      const paths = Array.from(selectedFontPaths)
      
      let result;
      if (permAction === 'delete') {
        // 删除字体
        result = await invoke<{ success: number; failed: number; message: string; logFile: string }>('execute_delete_fonts', { fontPaths: paths })
      } else {
        // 禁用字体
        result = await invoke<{ success: number; failed: number; message: string; logFile: string }>('execute_disable_fonts', { fontPaths: paths })
      }
      
      setDisableResult({
        success: result.success > 0,
        message: result.message + (result.logFile ? `\n\n记录文件：${result.logFile}` : '')
      })
      setShowFontSelectDialog(false)
      setShowResultDialog(true)
      // 刷新字体列表
      await scanFonts()
    } catch (e) {
      console.error('操作失败:', e)
      setDisableResult({
        success: false,
        message: `操作失败: ${e}`
      })
      setShowFontSelectDialog(false)
      setShowResultDialog(true)
    } finally {
      setIsDisabling(false)
    }
  }
  
  // 窗口控制菜单状态
  const [showMaximizeMenu, setShowMaximizeMenu] = useState(false)
  const [showSettingsMenu, setShowSettingsMenu] = useState(false)
  const maximizeMenuTimeoutRef = useRef<number | null>(null)

  // 窗口控制
  const handleMinimize = () => appWindow.minimize()
  const handleMaximize = () => {
    setShowMaximizeMenu(false)
    appWindow.toggleMaximize()
  }
  const handleClose = () => appWindow.close()
  
  // 分屏功能 - 左边
  const handleSplitLeft = async () => {
    setShowMaximizeMenu(false)
    setShowSettingsMenu(false)
    const screenWidth = window.screen.availWidth
    const screenHeight = window.screen.availHeight
    await appWindow.setSize(new PhysicalSize(Math.floor(screenWidth / 2), screenHeight))
    await appWindow.setPosition(new PhysicalPosition(0, 0))
  }
  
  // 分屏功能 - 右边
  const handleSplitRight = async () => {
    setShowMaximizeMenu(false)
    setShowSettingsMenu(false)
    const screenWidth = window.screen.availWidth
    const screenHeight = window.screen.availHeight
    await appWindow.setSize(new PhysicalSize(Math.floor(screenWidth / 2), screenHeight))
    await appWindow.setPosition(new PhysicalPosition(Math.floor(screenWidth / 2), 0))
  }
  
  // 最大化按钮悬停显示菜单
  const handleMaximizeEnter = () => {
    if (maximizeMenuTimeoutRef.current) clearTimeout(maximizeMenuTimeoutRef.current)
    maximizeMenuTimeoutRef.current = window.setTimeout(() => {
      setShowMaximizeMenu(true)
    }, 400)
  }
  
  const handleMaximizeLeave = () => {
    if (maximizeMenuTimeoutRef.current) clearTimeout(maximizeMenuTimeoutRef.current)
    maximizeMenuTimeoutRef.current = null
  }
  
  // 关闭菜单
  const closeAllMenus = () => {
    setShowMaximizeMenu(false)
    setShowSettingsMenu(false)
    setShowPrimaryMenu(false)
    setShowScriptMenu(false)
    setContextMenuTag(null)
  }

  // 一级栏目点击
  const handlePrimaryClick = (name: string) => {
    setSelectedPrimary(name)
    // 只有非"全部"的一级栏目才改变 selectedType
    if (name !== '全部') {
      setSelectedType('primary')
      // 清除来源和语种选择
      setSelectedSource('')
      setSelectedSecondary('')
    }
  }

  // 一级栏目右键
  const handlePrimaryContextMenu = (e: React.MouseEvent, name: string) => {
    e.preventDefault()
    setPrimaryMenuType(name)
    setPrimaryMenuPos({ x: e.clientX, y: e.clientY })
    setShowPrimaryMenu(true)
  }

  // 二级栏目点击
  const handleSecondaryClick = (primaryItem: string, name: string) => {
    // 分割线不响应点击
    if (name === '---') return
    
    setSelectedType('secondary')
    setSelectedPrimary(primaryItem)
    
    // 区分来源和语种选择
    if (name === '系统' || name === '用户') {
      // 来源选择：点击已选中的则取消，否则选中
      setSelectedSource(selectedSource === name ? '' : name)
    } else {
      // 语种选择：点击已选中的则取消，否则选中
      setSelectedSecondary(selectedSecondary === name ? '' : name)
    }
  }

  const handleTagDoubleClick = (index: number) => {
    setEditingTag(index)
    setEditValue(tags[index])
  }

  const handleTagBlur = (index: number) => {
    if (editValue.trim()) {
      const newTags = [...tags]
      newTags[index] = editValue.trim()
      setTags(newTags)
    }
    setEditingTag(null)
  }

  const handleTagKeyDown = (e: React.KeyboardEvent, index: number) => {
    if (e.key === 'Enter') {
      handleTagBlur(index)
    }
  }

  // 删除标签
  const handleDeleteTag = (index: number) => {
    const newTags = tags.filter((_, i) => i !== index)
    setTags(newTags)
    setContextMenuTag(null)
  }

  // 添加新标签
  const handleAddTag = () => {
    if (newTagName.trim()) {
      setTags([...tags, newTagName.trim()])
      setNewTagName('')
    }
  }

  // 右键菜单处理
  const handleTagContextMenu = (e: React.MouseEvent, index: number) => {
    e.preventDefault()
    setContextMenuTag(index)
    setContextMenuPos({ x: e.clientX, y: e.clientY })
  }

  const closeContextMenu = () => {
    setContextMenuTag(null)
  }

  // 一级栏目数据
  const primaryItems = ['全部', '收藏', '标签']
  
  // 二级栏目数据 - 根据用户选择的语种动态生成
  const scriptLabelMap: Record<string, string> = {
    'Chinese': '中文', 'Japanese': '日文', 'Korean': '韩文',
    'Latin': '英文', 'Cyrillic': '俄语', 'Arabic': '阿拉伯',
    'Greek': '希腊', 'Tibetan': '藏文'
  }
  const scriptOptions = [...selectedScripts.map(s => scriptLabelMap[s] || s), '其他']
  // 来源筛选选项
  const sourceOptions = ['系统', '用户']
  // 组合：来源选项 + 分割线 + 语种选项
  const secondaryData: Record<string, string[]> = {
    '全部': [...sourceOptions, '---', ...scriptOptions],
    '收藏': [],
    '标签': tags
  }

  return (
    <div className={`app-layout${darkMode ? ' dark-mode' : ''}`}>
      {/* 左边栏 - 70px */}
      <aside className="sidebar">
        {/* 上栏 - 80px */}
        <div className="sidebar-top" data-tauri-drag-region>
          <div className="sidebar-logo">
            字匣<br/>TypeVault
          </div>
        </div>
        
        {/* 一级栏目 */}
        <div className="sidebar-nav">
          {primaryItems.map((item) => (
            <div key={item}>
              <div 
                className={`nav-item${
                  // "全部"只要选中就高亮（即使有二级选择）
                  item === '全部' && selectedPrimary === '全部' ? ' active' :
                  // 其他一级栏目需要 selectedType === 'primary'
                  selectedType === 'primary' && selectedPrimary === item ? ' active' : ''
                }`}
                onClick={() => handlePrimaryClick(item)}
                onContextMenu={(e) => handlePrimaryContextMenu(e, item)}
              >
                <span className="nav-indicator"></span>
                <span className="nav-text">{item}</span>
              </div>
              {/* 二级栏目 - 只在有内容时渲染 */}
              {secondaryData[item] && secondaryData[item].length > 0 && (
                <div className="nav-sub">
                  {secondaryData[item].map((subItem, index) => (
                    subItem === '---' ? (
                      <div key={`divider-${index}`} className="nav-sub-divider"></div>
                    ) : (
                      <div 
                        key={subItem}
                        className={`nav-sub-item${
                          // 来源选中状态
                          (subItem === '系统' || subItem === '用户') && selectedSource === subItem ? ' active' :
                          // 语种选中状态
                          (subItem !== '系统' && subItem !== '用户') && selectedSecondary === subItem ? ' active' : ''
                        }`}
                        onClick={() => handleSecondaryClick(item, subItem)}
                        onDoubleClick={item === '标签' ? () => handleTagDoubleClick(index) : undefined}
                        onContextMenu={item === '标签' ? (e) => handleTagContextMenu(e, index) : item === '全部' ? (e) => {
                          e.preventDefault()
                          setScriptMenuPos({ x: e.clientX, y: e.clientY })
                          setShowScriptMenu(true)
                        } : undefined}
                      >
                        {editingTag === index && item === '标签' ? (
                          <input
                            className="tag-input"
                            value={editValue}
                            onChange={(e) => setEditValue(e.currentTarget.value)}
                            onBlur={() => handleTagBlur(index)}
                            onKeyDown={(e) => handleTagKeyDown(e, index)}
                            autoFocus
                          />
                        ) : subItem}
                      </div>
                    )
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
        
        {/* 底部操作 - 95px */}
        <div className="sidebar-footer">
          <div className="footer-divider"></div>
          <div className="footer-row">
            <span className="footer-link" onClick={handleImport}>导入</span>
            <span className="footer-sep">|</span>
            <span className="footer-link" onClick={scanFonts}>扫描</span>
          </div>
          <div className="footer-row">
            <span className="footer-link">刷新</span>
            <span className="footer-sep">|</span>
            <span className="footer-link">备份</span>
          </div>
          <div className="footer-row">
            <span className="footer-link" onClick={() => setShowDevDialog(true)}>开发声明</span>
          </div>
        </div>
      </aside>

      {/* 右边区域 - 290px */}
      <main className="main-area">
        {/* 上栏 - 80px */}
        <header className="main-top">
          <div className="top-row-first">
            <div className="drag-area" data-tauri-drag-region></div>
            <div className="window-controls">
              <div className="btn-wrapper">
                <button className="window-btn" 
                  onClick={() => setShowSettingsMenu(!showSettingsMenu)}
                >
                  <SettingIcon />
                </button>
                {showSettingsMenu && (
                  <div className="window-menu settings-menu" 
                    style={{ top: '50px', right: '100px' }}
                    onMouseLeave={closeAllMenus}
                  >
                    <div className="menu-item" onClick={() => { closeAllMenus(); setDarkMode(!darkMode) }}>
                      深色模式
                      <span className="menu-check">{darkMode ? '✓' : ''}</span>
                    </div>
                    <div className="menu-item" onClick={() => { closeAllMenus() }}>窗口模式</div>
                    <div className="menu-item" onClick={() => { closeAllMenus() }}>边栏模式</div>
                    <div className="menu-divider"></div>
                    <div className="menu-item" onClick={() => { closeAllMenus(); setFamilyMode(!familyMode) }}>
                      字族分组
                      <span className="menu-check">{familyMode ? '✓' : ''}</span>
                    </div>
                    <div className="menu-item" onClick={() => { closeAllMenus(); setAutoScan(!autoScan) }}>
                      启动自动扫描
                      <span className="menu-check">{autoScan ? '✓' : ''}</span>
                    </div>
                    <div className="menu-item" onClick={() => { closeAllMenus(); setShowPreviewDialog(true) }}>预览设置</div>
                    <div className="menu-divider"></div>
                    <div className="menu-item" onClick={() => { closeAllMenus(); setShowStatsDialog(true) }}>字体统计</div>
                    <div className="menu-item" onClick={() => { closeAllMenus(); setShowLangDialog(true) }}>语言设置</div>
                    <div className="menu-item" onClick={() => { closeAllMenus(); setShowFavoriteDialog(true) }}>收藏管理</div>
                    <div className="menu-item" onClick={() => { closeAllMenus(); setShowTagDialog(true) }}>标签管理</div>
                    <div className="menu-divider"></div>
                    <div className="menu-item" onClick={() => { closeAllMenus(); setShowHelpDialog(true) }}>使用说明</div>
                    <div className="menu-item" onClick={() => { closeAllMenus(); setShowDevDialog(true) }}>开发声明</div>
                    <div className="menu-item" onClick={() => { closeAllMenus() }}>关于</div>
                  </div>
                )}
              </div>
              <button className="window-btn" onClick={handleMinimize}>
                <MinimizeIcon />
              </button>
              <div className="btn-wrapper">
                <button className="window-btn" 
                  onMouseEnter={handleMaximizeEnter}
                  onMouseLeave={handleMaximizeLeave}
                  onClick={handleMaximize}
                >
                  <LayoutIcon />
                </button>
                {showMaximizeMenu && (
                  <div className="window-menu maximize-menu" 
                    style={{ top: '50px', right: '40px' }}
                    onMouseLeave={closeAllMenus}
                  >
                    <div className="menu-item" onClick={handleSplitLeft}>分屏到左侧</div>
                    <div className="menu-item" onClick={handleSplitRight}>分屏到右侧</div>
                  </div>
                )}
              </div>
              <button className="window-btn close-btn" onClick={handleClose}>
                <CloseIcon />
              </button>
            </div>
          </div>
          <div className="top-row">
            <div className="search-box">
              <span className="search-icon-wrap"><SearchIcon /></span>
              <input 
                className="search-input" 
                placeholder="搜索字体" 
                value={searchTerm} 
                onChange={e => setSearchTerm(e.currentTarget.value)} 
              />
            </div>
            <div className={`family-toggle ${familyMode ? 'family-on' : 'family-off'}`} onClick={() => setFamilyMode(!familyMode)}>
              <span className="family-label">字族</span>
              <span className="family-status">{familyMode ? '开' : '关'}</span>
            </div>
          </div>
        </header>
        
        {/* 内容区 */}
        <div className="main-content">
          <div className="font-grid">
            {isLoading ? (
              <div className="loading-text">正在加载字体...</div>
            ) : fonts.length === 0 ? (
              <div className="empty-text">暂无字体，点击"扫描"加载系统字体或"导入"添加新字体</div>
            ) : (
              (() => {
                // 根据一级栏目筛选
                let filteredFonts = fonts
                if (selectedPrimary === '收藏') {
                  // 收藏栏目：筛选收藏的字体
                  filteredFonts = fonts.filter(f => f.is_favorite)
                } else if (selectedPrimary === '标签') {
                  // 标签栏目：必须选择二级栏目才显示
                  if (selectedType === 'secondary' && selectedSecondary) {
                    filteredFonts = fonts.filter(f => f.tags && f.tags.includes(selectedSecondary))
                  } else {
                    // 未选择具体标签，显示空
                    filteredFonts = []
                  }
                } else if (selectedPrimary === '全部') {
                  // 组合筛选：来源 + 语种
                  // 先按来源筛选
                  if (selectedSource === '系统') {
                    filteredFonts = fonts.filter(f => f.is_system)
                  } else if (selectedSource === '用户') {
                    filteredFonts = fonts.filter(f => !f.is_system)
                  }
                  // 再按语种筛选
                  if (selectedSecondary) {
                    filteredFonts = filterFontsByScript(filteredFonts, selectedSecondary)
                  }
                }
                
                // 搜索过滤
                if (debouncedSearch) {
                  const searchLower = debouncedSearch.toLowerCase()
                  filteredFonts = filteredFonts.filter(f => 
                    (f.family && f.family.toLowerCase().includes(searchLower)) ||
                    (f.family_zh && f.family_zh.includes(debouncedSearch)) ||
                    (f.preferred_family && f.preferred_family.toLowerCase().includes(searchLower))
                  )
                }
                
                const processedFonts = processFonts(filteredFonts, familyMode, sortMode)
                
                // 处理空状态
                if (processedFonts.length === 0) {
                  if (selectedPrimary === '收藏') {
                    return <div className="empty-text">暂无收藏</div>
                  } else if (selectedPrimary === '标签') {
                    return <div className="empty-text">暂无标签</div>
                  } else if (debouncedSearch) {
                    return <div className="empty-text">未找到匹配"{debouncedSearch}"的字体</div>
                  }
                  return <div className="empty-text">暂无字体</div>
                }
                
                return processedFonts.map((fontGroup, index) => {
                  // 使用 family 或 path 作为唯一标识
                  const familyKey = fontGroup.family || fontGroup.preferred_family || fontGroup.path || String(index)
                  const variants = fontGroup.variants || [fontGroup]
                  const currentWeightIndex = selectedWeightIndex[familyKey] ?? 0
                  const currentFont = variants[currentWeightIndex] || variants[0]
                  const displayName = currentFont.family_zh || currentFont.family
                  const weightName = getWeightName(currentFont.weight)
                  const variantCount = variants.length
                  
                  // 语种显示
                  const scriptNames: Record<string, string> = {
                    'Chinese': '中文', 'Japanese': '日文', 'Korean': '韩文',
                    'Latin': '英文', 'Cyrillic': '俄语', 'Arabic': '阿拉伯',
                    'Greek': '希腊', 'Tibetan': '藏文'
                  }
                  const fontScripts = currentFont.scripts || ['Latin']
                  // 按优先级匹配：中文 > 日文 > 韩文 > 其他（避免 Latin 优先）
                  const scriptPriority = ['Chinese', 'Japanese', 'Korean', 'Cyrillic', 'Arabic', 'Greek', 'Tibetan', 'Latin']
                  const matchedScript = scriptPriority.find(s => fontScripts.includes(s)) || 'Latin'
                  const displayScript = scriptNames[matchedScript] || matchedScript
                  
                  // 字体来源类型
                  const fontSource = getFontSource(currentFont)
                  
                  return (
                    <div 
                      key={index} 
                      className={`font-card${weightDropdownFont === familyKey ? ' dropdown-open' : ''}`} 
                      style={{ height: `${fontSize + 48}px` }}
                      onClick={() => {
                        setDetailFont(currentFont)
                        setShowFontDetail(true)
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault()
                        setContextMenu({ x: e.clientX, y: e.clientY, font: currentFont, familyKey })
                      }}
                    >
                      <div className="card-meta">
                        <div className="card-meta-left">
                          {batchMode && batchAction && (
                            <input
                              type="checkbox"
                              className="batch-checkbox"
                              checked={selectedFonts.has(familyKey)}
                              onChange={(e) => {
                                const newSet = new Set(selectedFonts)
                                if (e.target.checked) {
                                  newSet.add(familyKey)
                                } else {
                                  newSet.delete(familyKey)
                                }
                                setSelectedFonts(newSet)
                              }}
                            />
                          )}
                          <span 
                            className="family-name"
                            onMouseEnter={(e) => handleMouseEnter(e, displayName)}
                            onMouseLeave={handleMouseLeave}
                          >
                            {displayName}
                          </span>
                        </div>
                        <div className="card-meta-right">
                          <span className="script-tag">{displayScript}</span>
                          <span className="license-tag" data-license={getLicenseStatus(currentFont)}>{getLicenseStatus(currentFont)}</span>
                          <span 
                            className={`weight-tag ${familyMode && variantCount > 1 ? 'has-variants' : ''}`}
                            onClick={(e) => {
                              if (familyMode && variantCount > 1) {
                                e.stopPropagation()
                                setWeightDropdownFont(weightDropdownFont === familyKey ? null : familyKey)
                              }
                            }}
                          >
                            {/* 字重显示逻辑：未开字族显示字重名称；开了字族多变体显示"几重"，单变体显示字重名称 */}
                            {familyMode && variantCount > 1 ? `${variantCount}重` : weightName}
                          </span>
                          {weightDropdownFont === familyKey && variantCount > 1 && (
                            <div 
                              className="weight-dropdown"
                              onMouseLeave={() => setWeightDropdownFont(null)}
                            >
                              {variants.map((v: any, i: number) => (
                                <div 
                                  key={i}
                                  className={`weight-dropdown-item ${i === currentWeightIndex ? 'active' : ''}`}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setSelectedWeightIndex({ ...selectedWeightIndex, [familyKey]: i })
                                    setWeightDropdownFont(null)
                                  }}
                                >
                                  {getWeightName(v.weight)}
                                </div>
                              ))}
                            </div>
                          )}
                          <div className="card-actions">
                            <button className="card-action-btn"><FavoriteIcon /></button>
                            <button className="card-action-btn"><CompareIcon /></button>
                          </div>
                        </div>
                      </div>
                      <div 
                        className="card-preview" 
                        style={{ 
                          fontSize: `${fontSize}px`, 
                          height: `${fontSize + 12}px`,
                          fontFamily: `"${currentFont.family}"`
                        }}
                      >
                        {previewText}
                      </div>
                    </div>
                  )
                })
              })()
            )}
          </div>
        </div>
        
        {/* 下栏 - 95px */}
        <footer className="main-bottom">
          <input 
            type="text"
            className="preview-input"
            value={previewText}
            onChange={e => setPreviewText(e.currentTarget.value)}
          />
          <div className="bottom-row">
            <div className="font-size-control">
              <input 
                type="range" 
                className="size-slider" 
                min="12" 
                max="120" 
                step="1"
                value={fontSize} 
                onChange={e => setFontSize(Number(e.currentTarget.value))}
              />
              <div className="size-input-box">
                <input 
                  className="size-input-field" 
                  type="number" 
                  min="12" 
                  max="120" 
                  value={fontSize} 
                  onChange={e => {
                    const val = Number(e.currentTarget.value)
                    if (!isNaN(val)) {
                      setFontSize(Math.min(120, Math.max(12, val)))
                    }
                  }}
                />
                <span className="size-input-label">px</span>
              </div>
            </div>
            <div className="bottom-actions">
              <button 
                className={`action-btn ${batchMode ? 'active' : ''}`}
                onClick={() => {
                  if (batchMode) {
                    // 退出批量模式
                    setBatchMode(false)
                    setBatchAction(null)
                    setSelectedFonts(new Set())
                  } else {
                    setBatchMode(true)
                  }
                }}
              >
                {batchMode ? '取消' : '批量'}
              </button>
              <button className="action-btn">对比</button>
            </div>
          </div>
        </footer>
      </main>
      
      {/* 批量操作面板 - 选择操作 */}
      {batchMode && !batchAction && (
        <div className="batch-panel-overlay" onClick={() => setBatchMode(false)}>
          <div className="batch-panel" onClick={e => e.stopPropagation()}>
            <button className="batch-action-btn" onClick={() => setBatchAction('favorite')}>收藏</button>
            <button className="batch-action-btn" onClick={() => setBatchAction('tag')}>标签</button>
            <button className="batch-action-btn danger" onClick={() => {
              // 禁用需要权限
              setPermAction('disable')
              setBatchMode(false)
              // 检查权限
              const savedPermission = localStorage.getItem('typevault_hasPermission')
              if (savedPermission === 'true') {
                handleProceedToSelect()
              } else {
                _setPermStep(1)
                setHasPermission(null)
                setStep1Done(false)
                setStep2Done(false)
                setStep3Done(false)
                setShowPermDialog(true)
              }
            }}>禁用</button>
            <button className="batch-action-btn danger" onClick={() => {
              // 删除需要权限
              setPermAction('delete')
              setBatchMode(false)
              // 检查权限
              const savedPermission = localStorage.getItem('typevault_hasPermission')
              if (savedPermission === 'true') {
                handleProceedToSelect()
              } else {
                _setPermStep(1)
                setHasPermission(null)
                setStep1Done(false)
                setStep2Done(false)
                setStep3Done(false)
                setShowPermDialog(true)
              }
            }}>删除</button>
          </div>
        </div>
      )}
      
      {/* 批量操作确认面板 - 仅用于收藏和标签 */}
      {batchMode && batchAction && batchAction !== 'disable' && batchAction !== 'delete' && (
        <div className="batch-panel-overlay" onClick={() => { setBatchAction(null); setBatchMode(false); setSelectedFonts(new Set()); }}>
          <div className="batch-panel confirm-panel" onClick={e => e.stopPropagation()}>
            <span className="batch-count">已选 {selectedFonts.size} 个字体</span>
            <button 
              className="batch-action-btn primary" 
              disabled={selectedFonts.size === 0}
              onClick={() => {
                // TODO: 执行批量收藏或打标签
                setBatchMode(false)
                setBatchAction(null)
                setSelectedFonts(new Set())
              }}
            >
              确认{batchAction === 'favorite' ? '收藏' : '打标签'}
            </button>
            <button className="batch-action-btn" onClick={() => setBatchAction(null)}>返回</button>
          </div>
        </div>
      )}
      
      {/* 导入中提示 */}
      {isImporting && (
        <div className="import-overlay">
          <div className="import-dialog">
            <div className="import-spinner"></div>
            <div className="import-text">正在扫描导入...</div>
          </div>
        </div>
      )}
      
      {/* 导入结果对话框 */}
      {showImportDialog && importResult && (
        <div className="import-overlay" onClick={() => setShowImportDialog(false)}>
          <div className="import-dialog result-dialog" onClick={e => e.stopPropagation()}>
            <div className="result-title">导入完成</div>
            <div className="result-stats">
              <div className="result-item success">成功: {importResult.success}</div>
              <div className="result-item failed">失败: {importResult.failed}</div>
            </div>
            <button className="result-btn" onClick={() => setShowImportDialog(false)}>确定</button>
          </div>
        </div>
      )}
      
      {/* 扫描字体对话框 */}
      {showScanDialog && (
        <div className="import-overlay" onClick={() => scanReport ? setShowScanDialog(false) : undefined}>
          <div className="import-dialog result-dialog scan-dialog" onClick={e => e.stopPropagation()}>
            {isScanning ? (
              <>
                <div className="scan-loading">
                  <div className="scan-spinner"></div>
                  <div className="scan-text">正在扫描字体...</div>
                </div>
              </>
            ) : scanReport ? (
              <>
                <div className="result-title">扫描完成</div>
                <div className="scan-report">
                  <div className="scan-report-item">
                    <span className="scan-report-label">字体总数</span>
                    <span className="scan-report-value">{scanReport.total}</span>
                  </div>
                  <div className="scan-report-item">
                    <span className="scan-report-label">系统字体</span>
                    <span className="scan-report-value">{scanReport.system}</span>
                  </div>
                  <div className="scan-report-item">
                    <span className="scan-report-label">用户字体</span>
                    <span className="scan-report-value">{scanReport.user}</span>
                  </div>
                  {scanReport.newAdded > 0 && (
                    <div className="scan-report-item highlight">
                      <span className="scan-report-label">新增字体</span>
                      <span className="scan-report-value">+{scanReport.newAdded}</span>
                    </div>
                  )}
                </div>
                <div className="scan-hint">5秒后自动关闭</div>
                <button className="result-btn" onClick={() => setShowScanDialog(false)}>确定</button>
              </>
            ) : null}
          </div>
        </div>
      )}
      
      {/* 全局 Tooltip */}
      {tooltip && (
        <div 
          className="global-tooltip" 
          style={{ left: tooltip.x, top: tooltip.y }}
        >
          {tooltip.text}
        </div>
      )}
      
      {/* 字体统计对话框 */}
      {showStatsDialog && (
        <div className="import-overlay" onClick={() => setShowStatsDialog(false)}>
          <div className="stats-dialog" onClick={e => e.stopPropagation()}>
            <div className="help-header">
              <span className="help-title">字体统计</span>
              <button className="help-close" onClick={() => setShowStatsDialog(false)}>×</button>
            </div>
            <div className="stats-content">
              <div className="stats-row">
                <span className="stats-label">字重变体</span>
                <span className="stats-value">{fonts.length}</span>
              </div>
              <div className="stats-divider"></div>
              <div className="stats-section-title">字体来源</div>
              {(() => {
                // 使用去重后的字体路径计算，避免一个字体文件被多次计算
                const uniqueFonts = new Map<string, any>()
                fonts.forEach(f => {
                  if (!uniqueFonts.has(f.path)) {
                    uniqueFonts.set(f.path, f)
                  }
                })
                const uniqueFontList = Array.from(uniqueFonts.values())
                
                // 系统核心字体 - 严格定义，只包含系统UI必需的基础字体
                const coreFontPatterns = [
                  /^dejavu\s*(sans|serif|mono)$/i,
                  /^ubuntu\s*(sans|mono)?$/i,
                  /^liberation\s*(sans|serif|mono)$/i,
                  /^noto\s*sans\s*(latin|symbols)?$/i,
                  /^droid\s*(sans|serif|mono)$/i,
                ]
                // 应用字体路径关键词
                const appFontPaths = ['wps', 'office', 'libreoffice', 'chrome', 'firefox', 'thunderbird', 'wechat', 'qq']
                
                const systemCore = uniqueFontList.filter(f => {
                  if (!f.is_system) return false
                  const name = f.family || ''
                  return coreFontPatterns.some(p => p.test(name))
                }).length
                
                const systemApp = uniqueFontList.filter(f => {
                  if (!f.is_system) return false
                  const path = f.path?.toLowerCase() || ''
                  return appFontPaths.some(p => path.includes(p))
                }).length
                
                const systemOther = uniqueFontList.filter(f => f.is_system).length - systemCore - systemApp
                const userFonts = uniqueFontList.filter(f => !f.is_system).length
                
                return (
                  <>
                    <div className="stats-row">
                      <span className="stats-label">字体文件</span>
                      <span className="stats-value">{uniqueFontList.length}</span>
                    </div>
                    <div className="stats-row stats-sub">
                      <span className="stats-label">系统核心</span>
                      <span className="stats-value">{systemCore}</span>
                    </div>
                    <div className="stats-row stats-sub">
                      <span className="stats-label">系统应用</span>
                      <span className="stats-value">{systemApp}</span>
                    </div>
                    <div className="stats-row stats-sub">
                      <span className="stats-label">系统其他</span>
                      <span className="stats-value">{systemOther}</span>
                    </div>
                    <div className="stats-row stats-sub">
                      <span className="stats-label">用户安装</span>
                      <span className="stats-value">{userFonts}</span>
                    </div>
                  </>
                )
              })()}
              <div className="stats-divider"></div>
              <div className="stats-row">
                <span className="stats-label">总大小</span>
                <span className="stats-value">{(() => {
                  // 使用去重后的路径计算总大小
                  const uniqueSizes = new Map<string, number>()
                  fonts.forEach(f => {
                    if (!uniqueSizes.has(f.path)) {
                      uniqueSizes.set(f.path, f.file_size || 0)
                    }
                  })
                  const totalBytes = Array.from(uniqueSizes.values()).reduce((sum, size) => sum + size, 0)
                  if (totalBytes < 1024) return totalBytes + ' B'
                  if (totalBytes < 1024 * 1024) return (totalBytes / 1024).toFixed(1) + ' KB'
                  if (totalBytes < 1024 * 1024 * 1024) return (totalBytes / 1024 / 1024).toFixed(1) + ' MB'
                  return (totalBytes / 1024 / 1024 / 1024).toFixed(2) + ' GB'
                })()}</span>
              </div>
              <div className="stats-divider"></div>
              <div className="stats-section-title">按语言分类</div>
              <div className="stats-script-list">
                {(() => {
                  const scripts: Record<string, number> = {}
                  fonts.forEach(f => {
                    (f.scripts || ['Latin']).forEach((s: string) => {
                      scripts[s] = (scripts[s] || 0) + 1
                    })
                  })
                  const scriptNames: Record<string, string> = {
                    'Chinese': '中文',
                    'Japanese': '日文',
                    'Korean': '韩文',
                    'Latin': '英文',
                    'Cyrillic': '俄语',
                    'Arabic': '阿拉伯',
                    'Greek': '希腊',
                    'Tibetan': '藏文',
                  }
                  // 主要脚本（前8个常见）
                  const mainScripts = ['Chinese', 'Japanese', 'Korean', 'Latin', 'Cyrillic', 'Arabic', 'Greek', 'Tibetan']
                  const sortedScripts = Object.entries(scripts)
                    .filter(([script]) => mainScripts.includes(script))
                    .sort((a, b) => b[1] - a[1])
                  // 其他
                  const otherCount = Object.entries(scripts)
                    .filter(([script]) => !mainScripts.includes(script))
                    .reduce((sum, [, count]) => sum + count, 0)
                  const result = sortedScripts.filter(([, count]) => count > 0)
                  if (otherCount > 0) {
                    result.push(['Other', otherCount])
                  }
                  return result.map(([script, count]) => (
                    <div key={script} className="stats-script-row">
                      <span>{script === 'Other' ? '其他' : (scriptNames[script] || script)}</span>
                      <span>{count}</span>
                    </div>
                  ))
                })()}
              </div>
            </div>
          </div>
        </div>
      )}
      
      {/* 使用说明对话框 */}
      {showHelpDialog && (
        <div className="import-overlay" onClick={() => setShowHelpDialog(false)}>
          <div className="help-dialog" onClick={e => e.stopPropagation()}>
            <div className="help-header">
              <span className="help-title">使用说明</span>
              <button className="help-close" onClick={() => setShowHelpDialog(false)}>×</button>
            </div>
            <div className="help-content">
              <div className="help-section">
                <div className="help-section-title">字体分类说明</div>
                <div className="help-section-desc">
                  收藏中的字体按照视觉风格自动分类，当前支持的分类：
                </div>
                <div className="help-tags">
                  <span className="help-tag">黑体</span>
                  <span className="help-tag">宋体</span>
                  <span className="help-tag">圆体</span>
                  <span className="help-tag">楷体</span>
                  <span className="help-tag">隶书</span>
                  <span className="help-tag">行书</span>
                  <span className="help-tag">草书</span>
                  <span className="help-tag">创意</span>
                  <span className="help-tag">手写</span>
                  <span className="help-tag">其它</span>
                </div>
              </div>
              <div className="help-section">
                <div className="help-section-title">语言分类说明</div>
                <div className="help-section-desc">
                  字体按支持的语言脚本分类，显示前8个常见语言：
                </div>
                <div className="help-tags">
                  <span className="help-tag">中文</span>
                  <span className="help-tag">日文</span>
                  <span className="help-tag">韩文</span>
                  <span className="help-tag">英文</span>
                  <span className="help-tag">俄语</span>
                  <span className="help-tag">阿拉伯</span>
                  <span className="help-tag">希腊</span>
                  <span className="help-tag">藏文</span>
                  <span className="help-tag">其他</span>
                </div>
              </div>
              <div className="help-section">
                <div className="help-section-title">字重对照表</div>
                <div className="help-section-desc">
                  字体字重从细到粗的标准名称及中英文对照：
                </div>
                <table className="help-table">
                  <thead>
                    <tr>
                      <th>数值</th>
                      <th>英文名</th>
                      <th>中文名</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr><td>100</td><td>Thin</td><td>极细</td></tr>
                    <tr><td>200</td><td>ExtraLight</td><td>特细</td></tr>
                    <tr><td>300</td><td>Light</td><td>细体</td></tr>
                    <tr><td>400</td><td>Regular</td><td>常规</td></tr>
                    <tr><td>500</td><td>Medium</td><td>中等</td></tr>
                    <tr><td>600</td><td>SemiBold</td><td>半粗</td></tr>
                    <tr><td>700</td><td>Bold</td><td>粗体</td></tr>
                    <tr><td>800</td><td>ExtraBold</td><td>特粗</td></tr>
                    <tr><td>900</td><td>Black</td><td>黑体</td></tr>
                  </tbody>
                </table>
                <div className="help-note">
                  注：斜体(Italic)会在字重后标注"斜体"
                </div>
              </div>
              <div className="help-section">
                <div className="help-section-title">授权分类说明</div>
                <div className="help-section-desc">
                  字体授权状态分类：
                </div>
                <table className="help-table">
                  <thead>
                    <tr>
                      <th>标签</th>
                      <th>说明</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr><td>免费</td><td>个人和商用均免费（SIL OFL等开源协议）</td></tr>
                    <tr><td>个人</td><td>仅个人使用免费，商用需购买授权</td></tr>
                    <tr><td>付费</td><td>需要购买授权才能使用</td></tr>
                    <tr><td>未知</td><td>授权状态未确认，请自行核实</td></tr>
                  </tbody>
                </table>
                <div className="help-note">
                  <strong>识别原理：</strong><br/>
                  1. 内置匹配：应用内置了常见开源字体列表（如思源、Noto、霞鹜、站酷等），自动识别为"免费"<br/>
                  2. 用户标记：在字体详情中可手动修改授权状态，标记结果会保存到本地<br/>
                  3. 无法联网查询：由于字体授权信息分散且复杂，本应用暂不支持在线查询授权<br/><br/>
                  <strong>重要提示：</strong><br/>
                  • 系统字体不一定是免费的，部分系统预装字体（如微软字体）商用需授权<br/>
                  • 授权状态仅供参考，具体以字体官方授权协议为准<br/>
                  • 建议用户自行核实并标记重要字体的授权状态
                </div>
              </div>
              <div className="help-section">
                <div className="help-section-title">字体管理功能（Linux）</div>
                <div className="help-section-desc">
                  <strong>⚠️ 测试功能说明：</strong><br/>
                  禁用和删除功能目前为测试版本，请谨慎使用！<br/><br/>
                  <strong>判断范围：</strong>扫描以下系统字体目录中的字体文件：<br/>
                  • /usr/share/fonts/<br/>
                  • /usr/local/share/fonts/<br/><br/>
                  <strong>禁用方式：</strong>将字体文件重命名为 .disabled 后缀<br/>
                  例如：NotoSans.ttf → NotoSans.ttf.disabled<br/><br/>
                  <strong>删除方式：</strong>直接删除字体文件（不可恢复，慎用！）<br/><br/>
                  <strong>恢复方法：</strong><br/>
                  • 禁用：手动将 .disabled 后缀去掉即可恢复<br/>
                  • 删除：无法恢复，需重新安装字体<br/>
                  • 记录文件：~/.local/share/fontbox/disable_log_*.txt<br/><br/>
                  <strong>注意事项：</strong><br/>
                  • 禁用系统字体可能影响系统界面显示<br/>
                  • 建议先禁用测试，确认无问题再考虑删除<br/>
                  • 操作记录会自动保存，方便后续恢复（仅禁用）<br/>
                  • Windows 版本的禁用功能将在后续版本中提供
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 卡片右键菜单 */}
      {contextMenu && (
        <div 
          className="context-menu-overlay" 
          onClick={() => setContextMenu(null)}
          onContextMenu={(e) => { e.preventDefault(); setContextMenu(null) }}
        >
          <div 
            className="context-menu" 
            style={{ left: contextMenu.x, top: contextMenu.y }}
            onClick={e => e.stopPropagation()}
          >
            <div 
              className="context-menu-item"
              onClick={() => {
                navigator.clipboard.writeText(contextMenu.font.family || '')
                setContextMenu(null)
              }}
            >
              复制字体名称
            </div>
            <div 
              className="context-menu-item"
              onClick={() => {
                navigator.clipboard.writeText(contextMenu.font.path || '')
                setContextMenu(null)
              }}
            >
              复制文件路径
            </div>
            <div className="context-menu-divider" />
            <div 
              className="context-menu-item"
              onClick={() => {
                setDetailFont(contextMenu.font)
                setShowFontDetail(true)
                setContextMenu(null)
              }}
            >
              查看详情
            </div>
          </div>
        </div>
      )}

      {/* 字体详情对话框 */}
      {showFontDetail && detailFont && (
        <div className="import-overlay" onClick={() => setShowFontDetail(false)}>
          <div className="font-detail-dialog" onClick={e => e.stopPropagation()}>
            <div className="help-header">
              <span className="help-title">字体详情</span>
              <button className="help-close" onClick={() => setShowFontDetail(false)}>×</button>
            </div>
            <div className="font-detail-content">
              <div className="font-detail-body">
                {/* 左侧预览区 */}
                <div className="font-detail-preview-box" style={{ fontFamily: `"${detailFont.family}"` }}>
                  <div className="preview-main">{previewText || '字体预览'}</div>
                  <div className="preview-extra">
                    <div className="preview-row">
                      <span className="preview-label">数字</span>
                      <span className="preview-text">0123456789</span>
                    </div>
                    <div className="preview-row">
                      <span className="preview-label">英文</span>
                      <span className="preview-text">ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz</span>
                    </div>
                    <div className="preview-row">
                      <span className="preview-label">标点</span>
                      <span className="preview-text">，。！？、；：""''【】（）《》—…·,.:;!?'"</span>
                    </div>
                  </div>
                </div>
                {/* 右侧信息区 */}
                <div className="font-detail-info">
                  <div className="detail-row">
                    <span className="detail-label">字体名称</span>
                    <span className="detail-value">{detailFont.family_zh || detailFont.family}</span>
                  </div>
                  <div className="detail-row">
                    <span className="detail-label">英文名称</span>
                    <span className="detail-value">{detailFont.family}</span>
                  </div>
                  {detailFont.preferred_family && detailFont.preferred_family !== detailFont.family && (
                    <div className="detail-row">
                      <span className="detail-label">首选名称</span>
                      <span className="detail-value">{detailFont.preferred_family}</span>
                    </div>
                  )}
                  {detailFont.postscript_name && (
                    <div className="detail-row">
                      <span className="detail-label">PostScript</span>
                      <span className="detail-value">{detailFont.postscript_name}</span>
                    </div>
                  )}
                  <div className="detail-row">
                    <span className="detail-label">字重</span>
                    <span className="detail-value">{getWeightName(detailFont.weight)} ({detailFont.weight})</span>
                  </div>
                  <div className="detail-row">
                    <span className="detail-label">样式</span>
                    <span className="detail-value">{detailFont.is_italic ? '斜体' : '常规'}</span>
                  </div>
                  <div className="detail-row">
                    <span className="detail-label">格式</span>
                    <span className="detail-value">{detailFont.format}</span>
                  </div>
                  <div className="detail-row">
                    <span className="detail-label">文件大小</span>
                    <span className="detail-value">{(detailFont.file_size / 1024).toFixed(1)} KB</span>
                  </div>
                  <div className="detail-row">
                    <span className="detail-label">支持语种</span>
                    <span className="detail-value">{(detailFont.scripts || []).join('、') || '未知'}</span>
                  </div>
                  <div className="detail-row">
                    <span className="detail-label">授权状态</span>
                    <select 
                      className="license-select"
                      value={getLicenseStatus(detailFont)}
                      onChange={(e) => {
                        if (detailFont.path) {
                          saveUserLicense(detailFont.path, e.target.value)
                        }
                      }}
                    >
                      <option value="免费">免费</option>
                      <option value="个人">个人</option>
                      <option value="付费">付费</option>
                      <option value="未知">未知</option>
                    </select>
                  </div>
                  <div className="detail-row">
                    <span className="detail-label">来源</span>
                    <span className="detail-value">{getFontSource(detailFont).label}</span>
                  </div>
                  <div className="detail-row">
                    <span className="detail-label">可变字体</span>
                    <span className="detail-value">{detailFont.is_variable ? '是' : '否'}</span>
                  </div>
                  <div className="detail-row path-row">
                    <span className="detail-label">文件路径</span>
                    <span className="detail-value path-value" title={detailFont.path}>{detailFont.path}</span>
                  </div>
                </div>
              </div>
              <div className="font-detail-note">
                提示：可手动修改授权状态，标记结果会保存到本地。授权信息仅供参考，请以官方协议为准。
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 开发声明对话框 */}
      {showDevDialog && (
        <div className="import-overlay" onClick={() => setShowDevDialog(false)}>
          <div className="help-dialog" onClick={e => e.stopPropagation()}>
            <div className="help-header">
              <span className="help-title">开发声明</span>
              <button className="help-close" onClick={() => setShowDevDialog(false)}>×</button>
            </div>
            <div className="help-content">
              <div className="help-section">
                <div className="help-section-title">AI 辅助开发</div>
                <div className="help-section-desc">
                  本应用由 AI 辅助创作开发，旨在提供便捷的字体管理体验。
                </div>
              </div>
              <div className="help-section warning-section">
                <div className="help-section-title">⚠️ 高危操作警告</div>
                <div className="help-section-desc">
                  <strong>禁用和删除字体是高危操作，请谨慎使用！</strong><br/><br/>
                  • 禁用系统字体可能影响系统界面显示<br/>
                  • 删除字体后可能导致部分应用无法正常显示文字<br/>
                  • 操作前请确认已备份重要数据<br/>
                  • 建议先使用"禁用"功能测试，确认无问题后再考虑删除
                </div>
              </div>
              <div className="help-section">
                <div className="help-section-title">功能说明（测试版）</div>
                <div className="help-section-desc">
                  <strong>禁用(测试)：</strong>将字体文件重命名为 .disabled 后缀，可随时恢复<br/>
                  <strong>删除(测试)：</strong>直接删除字体文件，不可恢复，慎用！
                </div>
              </div>
              <div className="help-section">
                <div className="help-section-title">权限说明</div>
                <div className="help-section-desc">
                  操作系统字体需要管理员权限。请根据系统提示完成授权，或手动关闭安全防护软件的拦截。
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 权限引导对话框 */}
      {showPermDialog && (
        <div className="import-overlay" onClick={() => setShowPermDialog(false)}>
          <div className="help-dialog perm-dialog" onClick={e => e.stopPropagation()}>
            <div className="help-header">
              <span className="help-title">权限申请</span>
              <button className="help-close" onClick={() => setShowPermDialog(false)}>×</button>
            </div>
            <div className="help-content">
              <div className="help-section warning-section test-warning">
                <div className="help-section-title">⚠️ 测试功能</div>
                <div className="help-section-desc">
                  <strong>此功能为测试版本，请谨慎操作！</strong><br/>
                  不建议在生产环境或重要系统中使用。<br/>
                  建议先在虚拟机或测试环境中验证功能。
                </div>
              </div>
              <div className="help-section">
                <div className="help-section-title">操作说明</div>
                <div className="help-section-desc">
                  {permAction === 'disable' 
                    ? '禁用系统字体需要管理员权限才能执行。' 
                    : '删除字体需要管理员权限才能执行。'}
                </div>
              </div>
              <div className="help-section">
                <div className="help-section-title">操作步骤</div>
                <div className="help-section-desc">
                  <div className="step-item">
                    <span className={`step-num ${step1Done ? 'done' : ''}`}>1</span>
                    <div className="step-content">
                      <strong>获取系统管理员授权</strong>
                      <div className="step-desc">
                        {hasPermission === null && '点击右侧按钮检测当前权限状态。'}
                        {hasPermission === true && '✓ 权限检测通过，可以操作系统字体。'}
                        {hasPermission === false && '当前权限不足，点击"获取权限"按钮，系统将弹出授权对话框。'}
                      </div>
                      <div className="step-btns">
                        {hasPermission === null && (
                          <button className="step-btn" onClick={handleStep1Auth}>
                            检测权限
                          </button>
                        )}
                        {hasPermission === true && (
                          <button className="step-btn done" disabled>
                            检测通过
                          </button>
                        )}
                        {hasPermission === false && (
                          <>
                            <button className="step-btn" onClick={handleRequestPermission}>
                              获取权限
                            </button>
                            <button className="step-btn" onClick={handleStep1ManualDone}>
                              已有权限
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="step-item">
                    <span className={`step-num ${step2Done ? 'done' : ''}`}>2</span>
                    <div className="step-content">
                      <strong>关闭磐石防护（如有）</strong>
                      <div className="step-desc">
                        磐石是部分Linux系统的安全防护功能，可能阻止字体操作。<br/>
                        如果您的系统有此类功能，请前往系统设置关闭或查询关闭方式。<br/>
                        如果没有此功能，请直接点击"手动完成"。
                      </div>
                      <button 
                        className={`step-btn ${step2Done ? 'done' : ''}`} 
                        onClick={handleStep2Done}
                        disabled={step2Done}
                      >
                        {step2Done ? '已完成' : '手动完成'}
                      </button>
                    </div>
                  </div>
                  <div className="step-item">
                    <span className={`step-num ${step3Done ? 'done' : ''}`}>3</span>
                    <div className="step-content">
                      <strong>关闭其他安全防护</strong>
                      <div className="step-desc">
                        如安装了第三方安全软件，请临时关闭或添加本应用到白名单。
                      </div>
                      <button 
                        className={`step-btn ${step3Done ? 'done' : ''}`} 
                        onClick={handleStep3Done}
                        disabled={step3Done}
                      >
                        {step3Done ? '已完成' : '手动完成'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
              <div className="perm-actions">
                <button className="perm-btn cancel" onClick={() => setShowPermDialog(false)}>取消</button>
                <button 
                  className="perm-btn confirm" 
                  onClick={handleProceedToSelect}
                  disabled={!step1Done}
                >
                  进入字体选择
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      
      {/* 字体选择确认对话框 */}
      {showFontSelectDialog && (
        <div className="import-overlay" onClick={() => setShowFontSelectDialog(false)}>
          <div className="help-dialog font-select-dialog" onClick={e => e.stopPropagation()}>
            <div className="help-header">
              <span className="help-title">{permAction === 'delete' ? '选择要删除的字体' : '选择要禁用的字体'}</span>
              <button className="help-close" onClick={() => setShowFontSelectDialog(false)}>×</button>
            </div>
            <div className="help-content">
              <div className="font-select-header">
                <span>共 {disableableFonts.length} 个字体可操作，已选择 {selectedFontPaths.size} 个</span>
                <button className="select-all-btn" onClick={toggleSelectAll}>
                  {selectedFontPaths.size === disableableFonts.length ? '取消全选' : '全选'}
                </button>
              </div>
              <div className="font-select-list">
                {disableableFonts.map((font, index) => (
                  <label key={index} className="font-select-item">
                    <input
                      type="checkbox"
                      checked={selectedFontPaths.has(font.path)}
                      onChange={() => toggleFontSelection(font.path)}
                    />
                    <span className="font-select-name">{font.family_zh || font.family}</span>
                    <span className="font-select-path">{font.path}</span>
                  </label>
                ))}
              </div>
              <div className="perm-actions">
                <button className="perm-btn cancel" onClick={() => setShowFontSelectDialog(false)}>取消</button>
                <button 
                  className={`perm-btn confirm ${permAction === 'delete' ? 'danger' : ''}`}
                  onClick={handleConfirmDisable}
                  disabled={selectedFontPaths.size === 0 || isDisabling}
                >
                  {isDisabling ? '执行中...' : `确认${permAction === 'delete' ? '删除' : '禁用'} (${selectedFontPaths.size})`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      
      {/* 操作结果对话框 */}
      {showResultDialog && (
        <div className="import-overlay" onClick={() => setShowResultDialog(false)}>
          <div className="help-dialog" onClick={e => e.stopPropagation()}>
            <div className="help-header">
              <span className="help-title">{disableResult?.success ? '操作成功' : '操作完成'}</span>
              <button className="help-close" onClick={() => setShowResultDialog(false)}>×</button>
            </div>
            <div className="help-content">
              <div className={`help-section ${disableResult?.success ? '' : 'warning-section'}`}>
                <div className="help-section-desc" style={{ whiteSpace: 'pre-wrap' }}>
                  {disableResult?.message}
                </div>
              </div>
              <div className="perm-actions">
                <button className="perm-btn confirm" onClick={() => setShowResultDialog(false)}>
                  确定
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 语言设置对话框 */}
      {showLangDialog && (
        <div className="import-overlay" onClick={() => setShowLangDialog(false)}>
          <div className="lang-dialog" onClick={e => e.stopPropagation()}>
            <div className="help-header">
              <span className="help-title">语言设置</span>
              <button className="help-close" onClick={() => setShowLangDialog(false)}>×</button>
            </div>
            <div className="lang-content">
              <div className="lang-desc">选择在卡片上显示的语种标签：</div>
              <div className="lang-options">
                {availableScripts.map(script => (
                  <label key={script.key} className="lang-option">
                    <input
                      type="checkbox"
                      checked={selectedScripts.includes(script.key)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedScripts([...selectedScripts, script.key])
                        } else {
                          setSelectedScripts(selectedScripts.filter(s => s !== script.key))
                        }
                      }}
                    />
                    <span>{script.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 标签管理对话框 */}
      {showTagDialog && (
        <div className="import-overlay" onClick={() => setShowTagDialog(false)}>
          <div className="tag-dialog" onClick={e => e.stopPropagation()}>
            <div className="help-header">
              <span className="help-title">标签管理</span>
              <button className="help-close" onClick={() => setShowTagDialog(false)}>×</button>
            </div>
            <div className="tag-dialog-content">
              <div className="tag-list">
                {tags.map((tag, index) => (
                  <div key={index} className="tag-list-item">
                    <span>{tag}</span>
                    <button 
                      className="tag-delete-btn"
                      onClick={() => handleDeleteTag(index)}
                    >×</button>
                  </div>
                ))}
              </div>
              <div className="tag-add-row">
                <input
                  type="text"
                  className="tag-add-input"
                  placeholder="新标签名称"
                  value={newTagName}
                  onChange={(e) => setNewTagName(e.currentTarget.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddTag()}
                />
                <button className="tag-add-btn" onClick={handleAddTag}>添加</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 预览设置对话框 */}
      {showPreviewDialog && (
        <div className="import-overlay" onClick={() => { 
          setShowPreviewDialog(false)
          setTempPreviewText(previewText)
          setTempFontSize(fontSize)
        }}>
          <div className="preview-dialog" onClick={e => e.stopPropagation()}>
            <div className="help-header">
              <span className="help-title">预览设置</span>
              <button className="help-close" onClick={() => { 
                setShowPreviewDialog(false)
                setTempPreviewText(previewText)
                setTempFontSize(fontSize)
              }}>×</button>
            </div>
            <div className="preview-dialog-content">
              <div className="preview-combined-row">
                <input
                  type="text"
                  className="preview-text-input"
                  placeholder="预览文本"
                  value={tempPreviewText}
                  onChange={(e) => setTempPreviewText(e.currentTarget.value)}
                />
                <div className="preview-divider"></div>
                <div className="preview-size-box">
                  <input 
                    className="preview-size-input" 
                    type="number" 
                    min="12" 
                    max="120" 
                    value={tempFontSize} 
                    onChange={e => {
                      const val = Number(e.currentTarget.value)
                      if (!isNaN(val)) {
                        setTempFontSize(Math.min(120, Math.max(12, val)))
                      }
                    }}
                  />
                  <span className="preview-size-unit">px</span>
                </div>
              </div>
              <div className="preview-actions">
                <button className="perm-btn cancel" onClick={() => { 
                  setShowPreviewDialog(false)
                  setTempPreviewText(previewText)
                  setTempFontSize(fontSize)
                }}>取消</button>
                <button className="perm-btn confirm" onClick={() => {
                  setPreviewText(tempPreviewText)
                  setFontSize(tempFontSize)
                  setShowPreviewDialog(false)
                }}>保存</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 标签右键菜单 */}
      {contextMenuTag !== null && (
        <div 
          className="context-menu-overlay" 
          onClick={closeContextMenu}
        >
          <div 
            className="context-menu" 
            style={{ left: contextMenuPos.x, top: contextMenuPos.y }}
            onClick={e => e.stopPropagation()}
          >
            <div 
              className="context-menu-item" 
              onClick={() => { handleTagDoubleClick(contextMenuTag); closeContextMenu(); }}
            >
              重命名
            </div>
            <div className="context-menu-divider"></div>
            <div 
              className="context-menu-item danger" 
              onClick={() => handleDeleteTag(contextMenuTag)}
            >
              删除
            </div>
          </div>
        </div>
      )}

      {/* 一级栏目右键菜单 */}
      {showPrimaryMenu && (
        <div 
          className="context-menu-overlay" 
          onClick={() => setShowPrimaryMenu(false)}
        >
          <div 
            className="context-menu" 
            style={{ left: primaryMenuPos.x, top: primaryMenuPos.y }}
            onClick={e => e.stopPropagation()}
          >
            {primaryMenuType === '全部' && (
              <>
                <div className="context-menu-header">语言筛选</div>
                <div className="context-menu-divider"></div>
                {availableScripts.map(script => (
                  <label 
                    key={script.key} 
                    className="context-menu-checkbox"
                    onClick={e => e.stopPropagation()}
                  >
                    <input
                      type="checkbox"
                      checked={selectedScripts.includes(script.key)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedScripts([...selectedScripts, script.key])
                        } else {
                          setSelectedScripts(selectedScripts.filter(s => s !== script.key))
                        }
                      }}
                    />
                    <span>{script.label}</span>
                  </label>
                ))}
              </>
            )}
            {primaryMenuType === '收藏' && (
              <>
                <div className="context-menu-item" onClick={() => { setShowPrimaryMenu(false); setShowFavoriteDialog(true) }}>
                  收藏管理
                </div>
              </>
            )}
            {primaryMenuType === '标签' && (
              <>
                <div className="context-menu-item" onClick={() => { setShowPrimaryMenu(false); setShowTagDialog(true) }}>
                  标签管理
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* 收藏管理对话框 */}
      {showFavoriteDialog && (
        <div className="import-overlay" onClick={() => setShowFavoriteDialog(false)}>
          <div className="help-dialog" onClick={e => e.stopPropagation()}>
            <div className="help-header">
              <span className="help-title">收藏管理</span>
              <button className="help-close" onClick={() => setShowFavoriteDialog(false)}>×</button>
            </div>
            <div className="help-content">
              <div className="help-section">
                <div className="help-section-desc">
                  收藏的字体将显示在左侧"收藏"栏目中。<br/><br/>
                  <strong>添加收藏：</strong>在字体卡片上点击收藏图标<br/>
                  <strong>取消收藏：</strong>再次点击收藏图标取消<br/><br/>
                  当前收藏字体数量：{fonts.filter(f => f.is_favorite).length}
                </div>
              </div>
              <div className="perm-actions">
                <button className="perm-btn confirm" onClick={() => setShowFavoriteDialog(false)}>
                  确定
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 语种右键菜单 */}
      {showScriptMenu && (
        <div 
          className="context-menu-overlay" 
          onClick={() => setShowScriptMenu(false)}
        >
          <div 
            className="context-menu script-context-menu" 
            style={{ left: scriptMenuPos.x, top: scriptMenuPos.y }}
            onClick={e => e.stopPropagation()}
          >
            <div className="context-menu-header">选择显示语种</div>
            <div className="context-menu-divider"></div>
            {availableScripts.map(script => (
              <label 
                key={script.key} 
                className="context-menu-checkbox"
                onClick={e => e.stopPropagation()}
              >
                <input
                  type="checkbox"
                  checked={selectedScripts.includes(script.key)}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedScripts([...selectedScripts, script.key])
                    } else {
                      setSelectedScripts(selectedScripts.filter(s => s !== script.key))
                    }
                  }}
                />
                <span>{script.label}</span>
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export default App

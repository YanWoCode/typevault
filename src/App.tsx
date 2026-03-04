/**
 * Copyright (c) 2026 buyike (TypeVault)
 * Licensed under the MIT License.
 */

import { useState, useEffect, useRef, useMemo } from 'react'
import { getCurrentWindow, LogicalSize } from '@tauri-apps/api/window'
import { open, save } from '@tauri-apps/plugin-dialog'
import { invoke } from '@tauri-apps/api/core'
import { open as openUrl } from '@tauri-apps/plugin-shell'
import './App.css'
import logoIcon from './icons/logo.svg'
import logoHorizontal from './icons/logo-horizontal.svg'
import logoHorizontalDark from './icons/logo-horizontal-dark.svg'

const appWindow = getCurrentWindow()

// 常量移到组件外部，避免重复创建
const SCRIPT_NAMES: Record<string, string> = {
  'Chinese': '中文', 'Japanese': '日文', 'Korean': '韩文',
  'Latin': '英文', 'Cyrillic': '俄语', 'Arabic': '阿拉伯',
  'Hebrew': '希伯来', 'Greek': '希腊', 'Thai': '泰文',
  'Tibetan': '藏文', 'Devanagari': '天城文', 'Other': '其他'
}

const SCRIPT_PRIORITY = ['Chinese', 'Japanese', 'Korean', 'Arabic', 'Hebrew', 'Cyrillic', 'Greek', 'Thai', 'Tibetan', 'Devanagari', 'Latin']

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

const FavoriteIcon = ({ filled = false }: { filled?: boolean }) => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path 
      d="M7 12l-5-4c-1-0.9-1-2.3 0-3.2 0.8-0.7 2-0.7 2.8 0l2.2 1.8 2.2-1.8c0.8-0.7 2-0.7 2.8 0 1 0.9 1 2.3 0 3.2L7 12z" 
      stroke="currentColor" 
      strokeWidth="1" 
      fill={filled ? "currentColor" : "none"}
    />
  </svg>
)

const CompareIcon = ({ filled }: { filled?: boolean }) => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M3 2v10M7 4v8M11 2v10" stroke="currentColor" strokeWidth="1" strokeLinecap="round"/>
    {filled && <circle cx="7" cy="7" r="3" fill="currentColor"/>}
  </svg>
)

const TagIcon = ({ filled = false }: { filled?: boolean }) => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path 
      d="M2 2h4l6 6-4 4-6-6V2z" 
      stroke="currentColor" 
      strokeWidth="1" 
      fill={filled ? "currentColor" : "none"}
    />
    {filled && <circle cx="4.5" cy="4.5" r="1" fill="#fff"/>}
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
  'Black': '极粗',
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

// 字体视觉风格分类
const fontCategories = ['黑体', '宋体', '圆体', '楷体', '隶书', '行书', '草书', '创意', '手写', '其它']

// 根据字体名称推断视觉风格分类
const getFontCategory = (font: any): string => {
  const name = (font.family || font.preferred_family || '').toLowerCase()
  
  // 黑体关键词
  if (/黑|hei|sans|gothic|grotesk/i.test(name)) {
    return '黑体'
  }
  // 宋体关键词（包含仿宋）
  if (/宋|song|serif|ming|明朝/i.test(name)) {
    return '宋体'
  }
  // 圆体关键词
  if (/圆|yuan|round/i.test(name)) {
    return '圆体'
  }
  // 楷体关键词
  if (/楷|kai/i.test(name)) {
    return '楷体'
  }
  // 隶书关键词
  if (/隶|li\s/i.test(name)) {
    return '隶书'
  }
  // 行书关键词
  if (/行书|行楷|xing/i.test(name)) {
    return '行书'
  }
  // 草书关键词
  if (/草书|cao/i.test(name)) {
    return '草书'
  }
  // 手写关键词
  if (/手写|hand|script|brush|书写|书法|笔|pen/i.test(name)) {
    return '手写'
  }
  // 创意关键词
  if (/创意|艺术|art|display|decorative|童|卡通|动漫|像素|pixel/i.test(name)) {
    return '创意'
  }
  
  return '其它'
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
  const scriptPriority = ['Chinese', 'Japanese', 'Korean', 'Arabic', 'Hebrew', 'Cyrillic', 'Greek', 'Thai', 'Tibetan', 'Devanagari', 'Latin']
  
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

// 根据格式和重复类型生成建议
function getFormatSuggestion(format: string, categoryType: string): string {
  const fmt = format.toUpperCase()
  if (categoryType === 'format') {
    // 格式重复：OTF优先，T1保留(打印依赖)，PFB可删除
    if (fmt === 'OTF' || fmt === 'TTF') return '保留'
    if (fmt === 'T1') return '保留(打印)'
    if (fmt === 'PFB') return '可删除'
    return '—'
  } else if (categoryType === 'version') {
    return '比较版本'
  } else if (categoryType === 'path') {
    return '删副本'
  } else {
    return '需判断'
  }
}

// 格式化文件大小
function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + sizes[i]
}

// 渲染重复字体组（简化版，只展示文件列表）
function renderDuplicateGroups(
  groups: Array<{
    dup_type: string;
    family: string;
    weight: number;
    is_italic: boolean;
    fonts: Array<{
      path: string;
      filename: string;
      version: string | null;
      is_system: boolean;
      file_size: number;
      postscript_name: string | null;
      format: string;
    }>;
    explanation: string;
    suggestion: string;
  }>,
  categoryType: string
) {
  // 按 family 分组
  const familyGroups = new Map<string, typeof groups>()
  groups.forEach(group => {
    const existing = familyGroups.get(group.family) || []
    existing.push(group)
    familyGroups.set(group.family, existing)
  })
  
  // 根据类型确定第三列显示什么
  const getThirdColumnHeader = () => {
    switch (categoryType) {
      case 'format': return '格式'
      case 'path': return '路径'
      case 'version': return '版本'
      default: return '文件名'
    }
  }
  
  const getThirdColumnValue = (font: typeof groups[0]['fonts'][0]) => {
    switch (categoryType) {
      case 'format': return font.format || '—'
      case 'path': return font.path.length > 40 ? '...' + font.path.slice(-37) : font.path
      case 'version': return font.version || '—'
      default: return font.filename || '—'
    }
  }
  
  return (
    <div className="duplicate-groups-list">
      {Array.from(familyGroups.entries()).map(([family, groupList]) => {
        let totalFiles = 0
        groupList.forEach(g => totalFiles += g.fonts.length)
        
        return (
          <div key={family} className="duplicate-family-item">
            <div 
              className="duplicate-family-header"
              onClick={() => {
                const el = document.getElementById(`dup-${categoryType}-${family.replace(/\s+/g, '-')}`)
                if (el) el.classList.toggle('expanded')
              }}
            >
              <span className="duplicate-family-name">{family}</span>
              <span className="duplicate-family-count">{totalFiles}个副本</span>
              <span className="duplicate-family-arrow">›</span>
            </div>
            <div id={`dup-${categoryType}-${family.replace(/\s+/g, '-')}`} className="duplicate-family-detail">
              <table className="duplicate-files-table">
                <thead>
                  <tr>
                    <th style={{ width: 60 }}>字重</th>
                    <th style={{ width: 50 }}>来源</th>
                    <th>{getThirdColumnHeader()}</th>
                    <th style={{ width: 70 }}>建议</th>
                    <th style={{ textAlign: 'right', width: 60 }}>大小</th>
                    <th style={{ width: 30 }}></th>
                  </tr>
                </thead>
                <tbody>
                  {groupList.map((group, idx) => (
                    group.fonts.map((font, fidx) => {
                      // 根据类型生成建议
                      const formatSuggestion = getFormatSuggestion(font.format, categoryType)
                      return (
                        <tr key={`${idx}-${fidx}`}>
                          {fidx === 0 && (
                            <td className="dup-weight" rowSpan={group.fonts.length}>
                              {group.weight}{group.is_italic ? ' 斜' : ''}
                            </td>
                          )}
                          <td className="dup-source">{font.is_system ? '系统' : '用户'}</td>
                          <td className="dup-info" title={categoryType === 'path' ? font.path : undefined}>
                            {getThirdColumnValue(font)}
                          </td>
                          <td className="dup-advice">{formatSuggestion}</td>
                          <td className="dup-size">{(font.file_size / 1024 / 1024).toFixed(1)}MB</td>
                          <td>
                            <button 
                              className="dup-open-btn"
                              onClick={async (e) => {
                                e.stopPropagation()
                                try {
                                  await invoke('open_file_in_manager', { path: font.path })
                                } catch (err) {
                                  console.error('打开文件夹失败:', err)
                                }
                              }}
                              title={font.path}
                            >
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
                              </svg>
                            </button>
                          </td>
                        </tr>
                      )
                    })
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function App() {
  // WebKitGTK 拖拽修复
  useWebKitDragFix()
  
  const [tags, setTags] = useState<string[]>(() => {
    const saved = localStorage.getItem('typevault_tags')
    return saved ? JSON.parse(saved) : []
  })
  // 字体标签映射：fontPath -> tagNames[]
  const [fontTags, setFontTags] = useState<Record<string, string[]>>(() => {
    const saved = localStorage.getItem('typevault_fontTags')
    return saved ? JSON.parse(saved) : {}
  })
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
  // 主窗口预览设置（卡片区域）
  const [previewText, setPreviewText] = useState(() => {
    return localStorage.getItem('typevault_previewText') || '字归其匣，即启即用！'
  })
  const [fontSize, setFontSize] = useState(() => {
    const saved = localStorage.getItem('typevault_fontSize')
    return saved ? parseInt(saved, 10) : 28
  })
  
  // 对比面板预览设置（独立状态）
  const [comparePreviewText, setComparePreviewText] = useState(() => {
    return localStorage.getItem('typevault_comparePreviewText') || '字归其匣，即启即用！'
  })
  const [compareFontSize, setCompareFontSize] = useState(() => {
    const saved = localStorage.getItem('typevault_compareFontSize')
    return saved ? parseInt(saved, 10) : 28
  })
  
  const [tempSizeInput, setTempSizeInput] = useState(String(fontSize)) // 临时输入
  const [showSizePanel, setShowSizePanel] = useState(false) // 字号面板
  const [isEditingSize, setIsEditingSize] = useState(false) // 双击编辑模式
  const presetSizes = [12, 16, 20, 24, 28, 36, 48, 64, 80, 96] // 预设字号
  
  // 緱色模式
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('typevault_darkMode')
    return saved !== null ? saved === 'true' : false
  })
  
  // 窗口置顶 - 默认启用
  const [alwaysOnTop, setAlwaysOnTop] = useState(() => {
    const saved = localStorage.getItem('typevault_alwaysOnTop')
    return saved !== null ? saved === 'true' : true
  })
  
  // 切换置顶状态
  const toggleAlwaysOnTop = async () => {
    const newState = !alwaysOnTop
    setAlwaysOnTop(newState)
    localStorage.setItem('typevault_alwaysOnTop', String(newState))
    await appWindow.setAlwaysOnTop(newState)
  }
  
  // 初始化置顶状态
  useEffect(() => {
    appWindow.setAlwaysOnTop(alwaysOnTop)
  }, [])
  
  // 免责声明同意状态
  const [disclaimerAgreed, setDisclaimerAgreed] = useState(() => {
    return localStorage.getItem('typevault_disclaimerAgreed') === 'true'
  })
  
  // 窗口模式：minimal（< 500px）或 window（>= 500px）
  const [windowMode, setWindowMode] = useState<'minimal' | 'window'>(() => {
    return window.innerWidth < 500 ? 'minimal' : 'window'
  })
  
  // 监听窗口大小变化
  useEffect(() => {
    const handleResize = () => {
      setWindowMode(window.innerWidth < 500 ? 'minimal' : 'window')
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])
  
  // 搜索防抖效果
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm)
    }, 300)
    return () => clearTimeout(timer)
  }, [searchTerm])
  
  // 点击外部关闭字号面板
  useEffect(() => {
    if (!showSizePanel) return
    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      if (!target.closest('.size-dropdown') && !target.closest('.size-display')) {
        setShowSizePanel(false)
      }
    }
    document.addEventListener('click', handleClick)
    return () => document.removeEventListener('click', handleClick)
  }, [showSizePanel])
  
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
    localStorage.setItem('typevault_comparePreviewText', comparePreviewText)
  }, [comparePreviewText])
  
  useEffect(() => {
    localStorage.setItem('typevault_compareFontSize', String(compareFontSize))
  }, [compareFontSize])
  
  useEffect(() => {
    localStorage.setItem('typevault_darkMode', String(darkMode))
    // 应用主题到 body
    document.body.classList.toggle('dark-mode', darkMode)
  }, [darkMode])
  
  // 字重下拉菜单
  const [weightDropdownFont, setWeightDropdownFont] = useState<string | null>(null)
  const [weightDropdownUp, setWeightDropdownUp] = useState(false)
  const [selectedWeightIndex, setSelectedWeightIndex] = useState<Record<string, number>>({})
  
  // 授权状态下拉菜单
  const [licenseDropdownOpen, setLicenseDropdownOpen] = useState(false)
  const licenseSelectRef = useRef<HTMLDivElement>(null)
  const licenseDropdownRef = useRef<HTMLDivElement>(null)
  const [licenseDropdownPos, setLicenseDropdownPos] = useState({ top: 0, left: 0, width: 0 })
  
  // 更新下拉菜单位置
  const updateLicenseDropdownPos = () => {
    if (licenseSelectRef.current) {
      const rect = licenseSelectRef.current.getBoundingClientRect()
      setLicenseDropdownPos({
        top: rect.bottom + 4,
        left: rect.left,
        width: rect.width
      })
    }
  }
  
  // 点击外部关闭下拉菜单
  useEffect(() => {
    if (!licenseDropdownOpen) return

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      // 检查是否点击了触发按钮或下拉菜单本身
      const clickedSelect = licenseSelectRef.current?.contains(target)
      const clickedDropdown = licenseDropdownRef.current?.contains(target)
      if (!clickedSelect && !clickedDropdown) {
        setLicenseDropdownOpen(false)
      }
    }

    // 使用捕获阶段，在 stopPropagation 之前捕获
    const timer = setTimeout(() => {
      document.addEventListener('click', handleClickOutside, true)
    }, 0)

    return () => {
      clearTimeout(timer)
      document.removeEventListener('click', handleClickOutside, true)
    }
  }, [licenseDropdownOpen])
  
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
  
  // 判断字体是否可以操作（禁用/删除）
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
  
  // 已禁用的字体信息
  interface DisabledFontInfo {
    family: string
    family_zh: string | null
    style: string
    path: string
    file_name: string
  }
  const [disabledFonts, setDisabledFonts] = useState<DisabledFontInfo[]>([])
  const [disabledSearchTerm, setDisabledSearchTerm] = useState('')  // 已禁用字体搜索
  
  // 收藏字体（familyKey集合）
  const [favoriteFonts, setFavoriteFonts] = useState<Set<string>>(() => {
    const saved = localStorage.getItem('typevault_favorites')
    return saved ? new Set(JSON.parse(saved)) : new Set()
  })
  
  // 对比字体列表
  const [compareFonts, setCompareFonts] = useState<any[]>([])
  
  // 对比面板显示状态
  const [showComparePanel, setShowComparePanel] = useState(true)
  
  // 对比模式判断：对比面板打开时，下栏控件只控制对比面板
  const isCompareMode = compareFonts.length > 0 && showComparePanel
  const currentPreviewText = isCompareMode ? comparePreviewText : previewText
  const currentFontSize = isCompareMode ? compareFontSize : fontSize
  const setCurrentPreviewText = isCompareMode ? setComparePreviewText : setPreviewText
  const setCurrentFontSize = isCompareMode ? setCompareFontSize : setFontSize
  
  // 保存收藏到localStorage
  useEffect(() => {
    localStorage.setItem('typevault_favorites', JSON.stringify([...favoriteFonts]))
  }, [favoriteFonts])
  
  // 保存标签到localStorage
  useEffect(() => {
    localStorage.setItem('typevault_tags', JSON.stringify(tags))
  }, [tags])
  
  // 保存字体标签映射到localStorage
  useEffect(() => {
    localStorage.setItem('typevault_fontTags', JSON.stringify(fontTags))
  }, [fontTags])
  
  // 切换收藏状态
  const toggleFavorite = (familyKey: string) => {
    setFavoriteFonts(prev => {
      const newSet = new Set(prev)
      if (newSet.has(familyKey)) {
        newSet.delete(familyKey)
      } else {
        newSet.add(familyKey)
      }
      return newSet
    })
  }
  
  // 切换对比状态
  const toggleCompare = (font: any) => {
    setCompareFonts(prev => {
      const exists = prev.find(f => f.path === font.path)
      if (exists) {
        return prev.filter(f => f.path !== font.path)
      } else {
        // 自动显示面板
        setShowComparePanel(true)
        // 添加到列表末尾
        return [...prev, font]
      }
    })
  }
  
  // 切换对比面板显示状态
  const toggleComparePanel = () => {
    setShowComparePanel(!showComparePanel)
  }
  
  // 清空对比列表
  const clearCompare = () => {
    setCompareFonts([])
  }
  
  // 对比面板右键菜单
  const [compareContextMenu, setCompareContextMenu] = useState<{ x: number; y: number; index: number } | null>(null)
  
  // 上移下移字体
  const moveCompareFont = (index: number, direction: 'up' | 'down') => {
    setCompareFonts(prev => {
      const newList = [...prev]
      if (direction === 'up' && index > 0) {
        [newList[index - 1], newList[index]] = [newList[index], newList[index - 1]]
      } else if (direction === 'down' && index < newList.length - 1) {
        [newList[index], newList[index + 1]] = [newList[index + 1], newList[index]]
      }
      return newList
    })
    setCompareContextMenu(null)
  }
  
  // 扫描状态
  const [_isScanning, setIsScanning] = useState(false)
  const [scanReport, setScanReport] = useState<{ 
    total: number; 
    totalSize: number;
    system: number; 
    systemSize: number;
    user: number; 
    userSize: number;
    elapsedMs?: number;  // 扫描耗时
    byScript: Record<string, number>;  // 语言分类统计
    coreFonts?: number;       // 核心字体数量
    coreFontsSize?: number;   // 核心字体大小
  } | null>(null)
  const [duplicateReport, setDuplicateReport] = useState<{
    total_count: number;
    stats: {
      format_count: number;
      version_count: number;
      path_count: number;
      name_count: number;
      savable_space: number;
    };
    format_duplicates: Array<{
      dup_type: string;
      family: string;
      weight: number;
      is_italic: boolean;
      fonts: Array<{
        path: string;
        filename: string;
        version: string | null;
        is_system: boolean;
        file_size: number;
        postscript_name: string | null;
        format: string;
      }>;
      explanation: string;
      suggestion: string;
    }>;
    version_duplicates: Array<{
      dup_type: string;
      family: string;
      weight: number;
      is_italic: boolean;
      fonts: Array<{
        path: string;
        filename: string;
        version: string | null;
        is_system: boolean;
        file_size: number;
        postscript_name: string | null;
        format: string;
      }>;
      explanation: string;
      suggestion: string;
    }>;
    path_duplicates: Array<{
      dup_type: string;
      family: string;
      weight: number;
      is_italic: boolean;
      fonts: Array<{
        path: string;
        filename: string;
        version: string | null;
        is_system: boolean;
        file_size: number;
        postscript_name: string | null;
        format: string;
      }>;
      explanation: string;
      suggestion: string;
    }>;
    name_duplicates: Array<{
      dup_type: string;
      family: string;
      weight: number;
      is_italic: boolean;
      fonts: Array<{
        path: string;
        filename: string;
        version: string | null;
        is_system: boolean;
        file_size: number;
        postscript_name: string | null;
        format: string;
      }>;
      explanation: string;
      suggestion: string;
    }>;
  } | null>(null)
  
  // 导入状态
  const [isImporting, setIsImporting] = useState(false)
  const [importResult, setImportResult] = useState<{ success: number; failed: number } | null>(null)
  const [showImportDialog, setShowImportDialog] = useState(false)
  
  // 使用说明对话框
  const [showHelpDialog, setShowHelpDialog] = useState(false)
  
  // 字体统计对话框
  const [showStatsDialog, setShowStatsDialog] = useState(false)
  
  // 已禁用字体对话框
  const [showDisabledDialog, setShowDisabledDialog] = useState(false)
  
  // 布局切换菜单（position: 自动计算最佳位置）
  const [layoutContextMenu, setLayoutContextMenu] = useState<{ x: number; y: number } | null>(null)
  
  // 计算菜单最佳位置
  const calculateMenuPosition = (clientX: number, clientY: number, menuHeight: number = 80) => {
    const menuWidth = 140  // 菜单宽度
    const padding = 5      // 边距
    
    const windowWidth = window.innerWidth
    const windowHeight = window.innerHeight
    
    let x = clientX + padding
    let y = clientY + padding
    
    // 右侧空间不够，显示在左侧
    if (clientX + menuWidth + padding > windowWidth) {
      x = clientX - menuWidth - padding
    }
    
    // 下侧空间不够，显示在上方
    if (clientY + menuHeight + padding > windowHeight) {
      y = clientY - menuHeight - padding
    }
    
    return { x, y }
  }
  
  // 重置确认对话框
  const [showResetConfirm, setShowResetConfirm] = useState(false)
  const [resetResultMsg, setResetResultMsg] = useState('')
  
  // 启用所有字体确认对话框
  const [showEnableAllConfirm, setShowEnableAllConfirm] = useState(false)
  
  // 核心字体设置对话框
  const [showCoreFontDialog, setShowCoreFontDialog] = useState(false)
  const [coreFontReport, setCoreFontReport] = useState<{
    base_fonts: Array<{
      family: string;
      path: string;
      file_size: number;
      core_type: string;
      is_base: boolean;
      group: string;
    }>;
    dejavu_fonts: Array<{
      family: string;
      path: string;
      file_size: number;
      core_type: string;
      is_base: boolean;
      group: string;
    }>;
    liberation_fonts: Array<{
      family: string;
      path: string;
      file_size: number;
      core_type: string;
      is_base: boolean;
      group: string;
    }>;
    settings: {
      include_dejavu: boolean;
      include_liberation: boolean;
    };
    stats: {
      base_count: number;
      dejavu_count: number;
      liberation_count: number;
      total_count: number;
      total_size: number;
    };
  } | null>(null)
  const [coreFontSettings, setCoreFontSettings] = useState({
    include_dejavu: false,
    include_liberation: false
  })
  
  // 保存设置到 localStorage
  useEffect(() => {
    localStorage.setItem('typevault_darkMode', String(darkMode))
  }, [darkMode])
  
  // 初始化时从后端读取核心字体设置和已禁用字体
  useEffect(() => {
    invoke<{ include_dejavu: boolean; include_liberation: boolean }>('get_core_font_settings')
      .then(settings => {
        setCoreFontSettings(settings)
        localStorage.setItem('core_font_settings', JSON.stringify(settings))
      })
      .catch(e => console.error('读取核心字体设置失败:', e))
    
    // 加载已禁用的字体列表
    loadDisabledFonts()
    
    // 尝试加载缓存的字体数据
    invoke<{ fonts: any[]; count: number }>('load_cached_fonts')
      .then(result => {
        if (result.fonts && result.fonts.length > 0) {
          setFonts(result.fonts)
        }
      })
      .catch(e => console.log('无缓存字体数据:', e))
  }, [])
  
  // 关于对话框
  const [showAboutDialog, setShowAboutDialog] = useState(false)
  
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
  const [pendingPaths, setPendingPaths] = useState<Set<string>>(new Set()) // 预选的字体路径（权限通过后使用）
  const [isDisabling, setIsDisabling] = useState(false) // 是否正在执行禁用
  
  // 操作结果对话框
  const [showResultDialog, setShowResultDialog] = useState(false)
  const [disableResult, setDisableResult] = useState<{ success: boolean; message: string } | null>(null)
  
  // 语言设置对话框
  const [showLangDialog, setShowLangDialog] = useState(false)
  
  // 获取字体的主语言
  const getPrimaryScript = (scripts: string[]): string => {
    const priority = ['Chinese', 'Japanese', 'Korean', 'Arabic', 'Hebrew', 'Cyrillic', 'Greek', 'Thai', 'Tibetan', 'Devanagari', 'Latin']
    for (const s of priority) {
      if (scripts.includes(s)) return s
    }
    return 'Other'
  }
  
  // 可选语种（按数量动态显示）
  const allScriptOptions = [
    { key: 'Chinese', label: '中文' },
    { key: 'Japanese', label: '日文' },
    { key: 'Korean', label: '韩文' },
    { key: 'Latin', label: '英文' },
    { key: 'Cyrillic', label: '俄语' },
    { key: 'Arabic', label: '阿拉伯' },
    { key: 'Hebrew', label: '希伯来' },
    { key: 'Greek', label: '希腊' },
    { key: 'Thai', label: '泰文' },
    { key: 'Tibetan', label: '藏文' },
    { key: 'Devanagari', label: '天城文' },
  ]
  // 动态生成：只显示有数量的语言，按数量排序
  const availableScripts = allScriptOptions
    .filter(script => {
      const count = fonts.filter(f => {
        const primaryScript = getPrimaryScript(f.scripts || [])
        return primaryScript === script.key
      }).length
      return count > 0
    })
    .sort((a, b) => {
      const countA = fonts.filter(f => getPrimaryScript(f.scripts || []) === a.key).length
      const countB = fonts.filter(f => getPrimaryScript(f.scripts || []) === b.key).length
      return countB - countA
    })
  
  const [selectedScripts, setSelectedScripts] = useState<string[]>(['Chinese', 'Latin'])
  
  // 标签管理对话框
  const [showTagDialog, setShowTagDialog] = useState(false)
  const [newTagName, setNewTagName] = useState('')
  const [taggingFont, setTaggingFont] = useState<any | null>(null) // 正在添加标签的字体
  
  // 给字体添加标签
  const addTagToFont = (fontPath: string, tagName: string) => {
    setFontTags(prev => {
      const currentTags = prev[fontPath] || []
      if (!currentTags.includes(tagName)) {
        return { ...prev, [fontPath]: [...currentTags, tagName] }
      }
      return prev
    })
  }
  
  // 从字体移除标签
  const removeTagFromFont = (fontPath: string, tagName: string) => {
    setFontTags(prev => {
      const currentTags = prev[fontPath] || []
      return { ...prev, [fontPath]: currentTags.filter(t => t !== tagName) }
    })
  }
  
  // Tooltip 状态
  const [tooltip, setTooltip] = useState<{ text: string; x: number; y: number } | null>(null)
  
  // 智能计算tooltip位置（避免被遮挡）
  const calculateTooltipPos = (x: number, y: number, direction: 'below' | 'above' = 'below') => {
    const tooltipWidth = 150  // 预估tooltip宽度
    const tooltipHeight = 32  // tooltip高度
    const margin = 10  // 边距
    
    let finalX = x
    let finalY = y
    
    if (direction === 'below') {
      // 右下角显示模式
      // 检查右边空间
      if (x + tooltipWidth + margin > window.innerWidth) {
        finalX = x - tooltipWidth - margin * 2  // 显示在左边
      }
      // 检查下边空间
      if (y + tooltipHeight + margin > window.innerHeight) {
        finalY = y - tooltipHeight - margin  // 显示在上边
      }
    } else {
      // 上方显示模式
      // 检查上边空间
      if (y - tooltipHeight - margin < 0) {
        finalY = y + tooltipHeight + margin  // 显示在下边
      }
      // 检查右边空间
      if (x + tooltipWidth + margin > window.innerWidth) {
        finalX = window.innerWidth - tooltipWidth - margin
      }
    }
    
    return { x: finalX, y: finalY }
  }
  
  // 显示tooltip（仅在文字截断时）
  const handleMouseEnter = (e: React.MouseEvent<HTMLSpanElement>, text: string) => {
    const target = e.currentTarget
    if (target.scrollWidth > target.clientWidth) {
      const rect = target.getBoundingClientRect()
      const pos = calculateTooltipPos(rect.left, rect.top, 'above')
      setTooltip({ text, x: pos.x, y: pos.y })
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
    setShowStatsDialog(true)
    setScanReport(null)
    setDuplicateReport(null)
    setIsLoading(true)
    
    try {
      const result = await invoke<{ 
        fonts: any[]; 
        count: number;
        stats?: { 
        system_fonts: number; 
        user_fonts: number; 
        by_script: Record<string, number>;
        core_fonts: number;
        core_fonts_size: number;
      };
        elapsed_ms: number;
      }>('scan_fonts')
      
      const newFonts = result.fonts || []
      setFonts(newFonts)
      
      // 计算扫描报告
      const systemFontList = newFonts.filter((f: any) => f.is_system)
      const userFontList = newFonts.filter((f: any) => !f.is_system)
      const totalSize = newFonts.reduce((sum: number, f: any) => sum + (f.file_size || 0), 0)
      const systemSize = systemFontList.reduce((sum: number, f: any) => sum + (f.file_size || 0), 0)
      const userSize = userFontList.reduce((sum: number, f: any) => sum + (f.file_size || 0), 0)
      
      setScanReport({
        total: result.count || newFonts.length,
        totalSize,
        system: systemFontList.length,
        systemSize,
        user: userFontList.length,
        userSize,
        elapsedMs: result.elapsed_ms,
        byScript: result.stats?.by_script || {},  // 使用后端统计的语言分类
        coreFonts: result.stats?.core_fonts || 0,
        coreFontsSize: result.stats?.core_fonts_size || 0,
      })
      
      // 检测重复字体
      try {
        const dupResult = await invoke<{
          total_count: number;
          stats: {
            format_count: number;
            version_count: number;
            path_count: number;
            name_count: number;
            savable_space: number;
          };
          format_duplicates: Array<{
            dup_type: string;
            family: string;
            weight: number;
            is_italic: boolean;
            fonts: Array<{
              path: string;
              filename: string;
              version: string | null;
              is_system: boolean;
              file_size: number;
              postscript_name: string | null;
              format: string;
            }>;
            explanation: string;
            suggestion: string;
          }>;
          version_duplicates: Array<{
            dup_type: string;
            family: string;
            weight: number;
            is_italic: boolean;
            fonts: Array<{
              path: string;
              filename: string;
              version: string | null;
              is_system: boolean;
              file_size: number;
              postscript_name: string | null;
              format: string;
            }>;
            explanation: string;
            suggestion: string;
          }>;
          path_duplicates: Array<{
            dup_type: string;
            family: string;
            weight: number;
            is_italic: boolean;
            fonts: Array<{
              path: string;
              filename: string;
              version: string | null;
              is_system: boolean;
              file_size: number;
              postscript_name: string | null;
              format: string;
            }>;
            explanation: string;
            suggestion: string;
          }>;
          name_duplicates: Array<{
            dup_type: string;
            family: string;
            weight: number;
            is_italic: boolean;
            fonts: Array<{
              path: string;
              filename: string;
              version: string | null;
              is_system: boolean;
              file_size: number;
              postscript_name: string | null;
              format: string;
            }>;
            explanation: string;
            suggestion: string;
          }>;
        }>('detect_duplicates', { fonts: newFonts })
        setDuplicateReport(dupResult)
      } catch (e) {
        console.error('检测重复字体失败:', e)
      }
      
      // 5秒后自动关闭对话框（仅当没有重复字体时）
      if (duplicateReport?.total_count === 0) {
        setTimeout(() => {
          setShowStatsDialog(false)
        }, 5000)
      }
    } catch (e) {
      console.error('扫描字体失败:', e)
      setShowStatsDialog(false)
    } finally {
      setIsLoading(false)
      setIsScanning(false)
    }
  }
  
  // 第一步：检测管理员权限
  const handleCheckPermission = async () => {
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
  
  // 进入字体选择阶段
  const handleProceedToSelect = async (preSelectedPaths?: Set<string>) => {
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
        // 如果有预选字体，使用预选；否则默认全选
        if (preSelectedPaths && preSelectedPaths.size > 0) {
          // 只保留在可操作列表中的预选字体
          const validPaths = new Set<string>()
          const fontPaths = new Set(fonts.map((f: any) => f.path))
          preSelectedPaths.forEach(p => {
            if (fontPaths.has(p)) validPaths.add(p)
          })
          setSelectedFontPaths(validPaths.size > 0 ? validPaths : new Set(fonts.map((f: any) => f.path)))
        } else {
          setSelectedFontPaths(new Set(fonts.map((f: any) => f.path)))
        }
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
  
  // 单个字体禁用
  const singleDisableFont = async (path: string) => {
    setIsDisabling(true)
    try {
      const message = await invoke<string>('batch_disable_fonts', { paths: [path] })
      // 直接从内存中移除被禁用的字体，实现即时 UI 更新
      setFonts(prev => prev.filter(f => f.path !== path))
      setDisableResult({
        success: true,
        message: message + '\n\n提示：字体已禁用，重新扫描可从 fontconfig 获取最新状态'
      })
      setShowResultDialog(true)
    } catch (e) {
      console.error('禁用失败:', e)
      setDisableResult({
        success: false,
        message: `禁用失败: ${e}`
      })
      setShowResultDialog(true)
    } finally {
      setIsDisabling(false)
    }
  }
  
  // 单个字体删除
  const singleDeleteFont = async (path: string) => {
    setIsDisabling(true)
    try {
      const result = await invoke<{ success: number; failed: number; message: string; logFile: string }>('execute_delete_fonts', { fontPaths: [path] })
      // 直接从内存中移除被删除的字体，实现即时 UI 更新
      if (result.success > 0) {
        setFonts(prev => prev.filter(f => f.path !== path))
      }
      setDisableResult({
        success: result.success > 0,
        message: result.message + (result.logFile ? `\n\n记录文件：${result.logFile}` : '')
      })
      setShowResultDialog(true)
    } catch (e) {
      console.error('删除失败:', e)
      setDisableResult({
        success: false,
        message: `删除失败: ${e}`
      })
      setShowResultDialog(true)
    } finally {
      setIsDisabling(false)
    }
  }
  
  // 导出字体
  const exportFont = async (font: any) => {
    try {
      const fileName = font.path.split('/').pop() || 'font.ttf'
      const destPath = await save({
        defaultPath: fileName,
        filters: [{
          name: '字体文件',
          extensions: [fileName.split('.').pop() || 'ttf']
        }]
      })
      
      if (destPath) {
        const result = await invoke<string>('export_font', { 
          sourcePath: font.path, 
          destPath: destPath 
        })
        console.log(result)
      }
    } catch (e) {
      console.error('导出失败:', e)
    }
  }
  
  // 获取已禁用的字体列表
  const loadDisabledFonts = async () => {
    try {
      const fonts = await invoke<{ family: string; family_zh: string | null; style: string; path: string; file_name: string }[]>('get_disabled_fonts_with_info')
      setDisabledFonts(fonts || [])
    } catch (e) {
      console.error('获取已禁用字体失败:', e)
      setDisabledFonts([])
    }
  }
  
  // 启用单个字体
  const singleEnableFont = async (path: string) => {
    setIsDisabling(true)
    try {
      const message = await invoke<string>('batch_enable_fonts', { paths: [path] })
      // 从禁用列表中移除
      setDisabledFonts(prev => prev.filter(f => f.path !== path))
      setDisableResult({
        success: true,
        message: message
      })
      setShowResultDialog(true)
    } catch (e) {
      console.error('启用失败:', e)
      setDisableResult({
        success: false,
        message: `启用失败: ${e}`
      })
      setShowResultDialog(true)
    } finally {
      setIsDisabling(false)
    }
  }
  
  // 批量启用字体
  const batchEnableFonts = async (paths: string[]) => {
    if (paths.length === 0) return
    setIsDisabling(true)
    try {
      const message = await invoke<string>('batch_enable_fonts', { paths })
      // 从禁用列表中移除
      const enabledSet = new Set(paths)
      setDisabledFonts(prev => prev.filter(f => !enabledSet.has(f.path)))
      setDisableResult({
        success: true,
        message: message
      })
      setShowResultDialog(true)
    } catch (e) {
      console.error('批量启用失败:', e)
      setDisableResult({
        success: false,
        message: `批量启用失败: ${e}`
      })
      setShowResultDialog(true)
    } finally {
      setIsDisabling(false)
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
      
      if (permAction === 'delete') {
        // 删除字体
        const result = await invoke<{ success: number; failed: number; message: string; logFile: string }>('execute_delete_fonts', { fontPaths: paths })
        // 直接从内存中移除被删除的字体
        if (result.success > 0) {
          const deletedSet = new Set(paths)
          setFonts(prev => prev.filter(f => !deletedSet.has(f.path)))
        }
        setDisableResult({
          success: result.success > 0,
          message: result.message + (result.logFile ? `\n\n记录文件：${result.logFile}` : '')
        })
      } else {
        // 禁用字体 - 使用 fontconfig 方式，不需要 root 权限
        const message = await invoke<string>('batch_disable_fonts', { paths })
        // 直接从内存中移除被禁用的字体
        const disabledSet = new Set(paths)
        setFonts(prev => prev.filter(f => !disabledSet.has(f.path)))
        setDisableResult({
          success: true,
          message: message + '\n\n提示：字体已禁用，重新扫描可从 fontconfig 获取最新状态'
        })
      }
      
      setShowFontSelectDialog(false)
      setShowResultDialog(true)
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
  
  // 键盘快捷键
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl+A: 全选（在批量模式下）
      if (e.ctrlKey && e.key === 'a' && batchMode) {
        e.preventDefault()
        const allPaths = new Set(fonts.map(f => f.path))
        setSelectedFonts(allPaths)
      }
      // Escape: 退出批量模式/关闭对话框
      if (e.key === 'Escape') {
        if (contextMenu) {
          setContextMenu(null)
        } else if (showFontDetail) {
          setShowFontDetail(false)
        } else if (showFontSelectDialog) {
          setShowFontSelectDialog(false)
        } else if (showPermDialog) {
          setShowPermDialog(false)
        } else if (showResultDialog) {
          setShowResultDialog(false)
        } else if (batchMode) {
          setBatchMode(false)
          setSelectedFonts(new Set())
        }
      }
      // Delete: 删除选中的字体（在批量模式下）
      if (e.key === 'Delete' && batchMode && selectedFonts.size > 0) {
        e.preventDefault()
        setBatchAction('delete')
        // 检查是否有可删除的字体（非系统核心、非系统字体）
        const deletableFonts = fonts.filter(f => 
          selectedFonts.has(f.path) && 
          f.category !== 'SystemCore' && 
          !f.is_system
        )
        if (deletableFonts.length === 0) {
          alert('选中的字体都是系统字体，无法删除')
          return
        }
        setPermAction('delete')
        setBatchMode(false)
        const savedPermission = localStorage.getItem('typevault_hasPermission')
        if (savedPermission === 'true') {
          handleProceedToSelect(selectedFonts)
        } else {
          setPendingPaths(selectedFonts)
          _setPermStep(1)
          setHasPermission(null)
          setStep1Done(false)
          setStep2Done(false)
          setShowPermDialog(true)
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [batchMode, selectedFonts, fonts, contextMenu, showFontDetail, showFontSelectDialog, showPermDialog, showResultDialog])
  
  // 窗口控制菜单状态
  const [showSettingsMenu, setShowSettingsMenu] = useState(false)
  
  // 视图模式：卡片 / 列表
  const [viewMode, setViewMode] = useState<'card' | 'list'>(() => {
    const saved = localStorage.getItem('typevault_viewMode')
    return (saved === 'list' ? 'list' : 'card') as 'card' | 'list'
  })
  
  // 保存视图模式到 localStorage
  useEffect(() => {
    localStorage.setItem('typevault_viewMode', viewMode)
  }, [viewMode])
  
  // 列表排序状态
  const [listSortBy, setListSortBy] = useState<'name' | 'weight' | 'license' | 'script' | 'size' | 'source' | 'version' | 'format' | 'path'>('name')
  const [listSortAsc, setListSortAsc] = useState(true)
  
  // 列表排序函数
  const sortList = (by: typeof listSortBy) => {
    if (listSortBy === by) {
      setListSortAsc(!listSortAsc)
    } else {
      setListSortBy(by)
      setListSortAsc(true)
    }
  }

  // 窗口控制
  const handleMinimize = () => appWindow.minimize()
  
  // 最大化功能
  const [isMaximized, setIsMaximized] = useState(false)
  
  const handleMaximize = async () => {
    try {
      if (isMaximized) {
        await appWindow.unmaximize()
        setIsMaximized(false)
      } else {
        await appWindow.maximize()
        setIsMaximized(true)
      }
    } catch (e) {
      console.error('最大化失败:', e)
    }
  }
  
  const handleClose = () => appWindow.close()
  
  // 关闭菜单
  const closeAllMenus = () => {
    setShowSettingsMenu(false)
    setShowPrimaryMenu(false)
    setShowScriptMenu(false)
    setContextMenuTag(null)
  }

  // 一级栏目点击
  const handlePrimaryClick = (name: string) => {
    if (name === '全部') {
      // 点击"全部"：清除来源选择，保留语种选择
      setSelectedSource('')
      setSelectedPrimary('全部')
      setSelectedType('primary')
    } else if (name === '收藏' || name === '标签') {
      // 收藏和标签：唯一选择，清除其他
      setSelectedPrimary(name)
      setSelectedType('primary')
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
    // 正在编辑标签时不响应点击
    if (editingTag !== null) return
    
    if (primaryItem === '全部') {
      // "全部"下的二级：来源和语种可组合
      setSelectedPrimary('全部')
      setSelectedType('secondary')
      
      if (name === '系统' || name === '用户') {
        // 来源选择：点击已选中的则取消，否则选中
        setSelectedSource(selectedSource === name ? '' : name)
      } else {
        // 语种选择：点击已选中的则取消，否则选中
        setSelectedSecondary(selectedSecondary === name ? '' : name)
      }
    } else if (primaryItem === '收藏') {
      // 收藏下的二级：风格分类
      setSelectedPrimary('收藏')
      setSelectedType('secondary')
      setSelectedSource('')
      setSelectedSecondary(selectedSecondary === name ? '' : name)
    } else if (primaryItem === '标签') {
      // 标签下的二级：唯一选择
      setSelectedPrimary('标签')
      setSelectedType('secondary')
      setSelectedSource('')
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
    const tagName = newTagName.trim()
    if (tagName && !tags.includes(tagName)) {
      setTags([...tags, tagName])
      // 如果正在给字体打标签，自动选中新添加的标签
      if (taggingFont) {
        if (taggingFont.path === '__batch__') {
          // 批量模式：给所有选中字体添加新标签
          const newFontTags = { ...fontTags }
          selectedFonts.forEach(path => {
            const currentTags = newFontTags[path] || []
            if (!currentTags.includes(tagName)) {
              newFontTags[path] = [...currentTags, tagName]
            }
          })
          setFontTags(newFontTags)
        } else {
          // 单个字体：直接添加新标签
          addTagToFont(taggingFont.path, tagName)
        }
      }
      setNewTagName('')
    }
  }

  // 右键菜单处理
  const handleTagContextMenu = (e: React.MouseEvent, index: number) => {
    e.preventDefault()
    setContextMenuTag(index)
    const pos = calculateMenuPosition(e.clientX, e.clientY)
    setContextMenuPos(pos)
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
  
  // 收藏字体按风格分类统计
  const favoriteFontsList = fonts.filter(f => {
    const key = f.preferred_family || f.family
    return favoriteFonts.has(key)
  })
  const favoriteCategories = fontCategories.filter(cat => 
    favoriteFontsList.some(f => getFontCategory(f) === cat)
  )
  
  // 组合：来源选项 + 分割线 + 语种选项
  const secondaryData: Record<string, string[]> = {
    '全部': [...sourceOptions, '---', ...scriptOptions],
    '收藏': favoriteCategories,
    '标签': tags
  }
  
  // 使用 useMemo 缓存筛选和处理结果，优化性能
  const processedFonts = useMemo(() => {
    let filtered = fonts
    
    // 根据一级栏目筛选
    if (selectedPrimary === '收藏') {
      filtered = fonts.filter(f => {
        const key = f.preferred_family || f.family
        return favoriteFonts.has(key)
      })
      if (selectedSecondary && fontCategories.includes(selectedSecondary)) {
        filtered = filtered.filter(f => getFontCategory(f) === selectedSecondary)
      }
    } else if (selectedPrimary === '标签') {
      if (selectedType === 'secondary' && selectedSecondary) {
        // 使用 fontTags 映射筛选
        filtered = fonts.filter(f => {
          const fontTagList = fontTags[f.path] || []
          return fontTagList.includes(selectedSecondary)
        })
      } else {
        filtered = []
      }
    } else if (selectedPrimary === '全部') {
      if (selectedSource === '系统') {
        filtered = fonts.filter(f => f.is_system)
      } else if (selectedSource === '用户') {
        filtered = fonts.filter(f => !f.is_system)
      }
      if (selectedSecondary) {
        filtered = filterFontsByScript(filtered, selectedSecondary)
      }
    }
    
    // 搜索过滤
    if (debouncedSearch) {
      const searchLower = debouncedSearch.toLowerCase()
      filtered = filtered.filter(f => 
        (f.family && f.family.toLowerCase().includes(searchLower)) ||
        (f.family_zh && f.family_zh.includes(debouncedSearch)) ||
        (f.preferred_family && f.preferred_family.toLowerCase().includes(searchLower))
      )
    }
    
    return processFonts(filtered, familyMode, sortMode)
  }, [fonts, selectedPrimary, selectedSecondary, selectedSource, selectedType, favoriteFonts, fontCategories, tags, fontTags, debouncedSearch, familyMode, sortMode])
  
  // 列表视图排序缓存
  const sortedListFonts = useMemo(() => {
    if (!processedFonts || processedFonts.length === 0) return []
    return [...processedFonts].sort((a, b) => {
      const aFont = a.variants?.[0] || a
      const bFont = b.variants?.[0] || b
      let cmp = 0
      switch (listSortBy) {
        case 'name': cmp = (aFont.family_zh || aFont.family).localeCompare(bFont.family_zh || bFont.family, 'zh-CN'); break
        case 'weight': cmp = (aFont.weight || 400) - (bFont.weight || 400); break
        case 'license': cmp = getLicenseStatus(aFont).localeCompare(getLicenseStatus(bFont)); break
        case 'script': cmp = (SCRIPT_PRIORITY.find(s => (aFont.scripts || ['Latin']).includes(s)) || 'Latin').localeCompare(SCRIPT_PRIORITY.find(s => (bFont.scripts || ['Latin']).includes(s)) || 'Latin'); break
        case 'size': cmp = (aFont.file_size || 0) - (bFont.file_size || 0); break
        case 'source': cmp = (aFont.is_system ? '系统' : '用户').localeCompare(bFont.is_system ? '系统' : '用户'); break
        case 'version': cmp = (aFont.version || '').localeCompare(bFont.version || ''); break
        case 'format': cmp = (aFont.format || '').localeCompare(bFont.format || ''); break
      }
      return listSortAsc ? cmp : -cmp
    })
  }, [processedFonts, listSortBy, listSortAsc])

  return (
    <div 
      className={`app-layout ${windowMode}-mode${darkMode ? ' dark-mode' : ''}`}
      onContextMenu={(e) => {
        // 只在空白区域显示布局切换菜单
        const target = e.target as HTMLElement
        // 排除字体卡片、按钮、输入框等已有右键功能的元素
        if (target.closest('.font-card, button, input, .context-menu, .nav-item, .menu-item')) {
          return
        }
        e.preventDefault()
        const pos = calculateMenuPosition(e.clientX, e.clientY)
        setLayoutContextMenu(pos)
      }}
    >
      {/* 左边栏 - 70px */}
      <aside className="sidebar">
        {/* 上栏 - 80px */}
        <div className="sidebar-top" data-tauri-drag-region>
          <div className="sidebar-logo" onClick={() => setShowAboutDialog(true)}>
            <img src={logoIcon} alt="字匣" className="logo-img" />
          </div>
        </div>
        
        {/* 一级栏目 */}
        <div className="sidebar-nav">
          {primaryItems.map((item) => {
            // 计算字体数量
            let count = 0
            if (item === '全部') {
              count = fonts.length
            } else if (item === '收藏') {
              count = favoriteFonts.size
            } else if (item === '标签') {
              count = tags.length
            }
            
            return (
            <div key={item}>
              <div 
                className={`nav-item${
                  // "全部"只有在 primary 类型选中时才高亮
                  item === '全部' && selectedPrimary === '全部' ? ' active' :
                  // 其他一级栏目需要 selectedType === 'primary'
                  selectedType === 'primary' && selectedPrimary === item ? ' active' : ''
                }`}
                onClick={() => handlePrimaryClick(item)}
                onContextMenu={(e) => handlePrimaryContextMenu(e, item)}
                onMouseEnter={(e) => {
                  const pos = calculateTooltipPos(e.clientX + 10, e.clientY + 10, 'below')
                  setTooltip({ text: `${count} 个字体`, x: pos.x, y: pos.y })
                }}
                onMouseLeave={() => setTooltip(null)}
              >
                <span className="nav-indicator"></span>
                <span className="nav-text">{item}</span>
                <span className="nav-count">{count}</span>
              </div>
              {/* 二级栏目 - 只在有内容时渲染 */}
              {secondaryData[item] && secondaryData[item].length > 0 && (
                <div className="nav-sub">
                  {secondaryData[item].map((subItem, index) => {
                    if (subItem === '---') {
                      return <div key={`divider-${index}`} className="nav-sub-divider"></div>
                    }
                    
                    // 计算二级栏目字体数量
                    let subCount = 0
                    if (subItem === '系统') {
                      subCount = fonts.filter(f => f.is_system).length
                    } else if (subItem === '用户') {
                      subCount = fonts.filter(f => !f.is_system).length
                    } else if (item === '标签') {
                      subCount = fonts.filter(f => f.tags && f.tags.includes(subItem)).length
                    } else if (item === '收藏') {
                      const favoriteFontsList = fonts.filter(f => {
                        const key = f.preferred_family || f.family
                        return favoriteFonts.has(key)
                      })
                      subCount = favoriteFontsList.filter(f => getFontCategory(f) === subItem).length
                    } else if (subItem !== '---' && subItem !== '其他') {
                      subCount = filterFontsByScript(fonts, subItem).length
                    } else if (subItem === '其他') {
                      subCount = filterFontsByScript(fonts, '其他').length
                    }
                    
                    return (
                      <div 
                        key={subItem}
                        className={`nav-sub-item${
                          (subItem === '系统' || subItem === '用户') && selectedSource === subItem ? ' active' :
                          (subItem !== '系统' && subItem !== '用户') && selectedSecondary === subItem ? ' active' : ''
                        }`}
                        onClick={() => handleSecondaryClick(item, subItem)}
                        onDoubleClick={item === '标签' ? () => handleTagDoubleClick(index) : undefined}
                        onContextMenu={item === '标签' ? (e) => handleTagContextMenu(e, index) : item === '全部' ? (e) => {
                          e.preventDefault()
                          setScriptMenuPos({ x: e.clientX, y: e.clientY })
                          setShowScriptMenu(true)
                        } : undefined}
                        onMouseEnter={(e) => {
                          if (subCount > 0) {
                            const pos = calculateTooltipPos(e.clientX + 10, e.clientY + 10, 'below')
                            setTooltip({ text: `${subCount} 个字体`, x: pos.x, y: pos.y })
                          }
                        }}
                        onMouseLeave={() => setTooltip(null)}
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
                        ) : (
                          <>
                            <span>{subItem}</span>
                            <span className="nav-sub-count">{subCount}</span>
                          </>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
            )
          })}
        </div>
        
        {/* 底部操作 */}
        <div className="sidebar-footer">
          <div className="footer-drag-area" data-tauri-drag-region></div>
          <div className="footer-row">
            <span className="footer-link" onClick={handleImport}>导入</span>
            <span className="footer-sep">|</span>
            <span className="footer-link" onClick={scanFonts}>扫描</span>
          </div>
          <div className="footer-divider"></div>
          <div className="footer-row">
            <span className="footer-link" onClick={() => setShowHelpDialog(true)}>使用说明</span>
          </div>
          <div className="footer-row">
            <span className="footer-link" onClick={() => setShowAboutDialog(true)}>关　于</span>
          </div>
        </div>
      </aside>

      {/* 右边区域 - 290px */}
      <main className="main-area">
        {/* 上栏 - 80px */}
        <header className="main-top" data-tauri-drag-region>
          <div className="top-row-first">
            <div className="drag-area" data-tauri-drag-region onClick={() => setShowAboutDialog(true)}></div>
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
                    <div className="menu-item" onClick={() => { closeAllMenus(); toggleAlwaysOnTop() }}>
                      窗口置顶
                      <span className="menu-check">{alwaysOnTop ? '✓' : ''}</span>
                    </div>
                    <div className="menu-item" onClick={() => { closeAllMenus(); setViewMode(viewMode === 'card' ? 'list' : 'card') }}>
                      列表模式
                      <span className="menu-check">{viewMode === 'list' ? '✓' : ''}</span>
                    </div>
                    <div className="menu-divider"></div>
                    <div className="menu-item" onClick={() => { closeAllMenus(); setShowLangDialog(true) }}>语言设置</div>
                    <div className="menu-item" onClick={() => { closeAllMenus(); setShowFavoriteDialog(true) }}>收藏管理</div>
                    <div className="menu-item" onClick={() => { closeAllMenus(); setShowTagDialog(true) }}>标签管理</div>
                    <div className="menu-divider"></div>
                    <div className="menu-item" onClick={() => { closeAllMenus(); setShowStatsDialog(true) }}>字体分析</div>
                    <div className="menu-item" onClick={() => { closeAllMenus(); setShowHelpDialog(true) }}>使用说明</div>
                    <div className="menu-item" onClick={() => { closeAllMenus(); setShowAboutDialog(true) }}>关于</div>
                  </div>
                )}
              </div>
              <button className="window-btn" onClick={handleMinimize}>
                <MinimizeIcon />
              </button>
              <button className="window-btn" onClick={handleMaximize}>
                <LayoutIcon />
              </button>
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
              {searchTerm && (
                <button className="search-clear" onClick={() => setSearchTerm('')}>
                  <CloseIcon />
                </button>
              )}
            </div>
            <div className={`family-toggle ${familyMode ? 'family-on' : 'family-off'}`} onClick={() => setFamilyMode(!familyMode)}>
              <span className="family-label">字族</span>
              <span className="family-status">{familyMode ? '开' : '关'}</span>
            </div>
          </div>
        </header>
        
        {/* 内容区 */}
        <div className="main-content">
          {/* 卡片视图 */}
          {viewMode === 'card' && (
          <div 
            className="font-grid"
            style={{ 
              gridTemplateColumns: `repeat(auto-fill, minmax(${Math.round(260 * fontSize / 28)}px, 1fr))` 
            }}
          >
            {isLoading ? (
              <div className="loading-text">正在加载字体...</div>
            ) : fonts.length === 0 ? (
              <div className="empty-text">暂无字体，点击"扫描"加载系统字体或"导入"添加新字体</div>
            ) : processedFonts.length === 0 ? (
              selectedPrimary === '收藏' ? (
                <div className="empty-text">暂无收藏</div>
              ) : selectedPrimary === '标签' ? (
                <div className="empty-text">暂无标签</div>
              ) : debouncedSearch ? (
                <div className="empty-text">未找到匹配"{debouncedSearch}"的字体</div>
              ) : (
                <div className="empty-text">暂无字体</div>
              )
            ) : (
              processedFonts.map((fontGroup, index) => {
                // 使用 family 或 path 作为唯一标识
                const familyKey = fontGroup.family || fontGroup.preferred_family || fontGroup.path || String(index)
                const variants = fontGroup.variants || [fontGroup]
                const currentWeightIndex = selectedWeightIndex[familyKey] ?? 0
                const currentFont = variants[currentWeightIndex] || variants[0]
                const displayName = currentFont.family_zh || currentFont.family
                const weightName = getWeightName(currentFont.weight)
                
                // 计算实际字重种类数（去重）
                const uniqueWeightNames = new Set(variants.map((v: any) => getWeightName(v.weight)))
                const weightTypeCount = uniqueWeightNames.size
                
                // 语种显示
                const fontScripts = currentFont.scripts || ['Latin']
                // 按优先级匹配：中文 > 日文 > 韩文 > 其他（避免 Latin 优先）
                const matchedScript = SCRIPT_PRIORITY.find(s => fontScripts.includes(s)) || 'Latin'
                const displayScript = SCRIPT_NAMES[matchedScript] || matchedScript
                return (
                  <div 
                    key={index} 
                    className={`font-card${weightDropdownFont === familyKey ? ' dropdown-open' : ''}`}
                    style={{ height: `${fontSize + 54}px` }}
                    onContextMenu={(e) => {
                      e.preventDefault()
                      const pos = calculateMenuPosition(e.clientX, e.clientY, 280)
                      setContextMenu({ x: pos.x, y: pos.y, font: currentFont, familyKey })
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
                          className="family-name clickable"
                          onMouseEnter={(e) => handleMouseEnter(e, displayName)}
                          onMouseLeave={handleMouseLeave}
                          onClick={() => {
                            setDetailFont(currentFont)
                            setShowFontDetail(true)
                          }}
                        >
                          {displayName}
                        </span>
                      </div>
                      <div className="card-meta-right">
                        <span className="script-tag">{displayScript}</span>
                        <span className="tag-divider">|</span>
                        <span className="license-tag" data-license={getLicenseStatus(currentFont)}>{getLicenseStatus(currentFont)}</span>
                        <span className="tag-divider">|</span>
                        <span 
                          className={`weight-tag ${familyMode && weightTypeCount > 1 ? 'has-variants' : ''}`}
                          onClick={(e) => {
                            if (familyMode && weightTypeCount > 1) {
                              e.stopPropagation()
                              // 检测是否需要向上展示
                              const rect = (e.target as HTMLElement).getBoundingClientRect()
                              const spaceBelow = window.innerHeight - rect.bottom
                              const dropdownHeight = uniqueWeightNames.size * 28 + 8 // 估算下拉菜单高度
                              setWeightDropdownUp(spaceBelow < dropdownHeight && rect.top > dropdownHeight)
                              setWeightDropdownFont(weightDropdownFont === familyKey ? null : familyKey)
                            }
                          }}
                        >
                          {/* 字重显示逻辑：未开字族显示字重名称；开了字族多变体显示"X种字重"，单变体显示字重名称 */}
                          {familyMode && weightTypeCount > 1 ? `${weightTypeCount}种字重` : weightName}
                        </span>
                        {weightDropdownFont === familyKey && weightTypeCount > 1 && (
                          <div 
                            className={`weight-dropdown${weightDropdownUp ? ' dropdown-up' : ''}`}
                            onMouseLeave={() => setWeightDropdownFont(null)}
                          >
                            {(() => {
                              // 去重：相同字重名称只显示第一个（按名称而非数值）
                              const seenWeightNames = new Set<string>()
                              const uniqueVariants: { v: any; i: number }[] = []
                              variants.forEach((v: any, i: number) => {
                                const wName = getWeightName(v.weight)
                                if (!seenWeightNames.has(wName)) {
                                  seenWeightNames.add(wName)
                                  uniqueVariants.push({ v, i })
                                }
                              })
                              return uniqueVariants.map(({ v, i }) => (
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
                              ))
                            })()}
                          </div>
                        )}
                        <div className="card-actions">
                          <button 
                            className={`card-action-btn${favoriteFonts.has(familyKey) ? ' active' : ''}`}
                            onClick={(e) => {
                              e.stopPropagation()
                              toggleFavorite(familyKey)
                            }}
                          ><FavoriteIcon filled={favoriteFonts.has(familyKey)} /></button>
                          <button 
                            className={`card-action-btn${fontTags[currentFont.path]?.length > 0 ? ' active' : ''}`}
                            onClick={(e) => {
                              e.stopPropagation()
                              setTaggingFont(currentFont)
                            }}
                            onMouseEnter={(e) => {
                              if (fontTags[currentFont.path]?.length > 0) {
                                const tags = fontTags[currentFont.path].join('、')
                                const pos = calculateTooltipPos(e.clientX + 10, e.clientY + 10, 'below')
                                setTooltip({ text: tags, x: pos.x, y: pos.y })
                              }
                            }}
                            onMouseLeave={() => setTooltip(null)}
                          ><TagIcon filled={fontTags[currentFont.path]?.length > 0} /></button>
                          <button 
                            className={`card-action-btn${compareFonts.find(f => f.path === currentFont.path) ? ' active' : ''}`}
                            onClick={(e) => {
                              e.stopPropagation()
                              toggleCompare(currentFont)
                            }}
                          ><CompareIcon filled={!!compareFonts.find(f => f.path === currentFont.path)} /></button>
                        </div>
                      </div>
                    </div>
                    <div 
                      className="card-preview"
                      style={{
                        fontSize: `${fontSize}px`,
                        fontFamily: `"${currentFont.family}"`,
                        height: `${fontSize + 18}px`
                      }}
                      onClick={() => {
                        setDetailFont(currentFont)
                        setShowFontDetail(true)
                      }}
                    >
                      {previewText}
                    </div>
                  </div>
                )
              })
            )}
          </div>
          )}
          
          {/* 列表视图 */}
          {viewMode === 'list' && (
            <div className="font-list">
              {/* 表头 */}
              <div className="font-list-header">
                {batchMode && batchAction && <div className="list-header-check"></div>}
                <div 
                  className={`list-header-name list-sortable ${listSortBy === 'name' ? 'active' : ''}`}
                  onClick={() => sortList('name')}
                >
                  名称
                  <span className="sort-arrow">{listSortBy === 'name' ? (listSortAsc ? '↑' : '↓') : ''}</span>
                </div>
                <div 
                  className={`list-header-col list-col-weight list-sortable ${listSortBy === 'weight' ? 'active' : ''}`}
                  onClick={() => sortList('weight')}
                >
                  字重
                  <span className="sort-arrow">{listSortBy === 'weight' ? (listSortAsc ? '↑' : '↓') : ''}</span>
                </div>
                <div 
                  className={`list-header-col list-col-license list-sortable ${listSortBy === 'license' ? 'active' : ''}`}
                  onClick={() => sortList('license')}
                >
                  授权
                  <span className="sort-arrow">{listSortBy === 'license' ? (listSortAsc ? '↑' : '↓') : ''}</span>
                </div>
                <div 
                  className={`list-header-col list-col-script list-sortable ${listSortBy === 'script' ? 'active' : ''}`}
                  onClick={() => sortList('script')}
                >
                  语言
                  <span className="sort-arrow">{listSortBy === 'script' ? (listSortAsc ? '↑' : '↓') : ''}</span>
                </div>
                <div 
                  className={`list-header-col list-col-source list-sortable ${listSortBy === 'source' ? 'active' : ''}`}
                  onClick={() => sortList('source')}
                >
                  来源
                  <span className="sort-arrow">{listSortBy === 'source' ? (listSortAsc ? '↑' : '↓') : ''}</span>
                </div>
                <div 
                  className={`list-header-col list-col-format list-sortable ${listSortBy === 'format' ? 'active' : ''}`}
                  onClick={() => sortList('format')}
                >
                  格式
                  <span className="sort-arrow">{listSortBy === 'format' ? (listSortAsc ? '↑' : '↓') : ''}</span>
                </div>
                <div 
                  className={`list-header-col list-col-version list-sortable ${listSortBy === 'version' ? 'active' : ''}`}
                  onClick={() => sortList('version')}
                >
                  版本
                  <span className="sort-arrow">{listSortBy === 'version' ? (listSortAsc ? '↑' : '↓') : ''}</span>
                </div>
                <div 
                  className={`list-header-col list-col-path list-sortable ${listSortBy === 'path' ? 'active' : ''}`}
                  onClick={() => sortList('path')}
                >
                  路径
                  <span className="sort-arrow">{listSortBy === 'path' ? (listSortAsc ? '↑' : '↓') : ''}</span>
                </div>
                <div 
                  className={`list-header-col list-col-size list-sortable ${listSortBy === 'size' ? 'active' : ''}`}
                  onClick={() => sortList('size')}
                >
                  大小
                  <span className="sort-arrow">{listSortBy === 'size' ? (listSortAsc ? '↑' : '↓') : ''}</span>
                </div>
                <div className="list-header-actions">操作</div>
              </div>
              {/* 内容行 */}
              <div className="font-list-body">
                {isLoading ? (
                  <div className="loading-text">正在加载字体...</div>
                ) : fonts.length === 0 ? (
                  <div className="empty-text">暂无字体，点击"扫描"加载系统字体或"导入"添加新字体</div>
                ) : processedFonts.length === 0 ? (
                  selectedPrimary === '收藏' ? (
                    <div className="empty-text">暂无收藏</div>
                  ) : selectedPrimary === '标签' ? (
                    <div className="empty-text">暂无标签</div>
                  ) : debouncedSearch ? (
                    <div className="empty-text">未找到匹配"{debouncedSearch}"的字体</div>
                  ) : (
                    <div className="empty-text">暂无字体</div>
                  )
                ) : (
                  sortedListFonts.map((fontGroup, index) => {
                    const familyKey = fontGroup.family || fontGroup.preferred_family || fontGroup.path || String(index)
                    const variants = fontGroup.variants || [fontGroup]
                    const currentWeightIndex = selectedWeightIndex[familyKey] ?? 0
                    const currentFont = variants[currentWeightIndex] || variants[0]
                    const displayName = currentFont.family_zh || currentFont.family
                    const weightName = getWeightName(currentFont.weight)
                    const fontScripts = currentFont.scripts || ['Latin']
                    const matchedScript = SCRIPT_PRIORITY.find(s => fontScripts.includes(s)) || 'Latin'
                    const displayScript = SCRIPT_NAMES[matchedScript] || matchedScript
                    const source = currentFont.is_system ? '系统' : '用户'
                    const fileSize = formatFileSize(currentFont.file_size || 0)
                    const license = getLicenseStatus(currentFont)
                    const version = currentFont.version || '—'
                    const formatStr = (currentFont.format || '—').toUpperCase()
                    
                    return (
                      <div 
                        key={index} 
                        className="font-list-row"
                        onContextMenu={(e) => {
                          e.preventDefault()
                          const pos = calculateMenuPosition(e.clientX, e.clientY, 280)
                          setContextMenu({ x: pos.x, y: pos.y, font: currentFont, familyKey })
                        }}
                      >
                        {batchMode && batchAction && (
                          <input
                            type="checkbox"
                            className="batch-checkbox"
                            checked={selectedFonts.has(familyKey)}
                            onChange={(e) => {
                              const newSet = new Set(selectedFonts)
                              if (e.target.checked) newSet.add(familyKey)
                              else newSet.delete(familyKey)
                              setSelectedFonts(newSet)
                            }}
                          />
                        )}
                        <span 
                          className="list-font-name"
                          style={{ fontFamily: `"${currentFont.family}"` }}
                          onMouseEnter={(e) => handleMouseEnter(e, displayName)}
                          onMouseLeave={handleMouseLeave}
                          onClick={() => { setDetailFont(currentFont); setShowFontDetail(true) }}
                        >
                          {displayName}
                        </span>
                        <span className="list-col list-col-weight">{weightName}</span>
                        <span className="list-col list-col-license" data-license={license}>{license}</span>
                        <span className="list-col list-col-script">{displayScript}</span>
                        <span className="list-col list-col-source">{source}</span>
                        <span 
                          className="list-col list-col-format"
                          onMouseEnter={(e) => handleMouseEnter(e, formatStr)}
                          onMouseLeave={handleMouseLeave}
                        >{formatStr}</span>
                        <span 
                          className="list-col list-col-version"
                          onMouseEnter={(e) => handleMouseEnter(e, version)}
                          onMouseLeave={handleMouseLeave}
                        >{version}</span>
                        <span 
                          className="list-col list-col-path"
                          onMouseEnter={(e) => handleMouseEnter(e, currentFont.path || '—')}
                          onMouseLeave={handleMouseLeave}
                        >{currentFont.path || '—'}</span>
                        <span className="list-col list-col-size">{fileSize}</span>
                        <div className="list-actions">
                          <button 
                            className={`list-action-btn${favoriteFonts.has(familyKey) ? ' active' : ''}`}
                            onClick={(e) => { e.stopPropagation(); toggleFavorite(familyKey) }}
                          ><FavoriteIcon filled={favoriteFonts.has(familyKey)} /></button>
                          <button 
                            className={`list-action-btn${compareFonts.find(f => f.path === currentFont.path) ? ' active' : ''}`}
                            onClick={(e) => { e.stopPropagation(); toggleCompare(currentFont) }}
                          ><CompareIcon filled={!!compareFonts.find(f => f.path === currentFont.path)} /></button>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          )}
          
          {/* 字体对比面板 - 底部弹出 */}
          {compareFonts.length > 0 && showComparePanel && (
            <div className="compare-panel">
              <div className="compare-panel-content">
                <div className="compare-panel-grid">
                  {compareFonts.map((font, index) => (
                    <div 
                      key={font.path} 
                      className="compare-panel-item"
                      onContextMenu={(e) => {
                        e.preventDefault()
                        setCompareContextMenu({ x: e.clientX, y: e.clientY, index })
                      }}
                    >
                      <div className="compare-panel-item-header">
                        <span className="compare-panel-item-name">{font.family}</span>
                        <span className="compare-panel-item-weight">{getWeightName(font.weight)}</span>
                        <button 
                          className="compare-panel-item-remove"
                          onClick={() => setCompareFonts(prev => prev.filter(f => f.path !== font.path))}
                        >×</button>
                      </div>
                      <div 
                        className="compare-panel-item-preview"
                        style={{
                          fontFamily: `"${font.family}"`,
                          fontSize: `${compareFontSize}px`
                        }}
                      >
                        {comparePreviewText || '预览文字'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
        
        {/* 下栏 */}
        <footer className="main-bottom">
          <div className="preview-control">
            <input 
              type="text"
              className="preview-text-input"
              value={currentPreviewText}
              onChange={e => setCurrentPreviewText(e.currentTarget.value)}
              placeholder="预览文字"
            />
            <div style={{ position: 'relative', display: 'flex' }}>
              {isEditingSize ? (
                <input 
                  className="size-input" 
                  type="number" 
                  min="12" 
                  max="120" 
                  value={tempSizeInput}
                  onChange={e => setTempSizeInput(e.currentTarget.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      const val = Number(tempSizeInput)
                      if (!isNaN(val) && val >= 12 && val <= 120) {
                        setCurrentFontSize(val)
                      }
                      setIsEditingSize(false)
                    }
                  }}
                  onBlur={() => {
                    const val = Number(tempSizeInput)
                    if (isNaN(val) || val < 12) {
                      setTempSizeInput('12')
                      setCurrentFontSize(12)
                    } else if (val > 120) {
                      setTempSizeInput('120')
                      setCurrentFontSize(120)
                    } else {
                      setCurrentFontSize(val)
                    }
                    setIsEditingSize(false)
                  }}
                  autoFocus
                />
              ) : (
                <div 
                  className="size-display"
                  onClick={(e) => {
                    e.stopPropagation()
                    setShowSizePanel(!showSizePanel)
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation()
                    setShowSizePanel(false)
                    setIsEditingSize(true)
                    setTempSizeInput(String(currentFontSize))
                  }}
                >
                  <span className="size-value">{currentFontSize}</span>
                  <span className="size-unit">px</span>
                </div>
              )}
              {showSizePanel && (
                <div className="size-dropdown">
                  {presetSizes.map(size => (
                    <div 
                      key={size}
                      className={`size-option ${currentFontSize === size ? 'active' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation()
                        setCurrentFontSize(size)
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
          <div className="bottom-actions">
            <button 
              className={`action-btn compare-btn${compareFonts.length > 0 && showComparePanel ? ' active' : ''}`}
              onClick={toggleComparePanel}
            >
              对比
              {compareFonts.length > 0 && (
                <span className="compare-badge">{compareFonts.length}</span>
              )}
            </button>
            {isCompareMode ? (
              <button 
                className="action-btn"
                onClick={clearCompare}
              >
                清空
              </button>
            ) : (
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
            )}
            {disabledFonts.length > 0 && (
              <button 
                className="action-btn disabled-btn"
                onClick={async () => {
                  await loadDisabledFonts()
                  setShowDisabledDialog(true)
                }}
              >
                已禁用
                <span className="disabled-badge">{disabledFonts.length}</span>
              </button>
            )}
          </div>
        </footer>
        
        {/* 批量操作面板 - 从底部升起 */}
        {batchMode && !batchAction && (
          <div className="batch-panel">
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
                setShowPermDialog(true)
              }
            }}>删除</button>
          </div>
        )}
        
        {/* 批量操作确认面板 - 收藏 */}
        {batchMode && batchAction === 'favorite' && (
          <div className="batch-panel confirm-panel">
            <span className="batch-count">已选 {selectedFonts.size} 个字体</span>
            <button 
              className="batch-action-btn primary" 
              disabled={selectedFonts.size === 0}
              onClick={() => {
                // 批量收藏
                const newFavorites = new Set(favoriteFonts)
                selectedFonts.forEach(path => newFavorites.add(path))
                setFavoriteFonts(newFavorites)
                setBatchMode(false)
                setBatchAction(null)
                setSelectedFonts(new Set())
              }}
              >
                确认收藏
              </button>
            <button className="batch-action-btn" onClick={() => setBatchAction(null)}>返回</button>
          </div>
        )}
        
        {/* 批量操作确认面板 - 标签 */}
        {batchMode && batchAction === 'tag' && (
          <div className="batch-panel confirm-panel">
            <span className="batch-count">已选 {selectedFonts.size} 个字体</span>
            <button 
              className="batch-action-btn primary" 
              disabled={selectedFonts.size === 0 || tags.length === 0}
              onClick={() => {
                // 打开标签选择对话框（批量模式）
                setTaggingFont({ path: '__batch__', family: `批量选择 (${selectedFonts.size} 个字体)` })
              }}
              >
                选择标签
              </button>
            <button className="batch-action-btn" onClick={() => setBatchAction(null)}>返回</button>
          </div>
        )}
      </main>
      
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
      
      {/* 全局 Tooltip */}
      {tooltip && (
        <div 
          className="global-tooltip" 
          style={{ left: tooltip.x, top: tooltip.y }}
        >
          {tooltip.text}
        </div>
      )}
      
      {/* 字体分析报告对话框 */}
      {showStatsDialog && (
        <div className="import-overlay" onClick={() => setShowStatsDialog(false)}>
          <div className="stats-dialog" onClick={e => e.stopPropagation()}>
            <div className="help-header">
              <span className="help-title">字体分析报告</span>
              <button className="help-close" onClick={() => setShowStatsDialog(false)}><CloseIcon /></button>
            </div>
            <div className="help-divider"></div>
            <div className="stats-content">
              {/* 字体统计 */}
              <div className="report-block-title">字体统计</div>
              {(() => {
                // 字体数量：每个face算一个（TTC文件包含多个face）
                const totalFaces = fonts.length
                const systemFaceCount = fonts.filter(f => f.is_system).length
                const userFaceCount = fonts.filter(f => !f.is_system).length
                
                // 文件大小：按路径去重（避免TTC文件重复计算）
                const uniqueFonts = new Map<string, any>()
                fonts.forEach(f => {
                  if (!uniqueFonts.has(f.path)) {
                    uniqueFonts.set(f.path, f)
                  }
                })
                const uniqueFontList = Array.from(uniqueFonts.values())
                const totalSize = uniqueFontList.reduce((sum, f) => sum + (f.file_size || 0), 0)
                const systemSize = uniqueFontList.filter(f => f.is_system).reduce((sum, f) => sum + (f.file_size || 0), 0)
                const userSize = uniqueFontList.filter(f => !f.is_system).reduce((sum, f) => sum + (f.file_size || 0), 0)
                const duplicateSize = duplicateReport?.stats?.savable_space || 0
                
                return (
                  <div className="report-stats-columns">
                    <div className="report-stat-col">
                      <div className="report-stat-name">字体总数</div>
                      <div className="report-stat-count">{totalFaces}</div>
                      <div className="report-stat-size">{formatFileSize(totalSize)}</div>
                    </div>
                    <div className="report-stat-col">
                      <div className="report-stat-name">系统字体</div>
                      <div className="report-stat-count">{systemFaceCount}</div>
                      <div className="report-stat-size">{formatFileSize(systemSize)}</div>
                    </div>
                    <div className="report-stat-col">
                      <div className="report-stat-name">用户字体</div>
                      <div className="report-stat-count">{userFaceCount}</div>
                      <div className="report-stat-size">{formatFileSize(userSize)}</div>
                    </div>
                    <div className="report-stat-col">
                      <div className="report-stat-name">重复字体</div>
                      <div className="report-stat-count">{duplicateReport?.total_count || 0}</div>
                      <div className="report-stat-size">{formatFileSize(duplicateSize)}</div>
                    </div>
                    <div className="report-stat-col">
                      <div className="report-stat-name">核心字体</div>
                      <div className="report-stat-count">{scanReport?.coreFonts || 0}</div>
                      <div className="report-stat-size">{formatFileSize(scanReport?.coreFontsSize || 0)}</div>
                    </div>
                  </div>
                )
              })()}
              
              {/* 语言分类 */}
              <div className="report-divider"></div>
              <div className="report-block-title">语言分类</div>
              {(() => {
                // 使用后端返回的 by_script 统计
                const byScript = scanReport?.byScript || {}
                
                // 显示所有语言分类（动态从后端获取 + 固定顺序）
                const allScripts = [
                  { key: 'Chinese', name: '中文' },
                  { key: 'Japanese', name: '日文' },
                  { key: 'Korean', name: '韩文' },
                  { key: 'Latin', name: '英文' },
                  { key: 'Cyrillic', name: '俄语' },
                  { key: 'Arabic', name: '阿拉伯' },
                  { key: 'Hebrew', name: '希伯来' },
                  { key: 'Greek', name: '希腊' },
                  { key: 'Thai', name: '泰文' },
                  { key: 'Tibetan', name: '藏文' },
                  { key: 'Devanagari', name: '天城文' },
                  { key: 'Other', name: '其他' }
                ]
                
                // 按数量从多到少排序，只显示有数量的
                const sortedScripts = allScripts
                  .filter(script => (byScript[script.key] || 0) > 0)
                  .sort((a, b) => {
                    const countA = byScript[a.key] || 0
                    const countB = byScript[b.key] || 0
                    return countB - countA
                  })
                
                return (
                  <div className="report-stats-columns">
                    {sortedScripts.map(script => (
                      <div key={script.key} className="report-stat-col">
                        <div className="report-stat-name">{script.name}</div>
                        <div className="report-stat-count">{byScript[script.key] || 0}</div>
                      </div>
                    ))}
                  </div>
                )
              })()}
              
              {/* 核心字体 */}
              <div className="report-divider"></div>
              <div className="report-block-title">
                核心字体
                <button 
                  className="core-font-settings-btn"
                  onClick={async () => {
                    try {
                      const report = await invoke<{
                        base_fonts: Array<{
                          family: string;
                          path: string;
                          file_size: number;
                          core_type: string;
                          is_base: boolean;
                          group: string;
                        }>;
                        dejavu_fonts: Array<{
                          family: string;
                          path: string;
                          file_size: number;
                          core_type: string;
                          is_base: boolean;
                          group: string;
                        }>;
                        liberation_fonts: Array<{
                          family: string;
                          path: string;
                          file_size: number;
                          core_type: string;
                          is_base: boolean;
                          group: string;
                        }>;
                        settings: {
                          include_dejavu: boolean;
                          include_liberation: boolean;
                        };
                        stats: {
                          base_count: number;
                          dejavu_count: number;
                          liberation_count: number;
                          total_count: number;
                          total_size: number;
                        };
                      }>('get_core_font_report', { fonts })
                      setCoreFontReport(report)
                      setShowCoreFontDialog(true)
                    } catch (e) {
                      console.error('获取核心字体报告失败:', e)
                    }
                  }}
                >
                  设置
                </button>
              </div>
              {(() => {
                // 读取用户的核心字体设置
                const settings = JSON.parse(localStorage.getItem('core_font_settings') || '{"include_dejavu":false,"include_liberation":false}')
                
                // core_type 映射到显示信息
                const coreTypeLabels: Record<string, { name: string; type: string }> = {
                  'CJKSans': { name: 'Noto Sans CJK', type: '中文无衬线' },
                  'CJKSerif': { name: 'Noto Serif CJK', type: '中文衬线' },
                  'LatinSans': { name: 'Noto Sans', type: '西文无衬线' },
                  'LatinMono': { name: 'Noto Sans Mono', type: '西文等宽' },
                  'Symbols': { name: 'Noto Sans Symbols', type: '符号' },
                  'Emoji': { name: 'Noto Color Emoji', type: '表情' },
                  'UIExtended': { name: 'Noto UI/Extra', type: 'UI扩展' },
                  'DejaVu': { name: 'DejaVu 系列', type: '编程/终端' },
                  'Liberation': { name: 'Liberation 系列', type: 'Windows兼容' },
                  'GB': { name: '国标字体', type: '中文印刷' },
                }
                
                // 统计各类字体
                const stats: Record<string, number> = {}
                
                // 1. 按字体分类统计
                fonts.forEach(f => {
                  // 国标字体合并统计
                  if (f.family.startsWith('国标')) {
                    stats['GB'] = (stats['GB'] || 0) + 1
                  } else if (f.core_type) {
                    // 其他核心字体按 core_type 统计
                    stats[f.core_type] = (stats[f.core_type] || 0) + 1
                  }
                })
                
                // 2. DejaVu（如果用户已添加）
                if (settings.include_dejavu) {
                  const dejavuCount = fonts.filter(f => f.family.toLowerCase().startsWith('dejavu')).length
                  if (dejavuCount > 0) stats['DejaVu'] = dejavuCount
                }
                
                // 3. Liberation（如果用户已添加）
                if (settings.include_liberation) {
                  const liberationCount = fonts.filter(f => f.family.toLowerCase().startsWith('liberation')).length
                  if (liberationCount > 0) stats['Liberation'] = liberationCount
                }
                
                // 按固定顺序生成分类列表
                const typeOrder = ['CJKSans', 'CJKSerif', 'GB', 'LatinSans', 'LatinMono', 'Symbols', 'Emoji', 'UIExtended', 'DejaVu', 'Liberation']
                const categories = typeOrder
                  .filter(type => stats[type] > 0)
                  .map(type => ({
                    name: coreTypeLabels[type].name,
                    type: coreTypeLabels[type].type,
                    count: stats[type]
                  }))
                
                if (categories.length === 0) {
                  return <div className="help-note">未检测到核心字体</div>
                }
                
                // 计算总数
                const totalCount = categories.reduce((sum, cat) => sum + cat.count, 0)
                
                return (
                  <>
                    <div className="help-note" style={{marginBottom: 8}}>
                      建议保留：这些字体足够正常显示中英日韩内容（共 {totalCount} 个文件）
                    </div>
                    <table className="help-table">
                      <thead>
                        <tr>
                          <th style={{width: 200}}>字体</th>
                          <th>类型</th>
                          <th style={{textAlign: 'right', width: 80}}>文件数</th>
                        </tr>
                      </thead>
                      <tbody>
                        {categories.map((cat, idx) => (
                          <tr key={idx}>
                            <td>{cat.name}</td>
                            <td>{cat.type}</td>
                            <td style={{textAlign: 'right'}}>{cat.count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                )
              })()}
              
              {/* 重复字体 - 分类展示 */}
              {duplicateReport && duplicateReport.total_count > 0 && (
                <>
                  <div className="report-divider"></div>
                  <div className="report-block-title">
                    重复字体 ({duplicateReport.total_count}组)
                    <span className="savable-space">
                      可节省 {(duplicateReport.stats.savable_space / 1024 / 1024).toFixed(1)}MB
                    </span>
                  </div>
                  
                  {/* 格式重复 */}
                  {duplicateReport.format_duplicates.length > 0 && (
                    <div className="duplicate-category">
                      <div className="duplicate-category-header">
                        <div className="category-left">
                          <span className="category-title">格式重复</span>
                        </div>
                        <div className="category-actions">
                          <span className="category-count">{duplicateReport.format_duplicates.length}组</span>
                        </div>
                      </div>
                      <div className="category-explanation">
                        同一字体以不同格式存在。
                      </div>
                      <div className="category-suggestion">
                        <strong>建议：</strong>OTF/TTF保留用于日常显示。T1/PFB为系统打印功能依赖，已强制保护不可删除。
                      </div>
                      {renderDuplicateGroups(duplicateReport.format_duplicates, 'format')}
                    </div>
                  )}
                  
                  {/* 版本重复 */}
                  {duplicateReport.version_duplicates.length > 0 && (
                    <div className="duplicate-category">
                      <div className="duplicate-category-header">
                        <div className="category-left">
                          <span className="category-title">版本重复</span>
                        </div>
                        <div className="category-actions">
                          <span className="category-count">{duplicateReport.version_duplicates.length}组</span>
                        </div>
                      </div>
                      <div className="category-explanation">
                        同一字体存在多个版本。
                      </div>
                      <div className="category-suggestion">
                        <strong>建议：</strong>保留版本号较新的，手动删除旧版本。
                      </div>
                      {renderDuplicateGroups(duplicateReport.version_duplicates, 'version')}
                    </div>
                  )}
                  
                  {/* 路径重复 */}
                  {duplicateReport.path_duplicates.length > 0 && (
                    <div className="duplicate-category">
                      <div className="duplicate-category-header">
                        <div className="category-left">
                          <span className="category-title">路径重复</span>
                        </div>
                        <div className="category-actions">
                          <span className="category-count">{duplicateReport.path_duplicates.length}组</span>
                        </div>
                      </div>
                      <div className="category-explanation">
                        同一字体在多处安装。
                      </div>
                      <div className="category-suggestion">
                        <strong>建议：</strong>保留一份（优先系统目录），手动删除其他副本。
                      </div>
                      {renderDuplicateGroups(duplicateReport.path_duplicates, 'path')}
                    </div>
                  )}
                  
                  {/* 名称重复 */}
                  {duplicateReport.name_duplicates.length > 0 && (
                    <div className="duplicate-category">
                      <div className="duplicate-category-header">
                        <div className="category-left">
                          <span className="category-title">名称重复</span>
                        </div>
                        <div className="category-actions">
                          <span className="category-count">{duplicateReport.name_duplicates.length}组</span>
                        </div>
                      </div>
                      <div className="category-explanation">
                        不同文件使用了相同名称。
                      </div>
                      <div className="category-suggestion">
                        <strong>建议：</strong>需人工判断是否真正重复，展开查看详情。
                      </div>
                      {renderDuplicateGroups(duplicateReport.name_duplicates, 'name')}
                    </div>
                  )}
                </>
              )}
              
              {/* 温馨提醒 */}
              <div className="report-divider"></div>
              <div className="report-block-title">温馨提示</div>
              <div className="help-section-desc" style={{padding: '10px 0'}}>
                <strong>关于日韩字体：</strong><br/>
                思源系列字体同时支持中日韩文字，按优先级归类为"中文"。如需日韩专属字体，可通过导入功能添加。<br/><br/>
                <strong>操作建议：</strong><br/>
                • 禁用字体前，建议先测试应用程序是否正常运行<br/>
                • 删除用户字体前会自动备份，系统字体无法删除<br/>
                • 核心字体是系统必需的，不建议禁用或删除<br/>
                • 重复字体检测仅供参考，请人工确认后再操作
              </div>
              
              {/* 重置 */}
              <div className="report-divider"></div>
              <div className="reset-default-section">
                <span className="reset-default-hint">清除所有禁用配置和用户数据，恢复初始状态</span>
                <button 
                  className="reset-default-btn"
                  onClick={() => setShowResetConfirm(true)}
                >重置</button>
              </div>
              <div className="stats-close-hint">关闭后可从左侧菜单「分析报告」再次查看</div>
            </div>
          </div>
        </div>
      )}
      
      {/* 已禁用字体对话框 */}
      {showDisabledDialog && (
        <div className="import-overlay" onClick={() => { setShowDisabledDialog(false); setDisabledSearchTerm('') }}>
          <div className="stats-dialog" onClick={e => e.stopPropagation()}>
            <div className="help-header">
              <span className="help-title">已禁用的字体</span>
              <button className="help-close" onClick={() => { setShowDisabledDialog(false); setDisabledSearchTerm('') }}><CloseIcon /></button>
            </div>
            <div className="help-divider"></div>
            <div className="stats-content">
              {disabledFonts.length === 0 ? (
                <div className="empty-text" style={{ padding: '40px 0', textAlign: 'center' }}>
                  暂无已禁用的字体
                </div>
              ) : (
                <>
                  <div className="disabled-font-header">
                    <div className="disabled-search-box">
                      <span className="search-icon-wrap"><SearchIcon /></span>
                      <input 
                        className="disabled-search-input" 
                        placeholder="搜索已禁用字体" 
                        value={disabledSearchTerm} 
                        onChange={e => setDisabledSearchTerm(e.currentTarget.value)} 
                      />
                      {disabledSearchTerm && (
                        <button className="search-clear" onClick={() => setDisabledSearchTerm('')}>
                          <CloseIcon />
                        </button>
                      )}
                    </div>
                    <button 
                      className="enable-all-btn"
                      onClick={() => setShowEnableAllConfirm(true)}
                    >
                      全部启用
                    </button>
                  </div>
                  <div className="disabled-font-list">
                    {disabledFonts
                      .filter(font => {
                        if (!disabledSearchTerm.trim()) return true
                        const searchLower = disabledSearchTerm.toLowerCase()
                        const displayName = font.family_zh || font.family
                        return displayName.toLowerCase().includes(searchLower) || 
                               font.family.toLowerCase().includes(searchLower) ||
                               font.style.toLowerCase().includes(searchLower) ||
                               font.path.toLowerCase().includes(searchLower)
                      })
                      .map((font) => {
                      return (
                        <div key={font.path} className="disabled-font-item">
                          <div className="disabled-font-info">
                            <span className="disabled-font-name">{font.family_zh || font.family} <span className="disabled-font-style">{font.style}</span></span>
                            <span className="disabled-font-path">{font.path}</span>
                          </div>
                          <button 
                            className="enable-btn"
                            onClick={async () => {
                              await singleEnableFont(font.path)
                            }}
                          >
                            启用
                          </button>
                        </div>
                      )
                    })}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
      
      {/* 重置确认对话框 */}
      {showResetConfirm && (
        <div className="import-overlay" onClick={() => setShowResetConfirm(false)}>
          <div className="confirm-dialog" onClick={e => e.stopPropagation()}>
            <div className="confirm-title">确定要重置用户设置吗？</div>
            <div className="confirm-content">
              <div className="confirm-desc">将清除：</div>
              <ul className="confirm-list">
                <li>字体禁用配置</li>
                <li>收藏、标签、授权标记</li>
                <li>字族分组开关（恢复默认开启）</li>
              </ul>
              <div className="confirm-warning">此操作不可撤销！</div>
            </div>
            <div className="confirm-buttons">
              <button className="confirm-btn cancel" onClick={() => setShowResetConfirm(false)}>取消</button>
              <button className="confirm-btn confirm" onClick={async () => {
                try {
                  const msg = await invoke<string>('reset_to_default')
                  // 清除 localStorage
                  localStorage.removeItem('typevault_favorites')
                  localStorage.removeItem('fontbox_user_license')
                  localStorage.removeItem('typevault_familyMode')
                  localStorage.removeItem('typevault_tags')
                  localStorage.removeItem('typevault_fontTags')
                  // 更新状态
                  setFavoriteFonts(new Set())
                  setUserLicenseMap({})
                  setFamilyMode(true)
                  setTags([])
                  setFontTags({})
                  setShowResetConfirm(false)
                  setShowStatsDialog(false)
                  setResetResultMsg(msg)
                  scanFonts()
                } catch (e) {
                  setResetResultMsg('重置失败: ' + String(e))
                }
              }}>确定</button>
            </div>
          </div>
        </div>
      )}
      
      {/* 启用所有字体确认对话框 */}
      {showEnableAllConfirm && (
        <div className="import-overlay" onClick={() => setShowEnableAllConfirm(false)}>
          <div className="confirm-dialog" onClick={e => e.stopPropagation()}>
            <div className="confirm-title">确定要启用所有字体吗？</div>
            <div className="confirm-content">
              <div className="confirm-desc">将启用 {disabledFonts.length} 个已禁用的字体。</div>
            </div>
            <div className="confirm-buttons">
              <button className="confirm-btn cancel" onClick={() => setShowEnableAllConfirm(false)}>取消</button>
              <button className="confirm-btn confirm" onClick={async () => {
                setShowEnableAllConfirm(false)
                const paths = disabledFonts.map(f => f.path)
                await batchEnableFonts(paths)
                setShowDisabledDialog(false)
                setDisabledSearchTerm('')
              }}>确定</button>
            </div>
          </div>
        </div>
      )}
      
      {/* 重置结果对话框 */}
      {resetResultMsg && (
        <div className="import-overlay" onClick={() => setResetResultMsg('')}>
          <div className="import-dialog result-dialog" onClick={e => e.stopPropagation()}>
            <div className="result-title">已重置用户设置</div>
            <div className="result-message">{resetResultMsg}</div>
            <button className="result-btn" onClick={() => setResetResultMsg('')}>确定</button>
          </div>
        </div>
      )}
      
      {/* 使用说明对话框 */}
      {showHelpDialog && (
        <div className="import-overlay" onClick={() => setShowHelpDialog(false)}>
          <div className="help-dialog" onClick={e => e.stopPropagation()}>
            <div className="help-header">
              <span className="help-title">使用说明</span>
              <button className="help-close" onClick={() => setShowHelpDialog(false)}><CloseIcon /></button>
            </div>
            <div className="help-divider"></div>
            <div className="help-content">
              <div className="help-section">
                <div className="help-section-title">语言分类说明</div>
                <div className="help-section-desc">
                  字体按支持的语言脚本分类，每种字体只归入一个主语言（按优先级）：
                </div>
                <div className="help-tags">
                  <span className="help-tag">中文</span>
                  <span className="help-tag">日文</span>
                  <span className="help-tag">韩文</span>
                  <span className="help-tag">英文</span>
                  <span className="help-tag">俄语</span>
                  <span className="help-tag">阿拉伯</span>
                  <span className="help-tag">希伯来</span>
                  <span className="help-tag">希腊</span>
                  <span className="help-tag">泰文</span>
                  <span className="help-tag">藏文</span>
                  <span className="help-tag">其他</span>
                </div>
                <div className="help-note">
                  注：思源系列字体同时支持中日韩文字，按优先级归类为"中文"
                </div>
              </div>
              <div className="help-section">
                <div className="help-section-title">字体分类说明</div>
                <div className="help-section-desc">
                  字体按照视觉风格自动分类，当前支持的分类：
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
                    <tr><td>900</td><td>Black</td><td>极粗</td></tr>
                  </tbody>
                </table>
                <div className="help-note">
                  注：斜体(Italic)会在字重后标注"斜体"
                </div>
              </div>
              <div className="help-section">
                <div className="help-section-title">字体权限说明</div>
                <div className="help-section-desc">
                  为保护系统稳定性，字体按重要程度分为四类：
                </div>
                <table className="help-table">
                  <thead>
                    <tr>
                      <th style={{width: 70}}>分类</th>
                      <th>说明</th>
                      <th style={{width: 90}}>操作权限</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>系统核心</td>
                      <td>系统界面必需字体，删除后系统无法正常运行</td>
                      <td>禁止操作</td>
                    </tr>
                    <tr>
                      <td>系统可选</td>
                      <td>小语种字体，删除后不影响中文界面</td>
                      <td>需确认</td>
                    </tr>
                    <tr>
                      <td>软件依赖</td>
                      <td>某些软件必需的字体（如WPS）</td>
                      <td>需警告</td>
                    </tr>
                    <tr>
                      <td>用户字体</td>
                      <td>用户自行安装的字体</td>
                      <td>自由操作</td>
                    </tr>
                  </tbody>
                </table>
                <div className="help-note" style={{marginTop: 12}}>
                  <strong>核心字体设置：</strong><br/>
                  核心字体是系统正常运行所需的最小字体集合，建议始终保留。<br/><br/>
                  <strong>默认核心字体（Noto系列）：</strong><br/>
                  • Noto Sans CJK：中文无衬线字体（黑体）<br/>
                  • Noto Serif CJK：中文衬线字体（宋体）<br/>
                  • Noto Sans：西文无衬线字体<br/>
                  • Noto Sans Mono：西文等宽字体（代码/终端）<br/>
                  • Noto Sans Symbols：符号字体<br/>
                  • Noto Color Emoji：表情图标<br/><br/>
                  <strong>备选字体（可自行添加）：</strong><br/>
                  • DejaVu系列：开源西文字体，覆盖更多拉丁字符，适合编程<br/>
                  • Liberation系列：兼容微软字体度量，适合打开Windows文档<br/><br/>
                  设置方法：在「字体分析」报告中，点击核心字体标题旁的「设置」按钮。
                </div>
              </div>
              <div className="help-section">
                <div className="help-section-title">重复字体检测</div>
                <div className="help-section-desc">
                  <strong>分类检测：</strong><br/>
                  重复字体按类型分为四类，帮助用户理解重复原因并做出正确决策。<br/><br/>
                  <table className="help-table">
                    <thead>
                      <tr>
                        <th style={{width: 70}}>类型</th>
                        <th>说明</th>
                        <th>建议</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>格式重复</td>
                        <td>同一字体存在不同格式（如OTF与T1/PFB）</td>
                        <td>保留OTF（现代格式），T1/PFB为打印系统依赖</td>
                      </tr>
                      <tr>
                        <td>版本重复</td>
                        <td>同一字体存在多个版本</td>
                        <td>保留新版本，删除旧版本</td>
                      </tr>
                      <tr>
                        <td>路径重复</td>
                        <td>同一文件在多处安装</td>
                        <td>保留一份即可</td>
                      </tr>
                      <tr>
                        <td>名称重复</td>
                        <td>不同文件使用相同名称</td>
                        <td>需人工判断是否真正重复</td>
                      </tr>
                    </tbody>
                  </table>
                  <br/>
                  <strong>格式说明：</strong><br/>
                  • OTF (OpenType)：现代字体格式，支持更多特性，推荐日常使用<br/>
                  • TTF (TrueType)：传统字体格式，兼容性好<br/>
                  • T1/PFB (Type1)：老旧格式，Ghostscript打印系统依赖，建议保留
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
                  3. 无法联网查询：由于字体授权信息分散且复杂，本应用暂不支持在线查询<br/><br/>
                  <strong>重要提示：</strong><br/>
                  • 系统字体不一定是免费的，部分系统预装字体（如微软字体）商用需授权<br/>
                  • 授权状态仅供参考，具体以字体官方授权协议为准
                </div>
              </div>
              <div className="help-section">
                <div className="help-section-title">禁用和删除功能</div>
                <div className="help-section-desc">
                  <strong>⚠️ 测试功能说明：</strong><br/>
                  禁用和删除功能目前为测试版本，请谨慎使用！<br/><br/>
                  <strong>禁用方式：</strong>通过 fontconfig 配置隐藏字体，不修改原文件<br/>
                  禁用后应用和其他软件将无法看到该字体<br/><br/>
                  <strong>删除方式：</strong>删除字体文件，删除前会自动备份<br/>
                  备份位置：~/.typevault/backup/<br/><br/>
                  <strong>恢复方法：</strong><br/>
                  • 禁用：点击底部"已禁用"按钮，选择需要启用的字体<br/>
                  • 删除：从备份目录 ~/.typevault/backup/ 复制回原位置<br/><br/>
                  <strong>记录文件：</strong>~/.typevault/logs/<br/><br/>
                  <strong>注意事项：</strong><br/>
                  • 系统核心字体受保护，无法禁用或删除<br/>
                  • 禁用系统字体可能影响系统界面显示<br/>
                  • 建议先禁用测试，确认无问题再考虑删除
                </div>
              </div>
              <div className="help-section">
                <div className="help-section-title">AI 辅助开发</div>
                <div className="help-section-desc">
                  本应用由 AI 辅助创作开发，旨在提供便捷的字体管理体验。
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

      {/* 布局切换菜单 */}
      {layoutContextMenu && (
        <div 
          className="context-menu-overlay" 
          onClick={() => setLayoutContextMenu(null)}
          onContextMenu={(e) => { e.preventDefault(); setLayoutContextMenu(null) }}
        >
          <div 
            className="context-menu" 
            style={{ left: layoutContextMenu.x, top: layoutContextMenu.y }}
            onClick={e => e.stopPropagation()}
          >
            <div 
              className="context-menu-item"
              onClick={async () => {
                // 切换到窗口模式
                await appWindow.setSize(new LogicalSize(675, 800))
                // 等待 resize 事件处理完成后再设置状态
                setTimeout(() => setWindowMode('window'), 50)
                setLayoutContextMenu(null)
              }}
            >
              窗口模式（两列）
            </div>
            <div 
              className="context-menu-item"
              onClick={async () => {
                // 切换到最小模式
                await appWindow.setSize(new LogicalSize(380, 800))
                // 等待 resize 事件处理完成后再设置状态
                setTimeout(() => setWindowMode('minimal'), 50)
                setLayoutContextMenu(null)
              }}
            >
              最小模式（单列）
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
                // 收藏/取消收藏
                const font = contextMenu.font
                const newFavorites = new Set(favoriteFonts)
                if (newFavorites.has(font.path)) {
                  newFavorites.delete(font.path)
                } else {
                  newFavorites.add(font.path)
                }
                setFavoriteFonts(newFavorites)
                localStorage.setItem('typevault_favorites', JSON.stringify([...newFavorites]))
                setContextMenu(null)
              }}
            >
              {favoriteFonts.has(contextMenu.font.path) ? '取消收藏' : '添加收藏'}
            </div>
            <div 
              className="context-menu-item"
              onClick={() => {
                setTaggingFont(contextMenu.font)
                setContextMenu(null)
              }}
            >
              {fontTags[contextMenu.font.path]?.length ? '编辑标签' : '添加标签'}
            </div>
            <div className="context-menu-divider" />
            <div 
              className={`context-menu-item ${contextMenu.font.category === 'SystemCore' ? 'disabled' : ''}`}
              onClick={() => {
                if (contextMenu.font.category === 'SystemCore') return
                // 禁用字体
                const font = contextMenu.font
                setPermAction('disable')
                const savedPermission = localStorage.getItem('typevault_hasPermission')
                if (savedPermission === 'true') {
                  // 直接禁用单个字体
                  singleDisableFont(font.path)
                } else {
                  setPendingPaths(new Set([font.path]))
                  _setPermStep(1)
                  setHasPermission(null)
                  setStep1Done(false)
                  setStep2Done(false)
                  setShowPermDialog(true)
                }
                setContextMenu(null)
              }}
            >
              禁用
            </div>
            <div 
              className={`context-menu-item danger ${contextMenu.font.category === 'SystemCore' || contextMenu.font.is_system ? 'disabled' : ''}`}
              onClick={() => {
                if (contextMenu.font.category === 'SystemCore' || contextMenu.font.is_system) return
                // 删除字体
                const font = contextMenu.font
                setPermAction('delete')
                const savedPermission = localStorage.getItem('typevault_hasPermission')
                if (savedPermission === 'true') {
                  // 直接删除单个字体
                  singleDeleteFont(font.path)
                } else {
                  setPendingPaths(new Set([font.path]))
                  _setPermStep(1)
                  setHasPermission(null)
                  setStep1Done(false)
                  setStep2Done(false)
                  setShowPermDialog(true)
                }
                setContextMenu(null)
              }}
            >
              删除
            </div>
            <div className="context-menu-divider" />
            <div 
              className="context-menu-item"
              onClick={() => {
                exportFont(contextMenu.font)
                setContextMenu(null)
              }}
            >
              导出字体
            </div>
            <div className="context-menu-divider" />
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
        <div className="import-overlay" onClick={() => {
          if (licenseDropdownOpen) {
            setLicenseDropdownOpen(false)
          } else {
            setShowFontDetail(false)
          }
        }}>
          <div className="font-detail-dialog" onClick={e => e.stopPropagation()}>
            <div className="help-header">
              <span className="help-title">字体详情</span>
              <button className="help-close" onClick={() => setShowFontDetail(false)}><CloseIcon /></button>
            </div>
            <div className="font-detail-content">
              {/* 预览区 */}
              <div 
                className="font-detail-preview-box" 
                style={{ fontFamily: `"${detailFont.family}"` }}
              >
                <div className="preview-title">{detailFont.family_zh || detailFont.family}</div>
                <div className="preview-extra">
                  <div className="preview-row"><span className="preview-text">0123456789</span></div>
                  <div className="preview-row"><span className="preview-text">ABCDEFGHIJKLMNOPQRSTUVWXYZ</span></div>
                  <div className="preview-row"><span className="preview-text">abcdefghijklmnopqrstuvwxyz</span></div>
                  <div className="preview-row"><span className="preview-text">，。！？、；：""''【】（）《》—…·,.:;!?'"</span></div>
                </div>
              </div>
              {/* 信息区 */}
              <div className="font-detail-info">
                <div className="info-row">
                  <div className="info-cell"><span className="info-label">字体名称</span><span className="info-value name-value">{detailFont.family_zh || detailFont.family}</span></div>
                  <div className="info-cell"><span className="info-label">英文名称</span><span className="info-value name-value">{detailFont.family}</span></div>
                </div>
                {detailFont.preferred_family && detailFont.preferred_family !== detailFont.family && (
                  <div className="info-row">
                    <div className="info-cell full"><span className="info-label">首选名称</span><span className="info-value">{detailFont.preferred_family}</span></div>
                  </div>
                )}
                {detailFont.postscript_name && (
                  <div className="info-row">
                    <div className="info-cell full"><span className="info-label">PostScript</span><span className="info-value">{detailFont.postscript_name}</span></div>
                  </div>
                )}
                <div className="info-row three-col">
                  <div className="info-cell"><span className="info-label">字重</span><span className="info-value">{getWeightName(detailFont.weight)} ({detailFont.weight})</span></div>
                  <div className="info-cell"><span className="info-label">样式</span><span className="info-value">{detailFont.is_italic ? '斜体' : '常规'}</span></div>
                  <div className="info-cell"><span className="info-label">版本</span><span className="info-value">{detailFont.version || '未知'}</span></div>
                </div>
                <div className="info-row">
                  <div className="info-cell"><span className="info-label">格式</span><span className="info-value">{detailFont.format}</span></div>
                  <div className="info-cell"><span className="info-label">文件大小</span><span className="info-value">{(detailFont.file_size / 1024).toFixed(1)} KB</span></div>
                </div>
                <div className="info-row">
                  <div className="info-cell full"><span className="info-label">支持语种</span><span className="info-value">{[...new Set(detailFont.scripts || [])].join('、') || '未知'}</span></div>
                </div>
                <div className="info-row">
                  <div className="info-cell full"><span className="info-label">文件路径</span><span className="info-value path-value" title={detailFont.path}>{detailFont.path}</span></div>
                </div>
                <div className="info-row three-col">
                  <div className="info-cell"><span className="info-label">来源</span><span className="info-value">{getFontSource(detailFont).label}</span></div>
                  <div className="info-cell"><span className="info-label">可变字体</span><span className="info-value">{detailFont.is_variable ? '是' : '否'}</span></div>
                  <div className="info-cell"><span className="info-label">授权状态</span>
                    <span className="info-value">
                      <div
                        ref={licenseSelectRef}
                        className="license-select"
                        onClick={() => {
                          updateLicenseDropdownPos()
                          setLicenseDropdownOpen(!licenseDropdownOpen)
                        }}
                      >
                        <span>{getLicenseStatus(detailFont)}</span>
                        <span className="license-arrow">▼</span>
                      </div>
                    </span>
                  </div>
                </div>
              </div>
              <div className="font-detail-note">
                提示：可手动修改授权状态，标记结果会保存到本地。
              </div>
            </div>
          </div>
          {/* 授权状态下拉菜单 - 渲染在弹窗外部避免被裁切 */}
          {licenseDropdownOpen && detailFont && (
            <div
              ref={licenseDropdownRef}
              className="license-options-fixed"
              style={{
                top: licenseDropdownPos.top,
                left: licenseDropdownPos.left,
                width: licenseDropdownPos.width
              }}
              onClick={e => e.stopPropagation()}
            >
              {['免费', '个人', '付费', '未知'].map(opt => (
                <div
                  key={opt}
                  className={`license-option${getLicenseStatus(detailFont) === opt ? ' active' : ''}`}
                  onClick={() => {
                    if (detailFont.path) {
                      saveUserLicense(detailFont.path, opt);
                    }
                    setLicenseDropdownOpen(false);
                  }}
                >{opt}</div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 核心字体设置对话框 */}
      {showCoreFontDialog && coreFontReport && (
        <div className="import-overlay" onClick={() => setShowCoreFontDialog(false)}>
          <div className="help-dialog core-font-dialog" onClick={e => e.stopPropagation()}>
            <div className="help-header">
              <span className="help-title">核心字体设置</span>
              <button className="help-close" onClick={() => setShowCoreFontDialog(false)}><CloseIcon /></button>
            </div>
            <div className="help-divider"></div>
            <div className="help-content">
              <div className="core-font-intro">
                <div className="core-font-intro-title">什么是核心字体？</div>
                <div className="core-font-intro-desc">
                  核心字体是指系统正常运行所需的最小字体集合。被标记为核心字体的字体将受到保护，不会被批量禁用或删除。
                </div>
              </div>
              
              <div className="core-font-section">
                <div className="core-font-section-header">
                  <span className="core-font-section-icon optional">+</span>
                  <span className="core-font-section-title">添加备选字体到核心字体</span>
                </div>
                <div className="core-font-section-desc">
                  可选择将以下字体加入核心字体列表，获得保护
                </div>
                
                {/* DejaVu */}
                {coreFontReport.dejavu_fonts.length > 0 && (
                  <div className="optional-font-group">
                    <label className="optional-font-checkbox">
                      <input 
                        type="checkbox" 
                        checked={coreFontSettings.include_dejavu}
                        onChange={e => setCoreFontSettings(prev => ({
                          ...prev,
                          include_dejavu: e.target.checked
                        }))}
                      />
                      <span className="checkbox-label">
                        <span className="group-name">DejaVu 系列</span>
                        <span className="group-count">{coreFontReport.stats.dejavu_count}个文件</span>
                      </span>
                    </label>
                    <div className="optional-font-desc">
                      开源西文字体，覆盖更多拉丁字符，适合编程和终端显示。
                      包含：DejaVu Sans、DejaVu Serif、DejaVu Sans Mono、DejaVu Math TeX Gyre
                    </div>
                  </div>
                )}
                
                {/* Liberation */}
                {coreFontReport.liberation_fonts.length > 0 && (
                  <div className="optional-font-group">
                    <label className="optional-font-checkbox">
                      <input 
                        type="checkbox" 
                        checked={coreFontSettings.include_liberation}
                        onChange={e => setCoreFontSettings(prev => ({
                          ...prev,
                          include_liberation: e.target.checked
                        }))}
                      />
                      <span className="checkbox-label">
                        <span className="group-name">Liberation 系列</span>
                        <span className="group-count">{coreFontReport.stats.liberation_count}个文件</span>
                      </span>
                    </label>
                    <div className="optional-font-desc">
                      兼容微软字体度量，适合打开Windows文档。
                      包含：Liberation Sans、Liberation Serif、Liberation Mono、Liberation Sans Narrow
                    </div>
                  </div>
                )}
              </div>
              
              <div className="core-font-actions">
                <button 
                  className="core-font-cancel-btn"
                  onClick={() => setShowCoreFontDialog(false)}
                >
                  取消
                </button>
                <button 
                  className="core-font-confirm-btn"
                  onClick={async () => {
                    console.log('保存核心字体设置:', coreFontSettings)
                    try {
                      const result = await invoke('save_core_font_settings', { settings: coreFontSettings })
                      console.log('保存结果:', result)
                      // 同步保存到localStorage供详情表格使用
                      localStorage.setItem('core_font_settings', JSON.stringify(coreFontSettings))
                      setShowCoreFontDialog(false)
                      // 重新扫描字体以更新核心字体统计
                      scanFonts()
                    } catch (e) {
                      console.error('保存核心字体设置失败:', e)
                      alert(`保存失败: ${e}`)
                    }
                  }}
                >
                  保存设置
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 关于对话框 */}
      {showAboutDialog && (
        <div className="about-panel-overlay" onClick={() => setShowAboutDialog(false)}>
          <div className="about-panel" onClick={e => e.stopPropagation()}>
            <div className="about-panel-header">
              <span className="about-panel-title">关于 TypeVault</span>
              <button className="about-panel-close" onClick={() => setShowAboutDialog(false)}><CloseIcon /></button>
            </div>
            <div className="about-panel-body">
              <div className="about-info">
                <img src={darkMode ? logoHorizontalDark : logoHorizontal} alt="TypeVault" className="about-logo" />
                <div className="about-info-version">版本 0.7.0 (测试版)</div>
                <div className="about-info-desc">自研自用、免费开源的本地字体管理工具！</div>
              </div>
              <div className="about-features">
                <div className="about-features-title">核心功能</div>
                <table className="help-table about-features-table">
                  <tbody>
                    <tr><td>智能分类</td><td>按语种 / 来源自动归类</td></tr>
                    <tr><td>多维预览</td><td>自定义文本 + 多字体实时对比</td></tr>
                    <tr><td>字族管理</td><td>自动聚合字重与样式</td></tr>
                    <tr><td>批量操作</td><td>导入 / 启用 / 禁用 / 删除 / 标签 / 收藏</td></tr>
                    <tr><td>安全备份</td><td>修改前自动备份 + 一键还原</td></tr>
                    <tr><td>便捷体验</td><td>深色模式 + 信息复制导出等实用功能</td></tr>
                  </tbody>
                </table>
              </div>
              <div className="about-privacy">
                <div className="about-privacy-title">隐私承诺</div>
                <div className="about-disclaimer-content">
                  TypeVault 是一款纯本地运行工具。我们不收集、不存储、不上传用户的任何字体文件、系统信息或个人数据。所有操作均在您的计算机本地完成。
                </div>
              </div>
              <div className="about-disclaimer">
                <div className="about-disclaimer-title">免责声明</div>
                <div className="about-disclaimer-content">
                  <strong>系统级风险：</strong>本工具涉及系统级字体文件操作，不当使用可能导致系统异常。<br/><br/>
                  <strong>按原样提供：</strong>软件按"原样"提供，不提供任何担保。<br/><br/>
                  <strong>责任自负：</strong>操作前请自行备份，因使用导致的损失开发者不承担责任。<br/><br/>
                  <strong>特别说明：</strong>本软件完全免费，任何收费行为均为第三方冒充。
                </div>
              </div>
              <div className="about-ack">
                <div className="about-ack-title">致谢</div>
                <div className="about-ack-content">感谢 GXDEr、aofjbr、庸俗的浪漫着、mozixun、deepin-superuser 的建议与反馈</div>
              </div>
              <div className="about-copyright">
                Core Design & Logic by buyike (TypeVault), 2026
              </div>
              <div className="about-links">
                <span className="about-link" onClick={() => openUrl("https://gitee.com/buyike/typevault")}>Gitee</span>
                <span className="link-sep">|</span>
                <span className="about-link" onClick={() => openUrl("https://gitcode.com/buyike/TypeVault")}>GitCode</span>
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
              <button className="help-close" onClick={() => setShowPermDialog(false)}><CloseIcon /></button>
            </div>
            <div className="help-divider"></div>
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
                  {/* 第一步：关闭安全软件 */}
                  <div className="step-item">
                    <span className={`step-num ${step2Done ? 'done' : ''}`}>1</span>
                    <div className="step-content">
                      <strong>关闭安全软件（如有）</strong>
                      <div className="step-desc">
                        磐石防护、360、火绒等安全软件可能阻止字体操作。<br/>
                        如有此类软件，请先关闭或暂停，然后点击"已关闭"继续。<br/>
                        如果没有安全软件，直接点击"跳过"。
                      </div>
                      <div className="step-btns">
                        <button 
                          className={`step-btn ${step2Done ? 'done' : ''}`} 
                          onClick={handleStep2Done}
                          disabled={step2Done}
                        >
                          {step2Done ? '已完成' : '已关闭'}
                        </button>
                        {!step2Done && (
                          <button className="step-btn" onClick={handleStep2Done}>
                            跳过
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  
                  {/* 第二步：获取管理员权限 */}
                  <div className="step-item">
                    <span className={`step-num ${step1Done ? 'done' : ''}`}>2</span>
                    <div className="step-content">
                      <strong>获取管理员权限</strong>
                      <div className="step-desc">
                        {!step2Done && '请先完成第一步。'}
                        {step2Done && hasPermission === null && '点击右侧按钮检测当前权限状态。'}
                        {step2Done && hasPermission === true && '✓ 权限检测通过，可以操作系统字体。'}
                        {step2Done && hasPermission === false && '当前权限不足，点击"获取权限"按钮，系统将弹出授权对话框。'}
                      </div>
                      <div className="step-btns">
                        {step2Done && hasPermission === null && (
                          <button className="step-btn" onClick={handleCheckPermission}>
                            检测权限
                          </button>
                        )}
                        {step2Done && hasPermission === true && (
                          <button className="step-btn done" disabled>
                            检测通过
                          </button>
                        )}
                        {step2Done && hasPermission === false && (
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
                </div>
              </div>
              <div className="perm-actions">
                <button className="perm-btn cancel" onClick={() => setShowPermDialog(false)}>取消</button>
                <button 
                  className="perm-btn confirm" 
                  onClick={() => handleProceedToSelect(pendingPaths)}
                  disabled={!step2Done}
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
              <button className="help-close" onClick={() => setShowFontSelectDialog(false)}><CloseIcon /></button>
            </div>
            <div className="help-divider"></div>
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
              <button className="help-close" onClick={() => setShowResultDialog(false)}><CloseIcon /></button>
            </div>
            <div className="help-divider"></div>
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
              <button className="help-close" onClick={() => setShowLangDialog(false)}><CloseIcon /></button>
            </div>
            <div className="help-divider"></div>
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
      {(showTagDialog || taggingFont) && (
        <div className="import-overlay" onClick={() => { setShowTagDialog(false); setTaggingFont(null) }}>
          <div className="tag-dialog" onClick={e => e.stopPropagation()}>
            <div className="help-header">
              <span className="help-title">{taggingFont ? '选择标签' : '标签管理'}</span>
              <button className="help-close" onClick={() => { setShowTagDialog(false); setTaggingFont(null) }}><CloseIcon /></button>
            </div>
            <div className="help-divider"></div>
            <div className="tag-dialog-content">
              {taggingFont && (
                <div className="tag-font-info" style={{ marginBottom: 12, fontSize: 13 }}>
                  字体：{taggingFont.family}
                </div>
              )}
              {/* 添加新标签 - 放在上面 */}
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
              {/* 已有标签列表 - 放在下面 */}
              {tags.length === 0 ? (
                <div className="tag-empty" style={{ textAlign: 'center', padding: '20px 0' }}>
                  暂无标签，请先创建标签
                </div>
              ) : (
                <div className="tag-list">
                  {tags.map((tag, index) => {
                    // 批量模式：检查是否所有选中字体都有此标签
                    const isBatchMode = taggingFont?.path === '__batch__'
                    let hasTag = false
                    if (isBatchMode) {
                      // 批量模式：显示已选中字体中有此标签的数量
                      const countWithTag = Array.from(selectedFonts).filter(path => 
                        (fontTags[path] || []).includes(tag)
                      ).length
                      hasTag = countWithTag > 0
                    } else if (taggingFont) {
                      hasTag = (fontTags[taggingFont.path] || []).includes(tag)
                    }
                    return (
                      <div 
                        key={index} 
                        className={`tag-list-item ${taggingFont ? 'selectable' : ''}`}
                        onClick={() => {
                          // 正在编辑时不响应选择
                          if (editingTag !== null) return
                          if (isBatchMode) {
                            // 批量模式：给所有选中字体添加/移除标签
                            const newFontTags = { ...fontTags }
                            selectedFonts.forEach(path => {
                              const currentTags = newFontTags[path] || []
                              if (hasTag) {
                                newFontTags[path] = currentTags.filter(t => t !== tag)
                              } else {
                                newFontTags[path] = [...currentTags, tag]
                              }
                            })
                            setFontTags(newFontTags)
                          } else if (taggingFont) {
                            if (hasTag) {
                              removeTagFromFont(taggingFont.path, tag)
                            } else {
                              addTagToFont(taggingFont.path, tag)
                            }
                          }
                        }}
                        onContextMenu={!taggingFont ? (e) => {
                          e.preventDefault()
                          setContextMenuTag(index)
                          const pos = calculateMenuPosition(e.clientX, e.clientY)
                          setContextMenuPos(pos)
                        } : undefined}
                        onDoubleClick={() => handleTagDoubleClick(index)}
                        style={taggingFont ? { cursor: 'pointer' } : {}}
                      >
                        {taggingFont && editingTag !== index && (
                          <span className={`tag-check-icon ${hasTag ? 'checked' : ''}`} style={{ marginRight: 8 }}>
                            {hasTag ? '✓' : '○'}
                          </span>
                        )}
                        {editingTag === index ? (
                          <input
                            type="text"
                            className="tag-edit-input"
                            value={editValue}
                            onChange={(e) => setEditValue(e.currentTarget.value)}
                            onBlur={() => handleTagBlur(index)}
                            onKeyDown={(e) => handleTagKeyDown(e, index)}
                            autoFocus
                          />
                        ) : (
                          <span>{tag}</span>
                        )}
                        {!taggingFont && editingTag !== index && (
                          <button 
                            className="tag-delete-btn"
                            onClick={(e) => { e.stopPropagation(); handleDeleteTag(index) }}
                          >×</button>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
              {/* 确认按钮 - 放在最下面 */}
              {taggingFont && (
                <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button 
                    className="tag-add-btn primary"
                    onClick={() => {
                      // 完成打标签
                      if (taggingFont?.path === '__batch__') {
                        setBatchMode(false)
                        setBatchAction(null)
                        setSelectedFonts(new Set())
                      }
                      setTaggingFont(null)
                    }}
                  >
                    确定
                  </button>
                </div>
              )}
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

      {/* 对比面板右键菜单 */}
      {compareContextMenu !== null && (
        <div 
          className="context-menu-overlay" 
          onClick={() => setCompareContextMenu(null)}
        >
          <div 
            className="context-menu" 
            style={{ left: compareContextMenu.x, top: compareContextMenu.y }}
            onClick={e => e.stopPropagation()}
          >
            <div 
              className="context-menu-item" 
              style={{ opacity: compareContextMenu.index === 0 ? 0.4 : 1, pointerEvents: compareContextMenu.index === 0 ? 'none' : 'auto' }}
              onClick={() => moveCompareFont(compareContextMenu.index, 'up')}
            >
              上移
            </div>
            <div 
              className="context-menu-item" 
              style={{ opacity: compareContextMenu.index === compareFonts.length - 1 ? 0.4 : 1, pointerEvents: compareContextMenu.index === compareFonts.length - 1 ? 'none' : 'auto' }}
              onClick={() => moveCompareFont(compareContextMenu.index, 'down')}
            >
              下移
            </div>
            <div className="context-menu-divider"></div>
            <div 
              className="context-menu-item danger" 
              onClick={() => {
                setCompareFonts(prev => prev.filter((_, i) => i !== compareContextMenu.index))
                setCompareContextMenu(null)
              }}
            >
              移除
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
              <button className="help-close" onClick={() => setShowFavoriteDialog(false)}><CloseIcon /></button>
            </div>
            <div className="help-divider"></div>
            <div className="help-content">
              {(() => {
                // 收藏的字体文件列表
                const favFonts = fonts.filter(f => {
                  const key = f.preferred_family || f.family
                  return favoriteFonts.has(key)
                })
                // 去重后的字体家族列表（用于显示数量）
                const uniqueFamilies = new Set(favFonts.map(f => f.preferred_family || f.family))
                return (
                  <>
                    <div className="favorite-count">当前收藏 {uniqueFamilies.size} 个字体（{favFonts.length}个字重）</div>
                    {favoriteFonts.size === 0 ? (
                      <div className="empty-hint">暂无收藏的字体<br/>在字体卡片上点击收藏图标添加</div>
                    ) : (
                      <div className="favorite-category-list">
                        {(() => {
                          const categories = fontCategories.filter(cat => 
                            favFonts.some(f => getFontCategory(f) === cat)
                          )
                          return categories.map(cat => {
                            const catFonts = favFonts.filter(f => getFontCategory(f) === cat)
                            // 去重后的字体家族数量
                            const catFamilies = new Set(catFonts.map(f => f.preferred_family || f.family))
                            return (
                              <div key={cat} className="favorite-category-item">
                                <div 
                                  className="favorite-category-header"
                                  onClick={() => {
                                    const el = document.getElementById(`fav-detail-${cat}`)
                                    if (el) el.classList.toggle('expanded')
                                  }}
                                >
                                  <span className="favorite-category-name">{cat}</span>
                                  <span className="favorite-category-count">{catFamilies.size}个</span>
                                  <span className="favorite-category-arrow">›</span>
                                </div>
                                <div id={`fav-detail-${cat}`} className="favorite-category-detail">
                                  {Array.from(catFamilies).map((family, idx) => (
                                    <div key={idx} className="favorite-font-item">
                                      <span className="favorite-font-name">{family}</span>
                                      <button 
                                        className="favorite-remove-btn"
                                        onClick={() => {
                                          const newFavorites = new Set(favoriteFonts)
                                          newFavorites.delete(family)
                                          setFavoriteFonts(newFavorites)
                                        }}
                                      >取消</button>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )
                          })
                        })()}
                      </div>
                    )}
                  </>
                )
              })()}
              <div className="perm-actions">
                <button className="action-btn" style={{ width: 'auto', padding: '0 20px', borderRadius: '8px', border: '1px solid rgba(0,0,0,0.06)' }} onClick={() => setShowFavoriteDialog(false)}>
                  保存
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

      {/* 首次启动免责声明弹窗 */}
      {!disclaimerAgreed && (
        <div className="disclaimer-overlay">
          <div className="disclaimer-dialog">
            <div className="disclaimer-header">
              <span className="disclaimer-title">⚠️ 免责声明</span>
            </div>
            <div className="disclaimer-content">
              <p><strong>系统级风险：</strong>本工具涉及系统级字体文件操作，不当使用可能导致系统界面字体丢失、乱码或应用程序显示异常。</p>
              <p><strong>按原样提供：</strong>软件按"原样"(AS-IS) 提供，不提供任何形式的担保。</p>
              <p><strong>责任自负：</strong>操作前请自行备份重要数据，因使用本软件导致的任何损失，开发者不承担责任。</p>
              <p><strong>备份机制：</strong>内置自动备份功能，但不能保证100%恢复成功，建议保留系统级完整备份。</p>
              <p className="disclaimer-note">本软件完全免费，任何收费行为均为第三方冒充，请勿上当。</p>
            </div>
            <div className="disclaimer-footer">
              <button 
                className="disclaimer-btn agree"
                onClick={() => {
                  setDisclaimerAgreed(true)
                  localStorage.setItem('typevault_disclaimerAgreed', 'true')
                }}
              >
                同意并继续
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App

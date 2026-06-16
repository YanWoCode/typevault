/**
 * Copyright (c) 2026 buyike (TypeVault)
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { open } from '@tauri-apps/plugin-dialog'
import { invoke } from '@tauri-apps/api/core'
import logoIcon from './icons/logo.svg'

// 导入重构后的模块
import {
  fontCategories,
  getFontCategory,
  getLicenseStatus,
  filterFontsByScript, processFonts, translateWeight
} from './utils/fontUtils'
import type { FontInfo, PlatformCapabilities } from './types/font'
import { CloseIcon } from './components/ui/Icons'
import {
  CardContextMenu,
  TagContextMenu,
  PrimaryContextMenu,
  DisclaimerDialog,
  LanguageDialog
} from './components'
import { useWebKitDragFix } from './hooks/useWebKitDragFix'
import { useTheme, useClickOutside, useLicenseSettings } from './hooks'
import { useCompare } from './hooks/useCompare'
import { showHelpWindow, showAboutWindow, showStatsWindow, showSettingsWindow, showCompareWindow, showFontDetailWindow, sendPopupData, listenToMain } from './utils/popup'
import { getCurrentWindowSafe, setCurrentWindowSize } from './utils/tauriWindow'
import { copyText } from './utils/clipboard'

// 导入重构后的组件
import TopBar from './components/TopBar/TopBar'
import PreviewSizeControl from './components/common/PreviewSizeControl'
import FilterBar from './components/FilterBar/FilterBar'
import FontList from './components/FontList/FontList'

const appWindow = getCurrentWindowSafe()

// 窗口尺寸常量
const WINDOW_SIZES = {
  normal: { width: 630, height: 690 },
  min: { width: 290, height: 648 }
}

function App() {
  // WebKitGTK 拖拽修复
  useWebKitDragFix()
  
  // 最小模式 - 窗口宽度 < 575px 时自动激活
  const [minMode, setMinMode] = useState(false)
  // 侧栏栏目固定顺序
  const MIN_SIDEBAR_ORDER = ['系统', '用户', '收藏', '标签', '全部']
  const [minSidebarItems, setMinSidebarItems] = useState<string[]>(() => {
    const saved = localStorage.getItem('typevault_minSidebarItems')
    if (saved) {
      const items = JSON.parse(saved)
      // 按固定顺序排序
      return MIN_SIDEBAR_ORDER.filter(item => items.includes(item))
    }
    return ['系统', '用户', '收藏', '标签']
  })
  
  // 监听窗口宽度变化 - 小于530px进入最小模式
  useEffect(() => {
    const checkWidth = () => {
      const width = window.innerWidth
      setMinMode(width < 530)
    }
    checkWidth()
    window.addEventListener('resize', checkWidth)
    return () => window.removeEventListener('resize', checkWidth)
  }, [])
  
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
  
  // 选择状态
  const [selectedType, setSelectedType] = useState<'primary' | 'secondary'>('primary')
  const [selectedPrimary, setSelectedPrimary] = useState<string>('全部')
  const [selectedSecondary, setSelectedSecondary] = useState<string>('') // 语种选择
  const [selectedSource, setSelectedSource] = useState<string>('') // 来源选择（系统/用户）
  
  // 侧边栏名称提示
  const [navTooltip, setNavTooltip] = useState<{text: string, y: number} | null>(null)
  
  // 搜索和字族
  // 搜索防抖
  const [searchTerm, setSearchTerm] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  
  // 从localStorage加载设置
  const [familyMode, setFamilyMode] = useState(() => {
    const saved = localStorage.getItem('typevault_familyMode')
    return saved !== null ? saved === 'true' : true
  })
  
  // 卡片显示选项
  interface CardDisplayOptions {
    showName: boolean      // 字体名称
    showWeight: boolean    // 字重
    showLicense: boolean   // 授权
    showScript: boolean    // 语种
    showSource: boolean    // 来源
    showCopy: boolean      // 复制按钮
    showFavorite: boolean  // 收藏按钮
    showCompare: boolean   // 对比按钮
    showTag: boolean       // 标签按钮
    showDisable: boolean   // 禁用按钮
    showDelete: boolean    // 删除按钮
  }

  // 默认显示选项
  const defaultDisplayOptions: CardDisplayOptions = {
    showName: true,
    showWeight: true,
    showLicense: true,
    showScript: false,
    showSource: false,
    showCopy: false,
    showFavorite: true,
    showCompare: true,
    showTag: true,
    showDisable: false,
    showDelete: false,
  }
  
  const [cardDisplayOptions, setCardDisplayOptions] = useState<CardDisplayOptions>(() => {
    const saved = localStorage.getItem('typevault_cardDisplayOptions')
    if (saved) {
      try {
        return JSON.parse(saved)
      } catch {
        return defaultDisplayOptions
      }
    }
    localStorage.setItem('typevault_cardDisplayOptions', JSON.stringify(defaultDisplayOptions))
    return defaultDisplayOptions
  })
  
  // 底部状态栏显示设置
  const [showTotalSize, setShowTotalSize] = useState(() => {
    return localStorage.getItem('typevault_showTotalSize') === 'true'
  })
  const [showCurrentFontSize, setShowCurrentFontSize] = useState(() => {
    return localStorage.getItem('typevault_showCurrentFontSize') === 'true'
  })
  
  // 主窗口预览设置（卡片区域）- 必须在 useEffect 之前定义
  const defaultPreviewText = 'HOT SALE 50% OFF\nNEW ARRIVAL | FREE SHIPPING\nJUALAN HEBAT\nHarga Istimewa | Penghantaran Percuma\nAa Bb Cc 1234567890'
  const [previewText, setPreviewText] = useState(() => {
    return localStorage.getItem('typevault_previewText') || defaultPreviewText
  })
  const [fontSize, setFontSize] = useState(() => {
    const saved = localStorage.getItem('typevault_fontSize')
    return saved ? parseInt(saved, 10) : 48
  })
  
  // 对比面板预览设置（独立状态）
  const [comparePreviewText, setComparePreviewText] = useState(() => {
    return localStorage.getItem('typevault_comparePreviewText') || defaultPreviewText
  })
  const [compareFontSize, setCompareFontSize] = useState(() => {
    const saved = localStorage.getItem('typevault_compareFontSize')
    return saved ? parseInt(saved, 10) : 28
  })
  
  // 删除功能开关
  const [deleteEnabled, setDeleteEnabled] = useState(() => {
    return localStorage.getItem('typevault_deleteEnabled') === 'true'
  })

  // 属性栏显示开关
  const [_showPropertyBar, setShowPropertyBar] = useState(() => {
    return localStorage.getItem('typevault_showPropertyBar') === 'true'
  })

  // 筛选栏显示开关
  const [showFilterBar, setShowFilterBar] = useState(() => {
    return localStorage.getItem('typevault_showFilterBar') !== 'false' // 默认显示
  })

  // 监听来自设置窗口的设置变更
  useEffect(() => {
    const unlisten = listenToMain<{ type: string; option?: string; value: unknown }>(
      'settings-change',
      (data) => {
        if (data.type === 'cardDisplayOption' && data.option) {
          setCardDisplayOptions(prev => {
            const newOptions = { ...prev, [data.option!]: data.value as boolean }
            localStorage.setItem('typevault_cardDisplayOptions', JSON.stringify(newOptions))
            return newOptions
          })
        } else if (data.type === 'previewText') {
          const newText = data.value as string
          setPreviewText(newText)
          localStorage.setItem('typevault_previewText', newText)
        } else if (data.type === 'fontSize') {
          const newSize = data.value as number
          setFontSize(newSize)
          localStorage.setItem('typevault_fontSize', String(newSize))
        } else if (data.type === 'showTotalSize') {
          const newValue = data.value as boolean
          setShowTotalSize(newValue)
          localStorage.setItem('typevault_showTotalSize', String(newValue))
        } else if (data.type === 'showCurrentFontSize') {
          const newValue = data.value as boolean
          setShowCurrentFontSize(newValue)
          localStorage.setItem('typevault_showCurrentFontSize', String(newValue))
        } else if (data.type === 'deleteEnabled') {
          const newValue = data.value as boolean
          setDeleteEnabled(newValue)
          localStorage.setItem('typevault_deleteEnabled', String(newValue))
        } else if (data.type === 'minSidebarItems') {
          const newItems = data.value as string[]
          // 按固定顺序排序
          const sortedItems = MIN_SIDEBAR_ORDER.filter(item => newItems.includes(item))
          setMinSidebarItems(sortedItems)
          localStorage.setItem('typevault_minSidebarItems', JSON.stringify(sortedItems))
        } else if (data.type === 'showPropertyBar') {
          const newValue = data.value as boolean
          setShowPropertyBar(newValue)
          localStorage.setItem('typevault_showPropertyBar', String(newValue))
        } else if (data.type === 'showFilterBar') {
          const newValue = data.value as boolean
          setShowFilterBar(newValue)
          localStorage.setItem('typevault_showFilterBar', String(newValue))
        } else if (data.type === 'oneClickAction') {
          const action = data.value as 'disable' | 'delete'
          if (action === 'disable') {
            // 一键禁用：直接执行，不需要选择界面
            handleOneClickDisable()
          } else {
            // 一键删除：针对已禁用的字体
            handleOneClickDelete()
          }
        }
      }
    )
    return () => { unlisten.then(fn => fn()) }
  }, [])
  
  // 深色模式（使用 useTheme hook）
  const { darkMode, toggleDarkMode } = useTheme()
  
  // 版权设置（用户手动设置）
  const { licenseSettings, setLicense } = useLicenseSettings()
  
  // 窗口置顶 - 默认不置顶
  const [alwaysOnTop, setAlwaysOnTop] = useState(() => {
    const saved = localStorage.getItem('typevault_alwaysOnTop')
    return saved !== null ? saved === 'true' : false
  })
  
  // 切换置顶状态
  const toggleAlwaysOnTop = async () => {
    const newState = !alwaysOnTop
    setAlwaysOnTop(newState)
    localStorage.setItem('typevault_alwaysOnTop', String(newState))
    await appWindow.setAlwaysOnTop(newState)
    // 同步更新所有弹窗的置顶状态
    await invoke('set_all_popups_always_on_top', { alwaysOnTop: newState })
  }

  // 初始化置顶状态
  useEffect(() => {
    appWindow.setAlwaysOnTop(alwaysOnTop)
  }, [alwaysOnTop])
  
  // 缓存是否存在（用于判断是否是首次安装/重新安装）
  const [_hasCache, setHasCache] = useState<boolean | null>(null) // null = 未检测, true = 有缓存, false = 无缓存
  
  // 当前版本号
  const CURRENT_VERSION = '0.9.0'
  
  // 清除所有 localStorage 数据（首次运行时调用）
  const clearAllLocalStorage = () => {
    const keysToRemove: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && (key.startsWith('typevault_') || key.startsWith('glyphbox_'))) {
        keysToRemove.push(key)
      }
    }
    keysToRemove.forEach(key => {
      localStorage.removeItem(key)
      console.log(`已清除数据: ${key}`)
    })
    return keysToRemove.length
  }
  
  // 免责声明同意状态：通过后端检测是否是首次运行（重装后第一次运行）
  // null 表示正在检测，true 表示已同意，false 表示需要显示免责声明
  const [disclaimerAgreed, setDisclaimerAgreed] = useState<boolean | null>(null)
  
  // 检测是否是首次运行
  useEffect(() => {
    // 调用后端检测是否是首次运行
    invoke<boolean>('check_first_run')
      .then(isFirstRun => {
        if (isFirstRun) {
          // 首次运行（重装后），清除所有旧数据
          const clearedCount = clearAllLocalStorage()
          console.log(`首次运行，已清除 ${clearedCount} 条旧数据`)
          // 显示免责声明弹窗让用户确认
          setDisclaimerAgreed(false)
        } else {
          // 不是首次运行，检查是否已同意免责声明
          const savedVersion = localStorage.getItem('typevault_disclaimerVersion')
          setDisclaimerAgreed(savedVersion === CURRENT_VERSION)
        }
      })
      .catch(err => {
        console.error('检测首次运行失败:', err)
        // 出错时，默认显示免责声明
        setDisclaimerAgreed(false)
      })
  }, [])
  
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
    localStorage.setItem('typevault_comparePreviewText', comparePreviewText)
  }, [comparePreviewText])
  
  useEffect(() => {
    localStorage.setItem('typevault_compareFontSize', String(compareFontSize))
  }, [compareFontSize])
  
  // 字重下拉菜单
  const [weightDropdownFont, setWeightDropdownFont] = useState<string | null>(null)
  const [weightDropdownUp, setWeightDropdownUp] = useState(false)
  const [selectedWeightIndex, setSelectedWeightIndex] = useState<Record<string, number>>({})
  
  // 授权状态下拉菜单
  const [licenseDropdownOpen, setLicenseDropdownOpen] = useState(false)
  const licenseSelectRef = useRef<HTMLDivElement>(null)
  const licenseDropdownRef = useRef<HTMLDivElement>(null)

  // 已禁用弹出面板
  const disabledBtnRef = useRef<HTMLDivElement>(null)
  const [disabledPopupPos, setDisabledPopupPos] = useState({ top: 0, left: 0 })

  // 更新已禁用弹出面板位置
  const updateDisabledPopupPos = () => {
    if (disabledBtnRef.current) {
      const rect = disabledBtnRef.current.getBoundingClientRect()
      // 弹出面板高度约 44px，留 12px 间距
      setDisabledPopupPos({
        top: rect.top - 56, // 44(面板高度) + 12(间距)
        left: rect.left - 50 // 左对齐按钮后左移50px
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
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; font: FontInfo; familyKey: string } | null>(null)
  
  // 排序设置：'pinyin' | 'alphabet'
  const [sortMode] = useState<'pinyin' | 'alphabet'>('pinyin')
  
  // 已选中的字体（用于禁用字体列表）
  const [selectedFonts, setSelectedFonts] = useState<Set<string>>(new Set())
  
  // 单选卡片
  const [selectedCard, setSelectedCard] = useState<string | null>(null)
  
  // 单选卡片切换
  const handleSelectCard = useCallback((familyKey: string) => {
    setSelectedCard(prev => prev === familyKey ? null : familyKey)
  }, [])
  
  // 一级栏目右键菜单
  const [showPrimaryMenu, setShowPrimaryMenu] = useState(false)
  const [primaryMenuPos, setPrimaryMenuPos] = useState({ x: 0, y: 0 })
  const [primaryMenuType, setPrimaryMenuType] = useState<string>('')
  
  // 收藏管理对话框
  const [showFavoriteDialog, setShowFavoriteDialog] = useState(false)
  
  // 字体数据
  const [fonts, setFonts] = useState<FontInfo[]>([])
  const [isLoading, setIsLoading] = useState(false)
  
  // 平台能力探测（替代硬编码的 isWindows 判断）
  const [capabilities, setCapabilities] = useState<PlatformCapabilities | null>(null)
  
  // 获取平台能力
  useEffect(() => {
    invoke<PlatformCapabilities>('get_platform_capabilities')
      .then(setCapabilities)
      .catch(console.error)
  }, [])
  
  // 兼容：从 capabilities 推导 isWindows（逐步移除硬编码判断）
  const _isWindows = capabilities?.platform_name.includes('Windows') ?? false
  
  // 已禁用的字体信息
  interface DisabledFontInfo {
    family: string
    family_zh: string | null
    style: string
    path: string
    file_name?: string
  }
  const [disabledFonts, setDisabledFonts] = useState<DisabledFontInfo[]>([])
  const [disabledSearchTerm, setDisabledSearchTerm] = useState('')  // 已禁用字体搜索
  const [showDisabledOnly, setShowDisabledOnly] = useState(false)  // 显示禁用字体列表
  const [protectedSearchTerm, setProtectedSearchTerm] = useState('')  // 已保护字体搜索
  const [showProtectedOnly, setShowProtectedOnly] = useState(false)  // 显示保护字体列表

  // 收藏字体（familyKey集合）
  const [favoriteFonts, setFavoriteFonts] = useState<Set<string>>(() => {
    const saved = localStorage.getItem('typevault_favorites')
    return saved ? new Set(JSON.parse(saved)) : new Set()
  })
  
  // 保护字体（familyKey集合）- 防止误删
  const [protectedFonts, setProtectedFonts] = useState<Set<string>>(() => {
    const saved = localStorage.getItem('typevault_protectedFonts')
    return saved ? new Set(JSON.parse(saved)) : new Set()
  })
  
  // 对比功能（使用 useCompare hook）
  const {
    compareFonts,
    setCompareFonts,
    toggleCompare,
    clearCompare,
    removeFromCompareByIndex,
  } = useCompare()

  // 对比窗口是否打开
  const [compareWindowOpen, setCompareWindowOpen] = useState(false)

  // 打开对比窗口
  const handleOpenCompareWindow = useCallback(async () => {
    if (compareFonts.length === 0) return
    await showCompareWindow({
      fonts: compareFonts,
      previewText: comparePreviewText,
      fontSize: compareFontSize
    })
    setCompareWindowOpen(true)
  }, [compareFonts, comparePreviewText, compareFontSize])

  // 切换对比状态（带自动打开窗口）
  const handleToggleCompare = useCallback(async (font: any) => {
    const wasEmpty = compareFonts.length === 0
    const existingPath = compareFonts.find(f => f.path === font.path)

    if (wasEmpty && !existingPath) {
      // 添加第一个字体时自动打开窗口
      const variants = font.variants
      const compareFont = {
        path: font.path,
        family: font.family,
        family_zh: font.family_zh,
        style: font.style,
        weight: font.weight,
        is_italic: font.is_italic,
        variants: variants ? variants.map((v: FontInfo) => ({
          path: v.path,
          family: v.family,
          family_zh: v.family_zh,
          style: v.style,
          weight: v.weight,
          is_italic: v.is_italic,
        })) : undefined
      }
      const newFonts = [compareFont]
      setCompareFonts(newFonts)
      await showCompareWindow({
        fonts: newFonts,
        previewText: comparePreviewText,
        fontSize: compareFontSize
      })
      setCompareWindowOpen(true)
    } else {
      // 使用原来的 toggleCompare
      toggleCompare(font)
    }
  }, [compareFonts, setCompareFonts, toggleCompare, comparePreviewText, compareFontSize])

  // 同步对比数据到窗口
  useEffect(() => {
    if (compareWindowOpen && compareFonts.length > 0) {
      sendPopupData('popup-compare', {
        fonts: compareFonts,
        previewText: comparePreviewText,
        fontSize: compareFontSize
      })
    }
  }, [compareFonts, comparePreviewText, compareFontSize, compareWindowOpen])

  // 监听来自对比窗口的事件
  useEffect(() => {
    const unlistenPreview = listenToMain<{ previewText?: string; fontSize?: number }>(
      'compare-preview-change',
      (data) => {
        if (data.previewText !== undefined) {
          setComparePreviewText(data.previewText)
        }
        if (data.fontSize !== undefined) {
          setCompareFontSize(data.fontSize)
        }
      }
    )

    const unlistenRemove = listenToMain<{ index: number }>(
      'compare-remove',
      async (data) => {
        const newLength = compareFonts.length - 1
        if (newLength <= 0) {
          // 移除最后一个字体时关闭窗口并清空列表
          clearCompare()
          setCompareWindowOpen(false)
          // 通知对比窗口关闭
          await invoke('close_popup_window', { label: 'popup-compare' })
        } else {
          removeFromCompareByIndex(data.index)
        }
      }
    )

    const unlistenClear = listenToMain<void>(
      'compare-clear',
      () => {
        clearCompare()
        setCompareWindowOpen(false)
      }
    )

    return () => {
      unlistenPreview.then(fn => fn())
      unlistenRemove.then(fn => fn())
      unlistenClear.then(fn => fn())
    }
  }, [removeFromCompareByIndex, clearCompare, compareFonts.length])
  
  // 保存收藏到localStorage
  useEffect(() => {
    localStorage.setItem('typevault_favorites', JSON.stringify([...favoriteFonts]))
  }, [favoriteFonts])
  
  // 保存保护字体到localStorage
  useEffect(() => {
    localStorage.setItem('typevault_protectedFonts', JSON.stringify([...protectedFonts]))
  }, [protectedFonts])
  
  // 切换保护状态
  const toggleProtect = (familyKey: string, font?: { preferred_family?: string | null; family?: string }) => {
    setProtectedFonts(prev => {
      const newSet = new Set(prev)
      const preferredFamily = font?.preferred_family ?? null
      const actualKey = preferredFamily || font?.family || familyKey
      
      // 检查是否已保护
      const isProtected = newSet.has(actualKey) || newSet.has(familyKey) || (font?.family && newSet.has(font.family))
      
      if (isProtected) {
        // 取消保护
        newSet.delete(actualKey)
        newSet.delete(familyKey)
        if (font?.family) newSet.delete(font.family)
        if (preferredFamily && preferredFamily !== actualKey) newSet.delete(preferredFamily)
      } else {
        // 添加保护
        newSet.add(actualKey)
        if (font?.family && font.family !== actualKey) {
          newSet.add(font.family)
        }
      }
      return newSet
    })
  }

  // 检查字体是否被保护
  const isFontProtected = (font: { preferred_family?: string | null; family: string }): boolean => {
    const preferredFamily = font.preferred_family
    const family = font.family
    return protectedFonts.has(preferredFamily || family) ||
           !!(preferredFamily && protectedFonts.has(preferredFamily)) ||
           !!(family && protectedFonts.has(family))
  }
  
  // 保存标签到localStorage
  useEffect(() => {
    localStorage.setItem('typevault_tags', JSON.stringify(tags))
  }, [tags])
  
  // 保存字体标签映射到localStorage
  useEffect(() => {
    localStorage.setItem('typevault_fontTags', JSON.stringify(fontTags))
  }, [fontTags])
  
  // 切换收藏状态
  const toggleFavorite = (familyKey: string, font?: { preferred_family?: string | null; family?: string }) => {
    setFavoriteFonts(prev => {
      const newSet = new Set(prev)
      // 使用 ?? 确保空字符串也能正确判断，与 FontList 中 familyKey 计算逻辑一致
      const preferredFamily = font?.preferred_family ?? null
      const actualKey = preferredFamily || font?.family || familyKey
      
      // 检查是否已收藏（同时检查 family 作为备用）
      const isFav = newSet.has(actualKey) || newSet.has(familyKey) || (font?.family && newSet.has(font.family))
      
      if (isFav) {
        // 取消收藏：删除所有可能的 key
        newSet.delete(actualKey)
        newSet.delete(familyKey)
        if (font?.family) newSet.delete(font.family)
        if (preferredFamily && preferredFamily !== actualKey) newSet.delete(preferredFamily)
      } else {
        // 添加收藏：同时添加 preferred_family 和 family 作为备用检查
        newSet.add(actualKey)
        if (font?.family && font.family !== actualKey) {
          newSet.add(font.family)
        }
      }
      // 返回全新的 Set 确保引用变化，触发 React 重新渲染
      return new Set(newSet)
    })
  }
  
  // 扫描状态
  const [, setIsScanning] = useState(false)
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
    byCoreType?: Array<{ name: string; type: string; count: number }>;  // 核心字体分类
  } | null>(() => {
    const saved = localStorage.getItem('typevault_scanReport')
    return saved ? JSON.parse(saved) : null
  })
  const [_duplicateReport, setDuplicateReport] = useState<{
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
  
  // 初始化时检查缓存并加载数据
  useEffect(() => {
    // 加载已禁用的字体列表
    loadDisabledFonts()
    
    // 先检查缓存是否存在
    invoke<boolean>('has_font_cache')
      .then(exists => {
        setHasCache(exists)
        if (exists) {
          // 有缓存，直接加载缓存数据
          invoke<{ fonts: FontInfo[]; count: number }>('load_cached_fonts')
            .then(result => {
              if (result.fonts && result.fonts.length > 0) {
                setFonts(result.fonts)
              }
            })
            .catch(() => {
              // 加载失败，忽略
            })
        }
        // 无缓存时，不加载字体，等待免责声明后引导扫描
      })
      .catch(() => {
        setHasCache(false)
      })
  }, [])
  
  // 权限相关状态
  const [permAction, _setPermAction] = useState<'disable' | 'delete'>('disable')

  // 字体选择对话框
  const [showFontSelectDialog, setShowFontSelectDialog] = useState(false)
  const [disableableFonts, setDisableableFonts] = useState<FontInfo[]>([]) // 可禁用的字体列表
  const [selectedFontPaths, setSelectedFontPaths] = useState<Set<string>>(new Set()) // 选中的字体路径
  const [isDisabling, setIsDisabling] = useState(false) // 是否正在执行禁用
  
  // 操作结果对话框
  const [showResultDialog, setShowResultDialog] = useState(false)
  const [disableResult, setDisableResult] = useState<{ success: boolean; message: string } | null>(null)
  
  // 禁用确认对话框
  const [showDisableConfirm, setShowDisableConfirm] = useState(false)
  const [pendingDisablePath, setPendingDisablePath] = useState<string | null>(null)
  const [pendingDisableFont, setPendingDisableFont] = useState<FontInfo | null>(null)
  
  // 删除确认对话框
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [pendingDeletePath, setPendingDeletePath] = useState<string | null>(null)
  const [pendingDeleteFont, setPendingDeleteFont] = useState<FontInfo | null>(null)
  
  // 保护字体删除警告
  const [showProtectedWarning, setShowProtectedWarning] = useState(false)
  const [protectedDeleteFont, setProtectedDeleteFont] = useState<FontInfo | null>(null)
  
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
  
  // 获取字体的主语言标签（中文）
  const getPrimaryScriptLabel = (scripts: string[]): string => {
    const key = getPrimaryScript(scripts)
    const scriptToLabel: Record<string, string> = {
      'Chinese': '中文', 'Japanese': '日文', 'Korean': '韩文',
      'Latin': '英文', 'Cyrillic': '俄语', 'Arabic': '阿拉伯',
      'Hebrew': '希伯来', 'Greek': '希腊', 'Thai': '泰文',
      'Tibetan': '藏文', 'Devanagari': '天城文', 'Other': '其他'
    }
    return scriptToLabel[key] || '其他'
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
  // 动态生成：中文固定第一位，其他按数量排序
  const availableScripts = (() => {
    const chineseOption = allScriptOptions.find(s => s.key === 'Chinese')
    const otherOptions = allScriptOptions.filter(s => s.key !== 'Chinese')

    // 检查中文是否有数量
    const chineseCount = fonts.filter(f => getPrimaryScript(f.scripts || []) === 'Chinese').length

    // 其他语言按数量排序
    const sortedOthers = otherOptions
      .filter(script => {
        const count = fonts.filter(f => getPrimaryScript(f.scripts || []) === script.key).length
        return count > 0
      })
      .sort((a, b) => {
        const countA = fonts.filter(f => getPrimaryScript(f.scripts || []) === a.key).length
        const countB = fonts.filter(f => getPrimaryScript(f.scripts || []) === b.key).length
        return countB - countA
      })

    // 中文有数量时放在第一位
    if (chineseOption && chineseCount > 0) {
      return [chineseOption, ...sortedOthers]
    }
    return sortedOthers
  })()
  
  const [selectedScripts, setSelectedScripts] = useState<string[]>(['Chinese', 'Latin'])
  
  // 标签管理对话框
  const [showTagDialog, setShowTagDialog] = useState(false)
  const [newTagName, setNewTagName] = useState('')
  const [taggingFont, setTaggingFont] = useState<FontInfo | null>(null) // 正在添加标签的字体
  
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
      const newFontTags = { ...prev, [fontPath]: currentTags.filter(t => t !== tagName) }
      
      // 清理空标签
      const usedTags = new Set<string>()
      Object.values(newFontTags).forEach(tags => {
        tags.forEach(tag => usedTags.add(tag))
      })
      const validTags = tags.filter(tag => usedTags.has(tag))
      if (validTags.length !== tags.length) {
        setTags(validTags)
        localStorage.setItem('typevault_tags', JSON.stringify(validTags))
      }
      
      return newFontTags
    })
  }
  
  // 清理空标签 - 关闭标签面板时调用
  const cleanupEmptyTags = () => {
    const usedTags = new Set<string>()
    Object.values(fontTags).forEach(tags => {
      tags.forEach(tag => usedTags.add(tag))
    })
    const validTags = tags.filter(tag => usedTags.has(tag))
    if (validTags.length !== tags.length) {
      setTags(validTags)
      localStorage.setItem('typevault_tags', JSON.stringify(validTags))
    }
  }
  
  // Tooltip 状态
  const [tooltip, setTooltip] = useState<{ text: string; x: number; y: number; placement?: 'anchor' | 'top-center'; id?: number } | null>(null)
  const tooltipToastIdRef = useRef(0)
  const tooltipToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  type TooltipAnchorRect = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom' | 'width' | 'height'>

  useEffect(() => {
    return () => {
      if (tooltipToastTimerRef.current) clearTimeout(tooltipToastTimerRef.current)
    }
  }, [])
  
  // 智能计算tooltip位置（优先上方，水平居中）
  const calculateTooltipPos = (elementRect: TooltipAnchorRect, text: string) => {
    const tooltipWidth = Math.min(text.length * 12 + 24, 400)  // 预估tooltip宽度，最大400
    const tooltipHeight = 28  // tooltip实际高度（padding 16px + font 12px）
    const gap = 8  // 与元素的间距
    
    // 水平居中
    let finalX = elementRect.left + (elementRect.width - tooltipWidth) / 2
    let finalY = elementRect.top - tooltipHeight - gap  // 默认在上方
    
    // 水平位置：如果右边超出屏幕，右对齐
    if (finalX + tooltipWidth > window.innerWidth - 10) {
      finalX = window.innerWidth - tooltipWidth - 10
    }
    // 如果左边超出屏幕，左对齐
    if (finalX < 10) {
      finalX = 10
    }
    
    // 垂直位置：如果上方空间不够，显示在下方
    if (elementRect.top - tooltipHeight - gap < 10) {
      finalY = elementRect.bottom + gap
    }
    
    return { x: finalX, y: finalY }
  }
  
  const handleMouseLeave = () => {
    setTooltip(prev => prev?.placement === 'top-center' ? prev : null)
  }

  const getTooltipAnchorRect = (e: React.MouseEvent): TooltipAnchorRect => {
    const target = e.currentTarget || e.target
    if (target instanceof Element) {
      return target.getBoundingClientRect()
    }

    return {
      left: e.clientX,
      right: e.clientX,
      top: e.clientY,
      bottom: e.clientY,
      width: 0,
      height: 0,
    }
  }
  
  // 统一 tooltip 显示函数
  const showTooltip = (e: React.MouseEvent, text: string) => {
    if (text === '已复制' || text === '复制失败') {
      if (tooltipToastTimerRef.current) clearTimeout(tooltipToastTimerRef.current)
      const id = tooltipToastIdRef.current + 1
      tooltipToastIdRef.current = id
      setTooltip({ text, x: 0, y: 0, placement: 'top-center', id })
      tooltipToastTimerRef.current = setTimeout(() => {
        setTooltip(prev => prev?.id === id ? null : prev)
      }, 1000)
      return
    }

    const rect = getTooltipAnchorRect(e)
    const pos = calculateTooltipPos(rect, text)
    setTooltip({ text, x: pos.x, y: pos.y, placement: 'anchor' })
  }
  
  // 标签 tooltip 显示函数
  const showTagTooltip = (e: React.MouseEvent, tags: string) => {
    const rect = getTooltipAnchorRect(e)
    const pos = calculateTooltipPos(rect, tags)
    setTooltip({ text: tags, x: pos.x, y: pos.y })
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
  const scanFonts = async (silent: boolean = false) => {
    // 显示扫描中提示
    setIsScanning(true)
    setScanReport(null)
    setDuplicateReport(null)
    setIsLoading(true)
    setIsImporting(false)
    
    try {
      const result = await invoke<{ 
        fonts: FontInfo[]; 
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
      const systemFontList = newFonts.filter((f: FontInfo) => f.is_system)
      const userFontList = newFonts.filter((f: FontInfo) => !f.is_system)
      const totalSize = newFonts.reduce((sum: number, f: FontInfo) => sum + (f.file_size || 0), 0)
      const systemSize = systemFontList.reduce((sum: number, f: FontInfo) => sum + (f.file_size || 0), 0)
      const userSize = userFontList.reduce((sum: number, f: FontInfo) => sum + (f.file_size || 0), 0)
      
      // 核心字体分类映射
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
      
      // 统计核心字体分类
      const coreTypeStats: Record<string, number> = {}
      newFonts.forEach((f: FontInfo) => {
        if (f.family.startsWith('国标')) {
          coreTypeStats['GB'] = (coreTypeStats['GB'] || 0) + 1
        } else if (f.core_type) {
          coreTypeStats[f.core_type] = (coreTypeStats[f.core_type] || 0) + 1
        }
      })
      
      const typeOrder = ['CJKSans', 'CJKSerif', 'GB', 'LatinSans', 'LatinMono', 'Symbols', 'Emoji', 'UIExtended', 'DejaVu', 'Liberation']
      const byCoreType = typeOrder
        .filter(type => coreTypeStats[type] > 0)
        .map(type => ({
          name: coreTypeLabels[type]?.name || type,
          type: coreTypeLabels[type]?.type || type,
          count: coreTypeStats[type]
        }))
      
      const report = {
        total: result.count || newFonts.length,
        totalSize,
        system: systemFontList.length,
        systemSize,
        user: userFontList.length,
        userSize,
        elapsedMs: result.elapsed_ms,
        byScript: result.stats?.by_script || {},
        coreFonts: result.stats?.core_fonts || 0,
        coreFontsSize: result.stats?.core_fonts_size || 0,
        byCoreType,
      }
      setScanReport(report)
      // 保存扫描报告到 localStorage
      localStorage.setItem('typevault_scanReport', JSON.stringify(report))
      
      // 检测重复字体
      let dupResult: {
        total_count: number;
        stats: {
          format_count: number;
          version_count: number;
          path_count: number;
          name_count: number;
          savable_space: number;
        };
        format_duplicates: any[];
        version_duplicates: any[];
        path_duplicates: any[];
        name_duplicates: any[];
      } | null = null
      try {
        dupResult = await invoke<{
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
        // 保存重复字体报告到 localStorage（供独立窗口使用）
        localStorage.setItem('typevault_duplicate_report', JSON.stringify(dupResult))
        
        // 获取核心字体报告并保存
        try {
          const coreFontReport = await invoke<{
            base_fonts: Array<{ family: string; path: string }>;
            dejavu_fonts: Array<{ family: string; path: string }>;
            liberation_fonts: Array<{ family: string; path: string }>;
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
          }>('get_core_font_report', { fonts: newFonts })
          localStorage.setItem('typevault_core_font_report', JSON.stringify(coreFontReport))
        } catch (e) {
          console.error('获取核心字体报告失败:', e)
        }
      } catch (e) {
        console.error('检测重复字体失败:', e)
      }
      
      // 非静默模式下才弹出扫描结果面板
      if (!silent) {
        // 数据已保存到 localStorage，直接弹出统计窗口
        await showStatsWindow()
      }
    } catch (e) {
      console.error('扫描字体失败:', e)
    } finally {
      setIsLoading(false)
      setIsScanning(false)
      // 注意：不重置 setIsImporting，因为它在函数开始时可能已被重置
    }
  }

  // 一键禁用：先扫描获取最新数据，再执行禁用
  const handleOneClickDisable = async () => {
    setIsDisabling(true)
    try {
      // 先执行静默扫描，获取最新的字体数据
      await scanFonts(true)

      // 扫描完成后获取可禁用字体
      const fonts = await invoke<FontInfo[]>('get_disableable_fonts')
      // 过滤掉保护字体
      const fontsToDisable = fonts.filter(f => !isFontProtected(f))

      if (!fontsToDisable || fontsToDisable.length === 0) {
        setDisableResult({
          success: true,
          message: '恭喜！您系统中的字体都是有用字体，无需禁用。\n\n每个字体都在正常使用中，系统处于最佳状态。'
        })
        setShowResultDialog(true)
      } else {
        const paths = fontsToDisable.map(f => f.path)
        await invoke<string>('batch_disable_fonts', { paths })
        // 从内存中移除被禁用的字体
        setFonts(prev => prev.filter(f => !paths.includes(f.path)))
        // 更新已禁用列表
        const newDisabledFonts = fontsToDisable.map(f => ({
          family: f.family,
          family_zh: f.family_zh,
          style: f.style,
          path: f.path,
          file_name: f.file_name
        }))
        setDisabledFonts(prev => [...prev, ...newDisabledFonts])
        const familyCount = new Set(fontsToDisable.map(f => f.family)).size
        setDisableResult({
          success: true,
          message: `已禁用 ${fontsToDisable.length} 个字体（${familyCount} 族）`
        })
        setShowResultDialog(true)
      }
    } catch (e) {
      console.error('一键禁用失败:', e)
      setDisableResult({
        success: false,
        message: `禁用失败: ${e}`
      })
      setShowResultDialog(true)
    } finally {
      setIsDisabling(false)
    }
  }

  // 一键删除：删除已禁用的字体
  const handleOneClickDelete = async () => {
    // 检查有没有已禁用的字体
    if (disabledFonts.length === 0) {
      setDisableResult({
        success: false,
        message: '没有可删除的字体，请先禁用字体后再删除'
      })
      setShowResultDialog(true)
      return
    }

    setIsDisabling(true)
    try {
      const paths = disabledFonts.map(f => f.path)
      const fontNames = disabledFonts.map(f => f.family_zh || f.family)
      const result = await invoke<{ success: number; failed: number; message: string; logFile: string }>('execute_delete_fonts', { fontPaths: paths })
      
      // 从已禁用列表中移除被删除的字体
      setDisabledFonts(prev => prev.filter(f => !paths.includes(f.path)))
      
      const familyCount = new Set(disabledFonts.map(f => f.family)).size
      setDisableResult({
        success: result.success > 0,
        message: `已删除 ${result.success} 个字体（涉及 ${familyCount} 族）：\n${fontNames.slice(0, 10).join('、')}${fontNames.length > 10 ? '...' : ''}\n\n${result.message}${result.logFile ? `\n\n记录文件：${result.logFile}` : ''}`
      })
      setShowResultDialog(true)
      
      // 一键删除后执行静默扫描，不弹出统计面板
      setTimeout(async () => {
        await scanFonts(true)
      }, 500)
    } catch (e) {
      console.error('一键删除失败:', e)
      setDisableResult({
        success: false,
        message: `删除失败: ${e}`
      })
      setShowResultDialog(true)
    } finally {
      setIsDisabling(false)
    }
  }
  
  // 进入字体选择阶段
  const _handleProceedToSelect = async (preSelectedPaths?: Set<string>) => {
    setIsDisabling(true)
    try {
      // 获取可禁用的字体列表
      const fonts = await invoke<FontInfo[]>('get_disableable_fonts')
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
          const fontPaths = new Set(fonts.map((f: FontInfo) => f.path))
          preSelectedPaths.forEach(p => {
            if (fontPaths.has(p)) validPaths.add(p)
          })
          setSelectedFontPaths(validPaths.size > 0 ? validPaths : new Set(fonts.map((f: FontInfo) => f.path)))
        } else {
          setSelectedFontPaths(new Set(fonts.map((f: FontInfo) => f.path)))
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
  // 请求禁用确认
  const confirmDisableFont = (path: string, font?: FontInfo) => {
    // 检查是否是保护字体
    if (font && isFontProtected(font)) {
      setProtectedDeleteFont(font)
      setShowProtectedWarning(true)
      return
    }
    setPendingDisablePath(path)
    setPendingDisableFont(font || null)
    setShowDisableConfirm(true)
  }
  
  // 单个字体删除
  // 请求删除确认
  const confirmDeleteFont = (path: string, font?: FontInfo) => {
    // 检查是否是保护字体
    if (font && isFontProtected(font)) {
      setProtectedDeleteFont(font)
      setShowProtectedWarning(true)
      return
    }
    setPendingDeletePath(path)
    setPendingDeleteFont(font || null)
    setShowDeleteConfirm(true)
  }
  
  // 执行禁用
  const executeDisableFont = async () => {
    if (!pendingDisablePath) return
    setShowDisableConfirm(false)
    setIsDisabling(true)
    try {
      const message = await invoke<string>('batch_disable_fonts', { paths: [pendingDisablePath] })
      // 直接从内存中移除被禁用的字体，实现即时 UI 更新
      setFonts(prev => prev.filter(f => f.path !== pendingDisablePath))
      // 添加到已禁用列表
      if (pendingDisableFont) {
        setDisabledFonts(prev => [...prev, {
          family: pendingDisableFont.family,
          family_zh: pendingDisableFont.family_zh,
          style: pendingDisableFont.style,
          path: pendingDisablePath,
          file_name: pendingDisableFont.file_name
        }])
      }
      setDisableResult({
        success: true,
        message: message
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
      setPendingDisablePath(null)
      setPendingDisableFont(null)
    }
  }
  
  // 执行删除
  const executeDeleteFont = async () => {
    if (!pendingDeletePath) return
    setShowDeleteConfirm(false)
    setIsDisabling(true)
    try {
      const result = await invoke<{ success: number; failed: number; message: string; logFile: string }>('execute_delete_fonts', { fontPaths: [pendingDeletePath] })
      // 直接从内存中移除被删除的字体，实现即时 UI 更新
      if (result.success > 0) {
        setFonts(prev => prev.filter(f => f.path !== pendingDeletePath))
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
      setPendingDeletePath(null)
      setPendingDeleteFont(null)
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
  
  // 批量启用字体
  const batchEnableFonts = async (paths: string[]) => {
    if (paths.length === 0) return
    setIsDisabling(true)
    try {
      await invoke<string>('batch_enable_fonts', { paths })
      // 从禁用列表中移除
      const enabledSet = new Set(paths)
      setDisabledFonts(prev => prev.filter(f => !enabledSet.has(f.path)))
      // 显示恢复成功提示
      setDisableResult({
        success: true,
        message: `已成功恢复 ${paths.length} 个字体`
      })
      setShowResultDialog(true)
      
      // 恢复字体后执行静默扫描，不弹出统计面板
      setTimeout(async () => {
        await scanFonts(true)
      }, 500)
    } catch (e) {
      console.error('批量启用失败:', e)
      setDisableResult({
        success: false,
        message: `恢复字体失败：${e}`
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
        // 直接从内存中移除被禁用的字体，同时添加到已禁用列表
        const disabledSet = new Set(paths)
        const fontsToDisable = fonts.filter(f => disabledSet.has(f.path))
        setFonts(prev => prev.filter(f => !disabledSet.has(f.path)))
        setDisabledFonts(prev => [...prev, ...fontsToDisable.map(f => ({
          family: f.family,
          family_zh: f.family_zh,
          style: f.style,
          path: f.path,
          file_name: f.file_name
        }))])
        setDisableResult({
          success: true,
          message: message
        })
      }
      
      setShowFontSelectDialog(false)
      setShowResultDialog(true)
      
      // 确认禁用/删除后执行静默扫描，不弹出统计面板
      setTimeout(async () => {
        await scanFonts(true)
      }, 500)
    } catch (e: unknown) {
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
      // Escape: 关闭对话框
      if (e.key === 'Escape') {
        if (contextMenu) {
          setContextMenu(null)
        } else if (showFontSelectDialog) {
          setShowFontSelectDialog(false)
        } else if (showResultDialog) {
          setShowResultDialog(false)
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [contextMenu, showFontSelectDialog, showResultDialog, handleOneClickDelete, handleOneClickDisable])
  
  // 窗口控制菜单状态
  const [showSettingsMenu, setShowSettingsMenu] = useState(false)
  const settingsMenuRef = useRef<HTMLDivElement>(null)
  
  // 点击外部关闭设置菜单
  useClickOutside(
    settingsMenuRef,
    showSettingsMenu,
    () => setShowSettingsMenu(false)
  )
  
  // 视图模式：卡片 / 列表
  const [viewMode, _setViewMode] = useState<'card' | 'list'>(() => {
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

  // 一级栏目点击
  const handlePrimaryClick = (name: string, _e?: React.MouseEvent) => {
    setShowDisabledOnly(false)

    if (name === '全部') {
      // 点击"全部"：清除来源选择，保留语种选择
      setSelectedSource('')
      setSelectedPrimary('全部')
      setSelectedType('primary')
    } else if (name === '系统' || name === '用户' || name === '收藏' || name === '标签') {
      // 点击一级栏目：直接筛选该类别全部
      setSelectedSource(name)
      setSelectedSecondary('')
      setSelectedPrimary(name)
      setSelectedType('primary')
    }
    setNavTooltip(null)
  }

  // 一级栏目右键
  const _handlePrimaryContextMenu = (e: React.MouseEvent, name: string) => {
    e.preventDefault()
    setPrimaryMenuType(name)
    setPrimaryMenuPos({ x: e.clientX, y: e.clientY })
    setShowPrimaryMenu(true)
  }

  // 二级栏目点击
  const _handleSecondaryClick = (primaryItem: string, name: string) => {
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

  const _handleTagBlur = (index: number) => {
    if (editValue.trim()) {
      const newTags = [...tags]
      newTags[index] = editValue.trim()
      setTags(newTags)
    }
    setEditingTag(null)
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
  const _handleTagContextMenu = (e: React.MouseEvent, index: number) => {
    e.preventDefault()
    setContextMenuTag(index)
    const pos = calculateMenuPosition(e.clientX, e.clientY)
    setContextMenuPos(pos)
  }

  const closeContextMenu = () => {
    setContextMenuTag(null)
  }

  // 一级栏目数据 - 图标模式（分组显示）
  
  // 图标组件 - 线框风格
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
  
  // 二级栏目数据 - 根据用户选择的语种动态生成
  const scriptLabelMap: Record<string, string> = {
    'Chinese': '中文', 'Japanese': '日文', 'Korean': '韩文',
    'Latin': '英文', 'Cyrillic': '俄语', 'Arabic': '阿拉伯',
    'Greek': '希腊', 'Tibetan': '藏文'
  }
  const _scriptOptions = [...selectedScripts.map(s => scriptLabelMap[s] || s), '其他']
  
  // 检查字体是否被收藏的辅助函数（与 FontList 中的逻辑保持一致）
  const isFontFavorite = (font: FontInfo): boolean => {
    // 使用与 processFonts 相同的逻辑获取 familyKey
    const familyKey = font.preferred_family || font.family
    // 检查是否在收藏列表中
    return favoriteFonts.has(familyKey) || favoriteFonts.has(font.family)
  }
  
  // 收藏字体按风格分类统计
  const favoriteFontsList = fonts.filter(isFontFavorite)
  const _favoriteCategories = fontCategories.filter(cat => 
    favoriteFontsList.some(f => getFontCategory(f) === cat)
  )

  // 统计辅助函数：根据 familyMode 决定统计方式
  const countFonts = (fontList: FontInfo[]): number => {
    if (familyMode) {
      // 按字族统计
      const families = new Set(fontList.map(f => f.preferred_family || f.family))
      return families.size
    } else {
      // 按文件统计
      return fontList.length
    }
  }
  
  // 统计单位后缀
  const countUnit = familyMode ? ' 族' : ' 款'

  // 辅助函数：获取一级栏目字体数量（暂时注释，待组件完善后启用）
  // const getFontCount = (item: string): number => {
  //   if (item === '全部') return fonts.length
  //   if (item === '收藏') return favoriteFonts.size
  //   if (item === '标签') return tags.length
  //   return 0
  // }
  
  // 辅助函数：获取二级栏目字体数量（暂时注释，待组件完善后启用）
  // const getSubCount = (primary: string, subItem: string): number => {
  //   if (subItem === '系统') return fonts.filter(f => f.is_system).length
  //   if (subItem === '用户') return fonts.filter(f => !f.is_system).length
  //   if (primary === '标签') return fonts.filter(f => f.tags && f.tags.includes(subItem)).length
  //   if (primary === '收藏') {
  //     const favList = fonts.filter(f => favoriteFonts.has(f.preferred_family || f.family))
  //     return favList.filter(f => getFontCategory(f) === subItem).length
  //   }
  //   if (subItem === '其他') return filterFontsByScript(fonts, '其他').length
  //   return filterFontsByScript(fonts, subItem).length
  // }
  
  // 使用 useMemo 缓存筛选和处理结果，优化性能
  const processedFonts = useMemo(() => {
    let filtered = fonts

    // 根据一级栏目筛选
    if (selectedPrimary === '收藏') {
      filtered = fonts.filter(isFontFavorite)
      // 按字体分类筛选
      if (selectedSecondary && fontCategories.includes(selectedSecondary)) {
        filtered = filtered.filter(f => getFontCategory(f) === selectedSecondary)
      }
    } else if (selectedPrimary === '标签') {
      if (selectedSecondary) {
        // 按标签筛选
        filtered = fonts.filter(f => {
          const fontTagList = fontTags[f.path] || []
          return fontTagList.includes(selectedSecondary)
        })
      } else {
        // 显示所有有标签的字体
        filtered = fonts.filter(f => {
          const fontTagList = fontTags[f.path] || []
          return fontTagList.length > 0
        })
      }
    } else if (selectedPrimary === '系统') {
      // 系统字体
      filtered = fonts.filter(f => f.is_system)
      if (selectedSecondary === '__other__') {
        // "其他"：筛选被隐藏的语种（第5个及之后的语种）
        const hiddenScriptLabels = availableScripts.slice(4).map(s => s.label)
        filtered = filtered.filter(f => hiddenScriptLabels.includes(getPrimaryScriptLabel(f.scripts || [])))
      } else if (selectedSecondary) {
        filtered = filterFontsByScript(filtered, selectedSecondary)
      }
    } else if (selectedPrimary === '用户') {
      // 用户字体
      filtered = fonts.filter(f => !f.is_system)
      if (selectedSecondary === '__other__') {
        const hiddenScriptLabels = availableScripts.slice(4).map(s => s.label)
        filtered = filtered.filter(f => hiddenScriptLabels.includes(getPrimaryScriptLabel(f.scripts || [])))
      } else if (selectedSecondary) {
        filtered = filterFontsByScript(filtered, selectedSecondary)
      }
    } else if (selectedPrimary === '全部') {
      // 全部字体（可能带来源筛选）
      if (selectedSource === '系统') {
        filtered = fonts.filter(f => f.is_system)
      } else if (selectedSource === '用户') {
        filtered = fonts.filter(f => !f.is_system)
      }
      if (selectedSecondary === '__other__') {
        const hiddenScriptLabels = availableScripts.slice(4).map(s => s.label)
        filtered = filtered.filter(f => hiddenScriptLabels.includes(getPrimaryScriptLabel(f.scripts || [])))
      } else if (selectedSecondary) {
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
  }, [fonts, selectedPrimary, selectedSecondary, selectedSource, selectedType, favoriteFonts, protectedFonts, tags, fontTags, debouncedSearch, familyMode, sortMode])

  return (
    <div 
      className={`app-layout${darkMode ? ' dark-mode' : ''}${minMode ? ' min-mode' : ''}`}
    >
      {/* 左边栏 - 最小模式下隐藏 */}
      {!minMode && (
        <aside className="sidebar">
          {/* 上栏 - Logo */}
          <div className="sidebar-top" data-tauri-drag-region>
            <div className="sidebar-logo" onClick={() => showAboutWindow()}>
              <img src={logoIcon} alt="字匣" className="logo-img" />
            </div>
          </div>
          
          {/* 一级栏目 - 图标模式，分组显示 */}
          <div className="sidebar-nav">
            {/* 分组1：所有 */}
            <div className="nav-group">
              <div
                className={`nav-item${selectedPrimary === '全部' && !selectedSource ? ' active' : ''}`}
                onClick={() => handlePrimaryClick('全部')}
                onMouseEnter={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect()
                  setNavTooltip({ text: '所有', y: rect.top + rect.height / 2 })
                }}
                onMouseLeave={() => setNavTooltip(null)}
              >
                <span className="nav-text"><NavIcon name="全部" /></span>
              </div>
            </div>

            {/* 分组2：来源 */}
            <div className="nav-group">
              <div
                className={`nav-item${selectedPrimary === '系统' ? ' active' : ''}`}
                onClick={(e) => handlePrimaryClick('系统', e)}
                onMouseEnter={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect()
                  setNavTooltip({ text: '系统', y: rect.top + rect.height / 2 })
                }}
                onMouseLeave={() => setNavTooltip(null)}
              >
                <span className="nav-text"><NavIcon name="系统" /></span>
              </div>
              <div
                className={`nav-item${selectedPrimary === '用户' ? ' active' : ''}`}
                onClick={(e) => handlePrimaryClick('用户', e)}
                onMouseEnter={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect()
                  setNavTooltip({ text: '用户', y: rect.top + rect.height / 2 })
                }}
                onMouseLeave={() => setNavTooltip(null)}
              >
                <span className="nav-text"><NavIcon name="用户" /></span>
              </div>
            </div>

            {/* 分组3：自定义 */}
            <div className="nav-group">
              <div
                className={`nav-item${selectedPrimary === '收藏' ? ' active' : ''}`}
                onClick={(e) => handlePrimaryClick('收藏', e)}
                onMouseEnter={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect()
                  setNavTooltip({ text: '收藏', y: rect.top + rect.height / 2 })
                }}
                onMouseLeave={() => setNavTooltip(null)}
              >
                <span className="nav-text"><NavIcon name="收藏" /></span>
              </div>
              <div
                className={`nav-item${selectedPrimary === '标签' ? ' active' : ''}`}
                onClick={(e) => handlePrimaryClick('标签', e)}
                onMouseEnter={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect()
                  setNavTooltip({ text: '标签', y: rect.top + rect.height / 2 })
                }}
                onMouseLeave={() => setNavTooltip(null)}
              >
                <span className="nav-text"><NavIcon name="标签" /></span>
              </div>
            </div>
          </div>
        
        {/* 名称提示 */}
        {navTooltip && (
          <div
            className="nav-tooltip"
            style={{ top: navTooltip.y }}
          >
            {navTooltip.text}
          </div>
        )}
        
        {/* 底部操作 */}
        <div className="sidebar-footer">
          <div className="footer-drag-area" data-tauri-drag-region></div>
          {/* 深色模式 */}
          <button
            className="footer-icon-btn"
            onClick={toggleDarkMode}
            onMouseEnter={(e) => !showSettingsMenu && showTooltip(e, darkMode ? '切换浅色模式' : '切换深色模式')}
            onMouseLeave={handleMouseLeave}
          >
            {darkMode ? (
              <svg viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="5"/>
                <line x1="12" y1="1" x2="12" y2="3"/>
                <line x1="12" y1="21" x2="12" y2="23"/>
                <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/>
                <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/>
                <line x1="1" y1="12" x2="3" y2="12"/>
                <line x1="21" y1="12" x2="23" y2="12"/>
                <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/>
                <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
              </svg>
            )}
          </button>
          {/* 设置菜单 */}
          <div className="btn-wrapper">
            <button
              className="footer-icon-btn"
              onClick={() => { setShowSettingsMenu(!showSettingsMenu); setNavTooltip(null); }}
              onMouseEnter={(e) => {
                const rect = e.currentTarget.getBoundingClientRect()
                setNavTooltip({ text: '菜单', y: rect.top + rect.height / 2 })
              }}
              onMouseLeave={() => setNavTooltip(null)}
            >
              {/* 设置图标：完整三横线 */}
              <svg viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="4" y1="6" x2="20" y2="6"/>
                <line x1="4" y1="12" x2="20" y2="12"/>
                <line x1="4" y1="18" x2="20" y2="18"/>
              </svg>
            </button>
            {showSettingsMenu && (
              <div ref={settingsMenuRef} className="popup footer-menu">
                <div className="menu-item" onClick={() => {
                  setShowSettingsMenu(false);
                  showSettingsWindow({
                    cardDisplayOptions,
                    showTotalSize,
                    showCurrentFontSize,
                    previewText,
                    fontSize,
                    deleteEnabled,
                    minSidebarItems,
                    showFilterBar
                  });
                }}>
                  设置
                </div>
                <div className="menu-divider"></div>
                <div className="menu-item" onClick={() => { setShowSettingsMenu(false); showHelpWindow() }}>
                  帮助
                </div>
                <div className="menu-item" onClick={() => { setShowSettingsMenu(false); showStatsWindow() }}>
                  统计
                </div>
                <div className="menu-item" onClick={() => { setShowSettingsMenu(false); showAboutWindow() }}>
                  关于
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>
      )}

      {/* 右边区域 */}
      <main className="main-area">
        {/* 上栏 - 顶部工具栏 */}
        <TopBar
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          previewText={previewText}
          onPreviewChange={setPreviewText}
          fontSize={fontSize}
          onFontSizeChange={setFontSize}
          familyMode={familyMode}
          onToggleFamilyMode={() => setFamilyMode(!familyMode)}
          onImport={handleImport}
          onScan={() => scanFonts(false)}
          alwaysOnTop={alwaysOnTop}
          onToggleAlwaysOnTop={toggleAlwaysOnTop}
          onMaximize={handleMaximize}
          showTooltip={showTooltip}
          hideTooltip={handleMouseLeave}
          minMode={minMode}
          minSidebarItems={minSidebarItems}
          selectedPrimary={selectedPrimary}
          selectedSource={selectedSource}
          showFilterBar={showFilterBar}
          onNavClick={(name) => {
            if (name === '用户' || name === '系统') {
              setSelectedPrimary(name)
              setSelectedSource(name)
              setSelectedSecondary('')
              setSelectedType('secondary')
            } else {
              setSelectedPrimary(name)
              setSelectedSource('')
              setSelectedSecondary('')
              setSelectedType('primary')
            }
          }}
        />

        {/* 筛选栏 - 根据侧栏选择显示二级筛选 */}
        {showFilterBar && (
          <FilterBar
            selectedPrimary={selectedPrimary}
            selectedSecondary={selectedSecondary}
            selectedSource={selectedSource}
            onSecondaryChange={setSelectedSecondary}
            fonts={fonts}
            tags={tags}
            availableScripts={availableScripts}
            isFontFavorite={isFontFavorite}
            showDisabledOnly={showDisabledOnly}
            showProtectedOnly={showProtectedOnly}
            minMode={minMode}
          />
        )}

        {/* 内容区 */}
        <div className="main-content">
          {showDisabledOnly ? (
            /* 已禁用字体列表 - 使用全局表格样式 */
            <div className="disabled-font-list-container">
              <table className="help-table">
                <thead>
                  <tr>
                    <th>名称</th>
                    <th>字重</th>
                    <th>授权</th>
                    <th>选择</th>
                  </tr>
                </thead>
                <tbody>
                  {disabledFonts.filter(font => {
                    if (!disabledSearchTerm.trim()) return true
                    const searchLower = disabledSearchTerm.toLowerCase()
                    return (font.family_zh || font.family).toLowerCase().includes(searchLower)
                  }).map((font, index) => {
                    const displayName = font.family_zh || font.family
                    const weightName = translateWeight(font.style || 'Regular')
                    const userLicense = licenseSettings[font.path]
                    const license = userLicense || getLicenseStatus(font)
                    const isSelected = selectedFonts.has(font.path)

                    return (
                      <tr key={font.path || index}>
                        <td style={{ fontFamily: `"${font.family}"` }}>{displayName}</td>
                        <td>{weightName}</td>
                        <td>
                          <span
                            className="card-tag license-tag clickable"
                            tabIndex={0}
                            onClick={(e) => e.stopPropagation()}
                          >
                            {license}
                            <div className="popup license-dropdown-popup">
                              <div
                                className={`popup-item${license === '免费' ? ' active' : ''}`}
                                onClick={(e) => { e.stopPropagation(); setLicense(font.path, '免费'); }}
                              >
                                免费
                              </div>
                              <div
                                className={`popup-item${license === '收费' ? ' active' : ''}`}
                                onClick={(e) => { e.stopPropagation(); setLicense(font.path, '收费'); }}
                              >
                                收费
                              </div>
                              <div
                                className={`popup-item${license === '未知' ? ' active' : ''}`}
                                onClick={(e) => { e.stopPropagation(); setLicense(font.path, '未知'); }}
                              >
                                未知
                              </div>
                            </div>
                          </span>
                        </td>
                        <td>
                          <span
                            className={`disabled-checkbox ${isSelected ? 'checked' : ''}`}
                            onClick={() => {
                              const newSet = new Set(selectedFonts)
                              if (isSelected) {
                                newSet.delete(font.path)
                              } else {
                                newSet.add(font.path)
                              }
                              setSelectedFonts(newSet)
                            }}
                          >
                            {isSelected && (
                              <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M2 6l3 3 5-6"/>
                              </svg>
                            )}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : showProtectedOnly ? (
            /* 已保护字体列表 */
            <div className="disabled-font-list-container">
              <table className="help-table">
                <thead>
                  <tr>
                    <th>名称</th>
                    <th>字重</th>
                    <th>授权</th>
                    <th>选择</th>
                  </tr>
                </thead>
                <tbody>
                  {fonts.filter(font => {
                    if (!isFontProtected(font)) return false
                    if (!protectedSearchTerm.trim()) return true
                    const searchLower = protectedSearchTerm.toLowerCase()
                    return (font.family_zh || font.family).toLowerCase().includes(searchLower)
                  }).map((font, index) => {
                    const displayName = font.family_zh || font.family
                    // CSS font-family 优先使用 preferred_family
                    const cssFontFamily = font.preferred_family || font.family
                    const weightName = translateWeight(font.style || 'Regular')
                    const userLicense = licenseSettings[font.path]
                    const license = userLicense || getLicenseStatus(font)
                    const isSelected = selectedFonts.has(font.path)

                    return (
                      <tr key={font.path || index}>
                        <td style={{ fontFamily: `"${cssFontFamily}"` }}>{displayName}</td>
                        <td>{weightName}</td>
                        <td>
                          <span
                            className="card-tag license-tag clickable"
                            tabIndex={0}
                            onClick={(e) => e.stopPropagation()}
                          >
                            {license}
                            <div className="popup license-dropdown-popup">
                              <div
                                className={`popup-item${license === '免费' ? ' active' : ''}`}
                                onClick={(e) => { e.stopPropagation(); setLicense(font.path, '免费'); }}
                              >
                                免费
                              </div>
                              <div
                                className={`popup-item${license === '收费' ? ' active' : ''}`}
                                onClick={(e) => { e.stopPropagation(); setLicense(font.path, '收费'); }}
                              >
                                收费
                              </div>
                              <div
                                className={`popup-item${license === '未知' ? ' active' : ''}`}
                                onClick={(e) => { e.stopPropagation(); setLicense(font.path, '未知'); }}
                              >
                                未知
                              </div>
                            </div>
                          </span>
                        </td>
                        <td>
                          <span
                            className={`disabled-checkbox ${isSelected ? 'checked' : ''}`}
                            onClick={() => {
                              const newSet = new Set(selectedFonts)
                              if (isSelected) {
                                newSet.delete(font.path)
                              } else {
                                newSet.add(font.path)
                              }
                              setSelectedFonts(newSet)
                            }}
                          >
                            {isSelected && (
                              <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M2 6l3 3 5-6"/>
                              </svg>
                            )}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <FontList
              key={`${selectedPrimary}-${selectedSecondary}-${familyMode}`}
              fonts={fonts}
              processedFonts={processedFonts}
              isLoading={isLoading}
              viewMode={viewMode}
              previewText={previewText}
              fontSize={fontSize}
              familyMode={familyMode}
              cardDisplayOptions={cardDisplayOptions}
              selectedPrimary={selectedPrimary}
              searchTerm={searchTerm}
              debouncedSearch={debouncedSearch}
              selectedWeightIndex={selectedWeightIndex}
              onSetSelectedWeightIndex={setSelectedWeightIndex}
              weightDropdownFont={weightDropdownFont}
              weightDropdownUp={weightDropdownUp}
              onSetWeightDropdownFont={setWeightDropdownFont}
              onSetWeightDropdownUp={setWeightDropdownUp}
              favoriteFonts={favoriteFonts}
              onToggleFavorite={toggleFavorite}
              protectedFonts={protectedFonts}
              onToggleProtect={toggleProtect}
              compareFonts={compareFonts}
              onToggleCompare={handleToggleCompare}
              fontTags={fontTags}
              onOpenTagging={setTaggingFont}
              onRemoveTag={removeTagFromFont}
              selectedFonts={selectedFonts}
              onSetSelectedFonts={setSelectedFonts}
              selectedCard={selectedCard}
              onSelectCard={handleSelectCard}
              onDisable={(font) => confirmDisableFont(font.path, font)}
              onDelete={(font) => confirmDeleteFont(font.path, font)}
              deleteEnabled={deleteEnabled}
              capabilities={capabilities}
              onShowDetail={(font) => {
                showFontDetailWindow({
                  ...font,
                  license: licenseSettings[font.path] || getLicenseStatus(font)
                })
              }}
              onContextMenu={(e, font, familyKey) => {
                e.preventDefault()
                const pos = calculateMenuPosition(e.clientX, e.clientY, 200)
                setContextMenu({ x: pos.x, y: pos.y, font, familyKey })
              }}
              showTooltip={showTooltip}
              showTagTooltip={showTagTooltip}
              hideTooltip={handleMouseLeave}
              listSortBy={listSortBy}
              listSortAsc={listSortAsc}
              onSortList={sortList}
              licenseSettings={licenseSettings}
              onSetLicense={setLicense}
              minMode={minMode}
            />
          )}
        </div>
        
        {/* 底部状态栏 */}
        {minMode ? (
          <footer className="main-bottom min-bottom">
            <PreviewSizeControl
              previewText={previewText}
              onPreviewChange={setPreviewText}
              fontSize={fontSize}
              onFontSizeChange={setFontSize}
              showDivider={false}
              dropup={true}
            />
          </footer>
        ) : (
          <footer className="main-bottom status-bar">
            {/* 左侧：统计 */}
            <div className="status-left">
              <div className="status-item">
                <span className="status-label">{familyMode ? '字族' : '字体'}</span>
                <span className="status-value">{countFonts(fonts)}{countUnit}</span>
              </div>
              {showTotalSize && scanReport && (
                <div className="status-item">
                  <span className="status-label">大小</span>
                  <span className="status-value">{(scanReport.totalSize / 1024 / 1024).toFixed(1)}MB</span>
                </div>
              )}
              {showCurrentFontSize && (
                <div className="status-item">
                  <span className="status-label">字号</span>
                  <span className="status-value">{fontSize}px</span>
                </div>
              )}
              {compareFonts.length > 0 && (
                <div
                  className="status-item clickable"
                  onClick={handleOpenCompareWindow}
                  onMouseEnter={(e) => showTooltip(e, '打开对比窗口')}
                  onMouseLeave={handleMouseLeave}
                >
                  <span className="status-label">对比</span>
                  <span className="status-value">{compareFonts.length}</span>
                </div>
              )}
              <div
                ref={disabledBtnRef}
                className="status-item clickable"
                onClick={() => {
                  setSelectedFonts(new Set())
                  setDisabledSearchTerm('')
                  setShowProtectedOnly(false)
                  updateDisabledPopupPos()
                  setShowDisabledOnly(!showDisabledOnly)
                }}
              >
                <span className="status-label">已禁用</span>
                <span className="status-value">{familyMode ? new Set(disabledFonts.map(f => f.family)).size : disabledFonts.length}{countUnit}</span>
              </div>
              {protectedFonts.size > 0 && (
                <div
                  className="status-item clickable"
                  onClick={() => {
                    setSelectedFonts(new Set())
                    setProtectedSearchTerm('')
                    setShowDisabledOnly(false)
                    updateDisabledPopupPos()
                    setShowProtectedOnly(!showProtectedOnly)
                  }}
                >
                  <span className="status-label">已保护</span>
                  <span className="status-value">{protectedFonts.size}</span>
                </div>
              )}
            </div>
            
            {/* 右侧：应用信息 */}
            <div className="status-right">
              <a
                className="status-app-name" 
                href="https://gitee.com/buyike/typevault" 
                target="_blank" 
                rel="noopener noreferrer"
                onMouseEnter={(e) => showTooltip(e, '访问 Gitee 仓库')}
                onMouseLeave={handleMouseLeave}
              >
                TypeVault 字匣
              </a>
              <span className="status-version">v0.9.0</span>
              <span className="status-divider">|</span>
              <a 
                className="status-app-name" 
                href="https://gitee.com/buyike" 
                target="_blank" 
                rel="noopener noreferrer"
                onMouseEnter={(e) => showTooltip(e, '访问开发者主页')}
                onMouseLeave={handleMouseLeave}
              >
                buyike
              </a>
            </div>
          </footer>
        )}

      </main>

      {/* 已禁用字体操作工具栏 */}
      {showDisabledOnly && disabledFonts.length > 0 && (
        <div
          className="disabled-toolbar"
          style={{ top: disabledPopupPos.top, left: disabledPopupPos.left }}
        >
          <input
            className="disabled-toolbar-search"
            placeholder="搜索..."
            value={disabledSearchTerm}
            onChange={e => setDisabledSearchTerm(e.target.value)}
          />
          <span className="disabled-toolbar-count">
            已选 {selectedFonts.size}
          </span>
          <button
            className="action-item btn-radius-left"
            onClick={() => {
              const filteredPaths = disabledFonts
                .filter(font => {
                  if (!disabledSearchTerm.trim()) return true
                  const searchLower = disabledSearchTerm.toLowerCase()
                  return (font.family_zh || font.family).toLowerCase().includes(searchLower)
                })
                .map(f => f.path)
              setSelectedFonts(new Set(filteredPaths))
            }}
          >
            全选
          </button>
          <button
            className="action-item"
            onClick={() => {
              const filteredPaths = disabledFonts
                .filter(font => {
                  if (!disabledSearchTerm.trim()) return true
                  const searchLower = disabledSearchTerm.toLowerCase()
                  return (font.family_zh || font.family).toLowerCase().includes(searchLower)
                })
                .map(f => f.path)
              const newSet = new Set(selectedFonts)
              filteredPaths.forEach(p => {
                if (newSet.has(p)) newSet.delete(p)
              })
              setSelectedFonts(newSet)
            }}
          >
            反选
          </button>
          <button
            className="action-item"
            disabled={selectedFonts.size === 0}
            onClick={async () => {
              const paths = Array.from(selectedFonts)
              await batchEnableFonts(paths)
              setSelectedFonts(new Set())
              if (disabledFonts.length - paths.length <= 0) {
                setShowDisabledOnly(false)
              }
            }}
          >
            启用
          </button>
          <button
            className="action-item btn-radius-right"
            onClick={() => setShowDisabledOnly(false)}
          >
            关闭
          </button>
        </div>
      )}

      {/* 已保护字体操作工具栏 */}
      {showProtectedOnly && protectedFonts.size > 0 && (
        <div
          className="disabled-toolbar"
          style={{ top: disabledPopupPos.top, left: disabledPopupPos.left }}
        >
          <input
            className="disabled-toolbar-search"
            placeholder="搜索..."
            value={protectedSearchTerm}
            onChange={e => setProtectedSearchTerm(e.target.value)}
          />
          <span className="disabled-toolbar-count">
            已选 {selectedFonts.size}
          </span>
          <button
            className="action-item btn-radius-left"
            onClick={() => {
              const protectedFontsList = fonts.filter(isFontProtected)
              const filteredPaths = protectedFontsList
                .filter(font => {
                  if (!protectedSearchTerm.trim()) return true
                  const searchLower = protectedSearchTerm.toLowerCase()
                  return (font.family_zh || font.family).toLowerCase().includes(searchLower)
                })
                .map(f => f.path)
              setSelectedFonts(new Set(filteredPaths))
            }}
          >
            全选
          </button>
          <button
            className="action-item"
            onClick={() => {
              const protectedFontsList = fonts.filter(isFontProtected)
              const filteredPaths = protectedFontsList
                .filter(font => {
                  if (!protectedSearchTerm.trim()) return true
                  const searchLower = protectedSearchTerm.toLowerCase()
                  return (font.family_zh || font.family).toLowerCase().includes(searchLower)
                })
                .map(f => f.path)
              const newSet = new Set(selectedFonts)
              filteredPaths.forEach(p => {
                if (newSet.has(p)) newSet.delete(p)
              })
              setSelectedFonts(newSet)
            }}
          >
            反选
          </button>
          <button
            className="action-item"
            disabled={selectedFonts.size === 0}
            onClick={() => {
              // 批量取消保护
              const newProtected = new Set(protectedFonts)
              selectedFonts.forEach(path => {
                const font = fonts.find(f => f.path === path)
                if (font) {
                  const familyKey = font.preferred_family || font.family
                  newProtected.delete(familyKey)
                }
              })
              setProtectedFonts(newProtected)
              setSelectedFonts(new Set())
              if (newProtected.size === 0) {
                setShowProtectedOnly(false)
              }
            }}
          >
            取消保护
          </button>
          <button
            className="action-item btn-radius-right"
            onClick={() => setShowProtectedOnly(false)}
          >
            关闭
          </button>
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
      
      {/* 全局 Tooltip */}
      {tooltip && (
        <div 
          key={tooltip.id ?? `${tooltip.text}-${tooltip.x}-${tooltip.y}`}
          className={`global-tooltip${tooltip.placement === 'top-center' ? ' top-center' : ''}`}
          style={tooltip.placement === 'top-center' ? undefined : { left: tooltip.x, top: tooltip.y }}
        >
          {tooltip.text}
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
                <span>共 {disableableFonts.length} 个字体（{new Set(disableableFonts.map(f => f.family)).size} 族）可操作，已选择 {selectedFontPaths.size} 个</span>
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
      
      {/* 禁用确认对话框 */}
      {showDisableConfirm && (
        <div className="import-overlay" onClick={() => setShowDisableConfirm(false)}>
          <div className="confirm-dialog simple-confirm" onClick={e => e.stopPropagation()}>
            <div className="confirm-title">确认禁用字体</div>
            <div className="confirm-font-name">"{pendingDisableFont?.family_zh || pendingDisableFont?.family}"</div>
            <div className="confirm-desc">禁用后可在"已禁用"中重新启用</div>
            <div className="confirm-buttons">
              <button className="confirm-btn cancel" onClick={() => setShowDisableConfirm(false)} title="取消">
                <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" fill="none" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18"/>
                  <line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
              <button className="confirm-btn confirm" onClick={executeDisableFont} disabled={isDisabling} title="确认">
                <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" fill="none" strokeWidth="2">
                  <polyline points="20 6 9 17 4 12"/>
                </svg>
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* 删除确认对话框 */}
      {showDeleteConfirm && (
        <div className="import-overlay" onClick={() => setShowDeleteConfirm(false)}>
          <div className="confirm-dialog simple-confirm" onClick={e => e.stopPropagation()}>
            <div className="confirm-title text-danger">确认删除字体</div>
            <div className="confirm-font-name text-danger">"{pendingDeleteFont?.family_zh || pendingDeleteFont?.family}"</div>
            <div className="confirm-desc">删除前会自动备份，此操作不可直接撤销</div>
            <div className="confirm-buttons">
              <button className="confirm-btn cancel" onClick={() => setShowDeleteConfirm(false)} title="取消">
                <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" fill="none" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18"/>
                  <line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
              <button className="confirm-btn confirm danger" onClick={executeDeleteFont} disabled={isDisabling} title="确认">
                <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" fill="none" strokeWidth="2">
                  <polyline points="20 6 9 17 4 12"/>
                </svg>
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* 保护字体操作警告 */}
      {showProtectedWarning && protectedDeleteFont && (
        <div className="import-overlay" onClick={() => setShowProtectedWarning(false)}>
          <div className="confirm-dialog simple-confirm" onClick={e => e.stopPropagation()}>
            <div className="confirm-title text-danger">⚠ 无法操作保护字体</div>
            <div className="confirm-font-name text-danger">"{protectedDeleteFont.family_zh || protectedDeleteFont.family}"</div>
            <div className="confirm-desc">该字体已被保护，请先取消保护</div>
            <div className="confirm-buttons">
              <button className="confirm-btn cancel" onClick={() => setShowProtectedWarning(false)} title="取消">
                <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" fill="none" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18"/>
                  <line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
              <button 
                className="confirm-btn confirm" 
                onClick={() => {
                  toggleProtect(protectedDeleteFont.preferred_family || protectedDeleteFont.family, {
                    preferred_family: protectedDeleteFont.preferred_family,
                    family: protectedDeleteFont.family
                  })
                  setShowProtectedWarning(false)
                }} 
                title="取消保护"
              >
                <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" fill="none" strokeWidth="2">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                  <line x1="4" y1="4" x2="20" y2="20"/>
                </svg>
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* 操作结果对话框 */}
      {showResultDialog && (
        <div className="import-overlay" onClick={() => setShowResultDialog(false)}>
          <div className="result-dialog" onClick={e => e.stopPropagation()}>
            <div className={`result-icon ${disableResult?.success ? 'success' : 'fail'}`}>
              {disableResult?.success ? (
                <svg viewBox="0 0 24 24" width="32" height="32" stroke="currentColor" fill="none" strokeWidth="2.5">
                  <polyline points="20 6 9 17 4 12"/>
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" width="32" height="32" stroke="currentColor" fill="none" strokeWidth="2.5">
                  <circle cx="12" cy="12" r="10"/>
                  <line x1="15" y1="9" x2="9" y2="15"/>
                  <line x1="9" y1="9" x2="15" y2="15"/>
                </svg>
              )}
            </div>
            <div className="result-title">
              {disableResult?.success ? '操作成功' : '操作完成'}
            </div>
            <div className="result-message whitespace-pre">
              {disableResult?.message}
            </div>
            <button className="result-confirm-btn" onClick={() => setShowResultDialog(false)}>
              确定
            </button>
          </div>
        </div>
      )}

      {/* 语言设置对话框 */}
      <LanguageDialog
        visible={showLangDialog}
        scripts={availableScripts}
        selectedScripts={selectedScripts}
        onClose={() => setShowLangDialog(false)}
        onToggleScript={(key, selected) => {
          if (selected) {
            setSelectedScripts([...selectedScripts, key])
          } else {
            setSelectedScripts(selectedScripts.filter(s => s !== key))
          }
        }}
      />

      {/* 标签选择对话框 */}
      {taggingFont && (
        <div className="import-overlay" onClick={() => setTaggingFont(null)}>
          <div className="confirm-dialog simple-confirm tag-select-dialog" onClick={e => e.stopPropagation()}>
            <div className="confirm-title">选择标签</div>
            <div className="tag-add-row">
              <input
                type="text"
                className="tag-add-input"
                placeholder="新标签名称"
                value={newTagName}
                onChange={(e) => setNewTagName(e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newTagName.trim()) {
                    const newTag = newTagName.trim()
                    if (!tags.includes(newTag)) {
                      setTags([...tags, newTag])
                    }
                    // 添加新标签到字体
                    if (taggingFont.path === '__batch__') {
                      const newFontTags = { ...fontTags }
                      selectedFonts.forEach(path => {
                        if (!(newFontTags[path] || []).includes(newTag)) {
                          newFontTags[path] = [...(newFontTags[path] || []), newTag]
                        }
                      })
                      setFontTags(newFontTags)
                    } else {
                      addTagToFont(taggingFont.path, newTag)
                    }
                    setNewTagName('')
                  }
                }}
              />
              <button className="tag-add-btn" onClick={() => {
                if (newTagName.trim()) {
                  const newTag = newTagName.trim()
                  if (!tags.includes(newTag)) {
                    setTags([...tags, newTag])
                  }
                  // 添加新标签到字体
                  if (taggingFont.path === '__batch__') {
                    const newFontTags = { ...fontTags }
                    selectedFonts.forEach(path => {
                      if (!(newFontTags[path] || []).includes(newTag)) {
                        newFontTags[path] = [...(newFontTags[path] || []), newTag]
                      }
                    })
                    setFontTags(newFontTags)
                  } else {
                    addTagToFont(taggingFont.path, newTag)
                  }
                  setNewTagName('')
                }
              }}>添加</button>
            </div>
            {tags.length > 0 && (
              <div className="tag-btn-group" onMouseDown={(e) => e.stopPropagation()}>
                {tags.map((tag, index) => {
                  // 检查是否已有此标签
                  const isBatch = taggingFont.path === '__batch__'
                  let hasTag = false
                  if (isBatch) {
                    hasTag = Array.from(selectedFonts).some(path => (fontTags[path] || []).includes(tag))
                  } else {
                    hasTag = (fontTags[taggingFont.path] || []).includes(tag)
                  }
                  return (
                    <button
                      key={index}
                      className={`tag-btn-item ${hasTag ? 'active' : ''}`}
                      onMouseDown={(e) => {
                        e.stopPropagation()
                      }}
                      onClick={(e) => {
                        e.stopPropagation()
                        // toggle 标签
                        if (isBatch) {
                          const newFontTags = { ...fontTags }
                          selectedFonts.forEach(path => {
                            const currentTags = newFontTags[path] || []
                            if (currentTags.includes(tag)) {
                              newFontTags[path] = currentTags.filter(t => t !== tag)
                            } else {
                              newFontTags[path] = [...currentTags, tag]
                            }
                          })
                          setFontTags(newFontTags)
                        } else {
                          if (hasTag) {
                            removeTagFromFont(taggingFont.path, tag)
                          } else {
                            addTagToFont(taggingFont.path, tag)
                          }
                        }
                      }}
                    >{tag}</button>
                  )
                })}
              </div>
            )}
            <div className="confirm-buttons">
              <button className="confirm-btn cancel" onClick={() => {
                cleanupEmptyTags()
                setTaggingFont(null)
              }} title="取消">
                <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" fill="none" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18"/>
                  <line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
              <button className="confirm-btn confirm" onClick={() => {
                cleanupEmptyTags()
                setSelectedFonts(new Set())
                setTaggingFont(null)
              }} title="完成">
                <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" fill="none" strokeWidth="2">
                  <polyline points="20 6 9 17 4 12"/>
                </svg>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 标签管理对话框（无字体时） */}
      {showTagDialog && !taggingFont && (
        <div className="import-overlay" onClick={() => setShowTagDialog(false)}>
          <div className="tag-dialog" onClick={e => e.stopPropagation()}>
            <div className="help-header">
              <span className="help-title">标签管理</span>
              <button className="help-close" onClick={() => setShowTagDialog(false)}><CloseIcon /></button>
            </div>
            <div className="help-divider"></div>
            <div className="tag-dialog-content">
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
              {tags.length === 0 ? (
                <div className="tag-empty empty-state-sm">暂无标签</div>
              ) : (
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
              )}
            </div>
          </div>
        </div>
      )}

      {/* 卡片右键菜单 */}
      <CardContextMenu
        visible={!!contextMenu}
        position={contextMenu ? { x: contextMenu.x, y: contextMenu.y } : { x: 0, y: 0 }}
        font={contextMenu?.font || null}
        isProtected={contextMenu?.font ? isFontProtected(contextMenu.font) : false}
        onClose={() => setContextMenu(null)}
        onCopyName={copyText}
        onCopyPath={copyText}
        onExportFont={(font) => {
          // TODO: 实现导出字体功能
          console.log('导出字体:', font.path)
        }}
        onToggleProtect={(font) => {
          toggleProtect(font.preferred_family || font.family, {
            preferred_family: font.preferred_family,
            family: font.family
          })
        }}
        onShowDetail={(font) => {
          setContextMenu(null)
          showFontDetailWindow({
            ...font,
            license: licenseSettings[font.path] || getLicenseStatus(font)
          })
        }}
        onResetWindow={async () => {
          await setCurrentWindowSize(WINDOW_SIZES.normal.width, WINDOW_SIZES.normal.height)
          setFontSize(48)
        }}
        onEnterMinMode={async () => {
          await setCurrentWindowSize(WINDOW_SIZES.min.width, WINDOW_SIZES.min.height)
          setFontSize(24)
        }}
      />

      {/* 标签右键菜单 */}
      <TagContextMenu
        visible={contextMenuTag !== null}
        position={contextMenuPos}
        onClose={closeContextMenu}
        onRename={() => handleTagDoubleClick(contextMenuTag!)}
        onDelete={() => handleDeleteTag(contextMenuTag!)}
      />

      {/* 一级栏目右键菜单 */}
      <PrimaryContextMenu
        visible={showPrimaryMenu}
        position={primaryMenuPos}
        menuType={primaryMenuType}
        scripts={availableScripts}
        selectedScripts={selectedScripts}
        onClose={() => setShowPrimaryMenu(false)}
        onToggleScript={(key, selected) => {
          if (selected) {
            setSelectedScripts([...selectedScripts, key])
          } else {
            setSelectedScripts(selectedScripts.filter(s => s !== key))
          }
        }}
        onOpenFavoriteManager={() => setShowFavoriteDialog(true)}
        onOpenTagManager={() => setShowTagDialog(true)}
      />

      {/* 收藏管理对话框 */}
      {showFavoriteDialog && (
        <div className="import-overlay" onClick={() => setShowFavoriteDialog(false)}>
          <div className="favorite-dialog" onClick={e => e.stopPropagation()}>
            <div className="help-header">
              <span className="help-title">收藏管理</span>
              <button className="help-close" onClick={() => setShowFavoriteDialog(false)}><CloseIcon /></button>
            </div>
            <div className="help-divider"></div>
            <div className="help-content">
              {(() => {
                // 收藏的字体文件列表（兼容旧版本数据）
                const favFonts = fonts.filter(f => {
                  const preferredFamily = f.preferred_family
                  const family = f.family
                  return favoriteFonts.has(preferredFamily || family) || 
                         (preferredFamily && favoriteFonts.has(preferredFamily)) || 
                         (family && favoriteFonts.has(family))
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
                <button className="action-btn action-btn-auto" onClick={() => setShowFavoriteDialog(false)}>
                  保存
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 首次启动免责声明弹窗（重装后第一次运行时显示） */}
      <DisclaimerDialog
        visible={disclaimerAgreed === false}
        onAgree={() => {
          localStorage.setItem('typevault_disclaimerVersion', CURRENT_VERSION)
          setDisclaimerAgreed(true)
          // 标记免责声明已同意
          invoke('mark_disclaimer_agreed').catch(err => {
            console.error('标记免责声明同意失败:', err)
          })
          scanFonts()
        }}
      />
    </div>
  )
}

export default App

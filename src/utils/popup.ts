/**
 * TypeVault 子窗口工具函数
 * 用于创建和管理弹出子窗口
 */

import { invoke } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { listen } from '@tauri-apps/api/event'
import type { UnlistenFn } from '@tauri-apps/api/event'

export interface PopupConfig {
  /** 窗口标签（唯一标识） */
  label: string
  /** 窗口标题 */
  title: string
  /** 窗口宽度 */
  width: number
  /** 窗口高度 */
  height: number
  /** 是否可调整大小 */
  resizable?: boolean
  /** 内容类型 */
  contentType: 'help' | 'about' | 'stats' | 'sidebar-popup' | 'favorite-settings' | 'tag-settings' | 'lang-settings' | 'settings' | 'compare' | 'font-detail' | 'custom'
  /** 内容数据 */
  data?: Record<string, unknown>
  /** 背景色（可选，不传则自动根据当前主题设置） */
  backgroundColor?: string
  /** 是否置顶（可选，默认跟随主窗口） */
  alwaysOnTop?: boolean
}

/**
 * 获取当前主题的背景色（弹窗专用）
 */
function getThemeBackgroundColor(): string {
  const darkMode = localStorage.getItem('typevault_darkMode') === 'true'
  return darkMode ? '#292a2d' : '#fafafa'  // 与主窗口背景一致
}

/**
 * 获取当前是否深色模式
 */
function isDarkMode(): boolean {
  return localStorage.getItem('typevault_darkMode') === 'true'
}

/**
 * 获取主窗口是否置顶
 */
async function getMainWindowAlwaysOnTop(): Promise<boolean> {
  try {
    const mainWindow = getCurrentWindow()
    return await mainWindow.isAlwaysOnTop()
  } catch {
    return false
  }
}

/**
 * 创建弹出窗口
 */
export async function createPopupWindow(config: PopupConfig): Promise<void> {
  const backgroundColor = config.backgroundColor || getThemeBackgroundColor()
  const darkMode = isDarkMode()

  console.log('[popup] Creating popup window:', config.label, config.contentType)

  try {
    await invoke('create_popup_window', {
      config: {
        label: config.label,
        title: config.title,
        width: config.width,
        height: config.height,
        resizable: config.resizable ?? false,
        content_type: config.contentType,
        data: config.data ? JSON.stringify(config.data) : null,
        background_color: backgroundColor,
        dark_mode: darkMode,
        always_on_top: config.alwaysOnTop ?? false,
      },
    })
    console.log('[popup] Window created successfully:', config.label)
  } catch (e) {
    console.error('[popup] Failed to create window:', e)
    throw e
  }
}

/**
 * 关闭弹出窗口
 */
export async function closePopupWindow(label: string): Promise<void> {
  await invoke('close_popup_window', { label })
}

/**
 * 向弹出窗口发送数据
 */
export async function sendPopupData(
  label: string,
  data: Record<string, unknown>
): Promise<void> {
  await invoke('send_popup_data', {
    label,
    data: JSON.stringify(data),
  })
}

/**
 * 向主窗口发送数据
 */
export async function sendToMain(
  event: string,
  data: Record<string, unknown>
): Promise<void> {
  await invoke('send_to_main', {
    event,
    data: JSON.stringify(data),
  })
}

/**
 * 获取主窗口位置
 */
export async function getMainWindowPosition(): Promise<{ x: number; y: number }> {
  const [x, y] = await invoke<[number, number]>('get_main_window_position')
  return { x, y }
}

/**
 * 设置弹出窗口位置
 */
export async function setPopupPosition(
  label: string,
  x: number,
  y: number
): Promise<void> {
  await invoke('set_popup_position', { label, x, y })
}

/**
 * 创建相对主窗口定位的弹出窗口
 * @param config 弹窗配置
 * @param position 定位方式：'right' 右侧, 'center' 居中, 'cursor' 鼠标位置
 */
export async function createPopupWindowAt(
  config: PopupConfig,
  position: 'right' | 'center' | 'cursor' = 'right'
): Promise<void> {
  const mainWindow = getCurrentWindow()
  const mainPosition = await mainWindow.outerPosition()
  const mainSize = await mainWindow.innerSize()

  let x: number, y: number

  switch (position) {
    case 'right':
      x = mainPosition.x + mainSize.width + 10
      y = mainPosition.y
      break
    case 'center':
      x = mainPosition.x + (mainSize.width - config.width) / 2
      y = mainPosition.y + (mainSize.height - config.height) / 2
      break
    case 'cursor':
      // 使用鼠标位置（需要在调用时传入）
      x = mainPosition.x + 100
      y = mainPosition.y + 100
      break
    default:
      x = mainPosition.x
      y = mainPosition.y
  }

  // 先创建窗口
  await createPopupWindow(config)

  // 然后设置位置
  await setPopupPosition(config.label, x, y)
}

/**
 * 监听主窗口事件
 */
export async function listenToMain<T = unknown>(
  event: string,
  handler: (data: T) => void
): Promise<UnlistenFn> {
  return listen<string>(event, (e) => {
    try {
      const data = JSON.parse(e.payload) as T
      handler(data)
    } catch {
      handler(e.payload as T)
    }
  })
}

/**
 * 显示帮助窗口
 */
export async function showHelpWindow(): Promise<void> {
  await createPopupWindowAt(
    {
      label: 'popup-help',
      title: '帮助',
      width: 450,
      height: 650,
      resizable: false,
      contentType: 'help',
    },
    'center'
  )
}

/**
 * 显示关于窗口
 */
export async function showAboutWindow(): Promise<void> {
  await createPopupWindowAt(
    {
      label: 'popup-about',
      title: '关于 TypeVault',
      width: 450,
      height: 650,
      resizable: false,
      contentType: 'about',
    },
    'center'
  )
}

/**
 * 统计窗口数据类型
 */
export interface StatsData {
  totalFaces: number
  systemFaceCount: number
  userFaceCount: number
  totalSize: number
  systemSize: number
  userSize: number
  duplicateCount: number
  duplicateSize: number
  coreFonts: number
  coreFontsSize: number
  byScript: Record<string, number>
  byCoreType: Array<{ name: string; type: string; count: number }>
  duplicateReport: {
    total_count: number
    stats: { savable_space: number }
    format_duplicates: unknown[]
    version_duplicates: unknown[]
    path_duplicates: unknown[]
    name_duplicates: unknown[]
  } | null
}

/**
 * 显示统计窗口
 */
export async function showStatsWindow(data?: StatsData): Promise<void> {
  const darkMode = localStorage.getItem('typevault_darkMode') === 'true'
  const bgColor = darkMode ? '#292a2d' : '#fafafa'
  
  console.log('[showStatsWindow] 开始创建统计窗口...', { 
    label: 'popup-stats', 
    title: '字体分析报告',
    width: 450,
    height: 650,
    data: !!data
  })
  
  try {
    await invoke('create_popup_window', {
      config: {
        label: 'popup-stats',
        title: '字体分析报告',
        width: 450,
        height: 650,
        resizable: false,
        content_type: 'stats',
        data: data ? JSON.stringify(data) : null,
        background_color: bgColor,
        dark_mode: darkMode,
        always_on_top: false,
      },
    })
    console.log('[showStatsWindow] 统计窗口创建成功')
  } catch (e) {
    console.error('[showStatsWindow] 创建失败:', e)
  }
}

/**
 * 设置窗口数据类型
 */
export interface SettingsData {
  cardDisplayOptions: {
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
  }
  showTotalSize: boolean
  showCurrentFontSize: boolean
  previewText: string
  fontSize: number
  deleteEnabled: boolean
  minSidebarItems: string[]
}

/**
 * 显示设置窗口
 */
export async function showSettingsWindow(data?: SettingsData): Promise<void> {
  await createPopupWindowAt(
    {
      label: 'popup-settings',
      title: '设置',
      width: 450,
      height: 650,
      resizable: false,
      contentType: 'settings',
      data: data as unknown as Record<string, unknown>,
    },
    'center'
  )
}

/**
 * 通用弹出对话框
 */
export async function showPopupDialog(
  contentType: 'help' | 'about' | 'stats' | 'favorite-settings' | 'tag-settings' | 'lang-settings',
  title: string,
  width: number = 500,
  height: number = 600
): Promise<void> {
  await createPopupWindowAt(
    {
      label: `popup-${contentType}`,
      title,
      width,
      height,
      resizable: false,
      contentType,
    },
    'center'
  )
}

/**
 * 显示侧边栏弹出面板
 */
export async function showSidebarPopup(
  source: string,
  items: Array<{ label: string; value: string; count?: number; active?: boolean }>
): Promise<void> {
  await createPopupWindowAt(
    {
      label: `popup-sidebar-${source}`,
      title: source,
      width: 160,
      height: Math.min(items.length * 40 + 60, 400),
      contentType: 'sidebar-popup',
      data: {
        title: source,
        items,
      },
    },
    'right'
  )
}

/**
 * 对比窗口数据类型
 */
export interface CompareFont {
  path: string
  family: string
  family_zh?: string | null
  weight?: number
}

export interface CompareData {
  fonts: CompareFont[]
  previewText: string
  fontSize: number
}

/**
 * 显示对比窗口
 */
export async function showCompareWindow(data: CompareData): Promise<void> {
  await createPopupWindowAt(
    {
      label: 'popup-compare',
      title: '字体对比',
      width: 650,
      height: 500,
      resizable: true,
      contentType: 'compare',
      data: data as unknown as Record<string, unknown>,
    },
    'center'
  )
}

/**
 * 更新对比窗口数据
 */
export async function updateCompareData(data: CompareData): Promise<void> {
  await sendPopupData('popup-compare', data as unknown as Record<string, unknown>)
}

/**
 * 关闭对比窗口
 */
export async function closeCompareWindow(): Promise<void> {
  await closePopupWindow('popup-compare')
}

/**
 * 字体详情窗口数据类型
 */
export interface FontDetailData {
  family: string
  family_zh?: string | null
  style: string
  weight: number
  is_italic: boolean
  path: string
  file_size: number
  is_variable: boolean
  format: string
  version?: string | null
  is_system: boolean
  scripts: string[]
  license?: string
}

/**
 * 显示字体详情窗口
 */
export async function showFontDetailWindow(data: FontDetailData): Promise<void> {
  await createPopupWindowAt(
    {
      label: 'popup-font-detail',
      title: '字体详情',
      width: 480,
      height: 620,
      resizable: false,
      contentType: 'font-detail',
      data: data as unknown as Record<string, unknown>,
    },
    'center'
  )
}

/**
 * 更新字体详情窗口数据
 */
export async function updateFontDetailData(data: FontDetailData): Promise<void> {
  await sendPopupData('popup-font-detail', data as unknown as Record<string, unknown>)
}

/**
 * 关闭字体详情窗口
 */
export async function closeFontDetailWindow(): Promise<void> {
  await closePopupWindow('popup-font-detail')
}

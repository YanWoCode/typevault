/**
 * TypeVault 字体类型定义
 */

// 字体权限分类
export type FontCategory = 'Free' | 'Shareware' | 'Commercial' | 'SystemCore' | 'Unknown'

// 核心字体类型
export type CoreType = 
  | 'CJKSans'      // 中文黑体
  | 'CJKSerif'     // 中文宋体
  | 'LatinSans'    // 西文无衬线
  | 'LatinSerif'   // 西文衬线
  | 'LatinMono'    // 西文等宽
  | 'Symbol'       // 符号字体

// 字体数据结构（与 Rust FontInfo 匹配）
export interface FontInfo {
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
  version: string | null
  category: FontCategory
  core_type: CoreType | null
  file_hash: string | null  // 文件内容哈希（SHA-256）
  file_name?: string
  tags?: string[]
}

// 字体分组（字族模式）
export interface FontGroup extends FontInfo {
  family: string
  variants: FontInfo[]
}

// 扫描统计
export interface ScanStats {
  system_fonts: number
  user_fonts: number
  by_script: Record<string, number>
  core_fonts: number
  core_fonts_size: number
}

// 扫描结果
export interface ScanResult {
  count: number
  fonts: FontInfo[]
  elapsed_ms: number
  errors: string[]
  stats: ScanStats
}

// 已禁用字体信息
export interface DisabledFontInfo {
  family: string
  family_zh: string | null
  style: string
  path: string
  file_name: string
}

// 重复字体
export interface DuplicateFont {
  path: string
  filename: string
  version: string | null
  is_system: boolean
  file_size: number
  postscript_name: string | null
  format: string
  file_hash: string | null  // 文件内容哈希（SHA-256）
  is_true_duplicate: boolean  // 是否为真重复（哈希匹配）
}

// 重复字体组
export interface DuplicateGroup {
  dup_type: string
  family: string
  weight: number
  is_italic: boolean
  fonts: DuplicateFont[]
  explanation: string
  suggestion: string
}

// 扫描报告
export interface ScanReport {
  total: number
  totalSize: number
  system: number
  systemSize: number
  user: number
  userSize: number
  elapsedMs?: number
  byScript: Record<string, number>
  coreFonts?: number
  coreFontsSize?: number
}

// 窗口模式
export type WindowMode = 'minimal' | 'window'

// 视图模式
export type ViewMode = 'card' | 'list'

// 排序模式
export type SortMode = 'pinyin' | 'alphabet'

// 用户标签
export interface UserTag {
  name: string
  count: number
}

// 字体标签映射
export type FontTagsMap = Record<string, string[]>

// 用户授权标记
export type UserLicenseMap = Record<string, string>

// 平台能力描述（供前端动态渲染 UI）
export interface PlatformCapabilities {
  /** 是否可以管理系统字体（Linux: true, Windows: false） */
  can_manage_system_fonts: boolean
  /** 删除是否需要重启（Linux: false, Windows: true） */
  delete_requires_reboot: boolean
  /** 是否支持临时激活（Linux: false, Windows: true） */
  supports_temp_activation: boolean
  /** 是否支持禁用功能（Linux: true, Windows: false） */
  supports_disable: boolean
  /** 平台名称 */
  platform_name: string
}
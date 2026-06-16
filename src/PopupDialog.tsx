/**
 * Copyright (c) 2026 buyike (TypeVault)
 * SPDX-License-Identifier: GPL-3.0-or-later
 * 
 * 弹出对话框组件 - 用于子窗口显示
 */

import React, { useState, useEffect } from 'react'
import { open as openUrl } from '@tauri-apps/plugin-shell'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import type { UnlistenFn } from '@tauri-apps/api/event'
import './index.css'
import logoHorizontal from './icons/logo-horizontal.svg'
import logoHorizontalDark from './icons/logo-horizontal-dark.svg'
import { PinIcon, CloseIcon } from './components/ui/Icons'
import { getWeightName } from './utils/fontUtils'
import { WeightDropdown } from './components/common'
import type { WeightOption } from './components/common'
import type { PlatformCapabilities } from './types/font'
import { getCurrentWindowSafe } from './utils/tauriWindow'

const DEFAULT_PREVIEW_TEXT = 'HOT SALE 50% OFF\nNEW ARRIVAL | FREE SHIPPING\nJUALAN HEBAT\nHarga Istimewa | Penghantaran Percuma\nAa Bb Cc 1234567890'

// 折叠图标
function ChevronIcon({ expanded }: { expanded: boolean }) {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 4.5l4 4 4-4" style={{ transform: expanded ? 'rotate(0deg)' : 'rotate(-90deg)', transformOrigin: 'center', transition: 'transform 0.15s ease' }}/>
    </svg>
  )
}

// 弹出对话框容器
function PopupContainer({ title, children }: { title: string; children: React.ReactNode }) {
  const window = getCurrentWindowSafe()
  
  const handleClose = async () => {
    await window.close()
  }
  
  const handleMouseDown = async (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('.popup-close')) return
    await window.startDragging()
  }
  
  return (
    <div className="popup-container app-layout">
      <div className="popup-header" onMouseDown={handleMouseDown}>
        <span className="popup-title">{title}</span>
        <button className="popup-close" onClick={handleClose}>
          <CloseIcon />
        </button>
      </div>
      <div className="popup-content">
        {children}
      </div>
    </div>
  )
}

// 帮助内容
function HelpContent() {
  // 平台能力探测
  const [capabilities, setCapabilities] = useState<PlatformCapabilities | null>(null)
  
  useEffect(() => {
    invoke<PlatformCapabilities>('get_platform_capabilities')
      .then(setCapabilities)
      .catch(console.error)
  }, [])
  
  // 根据能力判断
  const canManageSystemFonts = capabilities?.can_manage_system_fonts ?? true
  const platformName = capabilities?.platform_name ?? 'Unknown'
  
  return (
    <div className="help-sections">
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
        <div className="help-note">注：思源系列字体同时支持中日韩文字，按优先级归类为"中文"</div>
      </div>
      
      <div className="report-divider"></div>
      
      <div className="help-section">
        <div className="help-section-title">字体分类说明</div>
        <div className="help-section-desc">字体按照视觉风格自动分类，当前支持的分类：</div>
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
      
      <div className="report-divider"></div>
      
      <div className="help-section">
        <div className="help-section-title">字重对照表</div>
        <div className="help-section-desc">字体字重从细到粗的标准名称及中英文对照：</div>
        <table className="help-table">
          <thead><tr><th>数值</th><th>英文名</th><th>中文名</th></tr></thead>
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
        <div className="help-note">注：斜体(Italic)会在字重后标注"斜体"</div>
      </div>
      
      <div className="report-divider"></div>
      
      <div className="help-section">
        <div className="help-section-title">授权分类说明</div>
        <div className="help-section-desc">字体授权状态分为以下三类，仅供用户自行标记参考：</div>
        <table className="help-table">
          <thead><tr><th>类型</th><th>说明</th></tr></thead>
          <tbody>
            <tr><td>免费</td><td>可免费用于个人和商业用途</td></tr>
            <tr><td>收费</td><td>需要购买授权才能使用</td></tr>
            <tr><td>未知</td><td>授权状态未确认，请自行核实</td></tr>
          </tbody>
        </table>
        <div className="help-note">
          注：本软件无法联网查询授权信息，用户需自行标记。具体授权以字体官方协议为准。
        </div>
      </div>
      
      <div className="report-divider"></div>
      
      <div className="help-section">
        <div className="help-section-title">管理分类说明</div>
        <div className="help-section-desc">字体按来源和保护状态分为五类：</div>
        <table className="help-table">
          <thead><tr><th>分类</th><th>说明</th><th>操作权限</th></tr></thead>
          <tbody>
            <tr><td>核心字体</td><td>系统运行必需的最小字体集，系统自动识别</td><td>自动受保护</td></tr>
            <tr><td>系统字体</td><td>系统安装的字体</td><td>{canManageSystemFonts ? '可禁用' : '无法删除'}</td></tr>
            <tr><td>用户字体</td><td>用户自行安装的字体</td><td>自由管理</td></tr>
            <tr><td>受保护字体</td><td>用户手动标记的字体（右键菜单设置）</td><td>不可删除</td></tr>
            <tr><td>重复字体</td><td>检测到的重复字体文件</td><td>可删除重复项</td></tr>
          </tbody>
        </table>
      </div>

      <div className="report-divider"></div>

      <div className="help-section">
        <div className="help-section-title">禁用与删除说明</div>
        <div className="help-section-desc">禁用和删除是两种不同的字体管理方式：</div>
        <table className="help-table">
          <thead><tr><th>操作</th><th>效果</th><th>恢复方式</th></tr></thead>
          <tbody>
            <tr><td>禁用</td><td>字体从系统中隐藏，但文件仍保留</td><td>底部"已禁用"面板中启用</td></tr>
            <tr><td>删除</td><td>字体文件被删除，删除前自动备份</td><td>从备份目录手动恢复</td></tr>
          </tbody>
        </table>
        <div className="help-note">备份位置：删除的字体文件会自动备份到 {platformName.includes('Windows') ? '...\\TypeVault\\backup\\' : '~/.typevault/backup/'}</div>
      </div>
    </div>
  )
}

// 关于内容
function AboutContent() {
  const [darkMode] = useState(() => {
    // 优先从 URL 参数读取
    const params = new URLSearchParams(window.location.search)
    const darkModeParam = params.get('darkMode')
    const savedDarkMode = localStorage.getItem('typevault_darkMode')
    return darkModeParam === 'true' || savedDarkMode === 'true'
  })
  
  return (
    <div className="about-content">
      <div className="about-logo-section">
        <img 
          src={darkMode ? logoHorizontalDark : logoHorizontal} 
          alt="TypeVault" 
          className="about-logo-img" 
        />
      </div>
      
      <div className="report-divider"></div>
      
      <div className="about-section">
        <div className="about-section-title">核心功能</div>
        <table className="help-table help-table-features">
          <tbody>
            <tr><td>智能管理</td><td>自动归类、字族聚合、批量操作</td></tr>
            <tr><td>设计适配</td><td>深色模式、边栏模式、信息导出</td></tr>
            <tr><td>纯净安全</td><td>本地运行、自动备份、隐私保护</td></tr>
          </tbody>
        </table>
      </div>
      
      <div className="report-divider"></div>
      
      <div className="about-section">
        <div className="about-section-title">隐私承诺</div>
        <div className="about-section-desc">
          字匣 是一款本地字体管理软件。不收集、不上传任何字体文件、系统信息或个人数据，所有操作均在本地完成。
        </div>
      </div>
      
      <div className="report-divider"></div>
      
      <div className="about-section">
        <div className="about-section-title">免责声明</div>
        <table className="help-table">
          <tbody>
            <tr>
              <td><strong>系统级风险</strong></td>
              <td>涉及系统级字体文件操作，不当使用可能导致系统界面字体丢失、乱码或应用程序显示异常</td>
            </tr>
            <tr>
              <td><strong>按原样提供</strong></td>
              <td>本软件开发以自用为主，按"原样"(AS-IS) 提供，不提供任何形式的明示或暗示担保</td>
            </tr>
            <tr>
              <td><strong>责任自负</strong></td>
              <td>操作前请自行备份重要数据，因使用导致的任何损失开发者不承担法律责任</td>
            </tr>
            <tr>
              <td><strong>备份说明</strong></td>
              <td>内置自动备份功能，但不保证100%恢复成功，建议保留系统级完整备份</td>
            </tr>
            <tr>
              <td><strong>特别说明</strong></td>
              <td>本软件完全免费，任何收费行为均为第三方冒充，请勿上当</td>
            </tr>
          </tbody>
        </table>
      </div>
      
      <div className="report-divider"></div>
      
      <div className="about-links">
        <span className="about-link" onClick={() => openUrl("https://gitee.com/buyike/typevault")}>Gitee</span>
        <span className="link-sep">|</span>
        <span className="about-link" onClick={() => openUrl("https://gitcode.com/buyike/TypeVault")}>GitCode</span>
      </div>
      
      <div className="about-copyright">
        Copyright © 2026 buyike (TypeVault)<br/>
        Licensed under GPL-3.0-or-later
      </div>
    </div>
  )
}

// 重复字体数据类型
interface DuplicateGroup {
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
}

interface DuplicateReport {
  total_count: number;
  stats: {
    format_count: number;
    version_count: number;
    path_count: number;
    name_count: number;
    savable_space: number;
  };
  format_duplicates: DuplicateGroup[];
  version_duplicates: DuplicateGroup[];
  path_duplicates: DuplicateGroup[];
  name_duplicates: DuplicateGroup[];
}

// 核心字体设置类型
interface CoreFontSettings {
  include_dejavu: boolean
  include_liberation: boolean
}

interface CoreFontReport {
  stats: {
    dejavu_count: number
    liberation_count: number
  }
  dejavu_fonts: Array<{ family: string; path: string }>
  liberation_fonts: Array<{ family: string; path: string }>
}

// 统计内容
function StatsContent() {
  const [stats] = useState<{
    total: number;
    totalSize: number;
    system: number;
    systemSize: number;
    user: number;
    userSize: number;
    elapsedMs?: number;
    byScript: Record<string, number>;
    coreFonts?: number;
    coreFontsSize?: number;
    timestamp?: number;
    byCoreType?: Array<{ name: string; type: string; count: number }>;
  } | null>(() => {
    const saved = localStorage.getItem('typevault_scanReport')
    if (saved) {
      try {
        return JSON.parse(saved)
      } catch {
        return null
      }
    }
    return null
  })
  const [duplicateReport] = useState<DuplicateReport | null>(() => {
    const savedDup = localStorage.getItem('typevault_duplicate_report')
    if (savedDup) {
      try {
        return JSON.parse(savedDup)
      } catch {
        return null
      }
    }
    return null
  })
  
  // 折叠状态 - 默认收缩所有分类
  const [collapsedCategories, setCollapsedCategories] = useState<Set<string>>(new Set(['format', 'version', 'path', 'name']))
  
  const toggleCategory = (category: string) => {
    setCollapsedCategories(prev => {
      const next = new Set(prev)
      if (next.has(category)) {
        next.delete(category)
      } else {
        next.add(category)
      }
      return next
    })
  }
  
  // 核心字体设置
  const [showCoreFontDialog, setShowCoreFontDialog] = useState(false)
  const [coreFontReport, _setCoreFontReport] = useState<CoreFontReport | null>(null)
  const [coreFontSettings, setCoreFontSettings] = useState<CoreFontSettings>(() => {
    const savedCoreSettings = localStorage.getItem('core_font_settings')
    if (savedCoreSettings) {
      try {
        return JSON.parse(savedCoreSettings)
      } catch {
        return { include_dejavu: false, include_liberation: false }
      }
    }
    return { include_dejavu: false, include_liberation: false }
  })
  
  // 格式化文件大小
  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return bytes + ' B'
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
    if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
    return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB'
  }
  
  if (!stats) {
    return (
      <div className="stats-placeholder">
        <p>暂无统计数据</p>
        <p>请在主窗口中扫描字体后再查看分析报告。</p>
      </div>
    )
  }
  
  // 语言分类显示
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
  
  const sortedScripts = allScripts
    .filter(script => (stats.byScript[script.key] || 0) > 0)
    .sort((a, b) => (stats.byScript[b.key] || 0) - (stats.byScript[a.key] || 0))
  
  return (
    <div className="stats-content">
      {/* 字体统计 */}
      <div className="report-block-title">字体统计</div>
      <div className="report-stats-columns">
        <div className="report-stat-col">
          <div className="report-stat-name">字体总数</div>
          <div className="report-stat-count">{stats.total}</div>
          <div className="report-stat-size">{formatFileSize(stats.totalSize)}</div>
        </div>
        <div className="report-stat-col">
          <div className="report-stat-name">系统字体</div>
          <div className="report-stat-count">{stats.system}</div>
          <div className="report-stat-size">{formatFileSize(stats.systemSize)}</div>
        </div>
        <div className="report-stat-col">
          <div className="report-stat-name">用户字体</div>
          <div className="report-stat-count">{stats.user}</div>
          <div className="report-stat-size">{formatFileSize(stats.userSize)}</div>
        </div>
        <div className="report-stat-col">
          <div className="report-stat-name">重复字体</div>
          <div className="report-stat-count">{duplicateReport?.total_count || 0}</div>
          <div className="report-stat-size">{duplicateReport ? formatFileSize(duplicateReport.stats.savable_space) : '0B'}</div>
        </div>
        <div className="report-stat-col">
          <div className="report-stat-name">核心字体</div>
          <div className="report-stat-count">{stats.coreFonts || 0}</div>
          <div className="report-stat-size">{formatFileSize(stats.coreFontsSize || 0)}</div>
        </div>
      </div>
      
      {/* 语言分类 */}
      <div className="report-divider"></div>
      <div className="report-block-title">语言分类</div>
      <div className="report-stats-inline">
        {sortedScripts.map(script => (
          <div key={script.key} className="report-stat-col-small">
            <div className="report-stat-name">{script.name}</div>
            <div className="report-stat-count">{stats.byScript[script.key] || 0}</div>
          </div>
        ))}
      </div>
      
      {/* 核心字体 */}
      {stats.byCoreType && stats.byCoreType.length > 0 && (
        <>
          <div className="report-divider"></div>
          <div className="report-block-title-row">
            <span className="report-block-title">核心字体</span>
          </div>
          <div className="help-note mt-4">
            建议保留：这些字体足够正常显示中英日韩内容（共 {stats.coreFonts || 0} 个文件）
          </div>
          <table className="help-table">
            <thead>
              <tr>
                <th className="th-font">字体</th>
                <th>类型</th>
                <th className="th-size text-right">文件数</th>
              </tr>
            </thead>
            <tbody>
              {stats.byCoreType.map((cat, idx) => (
                <tr key={idx}>
                  <td>{cat.name}</td>
                  <td>{cat.type}</td>
                  <td className="text-right">{cat.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      
      {/* 核心字体设置对话框 */}
      {showCoreFontDialog && (
        <div className="core-font-dialog-overlay" onClick={() => setShowCoreFontDialog(false)}>
          <div className="core-font-dialog" onClick={e => e.stopPropagation()}>
            <div className="core-font-dialog-header">
              <span className="core-font-dialog-title">核心字体设置</span>
              <button className="core-font-dialog-close" onClick={() => setShowCoreFontDialog(false)}>
                <CloseIcon />
              </button>
            </div>
            <div className="core-font-dialog-content">
              <div className="core-font-intro">
                <div className="core-font-intro-title">什么是核心字体？</div>
                <div className="core-font-intro-desc">
                  核心字体是指系统正常运行所需的最小字体集合。被标记为核心字体的字体将受到保护，不会被批量禁用或删除。
                </div>
              </div>
              
              {!coreFontReport ? (
                <div className="core-font-no-data">
                  <p>请先扫描字体以获取可选字体列表</p>
                </div>
              ) : (
                <>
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
                      onClick={() => {
                        localStorage.setItem('core_font_settings', JSON.stringify(coreFontSettings))
                        setShowCoreFontDialog(false)
                      }}
                    >
                      保存设置
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
      
      {/* 重复字体 */}
      {duplicateReport && duplicateReport.total_count > 0 && (
        <>
          <div className="report-divider"></div>
          <div className="duplicate-header">
            <span className="duplicate-title">重复字体 ({duplicateReport.total_count}组)</span>
            <span className="duplicate-savable">可节省 {formatFileSize(duplicateReport.stats.savable_space)}</span>
          </div>

          {/* 格式重复 */}
          {duplicateReport.format_duplicates.length > 0 && (
            <div className="duplicate-category">
              <div className="duplicate-category-header" onClick={() => toggleCategory('format')}>
                <span className="category-title">格式重复</span>
                <span className="category-count">{duplicateReport.format_duplicates.length}组</span>
                <ChevronIcon expanded={!collapsedCategories.has('format')} />
              </div>
              <div className="category-explanation">同一字体以不同格式存在（如OTF与T1/PFB）。</div>
              {!collapsedCategories.has('format') && renderDuplicateGroups(duplicateReport.format_duplicates, 'format')}
            </div>
          )}

          {/* 版本重复 */}
          {duplicateReport.version_duplicates.length > 0 && (
            <div className="duplicate-category">
              <div className="duplicate-category-header" onClick={() => toggleCategory('version')}>
                <span className="category-title">版本重复</span>
                <span className="category-count">{duplicateReport.version_duplicates.length}组</span>
                <ChevronIcon expanded={!collapsedCategories.has('version')} />
              </div>
              <div className="category-explanation">同一字体存在多个版本。</div>
              {!collapsedCategories.has('version') && renderDuplicateGroups(duplicateReport.version_duplicates, 'version')}
            </div>
          )}

          {/* 路径重复 */}
          {duplicateReport.path_duplicates.length > 0 && (
            <div className="duplicate-category">
              <div className="duplicate-category-header" onClick={() => toggleCategory('path')}>
                <span className="category-title">路径重复</span>
                <span className="category-count">{duplicateReport.path_duplicates.length}组</span>
                <ChevronIcon expanded={!collapsedCategories.has('path')} />
              </div>
              <div className="category-explanation">同一字体在多处安装。</div>
              {!collapsedCategories.has('path') && renderDuplicateGroups(duplicateReport.path_duplicates, 'path')}
            </div>
          )}

          {/* 名称重复 */}
          {duplicateReport.name_duplicates.length > 0 && (
            <div className="duplicate-category">
              <div className="duplicate-category-header" onClick={() => toggleCategory('name')}>
                <span className="category-title">名称重复</span>
                <span className="category-count">{duplicateReport.name_duplicates.length}组</span>
                <ChevronIcon expanded={!collapsedCategories.has('name')} />
              </div>
              <div className="category-explanation">不同文件使用了相同名称。</div>
              {!collapsedCategories.has('name') && renderDuplicateGroups(duplicateReport.name_duplicates, 'name')}
            </div>
          )}
        </>
      )}
    </div>
  )
}

// 渲染重复字体组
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
      case 'path': return font.path.length > 35 ? '...' + font.path.slice(-32) : font.path
      case 'version': return font.version || '—'
      default: return font.filename || '—'
    }
  }
  
  // 根据格式、重复类型和来源生成建议
  // 注意：现在后端只返回哈希相同的真重复，所以这些都是可以删除的副本
  const getFormatSuggestion = (format: string, isSystem: boolean) => {
    const fmt = format.toUpperCase()
    if (categoryType === 'format') {
      // 现代格式（OTF/TTF/OPENTYPE/TRUETYPE）
      if (fmt === 'OTF' || fmt === 'TTF' || fmt.includes('OPENTYPE') || fmt.includes('TRUETYPE')) {
        return '保留'
      }
      // 旧格式 Type1（T1/PFB/TYPE1）
      if (fmt === 'T1' || fmt === 'PFB' || fmt.includes('TYPE1')) {
        return isSystem ? '保留' : '可删除'
      }
      return '—'
    } else if (categoryType === 'version') {
      return '保留新版'
    } else if (categoryType === 'path') {
      return isSystem ? '保留' : '删副本'
    } else {
      return '删副本'
    }
  }
  
  // 字重转中文
  const getWeightName = (weight: number) => {
    const weightNames: Record<number, string> = {
      100: '细', 200: '超细', 300: '轻', 350: '半轻',
      400: '常规', 500: '中等', 600: '半粗',
      700: '粗', 800: '超粗', 900: '黑', 950: '超黑'
    }
    return weightNames[weight] || `${weight}`
  }
  
  return (
    <div className="duplicate-groups-list">
      {groups.map((group, groupIdx) => (
        <div key={`${group.family}-${group.weight}-${groupIdx}`} className="duplicate-family-item">
          <div 
            className="duplicate-family-header"
            onClick={() => {
              const el = document.getElementById(`dup-${categoryType}-${groupIdx}`)
              if (el) el.classList.toggle('expanded')
            }}
          >
            <span className="duplicate-family-name">{group.family}</span>
            <span className="duplicate-family-weight">{getWeightName(group.weight)}{group.is_italic ? '斜' : ''}</span>
            <span className="duplicate-family-count">{group.fonts.length}个副本</span>
            <span className="duplicate-family-arrow">›</span>
          </div>
          <div id={`dup-${categoryType}-${groupIdx}`} className="duplicate-family-detail">
            <table className="duplicate-files-table">
              <thead>
                <tr>
                  <th className="th-source">来源</th>
                  <th>{getThirdColumnHeader()}</th>
                  <th className="th-suggestion">建议</th>
                  <th className="th-size text-right">大小</th>
                  <th className="th-action"></th>
                </tr>
              </thead>
              <tbody>
                {group.fonts.map((font, fidx) => (
                  <tr key={fidx} className={fidx % 2 === 1 ? 'row-alt' : ''}>
                    <td className="dup-source">{font.is_system ? '系统' : '用户'}</td>
                    <td className="dup-info" title={categoryType === 'path' ? font.path : undefined}>
                      {getThirdColumnValue(font)}
                    </td>
                    <td className="dup-advice">{getFormatSuggestion(font.format, font.is_system)}</td>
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
                ))}
              </tbody>
            </table>
            <div className="duplicate-group-suggestion">
              <strong>建议：</strong>{group.suggestion}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

// 设置面板内容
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

interface SettingsData {
  cardDisplayOptions: CardDisplayOptions
  showTotalSize: boolean
  showCurrentFontSize: boolean
  previewText: string
  fontSize: number
  deleteEnabled: boolean
  minSidebarItems: string[]
  showFilterBar: boolean
}

// 发送设置变更到主窗口
async function sendSettingChange(type: string, option: string | null, value: unknown) {
  try {
    await invoke('send_to_main', { event: 'settings-change', data: JSON.stringify({ type, option, value }) })
  } catch (e) {
    console.error('[settings] Failed to send:', e)
  }
}

// 对比字体数据类型
interface CompareFont {
  path: string
  family: string
  family_zh?: string
  preferred_family?: string  // 字体真实名称，CSS font-family 优先使用
  weight?: number
  is_italic?: boolean
  variants?: CompareFont[]  // 可选的字重变体
}

interface CompareData {
  fonts: CompareFont[]
  previewText: string
  fontSize: number
}

// 对比内容
function CompareContent() {
    const tauriWindow = getCurrentWindowSafe()
    const windowLabel = tauriWindow.label
  
    const [fonts, setFonts] = useState<CompareFont[]>([])
    const [previewText, setPreviewText] = useState(DEFAULT_PREVIEW_TEXT)
    const [fontSize, setFontSize] = useState(48)
    const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)
    const [textAlign, setTextAlign] = useState<'left' | 'center' | 'right'>('center')
    const [alwaysOnTop, setAlwaysOnTop] = useState(false)
    const [tooltip, setTooltip] = useState<{ text: string; x: number; y: number } | null>(null)
  
    // 智能计算tooltip位置（与 App.tsx 统一）
    const calculateTooltipPos = (elementRect: DOMRect, text: string) => {
      const tooltipWidth = Math.min(text.length * 12 + 24, 400)
      const tooltipHeight = 28
      const gap = 8
      let finalX = elementRect.left + (elementRect.width - tooltipWidth) / 2
      let finalY = elementRect.top - tooltipHeight - gap
      if (finalX + tooltipWidth > window.innerWidth - 10) {
        finalX = window.innerWidth - tooltipWidth - 10
      }
      if (finalX < 10) {
        finalX = 10
      }
      if (elementRect.top - tooltipHeight - gap < 10) {
        finalY = elementRect.bottom + gap
      }
      return { x: finalX, y: finalY }
    }
  
    // 统一 tooltip 显示函数
    const showTooltip = (e: React.MouseEvent, text: string) => {
      const rect = e.currentTarget.getBoundingClientRect()
      const pos = calculateTooltipPos(rect, text)
      setTooltip({ text, x: pos.x, y: pos.y })
    }
  
    const hideTooltip = () => {
      setTooltip(null)
    }

  // 切换置顶
  const toggleAlwaysOnTop = async () => {
    const newState = !alwaysOnTop
    setAlwaysOnTop(newState)
    await tauriWindow.setAlwaysOnTop(newState)
  }

  // 更换字重
  const handleChangeWeight = (fontIndex: number, variant: Partial<CompareFont>) => {
    setFonts(prev => {
      const newFonts = [...prev]
      newFonts[fontIndex] = { ...newFonts[fontIndex], ...variant }
      return newFonts
    })
  }
  
  // 关闭窗口
  const handleClose = async () => {
    await tauriWindow.close()
  }
  
  // 拖拽窗口
  const handleMouseDown = async (e: React.MouseEvent) => {
    // 如果点击的是输入框、滑块或按钮，不触发拖拽
    if ((e.target as HTMLElement).closest('input, button')) return
    await tauriWindow.startDragging()
  }
  
  useEffect(() => {
    let unlistenFn: UnlistenFn | null = null
    
    const setup = async () => {
      unlistenFn = await listen<string>(`popup-data-${windowLabel}`, (event) => {
        try {
          const data: CompareData = JSON.parse(event.payload)
          if (data.fonts) {
            setFonts(data.fonts)
          }
          if (data.previewText) setPreviewText(data.previewText)
          if (data.fontSize) setFontSize(data.fontSize)
        } catch (e) {
          console.error('[compare] Failed to parse data:', e)
        }
      })
      
      await invoke('popup_ready', { label: windowLabel })
    }
    
    setup().catch(e => console.error('[compare] Setup failed:', e))
    
    return () => {
      if (unlistenFn) unlistenFn()
    }
  }, [windowLabel])
  
  const handlePreviewChange = async (text: string) => {
    setPreviewText(text)
    await invoke('send_to_main', { 
      event: 'compare-preview-change', 
      data: JSON.stringify({ previewText: text }) 
    })
  }
  
  const handleFontSizeChange = async (size: number) => {
    setFontSize(size)
    await invoke('send_to_main', { 
      event: 'compare-preview-change', 
      data: JSON.stringify({ fontSize: size }) 
    })
  }

  const handleRemoveFont = async (index: number) => {
    await invoke('send_to_main', {
      event: 'compare-remove',
      data: JSON.stringify({ index })
    })
  }

  // 清除全部并关闭窗口
  const handleClearAll = async () => {
    await invoke('send_to_main', {
      event: 'compare-clear',
      data: JSON.stringify({})
    })
    await tauriWindow.close()
  }

  // 对齐图标
  const AlignLeftIcon = () => (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor">
      <rect x="1" y="2" width="12" height="2" rx="0.5"/>
      <rect x="1" y="6" width="8" height="2" rx="0.5"/>
      <rect x="1" y="10" width="10" height="2" rx="0.5"/>
    </svg>
  )
  
  const AlignCenterIcon = () => (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor">
      <rect x="1" y="2" width="12" height="2" rx="0.5"/>
      <rect x="3" y="6" width="8" height="2" rx="0.5"/>
      <rect x="2" y="10" width="10" height="2" rx="0.5"/>
    </svg>
  )
  
  const AlignRightIcon = () => (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor">
      <rect x="1" y="2" width="12" height="2" rx="0.5"/>
      <rect x="5" y="6" width="8" height="2" rx="0.5"/>
      <rect x="3" y="10" width="10" height="2" rx="0.5"/>
    </svg>
  )

  // 清除图标 - 圆圈加X
  const ClearIcon = () => (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="9" cy="9" r="7.5"/>
      <line x1="6" y1="6" x2="12" y2="12"/>
      <line x1="12" y1="6" x2="6" y2="12"/>
    </svg>
  )

  // 渲染顶部控制栏
  const renderTopBar = () => (
    <div className="compare-top-bar">
      <textarea
        className="compare-input"
        value={previewText}
        onChange={(e) => handlePreviewChange(e.target.value)}
        placeholder="预览文字"
        rows={2}
      />
      <input
        type="range"
        className="compare-slider"
        min={12}
        max={120}
        value={fontSize}
        onChange={(e) => handleFontSizeChange(parseInt(e.target.value, 10))}
      />
      <span className="compare-size-label">{fontSize}px</span>
      <div className="compare-align-group">
        <button
          className={`compare-align-btn ${textAlign === 'left' ? 'active' : ''}`}
          onClick={() => setTextAlign('left')}
          onMouseEnter={(e) => showTooltip(e, '左对齐')}
          onMouseLeave={hideTooltip}
        >
          <AlignLeftIcon />
        </button>
        <button
          className={`compare-align-btn ${textAlign === 'center' ? 'active' : ''}`}
          onClick={() => setTextAlign('center')}
          onMouseEnter={(e) => showTooltip(e, '居中')}
          onMouseLeave={hideTooltip}
        >
          <AlignCenterIcon />
        </button>
        <button
          className={`compare-align-btn ${textAlign === 'right' ? 'active' : ''}`}
          onClick={() => setTextAlign('right')}
          onMouseEnter={(e) => showTooltip(e, '右对齐')}
          onMouseLeave={hideTooltip}
        >
          <AlignRightIcon />
        </button>
      </div>
      {/* 窗口控制按钮组 */}
      <div className="compare-window-controls">
        {/* 置顶按钮 */}
        <button
          className={`window-btn${alwaysOnTop ? ' active' : ''}`}
          onClick={toggleAlwaysOnTop}
          onMouseEnter={(e) => showTooltip(e, alwaysOnTop ? '取消置顶' : '窗口置顶')}
          onMouseLeave={hideTooltip}
        >
          <PinIcon />
        </button>
        {/* 清除按钮 */}
        <button className="window-btn clear-btn" onClick={handleClearAll} onMouseEnter={(e) => showTooltip(e, '清除全部')} onMouseLeave={hideTooltip}>
          <ClearIcon />
        </button>
        {/* 关闭按钮 */}
        <button className="window-btn close-btn" onClick={handleClose} onMouseEnter={(e) => showTooltip(e, '关闭')} onMouseLeave={hideTooltip}>
          <CloseIcon />
        </button>
      </div>
    </div>
  )

  if (fonts.length === 0) {
    return (
      <div className="compare-page" onMouseDown={handleMouseDown}>
        {/* 顶部控制栏 */}
        {renderTopBar()}
        {/* 空状态 */}
        <div className="compare-empty-full">
          <span className="compare-empty-icon">⚖</span>
          <span>暂无对比字体</span>
        </div>
        {/* Tooltip */}
        {tooltip && (
          <div className="global-tooltip" style={{ left: tooltip.x, top: tooltip.y }}>
            {tooltip.text}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="compare-page" onMouseDown={handleMouseDown}>
      {/* 顶部控制栏 */}
      {renderTopBar()}

      {/* 字体列表 - 表格式 */}
      <div className="compare-table">
        {fonts.map((font, index) => (
          <div
            key={font.path}
            className="compare-row"
            onMouseEnter={() => setHoveredIndex(index)}
            onMouseLeave={() => setHoveredIndex(null)}
          >
            {/* 预览文字 */}
            <div
              className={`compare-preview-text align-${textAlign}`}
              style={{
                fontFamily: `"${font.preferred_family || font.family}"`,
                fontSize: `${fontSize}px`
              }}
            >
              {previewText}
            </div>
            {/* 行右侧关闭按钮 */}
            <button className="compare-row-remove-btn" onClick={() => handleRemoveFont(index)} onMouseEnter={(e) => showTooltip(e, '移除')} onMouseLeave={hideTooltip}>×</button>
            {/* 悬浮时显示字体名称和字重，右对齐时在左边 */}
            <div className={`compare-font-info align-${textAlign} ${hoveredIndex === index ? 'visible' : ''}`}>
              <div className="compare-font-info-row">
                <span className="compare-font-name">{font.family_zh || font.family}</span>
              </div>
              <div className="compare-font-info-row">
                <WeightDropdown
                  value={{ weight: font.weight ?? 400, is_italic: font.is_italic }}
                  options={(font.variants?.map(v => ({ weight: v.weight ?? 400, is_italic: v.is_italic })) as WeightOption[]) || [{ weight: font.weight ?? 400, is_italic: font.is_italic }]}
                  onChange={(v) => handleChangeWeight(index, { weight: v.weight ?? 400, is_italic: v.is_italic })}
                  triggerClassName={`compare-font-weight-btn ${font.variants && font.variants.length > 1 ? 'clickable' : ''}`}
                  formatLabel={(opt) => opt.is_italic ? `${getWeightName(opt.weight ?? 400)}斜体` : getWeightName(opt.weight ?? 400)}
                />
              </div>
            </div>
          </div>
        ))}
      </div>
      {/* Tooltip */}
      {tooltip && (
        <div className="global-tooltip" style={{ left: tooltip.x, top: tooltip.y }}>
          {tooltip.text}
        </div>
      )}
    </div>
  )
}

// 勾选图标 - 移到组件外部避免渲染时创建
function CheckIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M2 6l3 3 5-6"/>
    </svg>
  )
}

// 设置内容
function SettingsContent() {
  const tauriWindow = getCurrentWindowSafe()
  const windowLabel = tauriWindow.label
  
  const [displayOptions, setDisplayOptions] = useState<CardDisplayOptions>({
    showName: true, showWeight: true, showLicense: true, showScript: true,
    showSource: true, showCopy: true, showFavorite: true, showCompare: true,
    showTag: true, showDisable: true, showDelete: true
  })
  const [_showTotalSize, setShowTotalSize] = useState(false)
  const [_showCurrentFontSize, setShowCurrentFontSize] = useState(false)
  const [previewText, setPreviewText] = useState(DEFAULT_PREVIEW_TEXT)
  const [fontSize, setFontSize] = useState(36)
  const [tempPreviewText, setTempPreviewText] = useState(DEFAULT_PREVIEW_TEXT)
  const [tempFontSize, setTempFontSize] = useState(36)
  const [deleteEnabled, setDeleteEnabled] = useState(false)
  const [minSidebarItems, setMinSidebarItems] = useState<string[]>(['全部', '用户', '收藏', '标签'])
  const [showFilterBar, setShowFilterBar] = useState(false)
  
  useEffect(() => {
    const unlisten = listen<string>(`popup-data-${windowLabel}`, (event) => {
      try {
        const data: SettingsData = JSON.parse(event.payload)
        if (data.cardDisplayOptions) setDisplayOptions(data.cardDisplayOptions)
        if (data.showTotalSize !== undefined) setShowTotalSize(data.showTotalSize)
        if (data.showCurrentFontSize !== undefined) setShowCurrentFontSize(data.showCurrentFontSize)
        if (data.previewText !== undefined) {
          setPreviewText(data.previewText)
          setTempPreviewText(data.previewText)
        }
        if (data.fontSize !== undefined) {
          setFontSize(data.fontSize)
          setTempFontSize(data.fontSize)
        }
        if (data.deleteEnabled !== undefined) setDeleteEnabled(data.deleteEnabled)
        if (data.minSidebarItems !== undefined) setMinSidebarItems(data.minSidebarItems)
        if (data.showFilterBar !== undefined) setShowFilterBar(data.showFilterBar)
      } catch (e) {
        console.error('[settings] Failed to parse data:', e)
      }
    })
    
    invoke('popup_ready', { label: windowLabel })
    
    return () => {
      unlisten.then(fn => fn())
    }
  }, [windowLabel])
  
  const toggleOption = (key: keyof CardDisplayOptions) => {
    const newValue = !displayOptions[key]
    setDisplayOptions(prev => ({ ...prev, [key]: newValue }))
    sendSettingChange('cardDisplayOption', key, newValue)
  }
  
  // 边栏栏目切换
  const toggleMinSidebarItem = (item: string) => {
    const newItems = minSidebarItems.includes(item)
      ? minSidebarItems.filter(i => i !== item)
      : [...minSidebarItems, item]
    setMinSidebarItems(newItems)
    sendSettingChange('minSidebarItems', null, newItems)
  }

  return (
    <div className="settings-content">
      {/* 预览设置 */}
      <div className="settings-title">预览设置</div>
      <div className="settings-preview-row">
        <textarea
          className="settings-text-input"
          value={tempPreviewText}
          onChange={e => setTempPreviewText(e.currentTarget.value)}
          placeholder="预览文字"
          rows={3}
        />
        <div className="settings-size-wrapper">
          <input 
            type="number"
            className="settings-size-input"
            value={tempFontSize}
            onChange={e => setTempFontSize(parseInt(e.currentTarget.value) || 36)}
            min={12}
            max={120}
          />
          <span className="settings-size-unit">px</span>
        </div>
        <button 
          className="settings-save-btn"
          onClick={() => {
            setPreviewText(tempPreviewText)
            setFontSize(tempFontSize)
            sendSettingChange('previewText', null, tempPreviewText)
            sendSettingChange('fontSize', null, tempFontSize)
          }}
        >
          保存
        </button>
      </div>
      
      <div className="report-divider"></div>
      
      {/* 属性栏设置 */}
      <div className="settings-title">属性栏</div>
      <div className="settings-row settings-row-toggle">
        <span className="settings-desc-text">在内容区上方显示，可快速筛选语种/标签</span>
        <div
          className={`settings-toggle ${showFilterBar ? 'on' : ''}`}
          onClick={() => {
            const newValue = !showFilterBar
            setShowFilterBar(newValue)
            sendSettingChange('showFilterBar', null, newValue)
          }}
        >
          <div className="settings-toggle-knob"></div>
        </div>
      </div>
      
      <div className="report-divider"></div>
      
      {/* 卡片设置 */}
      <div className="settings-title">卡片设置</div>
      
      {/* 卡片设置框 - 两行对齐 */}
      <div className="settings-card-box">
        {/* 第一行 */}
        <div className="settings-card-row">
          <label className="settings-checkbox-item" onClick={() => toggleOption('showName')}>
            <span className="settings-checkbox-label">名称</span>
            <span className={`settings-checkbox ${displayOptions.showName ? 'checked' : ''}`}>
              {displayOptions.showName && <CheckIcon />}
            </span>
          </label>
          <label className="settings-checkbox-item" onClick={() => toggleOption('showWeight')}>
            <span className="settings-checkbox-label">字重</span>
            <span className={`settings-checkbox ${displayOptions.showWeight ? 'checked' : ''}`}>
              {displayOptions.showWeight && <CheckIcon />}
            </span>
          </label>
          <label className="settings-checkbox-item" onClick={() => toggleOption('showLicense')}>
            <span className="settings-checkbox-label">授权</span>
            <span className={`settings-checkbox ${displayOptions.showLicense ? 'checked' : ''}`}>
              {displayOptions.showLicense && <CheckIcon />}
            </span>
          </label>
          <label className="settings-checkbox-item" onClick={() => toggleOption('showScript')}>
            <span className="settings-checkbox-label">语种</span>
            <span className={`settings-checkbox ${displayOptions.showScript ? 'checked' : ''}`}>
              {displayOptions.showScript && <CheckIcon />}
            </span>
          </label>
          <label className="settings-checkbox-item" onClick={() => toggleOption('showSource')}>
            <span className="settings-checkbox-label">来源</span>
            <span className={`settings-checkbox ${displayOptions.showSource ? 'checked' : ''}`}>
              {displayOptions.showSource && <CheckIcon />}
            </span>
          </label>
        </div>
        
        {/* 第二行 */}
        <div className="settings-card-row stripe">
          <label className="settings-checkbox-item" onClick={() => toggleOption('showCopy')}>
            <span className="settings-checkbox-label">复制</span>
            <span className={`settings-checkbox ${displayOptions.showCopy ? 'checked' : ''}`}>
              {displayOptions.showCopy && <CheckIcon />}
            </span>
          </label>
          <label className="settings-checkbox-item" onClick={() => toggleOption('showFavorite')}>
            <span className="settings-checkbox-label">收藏</span>
            <span className={`settings-checkbox ${displayOptions.showFavorite ? 'checked' : ''}`}>
              {displayOptions.showFavorite && <CheckIcon />}
            </span>
          </label>
          <label className="settings-checkbox-item" onClick={() => toggleOption('showCompare')}>
            <span className="settings-checkbox-label">对比</span>
            <span className={`settings-checkbox ${displayOptions.showCompare ? 'checked' : ''}`}>
              {displayOptions.showCompare && <CheckIcon />}
            </span>
          </label>
          <label className="settings-checkbox-item" onClick={() => toggleOption('showTag')}>
            <span className="settings-checkbox-label">标签</span>
            <span className={`settings-checkbox ${displayOptions.showTag ? 'checked' : ''}`}>
              {displayOptions.showTag && <CheckIcon />}
            </span>
          </label>
          <label className="settings-checkbox-item" onClick={() => toggleOption('showDisable')}>
            <span className="settings-checkbox-label">禁用</span>
            <span className={`settings-checkbox ${displayOptions.showDisable ? 'checked' : ''}`}>
              {displayOptions.showDisable && <CheckIcon />}
            </span>
          </label>
          <label className="settings-checkbox-item" onClick={() => toggleOption('showDelete')}>
            <span className="settings-checkbox-label">删除</span>
            <span className={`settings-checkbox ${displayOptions.showDelete ? 'checked' : ''}`}>
              {displayOptions.showDelete && <CheckIcon />}
            </span>
          </label>
        </div>
      </div>

      <div className="report-divider"></div>

      {/* 边栏栏目设置 */}
      <div className="settings-title">边栏栏目</div>
      <div className="settings-desc-text">选择边栏模式顶部显示的栏目图标</div>
      <div className="settings-sidebar-items">
        {['全部', '系统', '用户', '收藏', '标签'].map(item => (
          <label 
            key={item} 
            className={`settings-sidebar-item ${minSidebarItems.includes(item) ? 'active' : ''}`}
            onClick={() => toggleMinSidebarItem(item)}
          >
            <span className="settings-sidebar-label">{item}</span>
            <span className={`settings-checkbox ${minSidebarItems.includes(item) ? 'checked' : ''}`}>
              {minSidebarItems.includes(item) && <CheckIcon />}
            </span>
          </label>
        ))}
      </div>

      <div className="report-divider"></div>

      {/* 一键操作 */}
      <div className="settings-title">批量操作</div>
      <div className="settings-desc-text">仅针对系统非核心字体，用户字体和系统核心字体不在操作范围。</div>
      <div className="settings-desc-text">禁用的字体可以从主窗口底部"已禁用"面板中恢复。</div>
      <div className="settings-desc-text">删除的字体可以从<a className="text-link" onClick={async () => { try { await invoke('open_backup_folder') } catch (e) { console.error(e) } }}>备份文件夹</a>手动恢复或彻底删除。</div>
      <div className="settings-desc-text">删除字体需要系统管理员权限（权限仅本次有效）。</div>
      <div className="settings-warning-box">
        <div className="settings-warning-item danger">重要：删除功能为测试功能，请谨慎使用。</div>
      </div>
      <div className="settings-batch-actions">
        <button 
          className="settings-batch-btn disable"
          onClick={() => {
            sendSettingChange('oneClickAction', null, 'disable')
            tauriWindow.close()
          }}
        >
          一键禁用
        </button>
        <button 
          className="settings-batch-btn delete"
          onClick={() => {
            sendSettingChange('oneClickAction', null, 'delete')
            tauriWindow.close()
          }}
        >
          一键删除
        </button>
      </div>
    </div>
  )
}

// 字体详情数据类型
interface FontDetailData {
  path: string
  family: string
  family_zh?: string
  preferred_family?: string  // 字体真实名称，CSS font-family 优先使用
  weight: number
  is_italic: boolean
  style?: string
  version?: string
  format?: string
  file_size: number
  scripts?: string[]
  is_system: boolean
  is_variable: boolean
  license?: string
  postscript_name?: string | null
}

// 字体详情内容
function FontDetailContent() {
  const tauriWindow = getCurrentWindowSafe()
  const windowLabel = tauriWindow.label
  
  const [fontData, setFontData] = useState<FontDetailData | null>(null)
  
  useEffect(() => {
    let unlistenFn: UnlistenFn | null = null
    
    const setup = async () => {
      unlistenFn = await listen<string>(`popup-data-${windowLabel}`, (event) => {
        try {
          const data: FontDetailData = JSON.parse(event.payload)
          setFontData(data)
        } catch (e) {
          console.error('[font-detail] Failed to parse data:', e)
        }
      })
      
      await invoke('popup_ready', { label: windowLabel })
    }
    
    setup().catch(e => console.error('[font-detail] Setup failed:', e))
    
    return () => {
      if (unlistenFn) unlistenFn()
    }
  }, [windowLabel])
  
  // 格式化文件大小
  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return bytes + ' B'
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
  }
  
  if (!fontData) {
    return <div className="compare-empty">加载中...</div>
  }
  
  // CSS font-family 优先使用 preferred_family（字体真实名称）
  const fontFamily = fontData.preferred_family || fontData.family
  const fontFamilyZh = fontData.family_zh || fontData.family
  const fontWeight = fontData.weight
  const fontStyle = fontData.is_italic ? 'italic' : 'normal'
  const scripts = [...new Set(fontData.scripts || [])]
  
  return (
    <div className="font-detail-content">
      {/* 预览区域 */}
      <div className="font-detail-preview-box">
        <div 
          className="preview-row preview-title" 
          style={{ fontFamily: `"${fontFamily}"`, fontWeight, fontStyle }}
        >
          {fontFamilyZh}
        </div>
        <div 
          className="preview-row preview-sample" 
          style={{ fontFamily: `"${fontFamily}"`, fontWeight, fontStyle }}
        >
          0123456789
        </div>
        <div 
          className="preview-row preview-sample" 
          style={{ fontFamily: `"${fontFamily}"`, fontWeight, fontStyle }}
        >
          ABCDEFGHIJKLMNOPQRSTUVWXYZ
        </div>
        <div 
          className="preview-row preview-sample" 
          style={{ fontFamily: `"${fontFamily}"`, fontWeight, fontStyle }}
        >
          abcdefghijklmnopqrstuvwxyz
        </div>
        <div 
          className="preview-row preview-sample" 
          style={{ fontFamily: `"${fontFamily}"`, fontWeight, fontStyle }}
        >
          ，。！？、；：""【】（）《》—…·
        </div>
      </div>
      
      {/* 信息区域 */}
      <div className="font-detail-info">
        <div className="info-row">
          <div className="info-cell">
            <span className="info-label">字体名称</span>
            <span className="info-value name-value">{fontFamilyZh}</span>
          </div>
          <div className="info-cell">
            <span className="info-label">PostScript</span>
            <span className="info-value">{fontData.postscript_name || fontFamily}</span>
          </div>
        </div>
        <div className="info-row three-col">
          <div className="info-cell">
            <span className="info-label">字重</span>
            <span className="info-value">{fontData.style || '常规'} ({fontWeight})</span>
          </div>
          <div className="info-cell">
            <span className="info-label">样式</span>
            <span className="info-value">{fontData.is_italic ? '斜体' : '常规'}</span>
          </div>
          <div className="info-cell">
            <span className="info-label">版本</span>
            <span className="info-value">{fontData.version || '未知'}</span>
          </div>
        </div>
        <div className="info-row">
          <div className="info-cell">
            <span className="info-label">格式</span>
            <span className="info-value">{fontData.format || '未知'}</span>
          </div>
          <div className="info-cell">
            <span className="info-label">文件大小</span>
            <span className="info-value">{formatFileSize(fontData.file_size || 0)}</span>
          </div>
        </div>
        <div className="info-row">
          <div className="info-cell full">
            <span className="info-label">支持语种</span>
            <span className="info-value">{scripts.join('、') || '未知'}</span>
          </div>
        </div>
        <div className="info-row">
          <div className="info-cell full">
            <span className="info-label">文件路径</span>
            <span className="info-value path-value">{fontData.path}</span>
          </div>
        </div>
        <div className="info-row three-col">
          <div className="info-cell">
            <span className="info-label">来源</span>
            <span className="info-value">{fontData.is_system ? '系统' : '用户'}</span>
          </div>
          <div className="info-cell">
            <span className="info-label">可变字体</span>
            <span className="info-value">{fontData.is_variable ? '是' : '否'}</span>
          </div>
          <div className="info-cell">
            <span className="info-label">授权状态</span>
            <span className="info-value">{fontData.license || '未知'}</span>
          </div>
        </div>
      </div>
    </div>
  )
}

// 主组件
export default function PopupDialog() {
  const [dialogType] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search)
    return params.get('dialog')
  })
  
  useEffect(() => {
    const darkModeParam = new URLSearchParams(window.location.search).get('darkMode')
    const isDarkMode = darkModeParam === 'true'
    
    const savedDarkMode = localStorage.getItem('typevault_darkMode')
    const shouldBeDark = isDarkMode || savedDarkMode === 'true'
    
    if (shouldBeDark) {
      document.documentElement.classList.add('dark-mode')
      document.body.classList.add('dark-mode')
    }
  }, [])
  
  if (!dialogType) {
    return <div className="loading">加载中...</div>
  }
  
  switch (dialogType) {
    case 'help':
      return (
        <PopupContainer title="帮助">
          <HelpContent />
        </PopupContainer>
      )
    case 'about':
      return (
        <PopupContainer title="关于 TypeVault 字匣">
          <AboutContent />
        </PopupContainer>
      )
    case 'stats':
      return (
        <PopupContainer title="统计">
          <StatsContent />
        </PopupContainer>
      )
    case 'settings':
      return (
        <PopupContainer title="设置">
          <SettingsContent />
        </PopupContainer>
      )
    case 'compare':
      // 对比窗口特殊处理：无标题栏，全屏预览
      return <CompareContent />
    case 'font-detail':
      return (
        <PopupContainer title="字体详情">
          <FontDetailContent />
        </PopupContainer>
      )
    default:
      return (
        <PopupContainer title="弹出窗口">
          <div>未知对话框类型: {dialogType}</div>
        </PopupContainer>
      )
  }
}

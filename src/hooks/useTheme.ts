/**
 * useTheme Hook - 主题切换
 * 
 * 功能：
 * 1. 管理 darkMode 状态
 * 2. 同步更新 localStorage
 * 3. 同步更新 HTML/Body 类名
 * 4. 同步更新 Tauri 窗口背景色（防止拉伸时闪烁）
 */

import { useState, useEffect } from 'react'
import { invoke } from '@tauri-apps/api/core'

// 背景色常量（与 CSS 变量一致）
const LIGHT_BG = '#fafafa'
const DARK_BG = '#292a2d'

export function useTheme() {
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('typevault_darkMode')
    return saved !== null ? saved === 'true' : false
  })

  useEffect(() => {
    localStorage.setItem('typevault_darkMode', String(darkMode))
    
    // 同时给 html 和 body 添加 dark-mode 类，确保 CSS 变量生效
    document.documentElement.classList.toggle('dark-mode', darkMode)
    document.body.classList.toggle('dark-mode', darkMode)
    
    // 同步更新 Tauri 窗口背景色（防止窗口拉伸时白色闪烁）
    updateWindowBackground(darkMode)
  }, [darkMode])

  // 更新 Tauri 窗口背景色
  const updateWindowBackground = async (isDark: boolean) => {
    try {
      const bgColor = isDark ? DARK_BG : LIGHT_BG
      await invoke('set_window_background', {
        label: 'main',
        backgroundColor: bgColor
      })
    } catch (error) {
      // 在某些环境下可能不支持，静默忽略
      console.debug('设置窗口背景色失败:', error)
    }
  }

  const toggleDarkMode = () => setDarkMode(prev => !prev)

  return { darkMode, setDarkMode, toggleDarkMode }
}

export default useTheme

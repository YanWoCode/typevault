/**
 * useSidebar Hook - 侧边栏状态管理
 */

import { useState, useCallback } from 'react'

export function useSidebar() {
  // 侧边栏展开状态
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    const saved = localStorage.getItem('typevault_sidebarCollapsed')
    return saved !== null ? saved === 'true' : false
  })

  // 选择状态
  const [selectedPrimary, setSelectedPrimary] = useState<string>('all')
  const [selectedSecondary, setSelectedSecondary] = useState<string>('')

  // 切换侧边栏
  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed(prev => {
      const next = !prev
      localStorage.setItem('typevault_sidebarCollapsed', String(next))
      return next
    })
  }, [])

  // 选择一级导航（全部）
  const selectPrimary = useCallback((label: string) => {
    setSelectedPrimary(label)
    setSelectedSecondary('')
  }, [])

  // 选择二级导航（子菜单项）
  const selectSecondary = useCallback((primary: string, secondary: string) => {
    setSelectedPrimary(primary)
    setSelectedSecondary(secondary)
  }, [])

  return {
    sidebarCollapsed,
    toggleSidebar,
    selectedPrimary,
    selectedSecondary,
    selectPrimary,
    selectSecondary,
  }
}

export default useSidebar

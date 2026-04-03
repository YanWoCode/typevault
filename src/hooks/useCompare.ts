/**
 * useCompare Hook - 对比功能
 */

import { useState, useCallback } from 'react'

// 对比字体类型
export interface CompareFont {
  path: string
  family: string
  family_zh?: string | null
  style?: string
  weight?: number
  is_italic?: boolean
  variants?: CompareFont[]  // 可选的字重变体
}

// 原始字体类型（可能是 FontInfo 或 FontGroup）
interface FontInfoLike {
  path: string
  family: string
  family_zh?: string | null
  style?: string
  weight?: number
  is_italic?: boolean
  variants?: FontInfoLike[]
}

export function useCompare() {
  // 对比字体列表
  const [compareFonts, setCompareFonts] = useState<CompareFont[]>([])

  // 切换对比状态
  const toggleCompare = useCallback((font: FontInfoLike) => {
    setCompareFonts(prev => {
      const exists = prev.find(f => f.path === font.path)
      if (exists) {
        return prev.filter(f => f.path !== font.path)
      } else {
        // 转换为 CompareFont 格式
        const variants = font.variants
        const compareFont: CompareFont = {
          path: font.path,
          family: font.family,
          family_zh: font.family_zh,
          style: font.style,
          weight: font.weight,
          is_italic: font.is_italic,
          variants: variants ? variants.map(v => ({
            path: v.path,
            family: v.family,
            family_zh: v.family_zh,
            style: v.style,
            weight: v.weight,
            is_italic: v.is_italic,
          })) : undefined
        }
        return [...prev, compareFont]
      }
    })
  }, [])

  // 移除对比（按字体对象）
  const removeFromCompare = useCallback((font: CompareFont) => {
    setCompareFonts(prev => prev.filter(f => f.path !== font.path))
  }, [])

  // 移除对比（按索引）
  const removeFromCompareByIndex = useCallback((index: number) => {
    setCompareFonts(prev => prev.filter((_, i) => i !== index))
  }, [])

  // 清空对比
  const clearCompare = useCallback(() => {
    setCompareFonts([])
  }, [])

  return {
    // 状态
    compareFonts,
    setCompareFonts,
    // 操作
    toggleCompare,
    removeFromCompare,
    removeFromCompareByIndex,
    clearCompare,
  }
}

export default useCompare
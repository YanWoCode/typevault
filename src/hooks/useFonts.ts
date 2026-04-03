/**
 * useFonts Hook - 字体数据管理
 */

import { useState, useEffect, useCallback } from 'react'
import { invoke } from '@tauri-apps/api/core'
import type { FontInfo, FontGroup, ScanResult } from '../types/font'

const SCRIPT_PRIORITY = ['Chinese', 'Japanese', 'Korean', 'Arabic', 'Hebrew', 'Cyrillic', 'Greek', 'Thai', 'Tibetan', 'Devanagari', 'Latin']

export function useFonts() {
  // 字体数据
  const [fonts, setFonts] = useState<FontInfo[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [scanReport, setScanReport] = useState<ScanResult | null>(null)
  const [disabledFonts, setDisabledFonts] = useState<string[]>([])
  const [hasCache, setHasCache] = useState<boolean | null>(null) // null = 未检测, true = 有缓存, false = 无缓存

  // 扫描字体
  const scanFonts = useCallback(async () => {
    setIsLoading(true)
    try {
      const result = await invoke<ScanResult>('scan_fonts')
      
      // 直接使用扫描结果中的字体列表
      setFonts(result.fonts)
      setScanReport(result)
      setHasCache(true) // 扫描后会有缓存
      
      // 获取已禁用的字体
      const disabled = await invoke<string[]>('get_disabled_fonts')
      setDisabledFonts(disabled)
    } catch (_err) {
      console.error('扫描字体失败:', _err)
    } finally {
      setIsLoading(false)
    }
  }, [])

  // 加载缓存的字体数据
  const loadCachedFonts = useCallback(async () => {
    setIsLoading(true)
    try {
      const result = await invoke<ScanResult>('load_cached_fonts')
      setFonts(result.fonts)
      setScanReport(result)
      setHasCache(true)
      
      // 获取已禁用的字体
      const disabled = await invoke<string[]>('get_disabled_fonts')
      setDisabledFonts(disabled)
    } catch (_err) {
      console.log('无缓存，需要手动扫描')
      setHasCache(false)
    } finally {
      setIsLoading(false)
    }
  }, [])

  // 初始化加载 - 优先读取缓存
  useEffect(() => {
    loadCachedFonts()
  }, [loadCachedFonts])

  // 处理字体分组
  const processFonts = useCallback((fontList: FontInfo[], familyMode: boolean): (FontInfo | FontGroup)[] => {
    if (!familyMode) {
      return fontList.map((font) => ({ ...font, variants: [font] } as FontGroup))
    }

    const familyMap = new Map<string, FontInfo[]>()
    fontList.forEach((font) => {
      const familyKey = font.preferred_family || font.family
      if (!familyMap.has(familyKey)) {
        familyMap.set(familyKey, [])
      }
      familyMap.get(familyKey)!.push(font)
    })

    return Array.from(familyMap.entries()).map(([family, variants]) => {
      const hasUserFont = variants.some(v => !v.is_system)
      const firstVariant = variants.sort((a, b) => a.weight - b.weight)[0]
      return {
        ...firstVariant,
        family,
        variants,
        is_system: !hasUserFont
      } as FontGroup
    })
  }, [])

  // 筛选字体
  const filterFonts = useCallback((
    fontList: FontInfo[],
    primary: string,
    secondary: string,
    searchTerm: string
  ) => {
    let filtered = [...fontList]

    // 按来源筛选
    if (primary === 'system') {
      filtered = filtered.filter(f => f.is_system)
    } else if (primary === 'user') {
      filtered = filtered.filter(f => !f.is_system)
    }

    // 按语言筛选
    if (secondary && secondary !== '全部') {
      const labelToScript: Record<string, string> = {
        '中文': 'Chinese', '日文': 'Japanese', '韩文': 'Korean',
        '英文': 'Latin', '俄语': 'Cyrillic', '阿拉伯': 'Arabic',
        '希腊': 'Greek', '藏文': 'Tibetan'
      }
      const targetScript = labelToScript[secondary]
      if (targetScript) {
        filtered = filtered.filter(font => {
          const scripts = font.scripts || ['Latin']
          const primaryScript = SCRIPT_PRIORITY.find(s => scripts.includes(s)) || 'Latin'
          return primaryScript === targetScript
        })
      }
    }

    // 搜索筛选
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      filtered = filtered.filter(f =>
        f.family.toLowerCase().includes(term) ||
        (f.family_zh && f.family_zh.includes(term))
      )
    }

    return filtered
  }, [])

  return {
    fonts,
    isLoading,
    scanReport,
    disabledFonts,
    hasCache,
    scanFonts,
    loadCachedFonts,
    processFonts,
    filterFonts,
  }
}

export default useFonts

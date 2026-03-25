/**
 * TypeVault 字体工具函数
 */

// 字重翻译映射
export const weightTranslations: Record<string, string> = {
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

// 语言名称映射
export const SCRIPT_NAMES: Record<string, string> = {
  'Chinese': '中文', 'Japanese': '日文', 'Korean': '韩文',
  'Latin': '英文', 'Cyrillic': '俄语', 'Arabic': '阿拉伯',
  'Hebrew': '希伯来', 'Greek': '希腊', 'Thai': '泰文',
  'Tibetan': '藏文', 'Devanagari': '天城文', 'Other': '其他'
}

// 语言优先级
export const SCRIPT_PRIORITY = ['Chinese', 'Japanese', 'Korean', 'Arabic', 'Hebrew', 'Cyrillic', 'Greek', 'Thai', 'Tibetan', 'Devanagari', 'Latin']

// 字体视觉风格分类
export const fontCategories = ['黑体', '宋体', '圆体', '楷体', '隶书', '行书', '草书', '创意', '手写', '其它']

// 翻译字重
export const translateWeight = (weight: string): string => {
  return weightTranslations[weight] || weight
}

// 根据字重数值获取名称
export const getWeightName = (weightNum: number): string => {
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
export const pinyinCompare = (a: string, b: string): number => {
  return a.localeCompare(b, 'zh-CN')
}

// 根据字体名称推断视觉风格分类
export const getFontCategory = (font: any): string => {
  const name = (font.family || font.preferred_family || '').toLowerCase()
  
  if (/黑|hei|sans|gothic|grotesk/i.test(name)) return '黑体'
  if (/宋|song|serif|ming|明朝/i.test(name)) return '宋体'
  if (/圆|yuan|round/i.test(name)) return '圆体'
  if (/楷|kai/i.test(name)) return '楷体'
  if (/隶|li\s/i.test(name)) return '隶书'
  if (/行书|行楷|xing/i.test(name)) return '行书'
  if (/草书|cao/i.test(name)) return '草书'
  if (/手写|hand|script|brush|书写|书法|笔|pen/i.test(name)) return '手写'
  if (/创意|艺术|art|display|decorative|童|卡通|动漫|像素|pixel/i.test(name)) return '创意'
  
  return '其它'
}

// 判断字体来源类型
export const getFontSource = (font: any): { type: 'core' | 'app' | 'system' | 'user'; label: string } => {
  if (!font.is_system) {
    return { type: 'user', label: '用户' }
  }
  
  const coreFontPatterns = [
    /^dejavu\s*(sans|serif|mono)$/i,
    /^ubuntu\s*(sans|mono)?$/i,
    /^liberation\s*(sans|serif|mono)$/i,
    /^noto\s*sans\s*(latin|symbols)?$/i,
    /^droid\s*(sans|serif|mono)$/i,
  ]
  const familyName = font.family || ''
  const isCore = coreFontPatterns.some(p => p.test(familyName))
  if (isCore) {
    return { type: 'core', label: '核心' }
  }
  
  const appFontPaths = ['wps', 'office', 'libreoffice', 'chrome', 'firefox', 'thunderbird', 'wechat', 'qq', 'deepin', 'dingtalk']
  const fontPath = (font.path || '').toLowerCase()
  if (appFontPaths.some(p => fontPath.includes(p))) {
    return { type: 'app', label: '应用' }
  }
  
  return { type: 'system', label: '系统' }
}

// 已知开源/免费字体列表
const openSourceFonts = [
  /^source\s*han/i, /^思源/i, /^sourcehan/i, /^noto\s*(sans|serif|mono)\s*(cjk|sc|tc|jp|kr)/i,
  /^noto\s*/i,
  /^roboto/i, /^open\s*sans/i, /^lato/i, /^montserrat/i, /^poppins/i, /^inter/i,
  /^raleway/i, /^nunito/i, /^ubuntu\s*(sans|mono)?$/i, /^playfair/i, /^merriweather/i,
  /^source\s*code\s*pro/i, /^fira\s*(code|sans|mono)/i, /^jetbrains\s*mono/i,
  /^霞鹜/i, /^lxgw/i, /^更纱/i, /^sarasa/i, /^得意黑/i, /^smiley\s*sans/i,
  /^站酷/i, /^优设/i, /^阿里.*体/i, /^alimama/i, /^alibaba/i,
  /^oppo\s*sans/i, /^harmonyos/i, /^鸿蒙/i,
  /^dejavu/i, /^liberation/i, /^droid/i, /^charter/i, /^crimson/i,
  /^文泉驿/i, /^wenquanyi/i,
  /^立森/i, /^朱雀/i, /^雀/i,
  /^字体圈/i, /^zti/i,
  /^汉仪.*免费/i,
  /^方正.*免费/i, /^fz.*free/i,
]

// 判断字体授权状态
export const getLicenseStatus = (font: any): string => {
  const familyName = font.family || ''
  const familyZh = font.family_zh || ''
  const nameToCheck = `${familyName} ${familyZh}`
  
  if (openSourceFonts.some(p => p.test(nameToCheck))) {
    return '免费'
  }
  
  return '未知'
}

// 根据语言筛选字体
export const filterFontsByScript = (fonts: any[], scriptLabel: string) => {
  const labelToScript: Record<string, string> = {
    '中文': 'Chinese', '日文': 'Japanese', '韩文': 'Korean',
    '英文': 'Latin', '俄语': 'Cyrillic', '阿拉伯': 'Arabic',
    '希腊': 'Greek', '藏文': 'Tibetan'
  }
  
  const targetScript = labelToScript[scriptLabel]
  
  if (!targetScript) {
    if (scriptLabel === '其他') {
      const knownScripts = ['Chinese', 'Japanese', 'Korean', 'Latin', 'Cyrillic', 'Arabic', 'Greek', 'Tibetan']
      return fonts.filter(font => {
        const scripts = font.scripts || ['Latin']
        return !scripts.some((s: string) => knownScripts.includes(s))
      })
    }
    return fonts
  }
  
  return fonts.filter(font => {
    const scripts = font.scripts || ['Latin']
    const primaryScript = SCRIPT_PRIORITY.find(s => scripts.includes(s)) || 'Latin'
    return primaryScript === targetScript
  })
}

// 对字体进行分组和排序
export const processFonts = (fonts: any[], familyMode: boolean, sortMode: 'pinyin' | 'alphabet') => {
  if (!familyMode) {
    return fonts
      .map((font, index) => ({ ...font, originalIndex: index, variants: [font] }))
      .sort((a, b) => {
        const nameA = a.family_zh || a.family
        const nameB = b.family_zh || b.family
        if (a.is_system !== b.is_system) return a.is_system ? 1 : -1
        return sortMode === 'pinyin' ? pinyinCompare(nameA, nameB) : nameA.localeCompare('en')
      })
  }
  
  const familyMap = new Map<string, any[]>()
  fonts.forEach((font, index) => {
    const familyKey = font.preferred_family || font.family
    if (!familyMap.has(familyKey)) {
      familyMap.set(familyKey, [])
    }
    familyMap.get(familyKey)!.push({ ...font, originalIndex: index })
  })
  
  // 调试：打印思源等宽的分组情况
  const grouped = Array.from(familyMap.entries()).map(([family, variants]) => {
    const hasUserFont = variants.some(v => !v.is_system)
    // 去重相同 weight 的副本（可能来自不同路径的同一字体）
    const uniqueVariants = new Map<string, any>()
    variants.forEach(v => {
      const weightKey = `${v.weight}-${v.is_italic}`
      if (!uniqueVariants.has(weightKey)) {
        uniqueVariants.set(weightKey, v)
      }
    })
    const dedupedVariants = Array.from(uniqueVariants.values()).sort((a, b) => a.weight - b.weight)
    const firstVariant = dedupedVariants[0]
    return {
      ...firstVariant,
      family,
      variants: dedupedVariants,
      is_system: !hasUserFont
    }
  })
  
  return grouped.sort((a, b) => {
    const nameA = a.family_zh || a.family
    const nameB = b.family_zh || b.family
    if (a.is_system !== b.is_system) return a.is_system ? 1 : -1
    return sortMode === 'pinyin' ? pinyinCompare(nameA, nameB) : nameA.localeCompare('en')
  })
}

// 格式化文件大小
export const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + sizes[i]
}

// 根据格式和重复类型生成建议
export const getFormatSuggestion = (format: string, categoryType: string): string => {
  const fmt = format.toUpperCase()
  if (categoryType === 'format') {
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

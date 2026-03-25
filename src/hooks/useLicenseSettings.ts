import { useState, useEffect, useCallback } from 'react'

const STORAGE_KEY = 'typevault_license_settings'

export type LicenseType = '免费' | '收费' | '未知'

/**
 * 管理字体版权设置的 Hook
 * 用户手动设置的版权信息会保存到 localStorage
 */
export function useLicenseSettings() {
  const [licenseSettings, setLicenseSettings] = useState<Record<string, LicenseType>>({})

  // 从 localStorage 加载
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved) {
        setLicenseSettings(JSON.parse(saved))
      }
    } catch (e) {
      console.error('Failed to load license settings:', e)
    }
  }, [])

  // 保存到 localStorage
  const saveSettings = useCallback((settings: Record<string, LicenseType>) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    } catch (e) {
      console.error('Failed to save license settings:', e)
    }
  }, [])

  // 设置单个字体的版权
  const setLicense = useCallback((fontPath: string, license: LicenseType) => {
    setLicenseSettings(prev => {
      const newSettings = { ...prev, [fontPath]: license }
      saveSettings(newSettings)
      return newSettings
    })
  }, [saveSettings])

  // 获取字体的版权（优先用户设置，否则返回 null 表示未设置）
  const getUserLicense = useCallback((fontPath: string): LicenseType | null => {
    return licenseSettings[fontPath] || null
  }, [licenseSettings])

  // 批量设置
  const setMultipleLicenses = useCallback((licenses: Record<string, LicenseType>) => {
    setLicenseSettings(prev => {
      const newSettings = { ...prev, ...licenses }
      saveSettings(newSettings)
      return newSettings
    })
  }, [saveSettings])

  return {
    licenseSettings,
    setLicense,
    getUserLicense,
    setMultipleLicenses
  }
}

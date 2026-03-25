/**
 * WeightDropdown - 字重下拉组件
 * 可在任何面板复用，自动检测弹出方向
 */

import { useState, useRef, useCallback, useEffect } from 'react'

export interface WeightOption {
  weight?: number
  is_italic?: boolean
  [key: string]: unknown
}

interface WeightDropdownProps {
  /** 当前选中的字重选项 */
  value: WeightOption
  /** 可选字重列表 */
  options: WeightOption[]
  /** 选择回调 */
  onChange: (option: WeightOption) => void
  /** 触发元素类名 */
  triggerClassName?: string
  /** 下拉面板类名 */
  dropdownClassName?: string
  /** 字重显示格式化函数 */
  formatLabel?: (option: WeightOption) => string
  /** 是否禁用 */
  disabled?: boolean
}

/**
 * 获取字重名称
 */
function getWeightLabel(option: WeightOption): string {
  const weightNames: Record<number, string> = {
    100: '细体', 200: '极细', 300: '轻细', 350: '细',
    400: '常规', 500: '中等', 600: '半粗', 700: '粗体',
    800: '特粗', 900: '黑体', 950: '超黑'
  }
  const weight = option.weight ?? 400
  const base = weightNames[weight] || `${weight}`
  return option.is_italic ? `${base}斜体` : base
}

export function WeightDropdown({
  value,
  options,
  onChange,
  triggerClassName = '',
  dropdownClassName = '',
  formatLabel = getWeightLabel,
  disabled = false
}: WeightDropdownProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [dropUp, setDropUp] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  
  // 检测弹出方向
  const checkDirection = useCallback(() => {
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect()
      const spaceBelow = window.innerHeight - rect.bottom
      const spaceAbove = rect.top
      setDropUp(spaceBelow < 200 && spaceAbove > spaceBelow)
    }
  }, [])
  
  useEffect(() => {
    if (isOpen) {
      checkDirection()
    }
  }, [isOpen, checkDirection])
  
  // 单字重不可切换
  if (options.length <= 1 || disabled) {
    return (
      <span className={triggerClassName}>
        {formatLabel(value)}
      </span>
    )
  }
  
  const handleSelect = (option: WeightOption) => {
    onChange(option)
    setIsOpen(false)
  }
  
  const isActive = (option: WeightOption) => 
    option.weight === value.weight && option.is_italic === value.is_italic
  
  return (
    <span style={{ position: 'relative', display: 'inline-block' }}>
      <button
        ref={triggerRef}
        className={triggerClassName}
        onClick={() => setIsOpen(!isOpen)}
        style={{ cursor: 'pointer' }}
      >
        {formatLabel(value)}
      </button>
      {isOpen && (
        <div className={`weight-dropdown ${dropUp ? 'dropup' : ''} ${dropdownClassName}`}>
          {options.map((option, index) => (
            <button
              key={index}
              className={`weight-option ${isActive(option) ? 'active' : ''}`}
              onClick={() => handleSelect(option)}
            >
              {formatLabel(option)}
            </button>
          ))}
        </div>
      )}
    </span>
  )
}

export default WeightDropdown

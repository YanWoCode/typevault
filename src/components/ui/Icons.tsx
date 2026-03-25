/**
 * TypeVault 图标组件
 * 所有图标统一管理
 */

export const SettingIcon = () => (
  <svg width="12" height="8" viewBox="0 0 15 10" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M0.5 1h14M0.5 5h14M0.5 9h14" stroke="currentColor" strokeWidth="1"/>
  </svg>
)

// 窗口控制图标 - 与UI库统一，viewBox="0 0 15 10"
export const MinimizeIcon = () => (
  <svg viewBox="0 0 15 10" fill="none" stroke="currentColor" strokeWidth="1">
    <path d="M0.5 5h14"/>
  </svg>
)

export const MaximizeIcon = () => (
  <svg viewBox="0 0 15 10" fill="none" stroke="currentColor" strokeWidth="1">
    <rect x="1.5" y="1.5" width="12" height="7" fill="none"/>
  </svg>
)

export const LayoutIcon = () => (
  <svg viewBox="0 0 15 10" fill="none" stroke="currentColor" strokeWidth="1">
    <rect x="2" y="1.5" width="11" height="7" fill="none"/>
  </svg>
)

export const CloseIcon = () => (
  <svg viewBox="0 0 15 10" fill="none" stroke="currentColor" strokeWidth="1">
    <path d="M2 0.5l11 9M13 0.5l-11 9"/>
  </svg>
)

export const PinIcon = () => (
  <svg viewBox="0 0 15 10" fill="none" stroke="currentColor" strokeWidth="1">
    <path d="M0.5 1h14"/>
    <path d="M7.5 1v6" strokeLinecap="round"/>
  </svg>
)

export const SearchIcon = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="5.5" cy="5.5" r="4.5" stroke="currentColor" strokeWidth="1" fill="none"/>
    <path d="M9 9l4 4" stroke="currentColor" strokeWidth="1"/>
  </svg>
)

export const FavoriteIcon = ({ filled = false }: { filled?: boolean }) => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path 
      d="M7 12l-5-4c-1-0.9-1-2.3 0-3.2 0.8-0.7 2-0.7 2.8 0l2.2 1.8 2.2-1.8c0.8-0.7 2-0.7 2.8 0 1 0.9 1 2.3 0 3.2L7 12z" 
      stroke="currentColor" 
      strokeWidth="1" 
      fill={filled ? "currentColor" : "none"}
    />
  </svg>
)

export const CompareIcon = ({ filled }: { filled?: boolean }) => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M3 2v10M7 4v8M11 2v10" stroke="currentColor" strokeWidth="1" strokeLinecap="round"/>
    {filled && <circle cx="7" cy="7" r="3" fill="currentColor"/>}
  </svg>
)

export const TagIcon = ({ filled = false }: { filled?: boolean }) => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path
      d="M2 1h5l5 5-5 5H2V1z"
      stroke="currentColor"
      strokeWidth="1"
      fill={filled ? "currentColor" : "none"}
    />
    <circle cx="5" cy="4" r="1.5" fill={filled ? "var(--bg-card)" : "currentColor"}/>
  </svg>
)

// 折叠图标（向下箭头）
export const ChevronIcon = ({ expanded = true }: { expanded?: boolean }) => (
  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path
      d="M2 4.5l4 4 4-4"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ transform: expanded ? 'rotate(0deg)' : 'rotate(-90deg)', transformOrigin: 'center', transition: 'transform 0.15s ease' }}
    />
  </svg>
)

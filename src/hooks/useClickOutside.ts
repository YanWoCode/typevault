import { useEffect, useRef, type RefObject } from 'react'

/**
 * 弹出面板自动关闭的 Hook
 * 支持：点击外部关闭 + 鼠标离开延迟关闭
 * @param ref 弹出面板的 ref
 * @param isOpen 是否打开
 * @param onClose 关闭回调
 * @param options 配置项
 * @param options.excludeRefs 排除的元素 ref 数组（点击这些元素不触发关闭）
 * @param options.delay 鼠标离开后延迟关闭的毫秒数，默认 300ms，设为 0 则不启用
 */
export function useClickOutside(
  ref: RefObject<HTMLElement | null>,
  isOpen: boolean,
  onClose: () => void,
  options?: {
    excludeRefs?: RefObject<HTMLElement | null>[]
    delay?: number
  }
) {
  const excludeRefs = options?.excludeRefs || []
  const delay = options?.delay ?? 300
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const onCloseRef = useRef(onClose)

  // 保持 onClose 最新
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  // 点击外部关闭
  useEffect(() => {
    if (!isOpen) return

    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement

      // 检查是否点击在面板内
      if (ref.current && ref.current.contains(target)) {
        return
      }

      // 检查是否点击在排除的元素内
      for (const excludeRef of excludeRefs) {
        if (excludeRef.current && excludeRef.current.contains(target)) {
          return
        }
      }

      // 点击外部，关闭面板
      onCloseRef.current()
    }

    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [ref, isOpen, excludeRefs])

  // 鼠标离开/进入事件绑定
  useEffect(() => {
    if (!isOpen || delay <= 0) return

    const el = ref.current
    if (!el) return

    const handleMouseLeave = () => {
      timerRef.current = setTimeout(() => {
        onCloseRef.current()
      }, delay)
    }

    const handleMouseEnter = () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }

    el.addEventListener('mouseleave', handleMouseLeave)
    el.addEventListener('mouseenter', handleMouseEnter)

    return () => {
      el.removeEventListener('mouseleave', handleMouseLeave)
      el.removeEventListener('mouseenter', handleMouseEnter)
      if (timerRef.current) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [ref, isOpen, delay])
}

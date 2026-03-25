/**
 * Portal 组件 - 将子元素渲染到 body 层
 * 解决弹窗被父容器 overflow: hidden 裁剪的问题
 */

import { createPortal } from 'react-dom'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'

interface PortalProps {
  children: ReactNode
}

export function Portal({ children }: PortalProps) {
  const [container, setContainer] = useState<HTMLElement | null>(null)

  useEffect(() => {
    // 创建或获取 portal 容器
    let portalRoot = document.getElementById('portal-root')
    if (!portalRoot) {
      portalRoot = document.createElement('div')
      portalRoot.id = 'portal-root'
      portalRoot.className = 'portal-root'
      document.body.appendChild(portalRoot)
    }
    setContainer(portalRoot)

    return () => {
      // 清理：如果容器为空则移除
      if (portalRoot && portalRoot.childNodes.length === 0) {
        portalRoot.remove()
      }
    }
  }, [])

  if (!container) return null

  return createPortal(children, container)
}

export default Portal

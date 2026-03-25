import { useEffect } from 'react'

export const useWebKitDragFix = () => {
  useEffect(() => {
    const handleGlobalMouseUp = () => {
      document.body.style.cursor = 'default'
    }
    const handleMouseEnter = () => {
      document.body.style.cursor = 'default'
    }
    document.addEventListener('mouseup', handleGlobalMouseUp, true)
    document.addEventListener('mouseenter', handleMouseEnter, true)
    return () => {
      document.removeEventListener('mouseup', handleGlobalMouseUp, true)
      document.removeEventListener('mouseenter', handleMouseEnter, true)
    }
  }, [])
}

export default useWebKitDragFix
type TauriWindowModule = typeof import('@tauri-apps/api/window')

type WindowLike = {
  label: string
  close: () => Promise<void>
  minimize: () => Promise<void>
  maximize: () => Promise<void>
  unmaximize: () => Promise<void>
  setAlwaysOnTop: (alwaysOnTop: boolean) => Promise<void>
  setSize: (size: unknown) => Promise<void>
  startDragging: () => Promise<void>
  outerPosition: () => Promise<{ x: number; y: number }>
  innerSize: () => Promise<{ width: number; height: number }>
}

function isTauriRuntime(): boolean {
  return Boolean(getCurrentWindowLabelFromInternals())
}

function getCurrentWindowLabelFromInternals(): string | null {
  const internals = (window as typeof window & {
    __TAURI_INTERNALS__?: {
      metadata?: {
        currentWindow?: {
          label?: string
        }
      }
    }
  }).__TAURI_INTERNALS__

  return internals?.metadata?.currentWindow?.label || null
}

function getCurrentWindowLabel(): string {
  return getCurrentWindowLabelFromInternals() || 'main'
}

async function loadWindowModule(): Promise<TauriWindowModule | null> {
  if (!isTauriRuntime()) return null

  try {
    return await import('@tauri-apps/api/window')
  } catch (error) {
    console.warn('[tauriWindow] Failed to load Tauri window API:', error)
    return null
  }
}

async function withCurrentWindow<T>(
  action: (currentWindow: ReturnType<TauriWindowModule['getCurrentWindow']>, module: TauriWindowModule) => Promise<T>
): Promise<T | undefined> {
  const module = await loadWindowModule()
  if (!module) return undefined

  try {
    return await action(module.getCurrentWindow(), module)
  } catch (error) {
    console.warn('[tauriWindow] Tauri window action skipped:', error)
    return undefined
  }
}

export function getCurrentWindowSafe(): WindowLike {
  return {
    label: getCurrentWindowLabel(),
    close: async () => {
      await withCurrentWindow(currentWindow => currentWindow.close())
    },
    minimize: async () => {
      await withCurrentWindow(currentWindow => currentWindow.minimize())
    },
    maximize: async () => {
      await withCurrentWindow(currentWindow => currentWindow.maximize())
    },
    unmaximize: async () => {
      await withCurrentWindow(currentWindow => currentWindow.unmaximize())
    },
    setAlwaysOnTop: async (alwaysOnTop: boolean) => {
      await withCurrentWindow(currentWindow => currentWindow.setAlwaysOnTop(alwaysOnTop))
    },
    setSize: async (size: unknown) => {
      await withCurrentWindow(currentWindow => currentWindow.setSize(size as never))
    },
    startDragging: async () => {
      await withCurrentWindow(currentWindow => currentWindow.startDragging())
    },
    outerPosition: async () => {
      const position = await withCurrentWindow(currentWindow => currentWindow.outerPosition())
      return position || { x: window.screenX || 0, y: window.screenY || 0 }
    },
    innerSize: async () => {
      const size = await withCurrentWindow(currentWindow => currentWindow.innerSize())
      return size || { width: window.innerWidth, height: window.innerHeight }
    },
  }
}

export async function setCurrentWindowSize(width: number, height: number): Promise<void> {
  await withCurrentWindow((currentWindow, module) => {
    return currentWindow.setSize(new module.LogicalSize(width, height))
  })
}

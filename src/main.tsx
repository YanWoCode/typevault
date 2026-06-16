/**
 * Copyright (c) 2026 buyike (TypeVault)
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { createRoot } from 'react-dom/client'
import { Component } from 'react'
import type { ReactNode } from 'react'
import './index.css'
import App from './App.tsx'
import PopupDialog from './PopupDialog.tsx'

// 检测是否为弹出窗口模式
function isPopupMode(): boolean {
  const params = new URLSearchParams(window.location.search)
  return params.has('dialog')
}

// Error Boundary 组件
class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean; error: Error | null }> {
  constructor(props: { children: ReactNode }) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="error-fallback">
          <h2>出错了</h2>
          <p>{this.state.error?.message}</p>
          <button onClick={() => window.location.reload()}>刷新页面</button>
        </div>
      )
    }
    return this.props.children
  }
}

// 声明 Tauri 内部 API 类型
declare global {
  interface Window {
    __TAURI_INTERNALS__?: {
      invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>
      transformCallback: (callback: () => void, once?: boolean) => string
      unregisterCallback: (id: string) => void
      convertFileSrc: (path: string) => string
      metadata?: {
        currentWindow?: {
          label?: string
        }
      }
    }
  }
}

// 开发模式模拟 Tauri API
if (import.meta.env.DEV && !window.__TAURI_INTERNALS__) {
  const mockFonts = [
    { family: "Noto Sans", style: "Regular", weight: 400, is_italic: false, path: "/usr/share/fonts/noto/NotoSans-Regular.ttf", file_size: 245678, is_variable: true, format: "TTF" },
    { family: "Noto Sans", style: "Bold", weight: 700, is_italic: false, path: "/usr/share/fonts/noto/NotoSans-Bold.ttf", file_size: 267890, is_variable: false, format: "TTF" },
    { family: "Noto Serif", style: "Regular", weight: 400, is_italic: false, path: "/usr/share/fonts/noto/NotoSerif-Regular.ttf", file_size: 234567, is_variable: true, format: "TTF" },
    { family: "DejaVu Sans", style: "Book", weight: 400, is_italic: false, path: "/usr/share/fonts/dejavu/DejaVuSans.ttf", file_size: 756789, is_variable: false, format: "TTF" },
    { family: "DejaVu Sans", style: "Bold", weight: 700, is_italic: false, path: "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf", file_size: 789012, is_variable: false, format: "TTF" },
    { family: "DejaVu Sans Mono", style: "Book", weight: 400, is_italic: false, path: "/usr/share/fonts/dejavu/DejaVuSansMono.ttf", file_size: 654321, is_variable: false, format: "TTF" },
    { family: "Liberation Sans", style: "Regular", weight: 400, is_italic: false, path: "/usr/share/fonts/liberation/LiberationSans-Regular.ttf", file_size: 345678, is_variable: false, format: "TTF" },
    { family: "Roboto", style: "Regular", weight: 400, is_italic: false, path: "/usr/share/fonts/roboto/Roboto-Regular.ttf", file_size: 168432, is_variable: true, format: "TTF" },
    { family: "Roboto", style: "Italic", weight: 400, is_italic: true, path: "/usr/share/fonts/roboto/Roboto-Italic.ttf", file_size: 156789, is_variable: false, format: "TTF" },
    { family: "Source Code Pro", style: "Regular", weight: 400, is_italic: false, path: "/usr/share/fonts/source-code-pro/SourceCodePro-Regular.otf", file_size: 198765, is_variable: false, format: "OTF" },
  ];
  
  const disabledFonts = new Set<string>();
  
  window.__TAURI_INTERNALS__ = {
    metadata: {
      currentWindow: {
        label: isPopupMode() ? 'popup-dev' : 'main'
      }
    },
    invoke: async (cmd: string, args?: Record<string, unknown>) => {
      console.log(`[Mock Tauri] invoke: ${cmd}`, args);
      
      switch (cmd) {
        case 'scan_fonts':
          await new Promise(r => setTimeout(r, 500));
          return { count: mockFonts.length, fonts: mockFonts, elapsed_ms: 123, errors: [] };
        case 'get_disabled_fonts':
          return Array.from(disabledFonts);
        case 'get_disabled_fonts_with_info':
          // 返回禁用字体的详细信息
          return Array.from(disabledFonts).map(path => {
            const font = mockFonts.find(f => f.path === path);
            return font ? {
              family: font.family,
              family_zh: null,
              style: font.style,
              path: font.path,
              file_name: font.path.split('/').pop() || ''
            } : null;
          }).filter(Boolean);
        case 'disable_font':
          disabledFonts.add(args?.path as string);
          return 'Font disabled';
        case 'enable_font':
          disabledFonts.delete(args?.path as string);
          return 'Font enabled';
        case 'refresh_font_cache':
          await new Promise(r => setTimeout(r, 300));
          return 'Font cache refreshed';
        default:
          return null;
      }
    },
    transformCallback: () => {
      return Math.random().toString(36).slice(2);
    },
    unregisterCallback: () => {},
    convertFileSrc: (path: string) => {
      // 对路径进行编码处理中文
      const encodedPath = path.split('/').map(p => encodeURIComponent(p)).join('/');
      return `file://${encodedPath}`;
    },
  };
  
  console.log('[Dev Mode] Mock Tauri API installed');
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    {isPopupMode() ? <PopupDialog /> : <App />}
  </ErrorBoundary>
)

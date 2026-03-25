// Copyright (c) 2026 buyike (TypeVault)
// SPDX-License-Identifier: GPL-3.0-or-later
//
// 子窗口管理模块

use std::sync::Mutex;
use tauri::{AppHandle, WebviewUrl, WebviewWindowBuilder, Manager, Emitter};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// 存储待发送给各弹出窗口的数据
pub struct PendingPopupData(pub Mutex<HashMap<String, String>>);

impl Default for PendingPopupData {
    fn default() -> Self {
        Self(Mutex::new(HashMap::new()))
    }
}

/// 解析十六进制颜色（返回 rgba 元组）
fn parse_hex_color(hex: &str) -> Option<(u8, u8, u8, u8)> {
    let hex = hex.trim_start_matches('#');
    if hex.len() == 6 {
        let r = u8::from_str_radix(&hex[0..2], 16).ok()?;
        let g = u8::from_str_radix(&hex[2..4], 16).ok()?;
        let b = u8::from_str_radix(&hex[4..6], 16).ok()?;
        Some((r, g, b, 255))
    } else {
        None
    }
}

/// 弹出窗口配置
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct PopupConfig {
    /// 窗口标签
    pub label: String,
    /// 窗口标题
    pub title: String,
    /// 窗口宽度
    pub width: f64,
    /// 窗口高度
    pub height: f64,
    /// 是否可调整大小
    #[serde(default)]
    pub resizable: bool,
    /// 内容类型：help, sidebar-popup, settings 等
    pub content_type: String,
    /// 内容数据（JSON 字符串）
    #[serde(default)]
    pub data: Option<String>,
    /// 背景色（深色模式传深色，浅色模式传浅色）
    #[serde(default = "default_bg_color")]
    pub background_color: String,
    /// 是否深色模式
    #[serde(default)]
    pub dark_mode: bool,
    /// 是否置顶（跟随主窗口）
    #[serde(default)]
    pub always_on_top: bool,
}

fn default_bg_color() -> String {
    "#ffffff".to_string()
}

/// 创建弹出窗口
#[tauri::command]
pub async fn create_popup_window(
    app: AppHandle,
    config: PopupConfig,
) -> Result<(), String> {
    let label = config.label.clone();
    println!("[popup] ===== 开始创建弹窗: {} =====", label);
    println!("[popup] content_type: {}", config.content_type);
    println!("[popup] width: {}, height: {}", config.width, config.height);
    
    // 检查窗口是否已存在
    if let Some(existing) = app.get_webview_window(&label) {
        println!("[popup] 窗口已存在，显示并聚焦");
        // 如果窗口已存在，显示并聚焦
        existing.show().map_err(|e| e.to_string())?;
        existing.set_focus().map_err(|e| e.to_string())?;
        // 发送更新数据事件
        app.emit(&format!("popup-update-{}", label), &config.data)
            .map_err(|e| e.to_string())?;
        return Ok(());
    }
    
    // 构建 URL - 区分开发模式和生产模式
    // 所有独立窗口统一使用 index.html + PopupDialog.tsx
    let use_main_html = matches!(
        config.content_type.as_str(),
        "stats" | "help" | "about" | "settings" | "font-detail" | "compare"
    );
    
    let url = if cfg!(debug_assertions) {
        let port = std::env::var("TAURI_DEV_SERVER_PORT")
            .unwrap_or_else(|_| "5173".to_string());
        if use_main_html {
            // 使用 index.html，通过 dialog 参数触发 PopupDialog.tsx
            WebviewUrl::External(format!("http://localhost:{}/?dialog={}&darkMode={}", port, config.content_type, config.dark_mode).parse().unwrap())
        } else {
            // 使用 popup.html
            WebviewUrl::External(format!("http://localhost:{}/popup.html?dialog={}&darkMode={}", port, config.content_type, config.dark_mode).parse().unwrap())
        }
    } else {
        if use_main_html {
            WebviewUrl::App(format!("index.html?dialog={}&darkMode={}", config.content_type, config.dark_mode).into())
        } else {
            WebviewUrl::App(format!("popup.html?dialog={}&darkMode={}", config.content_type, config.dark_mode).into())
        }
    };
    
    // 解析背景色
    let bg_color = parse_hex_color(&config.background_color)
        .map(|(r, g, b, a)| tauri::utils::config::Color(r, g, b, a))
        .unwrap_or(tauri::utils::config::Color(255, 255, 255, 255));
    
    // 存储数据到 PendingPopupData，等待前端请求
    if let Some(data) = &config.data {
        if let Some(pending) = app.try_state::<PendingPopupData>() {
            let mut map = pending.0.lock().unwrap();
            map.insert(label.clone(), data.clone());
            println!("[popup] Stored pending data for {}: {}", label, data);
        }
    }
    
    // 创建新窗口（置顶状态跟随主窗口）
    let builder = WebviewWindowBuilder::new(
        &app,
        &label,
        url
    )
    .title(&config.title)
    .inner_size(config.width, config.height)
    .resizable(config.resizable)
    .decorations(false)
    .transparent(false)
    .background_color(bg_color)
    .always_on_top(config.always_on_top)
    .skip_taskbar(true);

    let window = builder.build()
        .map_err(|e: tauri::Error| e.to_string())?;
    
    // 设置弹窗位置居中在主窗口上方
    if let Some(main_window) = app.get_webview_window("main") {
        if let (Ok(main_pos), Ok(main_size)) = (
            main_window.outer_position(),
            main_window.outer_size()
        ) {
            let popup_x = main_pos.x + (main_size.width as i32 - config.width as i32) / 2;
            let popup_y = main_pos.y + (main_size.height as i32 - config.height as i32) / 2;
            window.set_position(tauri::Position::Physical(
                tauri::PhysicalPosition { x: popup_x, y: popup_y }
            )).ok();
        }
    }
    
    println!("[popup] Window {} created, waiting for ready signal", label);
    Ok(())
}

/// 前端准备好后调用此命令请求数据
#[tauri::command]
pub async fn popup_ready(
    app: AppHandle,
    label: String,
) -> Result<(), String> {
    println!("[popup] Received ready signal from {}", label);
    
    // 从 PendingPopupData 中获取并发送数据
    if let Some(pending) = app.try_state::<PendingPopupData>() {
        let mut map = pending.0.lock().unwrap();
        if let Some(data) = map.remove(&label) {
            println!("[popup] Sending data to {}: {}", label, data);
            app.emit(&format!("popup-data-{}", label), &data)
                .map_err(|e| e.to_string())?;
        } else {
            println!("[popup] No pending data for {}", label);
        }
    }
    
    Ok(())
}

/// 关闭弹出窗口
#[tauri::command]
pub async fn close_popup_window(
    app: AppHandle,
    label: String,
) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(&label) {
        window.close().map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// 向弹出窗口发送数据
#[tauri::command]
pub async fn send_popup_data(
    app: AppHandle,
    label: String,
    data: String,
) -> Result<(), String> {
    app.emit(&format!("popup-data-{}", label), data)
        .map_err(|e| e.to_string())?;
    Ok(())
}

/// 从弹出窗口向主窗口发送数据
#[tauri::command]
pub async fn send_to_main(
    app: AppHandle,
    event: String,
    data: String,
) -> Result<(), String> {
    app.emit(&event, data).map_err(|e| e.to_string())?;
    Ok(())
}

/// 获取窗口位置（用于定位弹出窗口）
#[tauri::command]
pub async fn get_main_window_position(
    app: AppHandle,
) -> Result<(f64, f64), String> {
    if let Some(window) = app.get_webview_window("main") {
        let position = window.outer_position().map_err(|e| e.to_string())?;
        Ok((position.x as f64, position.y as f64))
    } else {
        Err("Main window not found".to_string())
    }
}

/// 设置弹出窗口位置
#[tauri::command]
pub async fn set_popup_position(
    app: AppHandle,
    label: String,
    x: f64,
    y: f64,
) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(&label) {
        window.set_position(tauri::Position::Physical(
            tauri::PhysicalPosition { x: x as i32, y: y as i32 }
        )).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// 设置窗口背景色（用于主题切换时同步更新）
#[tauri::command]
pub async fn set_window_background(
    app: AppHandle,
    label: String,
    background_color: String,
) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(&label) {
        // 解析背景色
        let bg_color = parse_hex_color(&background_color)
            .map(|(r, g, b, a)| tauri::utils::config::Color(r, g, b, a));

        // 设置窗口背景色
        window.set_background_color(bg_color).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// 设置所有弹窗的置顶状态（与主窗口同步）
#[tauri::command]
pub async fn set_all_popups_always_on_top(
    app: AppHandle,
    always_on_top: bool,
) -> Result<(), String> {
    // 遍历所有窗口，设置非主窗口的置顶状态
    for window in app.webview_windows().values() {
        let label = window.label();
        // 跳过主窗口
        if label != "main" {
            window.set_always_on_top(always_on_top).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

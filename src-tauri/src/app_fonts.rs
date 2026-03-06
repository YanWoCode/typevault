// Copyright (c) 2026 buyike (TypeVault)
// SPDX-License-Identifier: GPL-3.0-or-later
//

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;

/// 应用字体使用信息
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppFontUsage {
    /// 应用名称
    pub app_name: String,
    /// 使用的字体列表
    pub fonts: Vec<String>,
    /// 配置文件路径
    pub config_path: String,
}

/// 检测系统应用的字体使用情况
pub fn detect_app_font_usage() -> Vec<AppFontUsage> {
    let mut results = Vec::new();
    
    // 1. 获取系统默认字体（通过fontconfig）
    if let Some(default_fonts) = get_system_default_fonts() {
        results.push(AppFontUsage {
            app_name: "系统默认".to_string(),
            fonts: default_fonts,
            config_path: "/etc/fonts/fonts.conf".to_string(),
        });
    }
    
    // 2. 检测常见应用的字体配置
    let apps_to_check = get_apps_to_check();
    for app in apps_to_check {
        if let Some(usage) = check_app_font_config(&app) {
            results.push(usage);
        }
    }
    
    results
}

/// 获取系统默认字体
fn get_system_default_fonts() -> Option<Vec<String>> {
    let mut fonts = Vec::new();
    
    // 使用 fc-match 获取系统默认字体
    if let Ok(output) = std::process::Command::new("fc-match")
        .args(["-s", "sans-serif"])
        .output()
    {
        let stdout = String::from_utf8_lossy(&output.stdout);
        for line in stdout.lines().take(3) {
            // fc-match 输出格式: "DejaVu Sans, DejaVu Sans Book"
            if let Some(font_name) = line.split(',').next() {
                let name = font_name.trim().to_string();
                if !name.is_empty() && !fonts.contains(&name) {
                    fonts.push(name);
                }
            }
        }
    }
    
    // 获取等宽字体
    if let Ok(output) = std::process::Command::new("fc-match")
        .args(["-s", "monospace"])
        .output()
    {
        let stdout = String::from_utf8_lossy(&output.stdout);
        for line in stdout.lines().take(2) {
            if let Some(font_name) = line.split(',').next() {
                let name = font_name.trim().to_string();
                if !name.is_empty() && !fonts.contains(&name) {
                    fonts.push(name);
                }
            }
        }
    }
    
    // 获取衬线字体
    if let Ok(output) = std::process::Command::new("fc-match")
        .args(["-s", "serif"])
        .output()
    {
        let stdout = String::from_utf8_lossy(&output.stdout);
        for line in stdout.lines().take(2) {
            if let Some(font_name) = line.split(',').next() {
                let name = font_name.trim().to_string();
                if !name.is_empty() && !fonts.contains(&name) {
                    fonts.push(name);
                }
            }
        }
    }
    
    if fonts.is_empty() {
        None
    } else {
        Some(fonts)
    }
}

/// 应用配置检测规则
struct AppConfig {
    name: &'static str,
    config_paths: Vec<&'static str>,
    font_keys: Vec<&'static str>,
}

/// 获取需要检测的应用列表
fn get_apps_to_check() -> Vec<AppConfig> {
    vec![
        // VSCode
        AppConfig {
            name: "VSCode",
            config_paths: vec![
                ".config/Code/User/settings.json",
                ".vscode/settings.json",
            ],
            font_keys: vec!["editor.fontFamily", "terminal.integrated.fontFamily"],
        },
        // GNOME Terminal
        AppConfig {
            name: "GNOME Terminal",
            config_paths: vec![
                ".config/dconf/user",
                ".local/share/gnome-terminal/settings.dconf",
            ],
            font_keys: vec!["font", "use-system-font"],
        },
        // Konsole
        AppConfig {
            name: "Konsole",
            config_paths: vec![
                ".config/konsolerc",
                ".local/share/konsole/*.profile",
            ],
            font_keys: vec!["Font"],
        },
        // Firefox
        AppConfig {
            name: "Firefox",
            config_paths: vec![
                ".mozilla/firefox/*.default/prefs.js",
            ],
            font_keys: vec!["font.name", "font.name-list"],
        },
        // Chrome/Chromium
        AppConfig {
            name: "Chrome",
            config_paths: vec![
                ".config/google-chrome/Default/Preferences",
                ".config/chromium/Default/Preferences",
            ],
            font_keys: vec!["standard_font_family", "fixed_font_family", "serif_font_family", "sansserif_font_family"],
        },
        // LibreOffice
        AppConfig {
            name: "LibreOffice",
            config_paths: vec![
                ".config/libreoffice/*/user/registrymodifications.xcu",
            ],
            font_keys: vec!["DefaultFont", "FontName"],
        },
        // Deepin Terminal
        AppConfig {
            name: "Deepin Terminal",
            config_paths: vec![
                ".config/deepin/deepin-terminal/config.conf",
            ],
            font_keys: vec!["font_family", "font"],
        },
        // Sublime Text
        AppConfig {
            name: "Sublime Text",
            config_paths: vec![
                ".config/sublime-text-3/Packages/User/Preferences.sublime-settings",
                ".config/sublime-text/Packages/User/Preferences.sublime-settings",
            ],
            font_keys: vec!["font_face", "font_family"],
        },
        // JetBrains IDEs
        AppConfig {
            name: "JetBrains IDE",
            config_paths: vec![
                ".config/JetBrains/*/options/editor.xml",
                ".local/share/JetBrains/*/options/editor.xml",
            ],
            font_keys: vec!["FONT_FAMILY"],
        },
        // Tilix
        AppConfig {
            name: "Tilix",
            config_paths: vec![
                ".config/tilix/schemes/",
                ".config/dconf/user",
            ],
            font_keys: vec!["font"],
        },
        // Alacritty
        AppConfig {
            name: "Alacritty",
            config_paths: vec![
                ".config/alacritty/alacritty.yml",
                ".config/alacritty/alacritty.toml",
            ],
            font_keys: vec!["family"],
        },
        // Kitty
        AppConfig {
            name: "Kitty",
            config_paths: vec![
                ".config/kitty/kitty.conf",
            ],
            font_keys: vec!["font_family", "bold_font", "italic_font"],
        },
    ]
}

/// 检查单个应用的字体配置
fn check_app_font_config(app: &AppConfig) -> Option<AppFontUsage> {
    let home = std::env::var("HOME").unwrap_or_else(|_| "/home".to_string());
    
    for config_path in &app.config_paths {
        let full_path = if config_path.starts_with('.') {
            format!("{}/{}", home, config_path)
        } else {
            config_path.to_string()
        };
        
        // 处理通配符路径
        if full_path.contains('*') {
            if let Some(usage) = check_wildcard_path(&full_path, app) {
                return Some(usage);
            }
        } else {
            let path = PathBuf::from(&full_path);
            if path.exists() {
                if let Some(fonts) = extract_fonts_from_file(&path, &app.font_keys) {
                    return Some(AppFontUsage {
                        app_name: app.name.to_string(),
                        fonts,
                        config_path: full_path,
                    });
                }
            }
        }
    }
    
    None
}

/// 处理通配符路径
fn check_wildcard_path(pattern: &str, app: &AppConfig) -> Option<AppFontUsage> {
    // 简单实现：分割路径，找到通配符部分
    let parts: Vec<&str> = pattern.split('*').collect();
    if parts.len() != 2 {
        return None;
    }
    
    let base = PathBuf::from(parts[0]);
    let suffix = parts[1];
    
    if !base.exists() {
        return None;
    }
    
    // 遍历目录查找匹配的文件
    if let Ok(entries) = std::fs::read_dir(&base) {
        for entry in entries.flatten() {
            if entry.file_name().to_string_lossy().ends_with(suffix.trim_start_matches('/')) {
                let path = entry.path();
                if let Some(fonts) = extract_fonts_from_file(&path, &app.font_keys) {
                    return Some(AppFontUsage {
                        app_name: app.name.to_string(),
                        fonts,
                        config_path: path.to_string_lossy().to_string(),
                    });
                }
            }
        }
    }
    
    None
}

/// 从配置文件中提取字体名称
fn extract_fonts_from_file(path: &PathBuf, font_keys: &[&str]) -> Option<Vec<String>> {
    let content = std::fs::read_to_string(path).ok()?;
    let mut fonts = Vec::new();
    
    // 根据文件类型选择解析方式
    let extension = path.extension().and_then(|e| e.to_str()).unwrap_or("");
    
    match extension {
        "json" => {
            // JSON 格式（VSCode、Chrome等）
            if let Ok(json) = serde_json::from_str::<serde_json::Value>(&content) {
                extract_fonts_from_json(&json, font_keys, &mut fonts);
            }
        }
        "yml" | "yaml" => {
            // YAML 格式（Alacritty）
            // 简单正则匹配
            for key in font_keys {
                let pattern = format!(r#"(?i){}:\s*["']?([^"'\n]+)["']?"#, key);
                if let Ok(re) = regex::Regex::new(&pattern) {
                    for cap in re.captures_iter(&content) {
                        let font = cap[1].trim().to_string();
                        if !font.is_empty() && !fonts.contains(&font) {
                            fonts.push(font);
                        }
                    }
                }
            }
        }
        "conf" | "cfg" | "rc" => {
            // INI/配置文件格式
            for key in font_keys {
                let patterns = vec![
                    format!(r#"(?i)^\s*{}\s*=\s*["']?([^"'\#]+)["']?"#, key),
                    format!(r#"(?i){}\s*=\s*["']?([^"'\#]+)["']?"#, key),
                ];
                for pattern in patterns {
                    if let Ok(re) = regex::Regex::new(&pattern) {
                        for cap in re.captures_iter(&content) {
                            let font = cap[1].trim().to_string();
                            if !font.is_empty() && !fonts.contains(&font) {
                                fonts.push(font);
                            }
                        }
                    }
                }
            }
        }
        "xml" | "xcu" => {
            // XML 格式（LibreOffice、JetBrains）
            for key in font_keys {
                let patterns = vec![
                    format!(r#"(?i)<[^>]*{}[^>]*value\s*=\s*\"([^\"]+)\"[^>]*>"#, key),
                    format!(r#"(?i)name=\"{}\"[^>]*value=\"([^\"]+)\""#, key),
                ];
                for pattern in patterns {
                    if let Ok(re) = regex::Regex::new(&pattern) {
                        for cap in re.captures_iter(&content) {
                            let font = cap[1].trim().to_string();
                            if !font.is_empty() && !fonts.contains(&font) {
                                fonts.push(font);
                            }
                        }
                    }
                }
            }
        }
        "toml" => {
            // TOML 格式（Alacritty）
            for key in font_keys {
                let pattern = format!(r#"(?i)^\s*{}\s*=\s*["']([^"']+)["']"#, key);
                if let Ok(re) = regex::Regex::new(&pattern) {
                    for cap in re.captures_iter(&content) {
                        let font = cap[1].trim().to_string();
                        if !font.is_empty() && !fonts.contains(&font) {
                            fonts.push(font);
                        }
                    }
                }
            }
        }
        _ => {
            // 通用文本匹配
            for key in font_keys {
                let pattern = format!(r#"(?i){}[:\s=]+["']?([^"'\n]+)["']?"#, key);
                if let Ok(re) = regex::Regex::new(&pattern) {
                    for cap in re.captures_iter(&content) {
                        let font = cap[1].trim().to_string();
                        if !font.is_empty() && !fonts.contains(&font) {
                            fonts.push(font);
                        }
                    }
                }
            }
        }
    }
    
    if fonts.is_empty() {
        None
    } else {
        // 清理字体名称（移除引号、多余空格等）
        Some(fonts.into_iter().map(|f| {
            f.trim_matches(|c| c == '"' || c == '\'' || c == ' ')
             .split(',')
             .next()
             .unwrap_or("")
             .trim()
             .to_string()
        }).filter(|f| !f.is_empty()).collect())
    }
}

/// 从 JSON 中递归提取字体
fn extract_fonts_from_json(json: &serde_json::Value, font_keys: &[&str], fonts: &mut Vec<String>) {
    match json {
        serde_json::Value::Object(map) => {
            for (key, value) in map {
                // 检查键名是否匹配
                if font_keys.iter().any(|k| key.to_lowercase().contains(&k.to_lowercase())) {
                    if let Some(font) = value.as_str() {
                        let font = font.trim().to_string();
                        if !font.is_empty() && !fonts.contains(&font) {
                            fonts.push(font);
                        }
                    }
                }
                // 递归检查子对象
                extract_fonts_from_json(value, font_keys, fonts);
            }
        }
        serde_json::Value::Array(arr) => {
            for item in arr {
                extract_fonts_from_json(item, font_keys, fonts);
            }
        }
        _ => {}
    }
}

/// 检查字体是否被应用使用
pub fn check_font_in_use(font_family: &str) -> Vec<String> {
    let usage = detect_app_font_usage();
    let mut apps_using_font = Vec::new();
    
    let font_lower = font_family.to_lowercase();
    
    for app_usage in usage {
        for font in &app_usage.fonts {
            if font.to_lowercase().contains(&font_lower) || font_lower.contains(&font.to_lowercase()) {
                apps_using_font.push(app_usage.app_name.clone());
                break;
            }
        }
    }
    
    apps_using_font
}

/// 构建字体使用情况的映射表
pub fn build_font_usage_map() -> HashMap<String, Vec<String>> {
    let usage = detect_app_font_usage();
    let mut map: HashMap<String, Vec<String>> = HashMap::new();
    
    for app_usage in usage {
        for font in &app_usage.fonts {
            let font_lower = font.to_lowercase();
            // 尝试匹配字体家族名
            map.entry(font_lower.clone())
                .or_default()
                .push(app_usage.app_name.clone());
            
            // 也记录原始名称
            map.entry(font.clone())
                .or_default()
                .push(app_usage.app_name.clone());
        }
    }
    
    map
}

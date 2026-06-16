// Copyright (c) 2026 buyike (TypeVault)
// SPDX-License-Identifier: GPL-3.0-or-later
//

//! Windows 平台字体管理实现
//!
//! 删除机制：使用启动文件夹脚本实现登录时删除
//! - 解决 FontCache 服务锁定字体文件的问题
//! - 从注册表卸载字体 → 创建启动脚本 → 告知用户注销/重启
//! - 备份目录：%APPDATA%\TypeVault\FontBackup\
//!
//! 注意：MoveFileEx + MOVEFILE_DELAY_UNTIL_REBOOT 需要管理员权限
//! （需要写入 HKLM 注册表），故改用启动脚本方案

use super::{FontPlatform, PlatformCapabilities, PlatformError};
use crate::font::{DisabledFontInfo, ScanResult};
use std::collections::HashSet;
use std::fs;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};
use winreg::RegKey;
use winreg::enums::*;

// Windows API for MoveFileEx
#[cfg(target_os = "windows")]
use windows::Win32::Storage::FileSystem::{
    MoveFileExW,
    MOVEFILE_DELAY_UNTIL_REBOOT,
};
#[cfg(target_os = "windows")]
use windows::core::PCWSTR;

/// Windows 平台字体管理器
pub struct WindowsFontPlatform {
    config_dir: PathBuf,
    backup_dir: PathBuf,
    manifest_file: PathBuf,
}

/// 全局单例实例
static WINDOWS_PLATFORM: once_cell::sync::Lazy<WindowsFontPlatform> =
    once_cell::sync::Lazy::new(|| {
        let config_dir = dirs::config_dir()
            .unwrap_or_else(|| PathBuf::from("."))
            .join("TypeVault");
        let backup_dir = config_dir.join("FontBackup");
        let manifest_file = backup_dir.join("manifest.json");

        // 确保目录存在
        if let Err(e) = fs::create_dir_all(&backup_dir) {
            eprintln!("警告：无法创建备份目录：{:?}", e);
        }

        WindowsFontPlatform {
            config_dir,
            backup_dir,
            manifest_file,
        }
    });

/// 备份记录条目
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct BackupEntry {
    /// 原始路径
    pub original_path: String,
    /// 备份路径
    pub backup_path: String,
    /// 字体名称
    pub family: String,
    /// 备份时间
    pub backup_time: String,
    /// 是否系统字体
    pub is_system: bool,
}

/// 备份清单
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, Default)]
pub struct BackupManifest {
    /// 备份条目列表
    pub entries: Vec<BackupEntry>,
}

/// 判断文件是否为字体文件
fn is_font_file(path: &Path) -> bool {
    match path.extension().and_then(|e| e.to_str()) {
        Some(ext) => {
            let ext_lower = ext.to_lowercase();
            matches!(ext_lower.as_str(), "ttf" | "otf" | "ttc" | "woff" | "woff2" | "pfb" | "pfm")
        }
        None => false,
    }
}

/// 获取当前时间戳字符串
fn get_timestamp() -> String {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();
    let secs = now.as_secs();
    let datetime = chrono::DateTime::from_timestamp(secs as i64, 0)
        .unwrap_or_else(|| chrono::Utc::now());
    datetime.format("%Y-%m-%d_%H%M%S").to_string()
}

/// 使用启动文件夹脚本实现重启后删除文件
fn schedule_delete_via_startup(path: &str) -> Result<bool, PlatformError> {
    let path_buf = PathBuf::from(path);
    
    if !path_buf.exists() {
        return Ok(false);
    }
    
    let app_data = std::env::var("APPDATA")
        .map_err(|e| PlatformError::Config(format!("无法获取 APPDATA: {}", e)))?;
    let startup_dir = PathBuf::from(&app_data)
        .join("Microsoft")
        .join("Windows")
        .join("Start Menu")
        .join("Programs")
        .join("Startup");
    
    if !startup_dir.exists() {
        fs::create_dir_all(&startup_dir)
            .map_err(|e| PlatformError::Config(format!("无法创建启动文件夹: {}", e)))?;
    }
    
    let timestamp = get_timestamp();
    let script_name = format!("typevault_delete_{}.bat", timestamp);
    let script_path = startup_dir.join(&script_name);
    
    let script_path_str = script_path.to_string_lossy();
    let script_content = format!(
        r#"@echo off
chcp 65001 >nul 2>&1
timeout /t 5 /nobreak >nul 2>&1
set "font_path={}"
set retry=0
:retry
if exist "%font_path%" (
    del /f /q "%font_path%" >nul 2>&1
    if exist "%font_path%" (
        set /a retry+=1
        if %retry% lss 3 (
            timeout /t 2 /nobreak >nul 2>&1
            goto retry
        )
    )
)
powershell -WindowStyle Hidden -Command "Start-Sleep -Seconds 2; Remove-Item -Path '{}' -Force -ErrorAction SilentlyContinue"
exit /b 0
"#,
        path, script_path_str
    );
    
    let mut content_with_bom = vec![0xEF, 0xBB, 0xBF];
    content_with_bom.extend(script_content.as_bytes());
    
    fs::write(&script_path, &content_with_bom)
        .map_err(|e| PlatformError::Config(format!("无法创建启动脚本: {}", e)))?;
    
    Ok(true)
}

/// 获取所有已安装字体及其来源
pub fn enumerate_fonts() -> Vec<(String, PathBuf, bool)> {
    let mut fonts = Vec::new();
    let mut registry_paths = HashSet::new();

    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let fonts_key = r"SOFTWARE\Microsoft\Windows NT\CurrentVersion\Fonts";

    // 系统字体 (HKLM)
    if let Ok(key) = hklm.open_subkey(fonts_key) {
        for (name, value) in key.enum_values().filter_map(|v| v.ok()) {
            if let Some(path_str) = value.to_string().parse::<String>().ok() {
                let font_path = resolve_font_path(&path_str);
                if font_path.exists() {
                    registry_paths.insert(font_path.clone());
                    fonts.push((name, font_path, true));
                }
            }
        }
    }

    // 用户字体 (HKCU)
    if let Ok(key) = hkcu.open_subkey(fonts_key) {
        for (name, value) in key.enum_values().filter_map(|v| v.ok()) {
            if let Some(path_str) = value.to_string().parse::<String>().ok() {
                let font_path = resolve_font_path(&path_str);
                if font_path.exists() {
                    registry_paths.insert(font_path.clone());
                    fonts.push((name, font_path, false));
                }
            }
        }
    }

    fonts
}

/// 将注册表中的路径转为绝对路径
fn resolve_font_path(path: &str) -> PathBuf {
    let path = path.trim();
    if path.contains(':') {
        PathBuf::from(path)
    } else {
        PathBuf::from(r"C:\Windows\Fonts").join(path)
    }
}

impl WindowsFontPlatform {
    /// 获取全局单例
    pub fn global() -> &'static Self {
        &WINDOWS_PLATFORM
    }

    /// 读取备份清单
    fn read_manifest(&self) -> BackupManifest {
        if !self.manifest_file.exists() {
            return BackupManifest::default();
        }
        let content = fs::read_to_string(&self.manifest_file).unwrap_or_default();
        serde_json::from_str(&content).unwrap_or_default()
    }

    /// 写入备份清单
    fn write_manifest(&self, manifest: &BackupManifest) -> Result<(), PlatformError> {
        let content = serde_json::to_string_pretty(manifest)
            .map_err(|e| PlatformError::Config(format!("无法序列化清单：{}", e)))?;
        fs::write(&self.manifest_file, content)
            .map_err(|e| PlatformError::Config(format!("无法写入清单：{}", e)))
    }
}

/// 判断字体是否来自 HKLM（系统字体）
pub fn is_font_from_hklm(path: &str) -> bool {
    let path_lower = path.to_lowercase();
    if path_lower.contains("\\users\\") || path_lower.contains("\\appdata\\local\\") {
        return false;
    }
    if path_lower.starts_with("c:\\windows\\fonts") || path_lower.starts_with("c:/windows/fonts") {
        return true;
    }
    false
}

/// 从注册表卸载用户字体
fn unregister_user_font(path: &str) -> bool {
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let fonts_key = r"SOFTWARE\Microsoft\Windows NT\CurrentVersion\Fonts";
    
    let key = match hkcu.open_subkey_with_flags(fonts_key, KEY_READ | KEY_WRITE) {
        Ok(k) => k,
        Err(_) => return false,
    };
    
    let path_lower = path.to_lowercase();
    for (name, value) in key.enum_values().filter_map(|v| v.ok()) {
        if let Ok(value_str) = value.to_string().parse::<String>() {
            let reg_path = resolve_font_path(&value_str);
            if reg_path.to_string_lossy().to_lowercase() == path_lower {
                return key.delete_value(&name).is_ok();
            }
        }
    }
    true
}

impl FontPlatform for WindowsFontPlatform {
    // ===== 平台信息 =====

    fn capabilities(&self) -> PlatformCapabilities {
        PlatformCapabilities {
            can_manage_system_fonts: false,   // Windows 系统字体只读
            delete_requires_reboot: true,     // 需要重启删除
            supports_temp_activation: true,   // 支持 AddFontResource
            supports_disable: false,          // 不支持禁用
            platform_name: self.platform_name().to_string(),
        }
    }

    fn platform_name(&self) -> &'static str {
        "Windows (Font API)"
    }

    // ===== 字体扫描 =====

    fn scan_fonts(&self) -> Result<ScanResult, PlatformError> {
        use std::time::Instant;
        use std::collections::HashMap;
        
        let start = Instant::now();
        
        // 使用 font_utils 扫描字体
        let db = crate::font_utils::load_system_fonts();
        let font_data_list = crate::font_utils::get_all_fonts(&db);
        
        eprintln!("DEBUG: fontdb 返回 {} 个字体", font_data_list.len());
        
        // 转换为 FontInfo
        let mut seen_fonts = std::collections::HashSet::new();
        let fonts: Vec<crate::font::FontInfo> = font_data_list
            .into_iter()
            .filter_map(|font_data| {
                let path = std::path::PathBuf::from(&font_data.path);
                let file_size = std::fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
                let is_system = is_font_from_hklm(font_data.path.to_string_lossy().as_ref());
                
                let font_key = if path.extension().and_then(|e| e.to_str()) == Some("ttc") {
                    font_data.path.to_string_lossy().to_string()
                } else {
                    format!("{}#{}", font_data.path.to_string_lossy(), font_data.face_index)
                };
                
                if seen_fonts.contains(&font_key) {
                    return None;
                }
                seen_fonts.insert(font_key);
                
                Some(crate::font::FontInfo {
                    family: font_data.family,
                    preferred_family: font_data.preferred_family,
                    family_zh: font_data.family_zh,
                    style: font_data.style,
                    weight: font_data.weight,
                    is_italic: font_data.is_italic,
                    path: font_data.path.to_string_lossy().to_string(),
                    file_size,
                    is_variable: font_data.is_variable,
                    format: path.extension().and_then(|e| e.to_str()).unwrap_or("Unknown").to_string(),
                    postscript_name: font_data.postscript_name,
                    is_system,
                    scripts: font_data.scripts,
                    version: font_data.version,
                    category: font_data.category,
                    core_type: font_data.core_type,
                    file_hash: None,
                })
            })
            .collect();
        
        let system_fonts = fonts.iter().filter(|f| f.is_system).count();
        let user_fonts = fonts.len() - system_fonts;
        
        let mut by_script: HashMap<String, usize> = HashMap::new();
        for font in &fonts {
            let primary_script = font.scripts.first().cloned().unwrap_or_else(|| "Latin".to_string());
            *by_script.entry(primary_script).or_insert(0) += 1;
        }
        
        let core_fonts = fonts.iter().filter(|f| f.core_type.is_some()).count();
        let core_fonts_size = fonts.iter()
            .filter(|f| f.core_type.is_some())
            .map(|f| f.file_size)
            .sum();
        
        let elapsed = start.elapsed();
        
        Ok(ScanResult {
            count: fonts.len(),
            fonts,
            elapsed_ms: elapsed.as_millis() as u64,
            errors: Vec::new(),
            stats: crate::font::ScanStats {
                system_fonts,
                user_fonts,
                by_script,
                core_fonts,
                core_fonts_size,
            },
        })
    }

    // ===== 禁用/启用管理 =====

    fn get_disabled_fonts(&self) -> Result<HashSet<String>, PlatformError> {
        let manifest = self.read_manifest();
        let disabled: HashSet<String> = manifest.entries
            .iter()
            .map(|e| e.original_path.clone())
            .collect();
        Ok(disabled)
    }

    fn get_disabled_fonts_with_info(&self) -> Result<Vec<DisabledFontInfo>, PlatformError> {
        let manifest = self.read_manifest();
        let disabled: Vec<DisabledFontInfo> = manifest.entries
            .iter()
            .map(|e| DisabledFontInfo {
                path: e.original_path.clone(),
                family: e.family.clone(),
                family_zh: None,
                style: String::new(),
                is_system: e.is_system,
            })
            .collect();
        Ok(disabled)
    }

    fn disable_font(&self, _path: &str) -> Result<(), PlatformError> {
        // Windows 不支持禁用功能
        Err(PlatformError::Unsupported("Windows 不支持禁用功能".to_string()))
    }

    fn enable_font(&self, _path: &str) -> Result<(), PlatformError> {
        // Windows 不支持禁用功能
        Err(PlatformError::Unsupported("Windows 不支持禁用功能".to_string()))
    }

    fn disable_directory(&self, _dir_path: &str) -> Result<(), PlatformError> {
        Err(PlatformError::Unsupported("Windows 不支持目录级别的禁用".to_string()))
    }

    fn enable_directory(&self, _dir_path: &str) -> Result<(), PlatformError> {
        Err(PlatformError::Unsupported("Windows 不支持目录级别的启用".to_string()))
    }

    fn batch_disable_fonts(&self, _paths: &[String]) -> Result<(), PlatformError> {
        Err(PlatformError::Unsupported("Windows 不支持禁用功能".to_string()))
    }

    fn batch_enable_fonts(&self, _paths: &[String]) -> Result<(), PlatformError> {
        Err(PlatformError::Unsupported("Windows 不支持禁用功能".to_string()))
    }

    // ===== 字体删除 =====

    fn delete_font(&self, path: &str) -> Result<(), PlatformError> {
        let path_buf = PathBuf::from(path);
        if !path_buf.exists() {
            return Err(PlatformError::NotFound(format!("字体文件不存在：{}", path)));
        }

        let is_system = is_font_from_hklm(path);
        if is_system {
            return Err(PlatformError::Permission(
                "系统字体无法删除，请在 Windows 设置中手动卸载".to_string()
            ));
        }

        // 从注册表卸载
        unregister_user_font(path);

        // 尝试立即删除
        if fs::remove_file(&path_buf).is_ok() {
            return Ok(());
        }

        // 删除失败，使用启动脚本
        schedule_delete_via_startup(path)?;
        Ok(())
    }

    fn batch_delete_fonts(&self, paths: &[String]) -> Result<(), PlatformError> {
        for path in paths {
            self.delete_font(path)?;
        }
        Ok(())
    }

    // ===== 缓存管理 =====

    fn refresh_cache(&self) -> Result<String, PlatformError> {
        Ok("Windows 字体缓存自动刷新".to_string())
    }

    // ===== Windows 特定功能 =====

    fn activate_font(&self, path: &str) -> Result<(), PlatformError> {
        // 使用 AddFontResource API
        #[cfg(target_os = "windows")]
        {
            let path_wide: Vec<u16> = path.encode_utf16().chain(std::iter::once(0)).collect();
            unsafe {
                let result = windows::Win32::Graphics::Gdi::AddFontResourceW(
                    windows::core::PCWSTR(path_wide.as_ptr())
                );
                if result == 0 {
                    return Err(PlatformError::System("激活字体失败".to_string()));
                }
            }
            Ok(())
        }
        #[cfg(not(target_os = "windows"))]
        {
            Err(PlatformError::Unsupported("仅 Windows 支持".to_string()))
        }
    }

    fn deactivate_font(&self, path: &str) -> Result<(), PlatformError> {
        #[cfg(target_os = "windows")]
        {
            let path_wide: Vec<u16> = path.encode_utf16().chain(std::iter::once(0)).collect();
            unsafe {
                let result = windows::Win32::Graphics::Gdi::RemoveFontResourceW(
                    windows::core::PCWSTR(path_wide.as_ptr())
                );
                if !result.as_bool() {
                    return Err(PlatformError::System("停用字体失败".to_string()));
                }
            }
            Ok(())
        }
        #[cfg(not(target_os = "windows"))]
        {
            Err(PlatformError::Unsupported("仅 Windows 支持".to_string()))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_platform_name() {
        let platform = WindowsFontPlatform::global();
        assert_eq!(platform.platform_name(), "Windows (Font API)");
    }

    #[test]
    fn test_capabilities() {
        let platform = WindowsFontPlatform::global();
        let caps = platform.capabilities();
        assert!(!caps.can_manage_system_fonts);
        assert!(caps.delete_requires_reboot);
        assert!(caps.supports_temp_activation);
        assert!(!caps.supports_disable);
    }
}

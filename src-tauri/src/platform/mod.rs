// Copyright (c) 2026 buyike (TypeVault)
// SPDX-License-Identifier: GPL-3.0-or-later
//

//! 平台抽象模块
//!
//! 为 Windows 和 Linux 提供统一的字体管理接口。
//! 通过条件编译自动选择对应平台的实现。

use std::collections::HashSet;
use thiserror::Error;
use serde::{Deserialize, Serialize};

/// 字体平台操作错误
#[derive(Debug, Error)]
pub enum PlatformError {
    #[error("IO 错误: {0}")]
    Io(String),

    #[error("配置错误: {0}")]
    Config(String),

    #[error("权限不足: {0}")]
    Permission(String),

    #[error("系统错误: {0}")]
    System(String),

    #[error("不支持的操作: {0}")]
    Unsupported(String),

    #[error("未找到: {0}")]
    NotFound(String),
}

impl From<std::io::Error> for PlatformError {
    fn from(e: std::io::Error) -> Self {
        PlatformError::Io(e.to_string())
    }
}

/// 平台能力描述（供前端查询）
///
/// 前端根据此配置动态渲染 UI，避免硬编码平台判断。
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlatformCapabilities {
    /// 是否可以管理系统字体
    /// Linux: true（pkexec 授权后）
    /// Windows: false（系统字体只读）
    pub can_manage_system_fonts: bool,

    /// 删除是否需要重启
    /// Linux: false（即时删除）
    /// Windows: true（重启后删除）
    pub delete_requires_reboot: bool,

    /// 是否支持临时激活
    /// Linux: false
    /// Windows: true（AddFontResource API）
    pub supports_temp_activation: bool,

    /// 是否支持禁用功能
    /// Linux: true（fontconfig）
    /// Windows: false
    pub supports_disable: bool,

    /// 平台名称（用于显示）
    pub platform_name: String,
}

/// 字体平台操作接口
///
/// 定义了字体管理所需的核心操作，各平台实现此 trait。
pub trait FontPlatform: Send + Sync {
    // ===== 平台信息 =====

    /// 获取平台能力描述
    fn capabilities(&self) -> PlatformCapabilities;

    /// 获取平台名称
    fn platform_name(&self) -> &'static str;

    // ===== 字体扫描 =====

    /// 扫描系统字体
    /// 返回所有可用的字体列表
    fn scan_fonts(&self) -> Result<crate::font::ScanResult, PlatformError>;

    // ===== 禁用/启用管理 =====

    /// 获取当前被禁用的字体路径列表
    fn get_disabled_fonts(&self) -> Result<HashSet<String>, PlatformError>;

    /// 获取当前被禁用的字体详细信息列表
    fn get_disabled_fonts_with_info(&self) -> Result<Vec<crate::font::DisabledFontInfo>, PlatformError>;

    /// 禁用指定字体
    fn disable_font(&self, path: &str) -> Result<(), PlatformError>;

    /// 启用指定字体
    fn enable_font(&self, path: &str) -> Result<(), PlatformError>;

    /// 禁用指定目录下的所有字体
    fn disable_directory(&self, dir_path: &str) -> Result<(), PlatformError>;

    /// 启用指定目录下的所有字体
    fn enable_directory(&self, dir_path: &str) -> Result<(), PlatformError>;

    /// 批量禁用字体
    fn batch_disable_fonts(&self, paths: &[String]) -> Result<(), PlatformError>;

    /// 批量启用字体
    fn batch_enable_fonts(&self, paths: &[String]) -> Result<(), PlatformError>;

    // ===== 字体删除 =====

    /// 删除字体
    /// Linux: 即时删除（需要权限）
    /// Windows: 标记删除，重启后执行
    fn delete_font(&self, path: &str) -> Result<(), PlatformError>;

    /// 批量删除字体
    fn batch_delete_fonts(&self, paths: &[String]) -> Result<(), PlatformError>;

    // ===== 缓存管理 =====

    /// 刷新字体缓存
    fn refresh_cache(&self) -> Result<String, PlatformError>;

    // ===== 平台特定功能（可选实现）=====

    /// 临时激活字体（仅 Windows）
    /// Linux 默认返回 Unsupported
    fn activate_font(&self, _path: &str) -> Result<(), PlatformError> {
        Err(PlatformError::Unsupported("Linux 不支持临时激活".to_string()))
    }

    /// 停用字体（仅 Windows）
    /// Linux 默认返回 Unsupported
    fn deactivate_font(&self, _path: &str) -> Result<(), PlatformError> {
        Err(PlatformError::Unsupported("Linux 不支持此操作".to_string()))
    }

    /// 批量激活字体（仅 Windows）
    fn batch_activate_fonts(&self, _paths: &[String]) -> Result<(), PlatformError> {
        Err(PlatformError::Unsupported("Linux 不支持临时激活".to_string()))
    }

    /// 批量停用字体（仅 Windows）
    fn batch_deactivate_fonts(&self, _paths: &[String]) -> Result<(), PlatformError> {
        Err(PlatformError::Unsupported("Linux 不支持此操作".to_string()))
    }
}

// 条件编译：根据目标平台选择实现
#[cfg(target_os = "linux")]
mod linux;

#[cfg(target_os = "windows")]
pub mod windows;

#[cfg(target_os = "linux")]
pub use linux::LinuxFontPlatform;

#[cfg(target_os = "windows")]
pub use windows::WindowsFontPlatform;

/// 获取当前平台的字体管理实例
#[cfg(target_os = "linux")]
pub fn get_platform() -> &'static LinuxFontPlatform {
    LinuxFontPlatform::global()
}

#[cfg(target_os = "windows")]
pub fn get_platform() -> &'static WindowsFontPlatform {
    WindowsFontPlatform::global()
}

/// 获取平台名称（供前端显示）
pub fn get_platform_name() -> &'static str {
    get_platform().platform_name()
}

/// 获取平台能力（供前端查询）
pub fn get_capabilities() -> PlatformCapabilities {
    get_platform().capabilities()
}
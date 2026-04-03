// Copyright (c) 2026 buyike (TypeVault)
// SPDX-License-Identifier: GPL-3.0-or-later
//

//! Linux 平台字体管理实现
//!
//! 使用 fontconfig 管理字体禁用/启用。

use super::{FontPlatform, PlatformCapabilities, PlatformError};
use crate::font::{DisabledFontInfo, ScanResult};
use crate::fontconfig::FontConfigManager;
use std::collections::HashSet;

/// Linux 平台字体管理器
///
/// 基于 fontconfig 实现，使用 conf.d 配置文件控制字体显示。
pub struct LinuxFontPlatform {
    manager: &'static FontConfigManager,
}

/// 全局单例实例
static LINUX_PLATFORM: once_cell::sync::Lazy<LinuxFontPlatform> =
    once_cell::sync::Lazy::new(|| LinuxFontPlatform {
        manager: FontConfigManager::global(),
    });

impl LinuxFontPlatform {
    /// 获取全局单例
    pub fn global() -> &'static Self {
        &LINUX_PLATFORM
    }
}

impl FontPlatform for LinuxFontPlatform {
    // ===== 平台信息 =====

    /// 获取 Linux 平台能力
    fn capabilities(&self) -> PlatformCapabilities {
        PlatformCapabilities {
            can_manage_system_fonts: true,   // pkexec 授权后可管理系统字体
            delete_requires_reboot: false,   // 即时删除
            supports_temp_activation: false, // Linux 不支持临时激活
            supports_disable: true,          // fontconfig 支持禁用
            platform_name: self.platform_name().to_string(),
        }
    }

    fn platform_name(&self) -> &'static str {
        "Linux (fontconfig)"
    }

    // ===== 字体扫描 =====

    /// 扫描系统字体
    /// 委托给 commands.rs 中的实现（后续可迁移到这里）
    fn scan_fonts(&self) -> Result<ScanResult, PlatformError> {
        // 调用 commands.rs 中的扫描逻辑
        // TODO: 将扫描逻辑迁移到此模块
        Ok(crate::commands::scan_fonts_impl())
    }

    // ===== 禁用/启用管理 =====

    fn get_disabled_fonts(&self) -> Result<HashSet<String>, PlatformError> {
        self.manager
            .get_disabled_fonts()
            .map_err(|e| PlatformError::Config(e.to_string()))
    }

    fn get_disabled_fonts_with_info(&self) -> Result<Vec<DisabledFontInfo>, PlatformError> {
        self.manager
            .get_disabled_fonts_with_info()
            .map_err(|e| PlatformError::Config(e.to_string()))
    }

    fn disable_font(&self, path: &str) -> Result<(), PlatformError> {
        self.manager
            .disable_font(path)
            .map_err(|e| PlatformError::Config(e.to_string()))
    }

    fn enable_font(&self, path: &str) -> Result<(), PlatformError> {
        self.manager
            .enable_font(path)
            .map_err(|e| PlatformError::Config(e.to_string()))
    }

    fn disable_directory(&self, dir_path: &str) -> Result<(), PlatformError> {
        self.manager
            .disable_directory(dir_path)
            .map_err(|e| PlatformError::Config(e.to_string()))
    }

    fn enable_directory(&self, dir_path: &str) -> Result<(), PlatformError> {
        self.manager
            .enable_directory(dir_path)
            .map_err(|e| PlatformError::Config(e.to_string()))
    }

    fn batch_disable_fonts(&self, paths: &[String]) -> Result<(), PlatformError> {
        self.manager
            .batch_disable_fonts(paths)
            .map_err(|e| PlatformError::Config(e.to_string()))
    }

    fn batch_enable_fonts(&self, paths: &[String]) -> Result<(), PlatformError> {
        self.manager
            .batch_enable_fonts(paths)
            .map_err(|e| PlatformError::Config(e.to_string()))
    }

    // ===== 字体删除 =====

    /// 删除字体（Linux 即时删除，需要 pkexec 权限）
    fn delete_font(&self, path: &str) -> Result<(), PlatformError> {
        // 检查文件是否存在
        if !std::path::Path::new(path).exists() {
            return Err(PlatformError::NotFound(format!("字体文件不存在: {}", path)));
        }

        // 使用 pkexec 执行删除
        let status = std::process::Command::new("pkexec")
            .arg("rm")
            .arg("-f")
            .arg(path)
            .status()
            .map_err(|e| PlatformError::System(format!("执行删除命令失败: {}", e)))?;

        if status.success() {
            Ok(())
        } else {
            Err(PlatformError::Permission("删除失败，可能需要管理员权限".to_string()))
        }
    }

    /// 批量删除字体
    fn batch_delete_fonts(&self, paths: &[String]) -> Result<(), PlatformError> {
        for path in paths {
            self.delete_font(path)?;
        }
        Ok(())
    }

    // ===== 缓存管理 =====

    fn refresh_cache(&self) -> Result<String, PlatformError> {
        self.manager
            .refresh_cache()
            .map_err(|e| PlatformError::System(e.to_string()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_platform_singleton() {
        let platform = LinuxFontPlatform::global();
        assert_eq!(platform.platform_name(), "Linux (fontconfig)");
    }

    #[test]
    fn test_capabilities() {
        let platform = LinuxFontPlatform::global();
        let caps = platform.capabilities();
        assert!(caps.can_manage_system_fonts);
        assert!(caps.supports_disable);
        assert!(!caps.supports_temp_activation);
        assert!(!caps.delete_requires_reboot);
    }

    #[test]
    fn test_get_disabled_fonts() {
        let platform = LinuxFontPlatform::global();
        let result = platform.get_disabled_fonts();
        assert!(result.is_ok());
    }
}
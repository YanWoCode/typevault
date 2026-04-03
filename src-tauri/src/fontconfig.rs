// Copyright (c) 2026 buyike (TypeVault)
// SPDX-License-Identifier: GPL-3.0-or-later
//

use quick_xml::events::Event;
use quick_xml::Reader;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs;
use std::io::Write;
use std::path::PathBuf;
use std::sync::Mutex;
use thiserror::Error;

/// 字体配置错误类型
#[derive(Debug, Error, Serialize, Deserialize, Clone)]
pub enum FontConfigError {
    #[error("无法访问 HOME 目录")]
    NoHome,

    #[error("配置文件读写失败: {0}")]
    Io(String),

    #[error("XML 解析错误: {0}")]
    XmlParse(String),

    #[error("fc-cache 执行失败: {0}")]
    CacheFailed(String),

    #[error("并发操作冲突")]
    ConcurrencyConflict,

    #[error("系统未安装 fontconfig")]
    FontconfigNotInstalled,
}

impl From<std::io::Error> for FontConfigError {
    fn from(e: std::io::Error) -> Self {
        FontConfigError::Io(e.to_string())
    }
}

/// 字体配置状态
#[allow(dead_code)]
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FontConfigState {
    /// 是否被禁用
    pub disabled: bool,
    /// 所属分组（文件夹路径）
    pub group: Option<String>,
}

/// fontconfig 配置管理器（全局单例）
/// 使用独立的 conf.d 文件，不覆盖用户主配置
pub struct FontConfigManager {
    /// 配置目录 (~/.config/fontconfig/conf.d/)
    config_dir: PathBuf,
    /// 应用专用配置文件 (50-typevault-ignore.conf)
    config_file: PathBuf,
}

/// 全局单例实例
static FONT_CONFIG_MANAGER: once_cell::sync::Lazy<FontConfigManager> =
    once_cell::sync::Lazy::new(|| {
        FontConfigManager::new().expect("无法创建 FontConfigManager")
    });

/// 全局写入锁
static WRITE_LOCK: Mutex<()> = Mutex::new(());

impl FontConfigManager {
    /// 应用专用配置文件名
    const CONFIG_FILENAME: &'static str = "50-typevault-ignore.conf";

    /// 获取全局单例
    pub fn global() -> &'static Self {
        &FONT_CONFIG_MANAGER
    }

    /// 创建新的配置管理器（内部方法，仅用于初始化单例）
    fn new() -> Result<Self, FontConfigError> {
        let home = std::env::var("HOME").map_err(|_| FontConfigError::NoHome)?;

        // 使用 conf.d 目录，而不是直接修改 fonts.conf
        let config_dir = PathBuf::from(home)
            .join(".config")
            .join("fontconfig")
            .join("conf.d");

        let config_file = config_dir.join(Self::CONFIG_FILENAME);

        Ok(Self {
            config_dir,
            config_file,
        })
    }

    /// 确保 fontconfig 配置目录存在
    fn ensure_config_dir(&self) -> Result<(), FontConfigError> {
        if !self.config_dir.exists() {
            fs::create_dir_all(&self.config_dir)?;
        }
        Ok(())
    }

    /// 获取当前被禁用的字体路径列表
    pub fn get_disabled_fonts(&self) -> Result<HashSet<String>, FontConfigError> {
        if !self.config_file.exists() {
            return Ok(HashSet::new());
        }

        let content = fs::read_to_string(&self.config_file)?;
        parse_disabled_fonts(&content)
    }

    /// 获取当前被禁用的字体详细信息列表
    pub fn get_disabled_fonts_with_info(&self) -> Result<Vec<crate::font::DisabledFontInfo>, FontConfigError> {
        let paths = self.get_disabled_fonts()?;
        let disabled: Vec<crate::font::DisabledFontInfo> = paths
            .iter()
            .filter(|p| !p.ends_with("/*")) // 排除目录通配符
            .map(|path| {
                let path_buf = std::path::PathBuf::from(path);
                let family = path_buf.file_stem()
                    .and_then(|n| n.to_str())
                    .unwrap_or("Unknown")
                    .to_string();
                
                // 判断是否为系统字体
                let is_system = path.starts_with("/usr/share/fonts") || 
                                path.starts_with("/usr/local/share/fonts");
                
                crate::font::DisabledFontInfo {
                    path: path.clone(),
                    family,
                    family_zh: None,
                    style: String::new(),
                    is_system,
                }
            })
            .collect();
        Ok(disabled)
    }

    /// 禁用指定字体
    pub fn disable_font(&self, font_path: &str) -> Result<(), FontConfigError> {
        let _lock = WRITE_LOCK.lock().map_err(|_| FontConfigError::ConcurrencyConflict)?;

        self.ensure_config_dir()?;
        let mut disabled = self.get_disabled_fonts()?;

        let escaped_path = escape_xml(font_path);
        disabled.insert(escaped_path);

        self.write_config(&disabled)
    }

    /// 启用指定字体（从禁用列表移除）
    pub fn enable_font(&self, font_path: &str) -> Result<(), FontConfigError> {
        let _lock = WRITE_LOCK.lock().map_err(|_| FontConfigError::ConcurrencyConflict)?;

        self.ensure_config_dir()?;
        let mut disabled = self.get_disabled_fonts()?;

        let escaped_path = escape_xml(font_path);
        disabled.remove(&escaped_path);

        self.write_config(&disabled)
    }

    /// 禁用指定目录下的所有字体（目录级控制）
    pub fn disable_directory(&self, dir_path: &str) -> Result<(), FontConfigError> {
        let _lock = WRITE_LOCK.lock().map_err(|_| FontConfigError::ConcurrencyConflict)?;

        self.ensure_config_dir()?;
        let mut disabled = self.get_disabled_fonts()?;

        let escaped_path = escape_xml(dir_path);
        disabled.insert(format!("{}/{}", escaped_path, "*"));

        self.write_config(&disabled)
    }

    /// 启用指定目录下的所有字体
    pub fn enable_directory(&self, dir_path: &str) -> Result<(), FontConfigError> {
        let _lock = WRITE_LOCK.lock().map_err(|_| FontConfigError::ConcurrencyConflict)?;

        self.ensure_config_dir()?;
        let mut disabled = self.get_disabled_fonts()?;

        let escaped_path = escape_xml(dir_path);
        disabled.remove(&format!("{}/{}", escaped_path, "*"));
        disabled.remove(&escaped_path);

        self.write_config(&disabled)
    }

    /// 批量禁用字体（优化：单次读写）
    pub fn batch_disable_fonts(&self, paths: &[String]) -> Result<(), FontConfigError> {
        if paths.is_empty() {
            return Ok(());
        }

        let _lock = WRITE_LOCK.lock().map_err(|_| FontConfigError::ConcurrencyConflict)?;

        self.ensure_config_dir()?;

        // 单次读取
        let mut disabled = self.get_disabled_fonts()?;

        // 批量插入
        for path in paths {
            let escaped_path = escape_xml(path);
            disabled.insert(escaped_path);
        }

        // 单次写入
        self.write_config(&disabled)
    }

    /// 批量启用字体（优化：单次读写）
    pub fn batch_enable_fonts(&self, paths: &[String]) -> Result<(), FontConfigError> {
        if paths.is_empty() {
            return Ok(());
        }

        let _lock = WRITE_LOCK.lock().map_err(|_| FontConfigError::ConcurrencyConflict)?;

        self.ensure_config_dir()?;

        // 单次读取
        let mut disabled = self.get_disabled_fonts()?;

        // 批量移除
        for path in paths {
            let escaped_path = escape_xml(path);
            disabled.remove(&escaped_path);
        }

        // 单次写入
        self.write_config(&disabled)
    }

    /// 写入 fontconfig 配置文件
    fn write_config(&self, disabled_fonts: &HashSet<String>) -> Result<(), FontConfigError> {
        let mut content = String::new();
        content.push_str(r#"<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<!-- 字匣 TypeVault 字体管理配置 - 请勿手动修改 -->
<fontconfig>
"#);

        if !disabled_fonts.is_empty() {
            content.push_str("  <selectfont>\n    <rejectfont>\n");

            for path in disabled_fonts {
                content.push_str(&format!("      <glob>{}</glob>\n", path));
            }

            content.push_str("    </rejectfont>\n  </selectfont>\n");
        }

        content.push_str("</fontconfig>\n");

        let mut file = fs::File::create(&self.config_file)?;
        file.write_all(content.as_bytes())?;

        Ok(())
    }

    /// 刷新字体缓存（调用 fc-cache -f）
    pub fn refresh_cache(&self) -> Result<String, FontConfigError> {
        // 检查 fc-cache 是否存在
        let fc_cache_exists = std::process::Command::new("fc-cache")
            .arg("--version")
            .output()
            .is_ok();

        if !fc_cache_exists {
            return Err(FontConfigError::FontconfigNotInstalled);
        }

        let output = std::process::Command::new("fc-cache")
            .arg("-f")
            .output()
            .map_err(|e| FontConfigError::CacheFailed(e.to_string()))?;

        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr);
            return Err(FontConfigError::CacheFailed(stderr.to_string()));
        }

        Ok("字体缓存已刷新".to_string())
    }

    /// 获取 fontconfig 配置文件路径
    #[allow(dead_code)]
    pub fn get_config_path(&self) -> &PathBuf {
        &self.config_file
    }

    /// 检查字体是否被禁用
    #[allow(dead_code)]
    pub fn is_font_disabled(&self, font_path: &str) -> Result<bool, FontConfigError> {
        let disabled = self.get_disabled_fonts()?;

        let escaped_path = escape_xml(font_path);

        if disabled.contains(&escaped_path) {
            return Ok(true);
        }

        // 检查通配符匹配
        for pattern in &disabled {
            if pattern.ends_with("/*") {
                let dir = &pattern[..pattern.len() - 2];
                if escaped_path.starts_with(dir) {
                    return Ok(true);
                }
            }
        }

        Ok(false)
    }
}

/// 使用 quick-xml 解析禁用字体列表
fn parse_disabled_fonts(content: &str) -> Result<HashSet<String>, FontConfigError> {
    let mut reader = Reader::from_str(content);
    reader.trim_text(true);

    let mut disabled = HashSet::new();
    let mut in_rejectfont = false;
    let mut in_glob = false;
    let mut buf = Vec::new();

    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Start(ref e)) | Ok(Event::Empty(ref e)) => {
                match e.name().as_ref() {
                    b"rejectfont" => in_rejectfont = true,
                    b"glob" if in_rejectfont => in_glob = true,
                    _ => {}
                }
            }
            Ok(Event::End(ref e)) => {
                match e.name().as_ref() {
                    b"rejectfont" => in_rejectfont = false,
                    b"glob" => in_glob = false,
                    _ => {}
                }
            }
            Ok(Event::Text(ref e)) => {
                if in_glob {
                    if let Ok(text) = e.unescape() {
                        disabled.insert(text.to_string());
                    }
                }
            }
            Ok(Event::Comment(_)) => {
                // 跳过注释
            }
            Ok(Event::Eof) => break,
            Err(e) => {
                return Err(FontConfigError::XmlParse(format!(
                    "XML 解析错误: {}",
                    e
                )));
            }
            _ => {}
        }
        buf.clear();
    }

    Ok(disabled)
}

/// XML 转义特殊字符
fn escape_xml(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_global_singleton() {
        let manager = FontConfigManager::global();
        assert!(manager.get_disabled_fonts().is_ok());
    }

    #[test]
    fn test_parse_disabled_fonts() {
        let xml = r#"<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <!-- 这是一个注释 -->
  <selectfont>
    <rejectfont>
      <glob>/path/to/font1.ttf</glob>
      <glob>/path/to/font2.ttf</glob>
    </rejectfont>
  </selectfont>
</fontconfig>
"#;
        let disabled = parse_disabled_fonts(xml).unwrap();
        assert_eq!(disabled.len(), 2);
        assert!(disabled.contains("/path/to/font1.ttf"));
        assert!(disabled.contains("/path/to/font2.ttf"));
    }

    #[test]
    fn test_escape_xml() {
        assert_eq!(escape_xml("a&b"), "&amp;b");
        assert_eq!(escape_xml("<tag>"), "&lt;tag&gt;");
        assert_eq!(escape_xml("path'with\"special<chars>&more"), 
                   "path&apos;with&quot;special&lt;chars&gt;&amp;more");
    }
}

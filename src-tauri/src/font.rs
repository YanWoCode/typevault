use serde::{Deserialize, Serialize};

/// 字体元数据
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FontInfo {
    /// 字体家族名
    pub family: String,
    /// 首选家族名（用于家族合并）
    pub preferred_family: Option<String>,
    /// 中文名称（如果有）
    pub family_zh: Option<String>,
    /// 字体样式（Regular, Bold, Italic 等）
    pub style: String,
    /// 字重（100-900）
    pub weight: u16,
    /// 是否为斜体
    pub is_italic: bool,
    /// 文件路径
    pub path: String,
    /// 文件大小（字节）
    pub file_size: u64,
    /// 是否为可变字体
    pub is_variable: bool,
    /// 字体格式（TrueType, OpenType 等）
    pub format: String,
    /// PostScript 名称（唯一标识）
    pub postscript_name: Option<String>,
    /// 是否为系统字体（来自 /usr/share/fonts/）
    pub is_system: bool,
    /// 支持的语言/脚本（如 Latin, CJK, Arabic 等）
    pub scripts: Vec<String>,
}

/// 扫描结果
#[derive(Debug, Serialize)]
pub struct ScanResult {
    /// 扫描到的字体数量
    pub count: usize,
    /// 字体列表
    pub fonts: Vec<FontInfo>,
    /// 扫描耗时（毫秒）
    pub elapsed_ms: u64,
    /// 错误信息
    pub errors: Vec<String>,
    /// 统计信息
    pub stats: ScanStats,
}

/// 扫描统计
#[derive(Debug, Serialize)]
pub struct ScanStats {
    /// 系统字体数量
    pub system_fonts: usize,
    /// 用户字体数量
    pub user_fonts: usize,
    /// 按语言分组的数量
    pub by_script: std::collections::HashMap<String, usize>,
}
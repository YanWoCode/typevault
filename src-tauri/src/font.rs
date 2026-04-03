// Copyright (c) 2026 buyike (TypeVault)
// SPDX-License-Identifier: GPL-3.0-or-later
//

use serde::{Deserialize, Serialize};

/// 字体权限分类
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum FontCategory {
    /// 系统核心 - 不可操作
    SystemCore,
    /// 系统可选 - 需确认
    SystemOptional,
    /// 软件依赖 - 需警告
    SoftwareDependency,
    /// 用户字体 - 自由操作
    UserFont,
}

/// 核心字体细分类型（供前端直接使用）
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum CoreType {
    /// 中文黑体（屏幕显示）
    CJKSans,
    /// 中文宋体（阅读印刷）
    CJKSerif,
    /// 西文无衬线
    LatinSans,
    /// 西文等宽（代码/终端）
    LatinMono,
    /// 桌面环境依赖（Deepin/GNOME核心）
    DesktopEnv,
    /// 符号字体
    Symbols,
    /// 表情图标
    Emoji,
    /// UI扩展（上网显示特殊字符）
    UIExtended,
}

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
    /// 支持的语言/脚本（如 Latin, Chinese, Japanese 等）
    pub scripts: Vec<String>,
    /// 字体版本号
    pub version: Option<String>,
    /// 字体权限分类
    pub category: FontCategory,
    /// 核心字体细分类型（仅当 category == SystemCore 时有值）
    pub core_type: Option<CoreType>,
    /// 文件内容哈希（SHA-256，用于重复检测）
    pub file_hash: Option<String>,
}

/// 核心字体精确匹配规则
/// 格式：(名称模式, 排除模式列表, 类型)
const CORE_FONT_RULES: &[(&str, &[&str], CoreType)] = &[
    // 中文黑体：Noto Sans CJK（精确匹配）
    ("noto sans cjk sc", &[], CoreType::CJKSans),
    ("noto sans cjk tc", &[], CoreType::CJKSans),
    ("noto sans cjk jp", &[], CoreType::CJKSans),
    ("noto sans cjk kr", &[], CoreType::CJKSans),
    ("noto sans cjk hk", &[], CoreType::CJKSans),
    ("noto sans cjk", &[], CoreType::CJKSans),  // 通用CJK
    // 中文宋体
    ("noto serif cjk sc", &[], CoreType::CJKSerif),
    ("noto serif cjk tc", &[], CoreType::CJKSerif),
    ("noto serif cjk jp", &[], CoreType::CJKSerif),
    ("noto serif cjk kr", &[], CoreType::CJKSerif),
    ("noto serif cjk hk", &[], CoreType::CJKSerif),
    ("noto serif cjk", &[], CoreType::CJKSerif),
    // 西文无衬线：只有纯 "Noto Sans" 才是核心（不含任何后缀）
    // 使用精确匹配：family 必须是 "noto sans" 或 "noto sans regular" 等
    ("noto sans", &["CJK", "Mono", "Arabic", "Thai", "Devanagari", "Bengali", "Tamil", 
                    "Telugu", "Gujarati", "Kannada", "Malayalam", "Oriya", "Punjabi", 
                    "Sinhala", "Tibetan", "Mongolian", "Myanmar", "Khmer", "Lao",
                    "Armenian", "Georgian", "Hebrew", "Naskh", "Symbols", "Emoji", "UI",
                    // 更多小语种
                    "Modi", "Hmong", "Cypriot", "Pahlavi", "Citi", "Lisu", "Sogdian",
                    "Limbu", "Ugaritic", "Wancho", "Albanian", "Parthian", "Numerals",
                    "Takri", "Adlam", "SignWriting", "Tifinagh", "Cuneiform", "Syriac",
                    "Bamum", "Batak", "Buginese", "Buhid", "Carian", "Cham", "Cherokee",
                    "Coptic", "Deseret", "Glagolitic", "Gothic", "Hanunoo", "Imperial",
                    "Inscriptional", "Javanese", "Kaithi", "Kayah", "Kharoshthi", "Lepcha",
                    "Linear", "Lycian", "Lydian", "Mandaic", "Meetei", "Meroitic", "Miao",
                    "NKo", "NewTaiLue", "Ogham", "OlChiki", "OldItalic", "OldPersian",
                    "OldSouthArabian", "OldTurkic", "Osmanya", "PhagsPa", "Phoenician",
                    "Rejang", "Runic", "Saurashtra", "Sundanese", "Syloti", "Tagalog",
                    "Tagbanwa", "TaiLe", "TaiTham", "TaiViet", "Thaana", "Tibetan",
                    "Tirhuta", "Vai", "Yi", "Canadian", "Ethiopic", "Khudawadi", "Mahajani",
                    "Manichaean", "Marchen", "Masaram", "Medefaidrin", "Mro", "Multani",
                    "Nabataean", "Newa", "Nushu", "Pahawh", "Palmyrene", "PauCinHau",
                    "PSalter", "Sharada", "Sora", "Soyombo", "Zanabazar"], CoreType::LatinSans),
    // 西文等宽
    ("noto sans mono", &["CJK"], CoreType::LatinMono),
    ("noto mono", &[], CoreType::LatinMono),
    // 符号字体
    ("noto sans symbols", &[], CoreType::Symbols),
    ("noto sans symbols2", &[], CoreType::Symbols),
    // 表情图标
    ("noto color emoji", &[], CoreType::Emoji),
    ("noto emoji", &[], CoreType::Emoji),
    // UI扩展
    ("noto-ui-core", &[], CoreType::UIExtended),
    ("noto-extra", &[], CoreType::UIExtended),
    // Deepin 桌面核心依赖：国标字体（fonts-gb）
    // fontconfig 返回的 family 名称是中文：国标黑体、国标宋体 等
    ("国标黑体", &[], CoreType::CJKSans),
    ("国标宋体", &[], CoreType::CJKSerif),     // 含超大字符集版本
    ("国标仿宋", &[], CoreType::CJKSerif),
    ("国标楷体", &[], CoreType::CJKSerif),
    ("国标小标宋", &[], CoreType::CJKSerif),
];

/// 小语种字体（精确匹配）
const OPTIONAL_FONT_PATTERNS: &[&str] = &[
    "noto sans arabic", "noto serif arabic",
    "noto sans thai", "noto serif thai",
    "noto sans devanagari", "noto serif devanagari",
    "noto sans bengali", "noto serif bengali",
    "noto sans tamil", "noto serif tamil",
    "noto sans telugu", "noto serif telugu",
    "noto sans gujarati", "noto serif gujarati",
    "noto sans kannada", "noto serif kannada",
    "noto sans malayalam", "noto serif malayalam",
    "noto sans oriya", "noto serif oriya",
    "noto sans punjabi", "noto serif punjabi",
    "noto sans sinhala", "noto serif sinhala",
    "noto sans tibetan", "noto serif tibetan",
    "noto sans mongolian",
    "noto sans myanmar",
    "noto sans khmer",
    "noto sans lao",
    "noto sans armenian",
    "noto serif armenian",
    "noto sans georgian", "noto serif georgian",
    "noto sans hebrew", "noto serif hebrew",
    "noto naskh arabic", "noto naskh",
    "noto sans ethiopic",
    "noto sans cherokee",
    "noto sans canadian aboriginal",
    "noto sans yi",
    // 其他系统可选
    "dejavu sans", "dejavu serif", "dejavu sans mono",
    "liberation sans", "liberation serif", "liberation mono",
    "wenquanyi", "文泉驿", "wqy",
    "droid sans", "droid serif", "droid mono",
];

/// 软件依赖字体
const SOFTWARE_DEPENDENCY_FONTS: &[&str] = &[
    "wingdings", "wingdings 2", "wingdings 3",
    "symbol", "mt extra", "webdings",
];

/// 判断字体分类（精确匹配 + 排除规则）
/// 同时返回 category 和 core_type
pub fn get_font_category_with_type(family: &str, path: &str, format: &str) -> (FontCategory, Option<CoreType>) {
    let family_lower = family.to_lowercase();
    
    // 0. Type1 格式字体 - 打印系统依赖（Ghostscript/CUPS）
    // 系统目录下的 Type1 字体禁止删除，否则会导致打印功能异常
    if format == "Type1" {
        // 用户目录的 Type1 可以自由操作
        if path.starts_with("/home/") || path.starts_with("~/.") || path.starts_with("/root/.") {
            return (FontCategory::UserFont, None);
        }
        // 系统目录下的 Type1 字体强制保护（Ghostscript 打印依赖）
        return (FontCategory::SystemCore, None);
    }
    
    // 1. 用户字体路径优先判断
    if path.starts_with("/home/") || path.starts_with("~/.") || path.starts_with("/root/.") {
        return (FontCategory::UserFont, None);
    }
    
    // 2. Noto Sans CJK / Noto Serif CJK（优先判断，避免被下面的纯字重逻辑误判）
    if family_lower.contains("noto sans cjk") {
        return (FontCategory::SystemCore, Some(CoreType::CJKSans));
    }
    if family_lower.contains("noto serif cjk") {
        return (FontCategory::SystemCore, Some(CoreType::CJKSerif));
    }
    
    // 3. Noto Sans Mono（等宽字体，优先判断）
    if family_lower.contains("noto sans mono") || family_lower == "noto mono" {
        return (FontCategory::SystemCore, Some(CoreType::LatinMono));
    }
    
    // 4. Noto Sans Symbols / Emoji
    if family_lower.contains("noto sans symbol") || family_lower.contains("noto sans symbols") {
        return (FontCategory::SystemCore, Some(CoreType::Symbols));
    }
    if family_lower.contains("noto color emoji") || family_lower.contains("noto emoji") {
        return (FontCategory::SystemCore, Some(CoreType::Emoji));
    }
    
    // 5. Noto UI Core / Extra
    if family_lower.contains("noto-ui-core") || family_lower.contains("noto-extra") {
        return (FontCategory::SystemCore, Some(CoreType::UIExtended));
    }
    
    // 6. 特殊处理：Noto Sans（只有纯名才是核心，其他带小语种后缀的都是可选）
    if family_lower.starts_with("noto sans ") || family_lower == "noto sans" {
        // 检查是否是纯 Noto Sans（只有字重后缀）
        let after_noto_sans = if family_lower == "noto sans" {
            ""
        } else {
            &family_lower[10..]  // "noto sans " 后面的部分
        };
        
        // 纯字重变体列表（Noto Sans Regular, Noto Sans Bold 等）
        let pure_weights = [
            "", "regular", "bold", "italic", "bold italic", "medium", "semibold",
            "light", "thin", "black", "extralight", "extrabold", "heavy",
            "medium italic", "semibold italic", "light italic", "thin italic",
            "black italic", "extralight italic", "extrabold italic",
            "condensed", "condensed bold", "condensed medium", "condensed light",
            "condensed thin", "condensed black",
        ];
        
        if pure_weights.contains(&after_noto_sans.trim()) {
            // 纯 Noto Sans，是核心字体
            return (FontCategory::SystemCore, Some(CoreType::LatinSans));
        } else {
            // 带小语种后缀（如 Noto Sans Arabic, Noto Sans Thai），是可选字体
            return (FontCategory::SystemOptional, None);
        }
    }
    
    // 7. 特殊处理：Noto Serif（非CJK）
    if family_lower.starts_with("noto serif ") || family_lower == "noto serif" {
        let after_noto_serif = if family_lower == "noto serif" {
            ""
        } else {
            &family_lower[10..]
        };
        
        // 纯字重变体
        let pure_weights = [
            "", "regular", "bold", "italic", "bold italic", "medium", "semibold",
            "light", "thin", "black", "extralight", "extrabold",
        ];
        
        if pure_weights.contains(&after_noto_serif.trim()) {
            return (FontCategory::SystemCore, Some(CoreType::LatinSans));
        } else {
            return (FontCategory::SystemOptional, None);
        }
    }
    
    // 8. 精确匹配核心字体规则（兜底）
    for (pattern, excludes, core_type) in CORE_FONT_RULES {
        let matches = if pattern.contains(' ') {
            family_lower.starts_with(pattern) || family_lower.contains(&format!(" {}", pattern))
        } else {
            family_lower.starts_with(pattern) || 
            family_lower.contains(&format!(" {}", pattern)) ||
            family_lower == *pattern
        };
        
        if matches {
            let is_excluded = excludes.iter().any(|exc| {
                family_lower.contains(exc)
            });
            
            if !is_excluded {
                return (FontCategory::SystemCore, Some(core_type.clone()));
            }
        }
    }
    
    // 9. 精确匹配小语种（可选）
    for pattern in OPTIONAL_FONT_PATTERNS {
        if family_lower.starts_with(pattern) || family_lower.contains(&format!(" {}", pattern)) {
            return (FontCategory::SystemOptional, None);
        }
    }
    
    // 10. 软件依赖字体
    for dep in SOFTWARE_DEPENDENCY_FONTS {
        if family_lower.contains(dep) {
            return (FontCategory::SoftwareDependency, None);
        }
    }
    
    // 11. 系统字体目录中的其他字体
    if path.starts_with("/usr/share/fonts") || path.starts_with("/usr/local/share/fonts") {
        return (FontCategory::SystemOptional, None);
    }
    
    // 12. 默认为用户字体
    (FontCategory::UserFont, None)
}

/// 向后兼容的函数
pub fn get_font_category(family: &str, path: &str, format: &str) -> FontCategory {
    get_font_category_with_type(family, path, format).0
}

/// 扫描结果
#[derive(Debug, Serialize, Deserialize)]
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
#[derive(Debug, Serialize, Deserialize)]
pub struct ScanStats {
    /// 系统字体数量
    pub system_fonts: usize,
    /// 用户字体数量
    pub user_fonts: usize,
    /// 按语言分组的数量
    pub by_script: std::collections::HashMap<String, usize>,
    /// 核心字体数量
    pub core_fonts: usize,
    /// 核心字体总大小（字节）
    pub core_fonts_size: u64,
}

/// 重复字体类型
#[derive(Debug, Clone, Serialize, PartialEq)]
pub enum DuplicateType {
    /// 格式重复：同字体不同格式（如OTF和T1/PFB）
    Format,
    /// 版本重复：同字体不同版本号
    Version,
    /// 路径重复：同文件在不同位置安装
    Path,
    /// 名称重复：不同文件相同名称（可能不是真正重复）
    Name,
}

impl DuplicateType {
    /// 获取重复类型的显示名称
    pub fn display_name(&self) -> &'static str {
        match self {
            DuplicateType::Format => "格式重复",
            DuplicateType::Version => "版本重复",
            DuplicateType::Path => "路径重复",
            DuplicateType::Name => "名称重复",
        }
    }
    
    /// 获取重复类型的说明
    pub fn explanation(&self) -> &'static str {
        match self {
            DuplicateType::Format => "同一字体以不同文件格式存在（如OTF与T1/PFB）。OTF是现代格式，T1/PFB是老旧的Type1格式，通常用于Ghostscript打印系统。",
            DuplicateType::Version => "同一字体存在多个版本。建议保留较新版本，旧版本可安全删除。",
            DuplicateType::Path => "同一字体文件在系统中多处安装。建议只保留一份，删除其他副本。",
            DuplicateType::Name => "不同字体文件使用了相同的名称。需要人工判断是否真正重复。",
        }
    }
}

/// 重复字体组
#[derive(Debug, Clone, Serialize)]
pub struct DuplicateGroup {
    /// 重复类型
    pub dup_type: DuplicateType,
    /// 字体家族名
    pub family: String,
    /// 字重
    pub weight: u16,
    /// 是否斜体
    pub is_italic: bool,
    /// 重复的字体列表
    pub fonts: Vec<DuplicateFontInfo>,
    /// 类型说明
    pub explanation: String,
    /// 建议操作
    pub suggestion: String,
}

/// 重复字体详情
#[derive(Debug, Clone, Serialize)]
pub struct DuplicateFontInfo {
    /// 文件路径
    pub path: String,
    /// 文件名
    pub filename: String,
    /// 版本号
    pub version: Option<String>,
    /// 是否系统字体
    pub is_system: bool,
    /// 文件大小
    pub file_size: u64,
    /// PostScript 名称
    pub postscript_name: Option<String>,
    /// 字体格式（OTF, TTF, T1, PFB等）
    pub format: String,
    /// 文件内容哈希（SHA-256）
    pub file_hash: Option<String>,
    /// 是否为真重复（哈希相同）
    pub is_true_duplicate: bool,
}

/// 分类重复字体报告
#[derive(Debug, Serialize)]
pub struct DuplicateReport {
    /// 格式重复组
    pub format_duplicates: Vec<DuplicateGroup>,
    /// 版本重复组
    pub version_duplicates: Vec<DuplicateGroup>,
    /// 路径重复组
    pub path_duplicates: Vec<DuplicateGroup>,
    /// 名称重复组
    pub name_duplicates: Vec<DuplicateGroup>,
    /// 总重复组数
    pub total_count: usize,
    /// 各类型统计
    pub stats: DuplicateStats,
}

/// 重复字体统计
#[derive(Debug, Serialize)]
pub struct DuplicateStats {
    /// 格式重复数量
    pub format_count: usize,
    /// 版本重复数量
    pub version_count: usize,
    /// 路径重复数量
    pub path_count: usize,
    /// 名称重复数量
    pub name_count: usize,
    /// 可节省空间（字节）
    pub savable_space: u64,
}

/// 核心字体设置
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CoreFontSettings {
    /// 用户是否选择将DejaVu加入核心字体
    pub include_dejavu: bool,
    /// 用户是否选择将Liberation加入核心字体
    pub include_liberation: bool,
}

impl Default for CoreFontSettings {
    fn default() -> Self {
        Self {
            include_dejavu: false,
            include_liberation: false,
        }
    }
}

/// 核心字体信息（用于前端展示）
#[derive(Debug, Clone, Serialize)]
pub struct CoreFontInfo {
    /// 字体家族名
    pub family: String,
    /// 文件路径
    pub path: String,
    /// 文件大小
    pub file_size: u64,
    /// 核心类型
    pub core_type: CoreType,
    /// 是否在基础列表
    pub is_base: bool,
    /// 所属组（Noto/DejaVu/Liberation）
    pub group: String,
}

/// 核心字体报告（用于前端展示和选择）
#[derive(Debug, Serialize)]
pub struct CoreFontReport {
    /// 基础核心字体（Noto系列）
    pub base_fonts: Vec<CoreFontInfo>,
    /// 备选字体组 - DejaVu
    pub dejavu_fonts: Vec<CoreFontInfo>,
    /// 备选字体组 - Liberation
    pub liberation_fonts: Vec<CoreFontInfo>,
    /// 当前用户设置
    pub settings: CoreFontSettings,
    /// 统计信息
    pub stats: CoreFontStats,
}

/// 核心字体统计
#[derive(Debug, Serialize)]
pub struct CoreFontStats {
    /// 基础字体数量
    pub base_count: usize,
    /// DejaVu字体数量
    pub dejavu_count: usize,
    /// Liberation字体数量
    pub liberation_count: usize,
    /// 当前核心字体总数（基础+已选备选）
    pub total_count: usize,
    /// 当前核心字体总大小
    pub total_size: u64,
}

/// 已禁用字体信息（用于前端展示）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DisabledFontInfo {
    /// 字体路径
    pub path: String,
    /// 字体家族名
    pub family: String,
    /// 中文名称
    pub family_zh: Option<String>,
    /// 字体样式
    pub style: String,
    /// 是否为系统字体
    pub is_system: bool,
}

// Copyright (c) 2026 buyike (TypeVault)
// SPDX-License-Identifier: GPL-3.0-or-later
//

//! 跨平台字体数据库工具
//! 使用纯 Rust 的 fontdb 和 ttf-parser，无需系统依赖
//!
//! 注意：此模块主要用于 Windows 平台，Linux 平台使用 fontconfig

use fontdb::{Database, FaceInfo};
use std::path::{Path, PathBuf};
use std::collections::HashMap;
use std::sync::Mutex;
use once_cell::sync::Lazy;

// 导入字体分类类型
use crate::font::{FontCategory, CoreType};

/// 字体信息结构
#[derive(Debug, Clone)]
pub struct FontData {
    pub path: PathBuf,
    pub face_index: u32,
    pub family: String,
    pub style: String,
    pub weight: u16,
    pub is_italic: bool,
    pub is_variable: bool,
    pub scripts: Vec<String>,
    pub version: Option<String>,
    pub preferred_family: Option<String>,
    pub family_zh: Option<String>,
    pub postscript_name: Option<String>,
    pub category: FontCategory,
    pub core_type: Option<CoreType>,
}

/// 初始化字体数据库并加载所有系统字体
pub fn load_system_fonts() -> Database {
    let mut db = Database::new();
    
    // 加载系统字体目录
    // fontdb 会自动处理：
    // - Windows: C:\Windows\Fonts
    // - Linux: /usr/share/fonts, ~/.local/share/fonts
    // - macOS: /Library/Fonts, ~/Library/Fonts
    db.load_system_fonts();
    
    // Windows: 扫描 TypeVault 字体库
    // 注意：不再扫描 Windows 用户字体目录（%LOCALAPPDATA%\Microsoft\Windows\Fonts）
    // 所有通过软件导入的字体都存放在 TypeVault 字体库
    #[cfg(target_os = "windows")]
    {
        if let Some(local_app_data) = std::env::var("LOCALAPPDATA").ok() {
            // 扫描 TypeVault 字体库（软件自己的字体库）
            let typevault_library = PathBuf::from(&local_app_data)
                .join("TypeVault")
                .join("FontLibrary");
            
            if typevault_library.exists() {
                eprintln!("扫描 TypeVault 字体库: {:?}", typevault_library);
                if let Ok(entries) = std::fs::read_dir(&typevault_library) {
                    for entry in entries.flatten() {
                        let path = entry.path();
                        
                        // 跳过子目录（只扫描顶层字体文件）
                        if path.is_dir() {
                            continue;
                        }
                        
                        if is_font_file(&path) {
                            match db.load_font_file(&path) {
                                Ok(_) => {},
                                Err(e) => {
                                    eprintln!("警告：无法加载字体文件 {:?}: {}", path, e);
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    
    db
}

/// 判断文件是否为字体文件
fn is_font_file(path: &Path) -> bool {
    match path.extension().and_then(|e| e.to_str()) {
        Some(ext) => {
            let ext_lower = ext.to_lowercase();
            matches!(ext_lower.as_str(), "ttf" | "otf" | "ttc" | "woff" | "woff2" | "pfb" | "pfm" | "t1")
        }
        None => false,
    }
}

/// 从路径加载字体
pub fn load_font_from_path(path: &Path, face_index: u32) -> Option<FontData> {
    // 读取字体文件数据
    let font_data = std::fs::read(path).ok()?;
    
    // 加载到数据库
    let mut db = Database::new();
    db.load_font_data(font_data);
    
    // 获取字体信息 - 使用 faces() 返回的迭代器
    let face = db.faces().nth(0)?;
    
    extract_font_info(&db, face, path, face_index)
}

/// 从数据库中提取字体信息
fn extract_font_info(
    db: &Database,
    face: &FaceInfo,
    path: &Path,
    face_index: u32,
) -> Option<FontData> {
    // 获取字体的基本属性 - families 是 Vec<(String, Language)>
    // fontdb 返回的 families 顺序通常是：英文名称在前，本地化名称在后
    // 我们需要：1) 英文名称作为主名称  2) 中文名称作为 family_zh
    let mut family = String::new();
    let mut family_zh: Option<String> = None;
    let mut preferred_family: Option<String> = None;
    
    for (name, lang) in &face.families {
        let lang_str = lang.to_string();
        
        // 检测是否为中文名称（包含 CJK 字符）
        let is_chinese = name.chars().any(|c| {
            (c >= '\u{4E00}' && c <= '\u{9FFF}') ||  // CJK 统一表意文字
            (c >= '\u{3400}' && c <= '\u{4DBF}') ||  // CJK 扩展 A
            (c >= '\u{20000}' && c <= '\u{2A6DF}')   // CJK 扩展 B
        });
        
        if is_chinese {
            // 中文名称
            if family_zh.is_none() {
                family_zh = Some(name.clone());
            }
        } else if lang_str == "English" || lang_str.contains("Latin") || family.is_empty() {
            // 英文名称或第一个非中文名称作为主名称
            if family.is_empty() {
                family = name.clone();
            }
        }
        
        // preferred_family 通常与第一个名称相同
        if preferred_family.is_none() {
            preferred_family = Some(name.clone());
        }
    }
    
    // 如果没有找到任何名称，使用默认值
    if family.is_empty() {
        family = face.families.first().map(|(name, _)| name.clone()).unwrap_or_default();
    }
    
    // 如果 fontdb 没有返回中文名称，尝试直接用 ttf-parser 解析字体文件
    if family_zh.is_none() {
        if let Ok(font_data) = std::fs::read(path) {
            if let Ok(parsed_face) = ttf_parser::Face::parse(&font_data, face_index) {
                // 遍历 name 表中的所有名称记录
                for name_record in parsed_face.names() {
                    // Name ID 1 = Font Family
                    // Name ID 16 = Typographic Family (Preferred Family)
                    if name_record.name_id == 1 || name_record.name_id == 16 {
                        // 检查是否为中文语言
                        // Platform ID: Windows = 3, Encoding ID: 1 = Unicode BMP
                        // Language ID: 0x0804 = 简体中文, 0x0404 = 繁体中文
                        use ttf_parser::PlatformId;
                        let is_chinese_lang = matches!(name_record.platform_id, PlatformId::Windows) &&
                            (name_record.language_id == 0x0804 || name_record.language_id == 0x0404);
                        
                        if let Some(name_str) = name_record.to_string() {
                            // 检查名称是否包含 CJK 字符
                            let has_cjk = name_str.chars().any(|c| {
                                (c >= '\u{4E00}' && c <= '\u{9FFF}') ||
                                (c >= '\u{3400}' && c <= '\u{4DBF}') ||
                                (c >= '\u{20000}' && c <= '\u{2A6DF}')
                            });
                            
                            if is_chinese_lang || has_cjk {
                                if family_zh.is_none() {
                                    family_zh = Some(name_str);
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    
    // Style 需要手动转换为字符串
    let style = match face.style {
        fontdb::Style::Normal => "Normal".to_string(),
        fontdb::Style::Italic => "Italic".to_string(),
        fontdb::Style::Oblique => "Oblique".to_string(),
    };
    
    // Weight 直接转为 f32
    let weight = face.weight.0;
    
    // 斜体判断
    let is_italic = matches!(face.style, fontdb::Style::Italic);
    
    // 判断是否为可变字体 - 简化实现，暂时跳过
    let is_variable = false;
    
    // 版本和 postscript_name 暂时返回 None
    let (version, postscript_name) = (None, None);
    
    // 检测字体支持的文字系统
    let scripts = detect_scripts(db, face);
    
    // 判断字体分类
    let path_str = path.to_string_lossy().to_string();
    let format = path.extension().and_then(|e| e.to_str()).unwrap_or("unknown");
    
    // 使用路径判断字体来源
    #[cfg(target_os = "windows")]
    let is_system = {
        let path_lower = path_str.to_lowercase();
        path_lower.contains("windows\\fonts") || path_lower.contains("windows/fonts")
    };
    
    #[cfg(target_os = "linux")]
    let is_system = path.starts_with("/usr/share/fonts") || path.starts_with("/usr/local/share/fonts");
    
    let (category, core_type) = crate::font::get_font_category_with_type(&family, &path_str, format, is_system);

    Some(FontData {
        path: path.to_path_buf(),
        face_index,
        family,
        style,
        weight,
        is_italic,
        is_variable,
        scripts,
        version,
        preferred_family,
        family_zh,
        postscript_name,
        category,
        core_type,
    })
}

// 缓存字体脚本检测结果
static SCRIPT_CACHE: Lazy<Mutex<HashMap<(String, u32), Vec<String>>>> = Lazy::new(|| {
    Mutex::new(HashMap::new())
});

/// 检测字体支持的文字系统（带缓存优化）
fn detect_scripts(db: &Database, face: &FaceInfo) -> Vec<String> {
    // 生成缓存 key: (路径，face_index)
    let cache_key = match &face.source {
        fontdb::Source::File(path) => (path.to_string_lossy().to_string(), face.index as u32),
        fontdb::Source::SharedFile(path, _) => (path.to_string_lossy().to_string(), face.index as u32),
        _ => return vec!["Latin".to_string()],
    };
    
    // 检查缓存
    {
        if let Ok(cache) = SCRIPT_CACHE.lock() {
            if let Some(cached) = cache.get(&cache_key) {
                return cached.clone();
            }
        }
    }
    
    // 缓存未命中，执行检测
    let scripts = detect_scripts_internal(db, face);
    
    // 写入缓存
    if let Ok(mut cache) = SCRIPT_CACHE.lock() {
        cache.insert(cache_key, scripts.clone());
    }
    
    scripts
}

/// 内部实现：检测字体支持的文字系统（基于 Unicode 范围分析）
fn detect_scripts_internal(_db: &Database, face: &FaceInfo) -> Vec<String> {
    let mut scripts = Vec::new();
    
    // 获取字体数据并解析
    match &face.source {
        fontdb::Source::File(path) | fontdb::Source::SharedFile(path, _) => {
            if let Ok(font_data) = std::fs::read(path) {
                if let Ok(face_parser) = ttf_parser::Face::parse(&font_data, face.index as u32) {
                    // 使用 CMAP 表分析支持的 Unicode 范围
                    if let Some(cmap) = face_parser.tables().cmap {
                        // 收集所有支持的 Unicode 范围标识
                        let mut supported_ranges = Vec::new();
                        for subtable in cmap.subtables {
                            // 只处理 Unicode 子表
                            if subtable.is_unicode() {
                                check_unicode_range(&subtable, &mut supported_ranges);
                            }
                        }
                        
                        // 根据 Unicode 范围判断支持的文字系统
                        scripts = infer_scripts_from_ranges(&supported_ranges);
                    }
                }
            }
        }
        _ => {}
    }
    
    // 如果没有检测到特定文字系统，默认为 Latin
    if scripts.is_empty() {
        scripts.push("Latin".to_string());
    }
    
    scripts
}

/// 检查 Unicode 范围（优化版：减少采样数量）
fn check_unicode_range(subtable: &ttf_parser::cmap::Subtable, ranges: &mut Vec<u32>) {
    // 检查关键 Unicode 范围的代表性字符
    let unicode_blocks = [
        // CJK 统一表意文字 (中文)
        (0x4E00..=0x9FFF, 1),      // CJK
        // CJK 扩展 A
        (0x3400..=0x4DBF, 1),      // CJK_EXT
        // CJK 扩展 B
        (0x20000..=0x2A6DF, 1),    // CJK_EXT_B
        // 平假名 (日文)
        (0x3040..=0x309F, 2),      // HIRAGANA
        // 片假名 (日文)
        (0x30A0..=0x30FF, 2),      // KATAKANA
        // 片假名扩展
        (0x31F0..=0x31FF, 2),      // KATAKANA_EXT
        // 谀文音节 (韩文)
        (0xAC00..=0xD7AF, 3),      // HANGUL
        // 谀文字母
        (0x1100..=0x11FF, 3),      // HANGUL_JAMO
        // 基本拉丁
        (0x0020..=0x007F, 0),      // LATIN_BASIC
        // 拉丁 -1 扩展
        (0x0080..=0x00FF, 0),      // LATIN_1
        // 拉丁扩展 -A
        (0x0100..=0x017F, 0),      // LATIN_EXT_A
        // 拉丁扩展 -B
        (0x0180..=0x024F, 0),      // LATIN_EXT_B
        // 西里尔 (俄语)
        (0x0400..=0x04FF, 4),      // CYRILLIC
        // 西里尔扩展
        (0x0500..=0x052F, 4),      // CYRILLIC_EXT
        // 希腊及科普特
        (0x0370..=0x03FF, 5),      // GREEK
        // 希腊扩展
        (0x1F00..=0x1FFF, 5),      // GREEK_EXT
        // 阿拉伯
        (0x0600..=0x06FF, 6),      // ARABIC
        // 阿拉伯补充
        (0x0750..=0x077F, 6),      // ARABIC_SUPP
        // 希伯来
        (0x0590..=0x05FF, 7),      // HEBREW
        // 泰文
        (0x0E00..=0x0E7F, 8),      // THAI
        // 天城文 (印地语)
        (0x0900..=0x097F, 9),      // DEVANAGARI
        // 天城文扩展
        (0xA8E0..=0xA8FF, 9),      // DEVANAGARI_EXT
        // 藏文
        (0x0F00..=0x0FFF, 10),     // TIBETAN
    ];
    
    for (range, block_id) in unicode_blocks.iter() {
        let mut found = false;
        // 优化：增大步长，减少采样点
        let step = if range.end() - range.start() > 0x100 { 64 } else { 32 };
        for cp in range.clone().step_by(step) {
            if subtable.glyph_index(cp).is_some() {
                found = true;
                break;
            }
        }
        if found && !ranges.contains(block_id) {
            ranges.push(*block_id);
        }
    }
}

/// 根据 Unicode 范围推断支持的文字系统
fn infer_scripts_from_ranges(ranges: &[u32]) -> Vec<String> {
    let mut scripts = Vec::new();
    
    for &range in ranges {
        match range {
            1 => {
                if !scripts.contains(&"Chinese".to_string()) {
                    scripts.push("Chinese".to_string());
                }
            }
            2 => {
                if !scripts.contains(&"Japanese".to_string()) {
                    scripts.push("Japanese".to_string());
                }
            }
            3 => {
                if !scripts.contains(&"Korean".to_string()) {
                    scripts.push("Korean".to_string());
                }
            }
            4 => {
                if !scripts.contains(&"Cyrillic".to_string()) {
                    scripts.push("Cyrillic".to_string());
                }
            }
            5 => {
                if !scripts.contains(&"Greek".to_string()) {
                    scripts.push("Greek".to_string());
                }
            }
            6 => {
                if !scripts.contains(&"Arabic".to_string()) {
                    scripts.push("Arabic".to_string());
                }
            }
            7 => {
                if !scripts.contains(&"Hebrew".to_string()) {
                    scripts.push("Hebrew".to_string());
                }
            }
            8 => {
                if !scripts.contains(&"Thai".to_string()) {
                    scripts.push("Thai".to_string());
                }
            }
            9 => {
                if !scripts.contains(&"Devanagari".to_string()) {
                    scripts.push("Devanagari".to_string());
                }
            }
            10 => {
                if !scripts.contains(&"Tibetan".to_string()) {
                    scripts.push("Tibetan".to_string());
                }
            }
            0 => {
                // 基本拉丁
                if !scripts.contains(&"Latin".to_string()) {
                    scripts.push("Latin".to_string());
                }
            }
            _ => {}
        }
    }
    
    scripts
}

/// 获取所有字体列表
pub fn get_all_fonts(db: &Database) -> Vec<FontData> {
    let mut fonts = Vec::new();
    
    for face in db.faces() {
        match &face.source {
            fontdb::Source::File(path) | fontdb::Source::SharedFile(path, _) => {
                if let Some(font_data) = extract_font_info(db, face, path, face.index as u32) {
                    fonts.push(font_data);
                }
            }
            _ => {} // 跳过其他来源
        }
    }
    
    fonts
}

/// 扫描系统字体
pub fn scan_system_fonts() -> Vec<FontData> {
    let db = load_system_fonts();
    get_all_fonts(&db)
}

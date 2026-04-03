// Copyright (c) 2026 buyike (TypeVault)
// SPDX-License-Identifier: GPL-3.0-or-later
//

use crate::fontconfig::FontConfigManager;
use crate::preview::{generate_preview, get_font_scripts, PreviewOptions, PreviewResult};
use crate::font::{FontInfo, ScanResult, ScanStats, DuplicateFontInfo, DuplicateGroup, DuplicateReport, DuplicateType, DuplicateStats, FontCategory};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::time::Instant;
use rayon::prelude::*;
use tauri::Manager;

/// 判断字体是否为系统字体（来自 /usr/share/fonts/ 或 /usr/local/share/fonts/）
fn is_system_font(path: &std::path::Path) -> bool {
    path.starts_with("/usr/share/fonts/") || path.starts_with("/usr/local/share/fonts/")
}

/// 使用 fontconfig Rust 库获取字体语言列表
/// 直接调用 fontconfig API，比命令行更高效
fn get_font_langs_from_fc(pattern: &fontconfig::Pattern) -> Vec<String> {
    let mut langs = Vec::new();
    
    // 使用 fontconfig 的 lang_set 方法获取语言列表
    if let Some(lang_set) = pattern.lang_set() {
        for lang in lang_set {
            langs.push(lang.to_string());
        }
    }
    
    langs
}

/// 从 fontconfig 语言列表推断主语言
/// 优先级：中文 > 日文 > 韩文 > 其他
fn get_primary_lang_from_fc_list(langs: &[String]) -> String {
    // 检查是否支持中文
    let has_chinese = langs.iter().any(|l| {
        l.starts_with("zh") || l == "cmn" || l == "hak" || l == "lzh" || l == "nan" || l == "yue"
    });
    if has_chinese {
        return "Chinese".to_string();
    }
    
    // 检查是否支持日文
    if langs.iter().any(|l| l == "ja") {
        return "Japanese".to_string();
    }
    
    // 检查是否支持韩文
    if langs.iter().any(|l| l == "ko") {
        return "Korean".to_string();
    }
    
    // 检查其他语言
    if langs.iter().any(|l| l.starts_with("ar")) {
        return "Arabic".to_string();
    }
    if langs.iter().any(|l| l == "he") {
        return "Hebrew".to_string();
    }
    if langs.iter().any(|l| l.starts_with("ru") || l.starts_with("bg") || l.starts_with("uk")) {
        return "Cyrillic".to_string();
    }
    if langs.iter().any(|l| l.starts_with("el")) {
        return "Greek".to_string();
    }
    if langs.iter().any(|l| l.starts_with("bo")) {
        return "Tibetan".to_string();
    }
    if langs.iter().any(|l| l.starts_with("th")) {
        return "Thai".to_string();
    }
    if langs.iter().any(|l| l.starts_with("hi") || l.starts_with("bn") || l.starts_with("pa")) {
        return "Devanagari".to_string();
    }
    
    // 默认为拉丁/英文
    "Latin".to_string()
}

/// 保留旧函数签名以兼容其他代码
fn get_fontconfig_lang_map() -> HashMap<String, Vec<String>> {
    let mut lang_map: HashMap<String, Vec<String>> = HashMap::new();
    
    // 调用 fc-list 获取字体语言信息
    let output = std::process::Command::new("fc-list")
        .args([":", "file", "lang"])
        .output();
    
    if let Ok(output) = output {
        let stdout = String::from_utf8_lossy(&output.stdout);
        for line in stdout.lines() {
            let parts: Vec<&str> = line.splitn(2, ':').collect();
            if parts.len() == 2 {
                let path = parts[0].to_string();
                let mut lang_str = parts[1].trim();
                if lang_str.starts_with(":lang=") {
                    lang_str = &lang_str[6..];
                }
                lang_str = lang_str.trim_start();
                let langs: Vec<String> = if lang_str.is_empty() {
                    Vec::new()
                } else {
                    lang_str.split('|')
                        .map(|s| s.to_string())
                        .collect()
                };
                lang_map.insert(path, langs);
            }
        }
    }
    
    lang_map
}

/// 从 fontconfig 语言列表推断主语言
/// 优先级：中文 > 日文 > 韩文 > 其他
fn get_primary_lang_from_fc(langs: &[String]) -> String {
    // 检查是否支持中文
    let has_chinese = langs.iter().any(|l| {
        l.starts_with("zh") || l == "cmn" || l == "hak" || l == "lzh" || l == "nan" || l == "yue"
    });
    if has_chinese {
        return "Chinese".to_string();
    }
    
    // 检查是否支持日文
    if langs.iter().any(|l| l == "ja") {
        return "Japanese".to_string();
    }
    
    // 检查是否支持韩文
    if langs.iter().any(|l| l == "ko") {
        return "Korean".to_string();
    }
    
    // 检查其他语言
    if langs.iter().any(|l| l.starts_with("ar")) {
        return "Arabic".to_string();
    }
    if langs.iter().any(|l| l == "he") {
        return "Hebrew".to_string();
    }
    if langs.iter().any(|l| l.starts_with("ru") || l.starts_with("bg") || l.starts_with("uk")) {
        return "Cyrillic".to_string();
    }
    if langs.iter().any(|l| l.starts_with("el")) {
        return "Greek".to_string();
    }
    if langs.iter().any(|l| l.starts_with("bo")) {
        return "Tibetan".to_string();
    }
    if langs.iter().any(|l| l.starts_with("th")) {
        return "Thai".to_string();
    }
    if langs.iter().any(|l| l.starts_with("hi") || l.starts_with("bn") || l.starts_with("pa")) {
        return "Devanagari".to_string();
    }
    
    // 默认为拉丁/英文
    "Latin".to_string()
}

/// 根据字体名称推断语言（用于 fontconfig 语言为空的情况）
/// 检查字体名称是否包含中文字符或常见的中国字体关键词
fn infer_lang_from_name(family: &str, family_zh: Option<&str>) -> Option<String> {
    // 如果有中文名称，肯定是中文
    if family_zh.is_some() {
        return Some("Chinese".to_string());
    }
    
    // 常见的中国字体关键词
    let chinese_keywords = [
        "国标", "楷体", "楷书", "宋体", "黑体", "仿宋", "小标宋",
        "GB_", "GB18030", "GBK", "GB2312",
        "华文", "方正", "汉仪", "思源", "字魂", "站酷",
        "SimSun", "SimHei", "KaiTi", "FangSong",
        "NSimSun", "STSong", "STHeiti", "STKaiti", "STFangsong",
        "Source Han", "Noto Sans CJK", "Noto Serif CJK",
        "文泉驿", "WenQuanYi", "文鼎",
    ];
    
    let family_lower = family.to_lowercase();
    for keyword in &chinese_keywords {
        if family_lower.contains(&keyword.to_lowercase()) || family.contains(keyword) {
            return Some("Chinese".to_string());
        }
    }
    
    // 检查名称是否包含中文字符
    for ch in family.chars() {
        if ch >= '\u{4E00}' && ch <= '\u{9FFF}' {
            return Some("Chinese".to_string());
        }
    }
    
    None
}

/// 语言样本字符集（用于覆盖率计算）
/// 原则：宁可说"不支持"，也不乱判断
const SCRIPT_SAMPLES: &[( &str, &[u32] )] = &[
    // 中文：50个常用汉字样本
    ("Chinese", &[
        0x4E00, 0x4E8C, 0x4E09, 0x4EBA, 0x4E2D,  // 一二三人中
        0x56FD, 0x6587, 0x5B57, 0x6C34, 0x706B,  // 国文字水火
        0x4E0A, 0x4E0B, 0x5927, 0x5C0F, 0x5DE6,  // 上下大小左
        0x53F3, 0x5929, 0x5730, 0x65E5, 0x6708,  // 右天地日月
        0x5C71, 0x6CB3, 0x6D77, 0x82B1, 0x8349,  // 山河海花草
        0x6811, 0x6728, 0x77F3, 0x7530, 0x571F,  // 树木石田土
        0x91D1, 0x94F6, 0x94C1, 0x94DC, 0x94A2,  // 金银铁铜钢
        0x5B66, 0x4E60, 0x5DE5, 0x4F5C, 0x519C,  // 学习工作农
        0x4E1A, 0x5BB6, 0x95E8, 0x5F00, 0x5173,  // 业家门开关
        0x751F, 0x6B7B, 0x6709, 0x65E0, 0x591A,  // 生死有无多
    ]),
    // 日文：平假名 + 片假名各10个
    ("Japanese", &[
        0x3042, 0x3044, 0x3046, 0x3048, 0x304A,  // あいうえお
        0x304B, 0x304D, 0x304F, 0x3051, 0x3053,  // かきくけこ
        0x30A2, 0x30A4, 0x30A6, 0x30A8, 0x30AA,  // アイウエオ
        0x30AB, 0x30AD, 0x30AF, 0x30B1, 0x30B3,  // カキクケコ
    ]),
    // 韩文：谚文样本
    ("Korean", &[
        0xAC00, 0xAC01, 0xAC02, 0xAC03, 0xAC04,  // 가각갂갃간
        0xAC10, 0xAC11, 0xAC12, 0xAC13, 0xAC14,  // 걀걁걂걃걄
        0xAD00, 0xAD01, 0xAD02, 0xAD03, 0xAD04,  // 곀곁곂곃계
        0xAD10, 0xAD11, 0xAD12, 0xAD13, 0xAD14,  // 관괁괂괃괄
    ]),
    // 西里尔（俄语）
    ("Cyrillic", &[
        0x0410, 0x0411, 0x0412, 0x0413, 0x0414,  // АБВГД
        0x0415, 0x0416, 0x0417, 0x0418, 0x0419,  // ЕЖЗИЙ
        0x041A, 0x041B, 0x041C, 0x041D, 0x041E,  // КЛМНО
        0x041F, 0x0420, 0x0421, 0x0422, 0x0423,  // ПРСТУ
    ]),
    // 希腊字母
    ("Greek", &[
        0x0391, 0x0392, 0x0393, 0x0394, 0x0395,  // ΑΒΓΔΕ
        0x0396, 0x0397, 0x0398, 0x0399, 0x039A,  // ΖΗΘΙΚ
        0x03B1, 0x03B2, 0x03B3, 0x03B4, 0x03B5,  // αβγδε
    ]),
    // 阿拉伯文
    ("Arabic", &[
        0x0627, 0x0628, 0x0629, 0x062A, 0x062B,  // ابثجح
        0x062C, 0x062D, 0x062E, 0x062F, 0x0630,  // خدذرز
        0x0631, 0x0632, 0x0633, 0x0634, 0x0635,  // سشصضط
    ]),
    // 希伯来语
    ("Hebrew", &[
        0x05D0, 0x05D1, 0x05D2, 0x05D3, 0x05D4,  // אבגדה
        0x05D5, 0x05D6, 0x05D7, 0x05D8, 0x05D9,  // וזחטי
    ]),
    // 泰文
    ("Thai", &[
        0x0E01, 0x0E02, 0x0E03, 0x0E04, 0x0E05,  // กขฃคฅ
        0x0E06, 0x0E07, 0x0E08, 0x0E09, 0x0E0A,  // ฆงจฉช
        0x0E0B, 0x0E0C, 0x0E0D, 0x0E0E, 0x0E0F,  // ซฌญฎฏ
    ]),
    // 藏文
    ("Tibetan", &[
        0x0F40, 0x0F41, 0x0F42, 0x0F43, 0x0F44,  // ཀཁགངཅ
        0x0F45, 0x0F46, 0x0F47, 0x0F48, 0x0F49,  // ཆཇཉཏཐ
        0x0F4A, 0x0F4B, 0x0F4C, 0x0F4D, 0x0F4E,  // དནཔཕབམ
    ]),
    // 天城文（印地语等）
    ("Devanagari", &[
        0x0905, 0x0906, 0x0907, 0x0908, 0x0909,  // अआइईउ
        0x090A, 0x090B, 0x090F, 0x0910, 0x0913,  // ऊऋएऐओ
        0x0914, 0x0915, 0x0916, 0x0917, 0x0918,  // औकखगघ
    ]),
];

/// 覆盖率阈值：≥ 80% 才算支持该语言
const COVERAGE_THRESHOLD: f32 = 0.80;

/// 计算字体对指定字符集的覆盖率
fn calculate_coverage(cmap: &ttf_parser::cmap::Table, samples: &[u32]) -> f32 {
    let mut supported = 0;
    for &cp in samples {
        for subtable in cmap.subtables {
            if subtable.glyph_index(cp).is_some() {
                supported += 1;
                break;
            }
        }
    }
    supported as f32 / samples.len() as f32
}

/// 使用覆盖率计算检测字体支持的脚本
/// 原则：覆盖率 ≥ 80% 才算支持该语言
fn detect_font_scripts(data: &[u8], face_index: u32) -> Vec<String> {
    let mut scripts = Vec::new();
    
    match ttf_parser::Face::parse(data, face_index) {
        Ok(face) => {
            let cmap = match face.tables().cmap {
                Some(c) => c,
                None => {
                    scripts.push("Latin".to_string());
                    return scripts;
                }
            };
            
            // 对每种语言计算覆盖率
            for (script_name, samples) in SCRIPT_SAMPLES {
                let coverage = calculate_coverage(&cmap, samples);
                if coverage >= COVERAGE_THRESHOLD {
                    scripts.push(script_name.to_string());
                }
            }
            
            // 拉丁字母：几乎所有字体都支持，单独检测
            // 只要支持基本拉丁字母就算
            let latin_coverage = calculate_coverage(&cmap, &[0x0041, 0x0042, 0x0043, 0x0061, 0x0062]);
            if latin_coverage >= 0.6 {
                scripts.push("Latin".to_string());
            }
            
            // 符号和 Emoji：使用抽样检测（覆盖率要求较低）
            let symbol_samples: &[u32] = &[0x2600, 0x2601, 0x2602, 0x263A, 0x2665];
            let symbol_coverage = calculate_coverage(&cmap, symbol_samples);
            if symbol_coverage >= 0.4 {
                scripts.push("Symbols".to_string());
            }
            
            let emoji_samples: &[u32] = &[0x1F600, 0x1F601, 0x1F602, 0x1F603, 0x1F604];
            let emoji_coverage = calculate_coverage(&cmap, emoji_samples);
            if emoji_coverage >= 0.4 {
                scripts.push("Emoji".to_string());
            }
            
            if scripts.is_empty() {
                scripts.push("Unknown".to_string());
            }
        }
        Err(_) => {
            scripts.push("Latin".to_string());
        }
    }
    
    scripts
}

/// 获取字体的"主语言"（每个字体只计入一个语言）
/// 优先级：中文 > 日文 > 韩文 > 其他
fn get_primary_script(scripts: &[String]) -> String {
    // 优先级顺序（从高到低）- CJK 优先
    let priority_order = [
        "Chinese",      // 中文
        "Japanese",     // 日文
        "Korean",       // 韩文
        "Arabic",       // 阿拉伯
        "Hebrew",       // 希伯来
        "Cyrillic",     // 西里尔（俄语）
        "Greek",        // 希腊
        "Tibetan",      // 藏文
        "Thai",         // 泰文
        "Devanagari",   // 天城文
        "Emoji",        // 表情
        "Symbols",      // 符号
        "Latin",        // 拉丁/英文
    ];
    
    for lang in &priority_order {
        if scripts.iter().any(|s| s == lang) {
            return lang.to_string();
        }
    }
    
    "Other".to_string()
}

/// 扫描系统字体（使用 fontconfig 作为主数据源）
/// 确保与 fc-list 命令的结果一致
pub fn scan_fonts_impl() -> ScanResult {
    let start = Instant::now();
    let mut errors = Vec::new();

    // 初始化 fontconfig
    let fc = match fontconfig::Fontconfig::new() {
        Some(fc) => fc,
        None => {
            errors.push("无法初始化 fontconfig".to_string());
            return ScanResult {
                count: 0,
                fonts: Vec::new(),
                elapsed_ms: start.elapsed().as_millis() as u64,
                errors,
                stats: ScanStats {
                    system_fonts: 0,
                    user_fonts: 0,
                    by_script: HashMap::new(),
                    core_fonts: 0,
                    core_fonts_size: 0,
                },
            };
        }
    };

    // 创建空模式以匹配所有字体
    let pattern = fontconfig::Pattern::new(&fc);
    
    // 创建 ObjectSet 指定要获取的属性
    let mut object_set = fontconfig::ObjectSet::new(&fc);
    use std::ffi::CString;
    object_set.add(&CString::new("file").unwrap());
    object_set.add(&CString::new("family").unwrap());
    object_set.add(&CString::new("fullname").unwrap());
    object_set.add(&CString::new("style").unwrap());
    object_set.add(&CString::new("index").unwrap());
    object_set.add(&CString::new("weight").unwrap());
    object_set.add(&CString::new("slant").unwrap());
    object_set.add(&CString::new("width").unwrap());
    object_set.add(&CString::new("lang").unwrap());
    
    // 获取所有字体
    let font_set = fontconfig::list_fonts(&pattern, Some(&object_set));
    
    eprintln!("DEBUG: fontconfig 返回 {} 个字体", font_set.iter().count());
    
    // 收集所有字体信息
    let mut seen_fonts = std::collections::HashSet::new(); // 用于去重 TTC 文件
    let fonts: Vec<FontInfo> = font_set
        .iter()
        .filter_map(|pattern| {
            // 获取文件路径
            let path_str = pattern.filename()?;
            let path = PathBuf::from(path_str);
            
            // 获取 face index（TTC 文件有多个 face）
            let face_index = pattern.face_index().unwrap_or(0) as u32;
            
            // 获取家族名（使用 family 属性，不含样式）
            let family = pattern.get_string(&CString::new("family").unwrap())
                .map(|s| s.to_string())
                .unwrap_or_else(|| "Unknown".to_string());
            
            // 调试：打印国标字体的原始 family 名称
            if path_str.contains("fonts-gb") {
                use std::io::{self, Write};
                let _ = writeln!(io::stdout(), "[GB_FONT] path={}, family='{}'", path_str, family);
                let _ = io::stdout().flush();
            }
            
            // 获取样式
            let style = pattern.get_string(&CString::new("style").unwrap())
                .map(|s| s.to_string())
                .unwrap_or_else(|| "Regular".to_string());
            
            // 获取字重（fontconfig 使用自己的刻度，需要转换为 CSS 100-900）
            // fontconfig weight: 0=Thin, 40=ExtraLight, 50=Light, 80=Regular, 
            //                    100=Medium, 180=DemiBold, 200=Bold, 205=ExtraBold, 210=Black
            // CSS weight: 100=Thin, 200=ExtraLight, 300=Light, 400=Regular,
            //             500=Medium, 600=SemiBold, 700=Bold, 800=ExtraBold, 900=Black
            let weight_fc = pattern.weight().unwrap_or(80);
            let mut weight = match weight_fc {
                0..=19 => 100,       // Thin
                20..=49 => 200,      // ExtraLight
                50..=69 => 300,      // Light
                70..=89 => 400,      // Regular/Book
                90..=129 => 500,     // Medium
                130..=189 => 600,    // DemiBold/SemiBold
                190..=204 => 700,    // Bold
                205..=209 => 800,    // ExtraBold
                _ => 900,            // Black (210+)
            };
            
            // 备用方案：如果 fontconfig 返回默认值 400，从 style 字符串推断实际字重
            // 这是因为某些字体的 weight 元数据不完整，fontconfig 可能返回错误值
            if weight == 400 {
                let style_lower = style.to_lowercase();
                weight = infer_weight_from_style(&style_lower);
            }
            
            // 获取斜体状态
            let slant = pattern.slant().unwrap_or(0);
            let is_italic = slant > 0;
            
            // 获取语言列表
            let langs = get_font_langs_from_fc(&pattern);
            let mut scripts: Vec<String> = if langs.is_empty() {
                vec!["Latin".to_string()]
            } else {
                // 将 fontconfig 的语言代码转换为我们的格式
                langs.iter().map(|l| {
                    if l.starts_with("zh") { "Chinese".to_string() }
                    else if l == "ja" { "Japanese".to_string() }
                    else if l == "ko" { "Korean".to_string() }
                    else if l.starts_with("ar") { "Arabic".to_string() }
                    else if l == "he" { "Hebrew".to_string() }
                    else if l.starts_with("ru") || l.starts_with("bg") { "Cyrillic".to_string() }
                    else if l.starts_with("el") { "Greek".to_string() }
                    else if l.starts_with("bo") { "Tibetan".to_string() }
                    else if l.starts_with("th") { "Thai".to_string() }
                    else if l.starts_with("hi") { "Devanagari".to_string() }
                    else { "Latin".to_string() }
                }).collect()
            };
            
            // 读取文件大小
            let file_size = fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
            
            // 调试：打印字体文件大小
            if path_str.contains("fonts-gb") || path_str.contains("noto") || family.contains("国标") {
                use std::io::{self, Write};
                let _ = writeln!(io::stdout(), "[GB_FONT] path={}, file_size={}, family='{}'", path_str, file_size, family);
                let _ = io::stdout().flush();
            }
            
            // 判断是否为系统字体
            let is_system = is_system_font(&path);
            
            // 判断字体格式
            let format = match path.extension().and_then(|e| e.to_str()) {
                Some("ttf") => "TrueType",
                Some("otf") => "OpenType",
                Some("ttc") => "TrueType Collection",
                Some("woff") => "WOFF",
                Some("woff2") => "WOFF2",
                Some("pfb") | Some("pfa") => "Type1",
                Some("t1") | Some("t1a") | Some("t1b") => "Type1",
                Some("afm") | Some("pfm") => "Type1",  // Type1 附属文件
                _ => "Unknown",
            };
            
            // 使用 ttf-parser 获取更详细的信息（版本、preferred_family、中文名等）
            let (is_variable, parsed_family, family_zh, postscript_name, version) = 
                parse_font_extra_info(&path, face_index);
            
            // 关键修复：用 ttf-parser 获取的名称覆盖 fontconfig 的结果
            // fontconfig 对某些中文字体返回乱码，而 ttf-parser 能正确解析
            let family = if let Some(ref parsed) = parsed_family {
                // 优先使用 ttf-parser 解析的正确名称
                eprintln!("[FONT_NAME] path={}, fc_family='{}', parsed_family='{}'", path_str, family, parsed);
                parsed.clone()
            } else {
                // fallback 到 fontconfig 的结果（可能是乱码，但至少有值）
                eprintln!("[FONT_NAME] path={}, fc_family='{}', parsed_family=None (using fc)", path_str, family);
                family
            };
            
            // preferred_family 使用 ttf-parser 的结果（用于 CSS font-family）
            let preferred_family = parsed_family;
            
            // 重要修正：使用名称推断来纠正 fontconfig 可能的错误
            // fontconfig 有时会错误地将中文字体标记为其他语言
            if let Some(inferred) = infer_lang_from_name(&family, family_zh.as_deref()) {
                // 如果名称推断出中文，且当前scripts里没有中文，则添加到最前面
                if inferred == "Chinese" && !scripts.contains(&"Chinese".to_string()) {
                    scripts.insert(0, "Chinese".to_string());
                }
            }
            
            // 判断字体分类
            let (category, core_type) = crate::font::get_font_category_with_type(&family, path_str, format);
            
            // 调试：打印国标字体信息
            if family.starts_with("国标") {
                eprintln!("DEBUG: 国标字体 - family: {}, core_type: {:?}, category: {:?}", family, core_type, category);
            }
            
            // 检查是否为重复的 TTC 字体（同一个文件的不同字重）
            let font_key = if path.extension().and_then(|e| e.to_str()) == Some("ttc") {
                // 对于 TTC 文件，使用路径作为键
                Some(path_str.to_string())
            } else {
                // 对于普通字体文件，使用路径+face_index作为键
                Some(format!("{}#{}", path_str, face_index))
            };
            
            // 如果是 TTC 文件且已经添加过，则跳过
            if let Some(ref key) = font_key {
                if path.extension().and_then(|e| e.to_str()) == Some("ttc") && seen_fonts.contains(key) {
                    return None;
                }
                seen_fonts.insert(key.clone());
            }
            
            Some(FontInfo {
                family,
                preferred_family,
                family_zh,
                style,
                weight,
                is_italic,
                path: path_str.to_string(),
                file_size,
                is_variable,
                format: format.to_string(),
                postscript_name,
                is_system,
                scripts,
                version,
                category,
                core_type,
                file_hash: None,  // 哈希在重复检测时按需计算
            })
        })
        .collect();

    // 计算统计信息
    let system_fonts = fonts.iter().filter(|f| f.is_system).count();
    let user_fonts = fonts.len() - system_fonts;
    
    // 语言统计
    let mut by_script: HashMap<String, usize> = HashMap::new();
    for font in &fonts {
        let primary_script = get_primary_script(&font.scripts);
        *by_script.entry(primary_script).or_insert(0) += 1;
    }
    
    // 核心字体统计（需要读取用户设置）
    let settings = get_core_font_settings();
    let core_fonts = fonts.iter().filter(|f| {
        if f.core_type.is_some() {
            return true; // Noto系列始终是核心字体
        }
        // 检查是否在用户添加的备选字体中
        let family_lower = f.family.to_lowercase();
        if settings.include_dejavu && family_lower.starts_with("dejavu") {
            return true;
        }
        if settings.include_liberation && family_lower.starts_with("liberation") {
            return true;
        }
        false
    }).count();
    
    // 计算核心字体文件大小（避免 TTC 文件重复计算）
    let mut core_files: HashMap<String, u64> = HashMap::new();
    for font in fonts.iter().filter(|f| {
        if f.core_type.is_some() {
            return true;
        }
        let family_lower = f.family.to_lowercase();
        if settings.include_dejavu && family_lower.starts_with("dejavu") {
            return true;
        }
        if settings.include_liberation && family_lower.starts_with("liberation") {
            return true;
        }
        false
    }) {
        core_files.entry(font.path.clone()).or_insert(font.file_size);
    }
    let core_fonts_size: u64 = core_files.values().sum();
    
    // 调试输出
    eprintln!("DEBUG: 总字体数: {}", fonts.len());
    eprintln!("DEBUG: 系统字体: {}, 用户字体: {}", system_fonts, user_fonts);
    eprintln!("DEBUG: 核心字体: {}, 大小: {} MB", core_fonts, core_fonts_size / 1024 / 1024);
    eprintln!("DEBUG: 语言分布: {:?}", by_script);

    let elapsed_ms = start.elapsed().as_millis() as u64;
    
    let result = ScanResult {
        count: fonts.len(),
        fonts,
        elapsed_ms,
        errors,
        stats: ScanStats {
            system_fonts,
            user_fonts,
            by_script,
            core_fonts,
            core_fonts_size,
        },
    };
    
    // 保存缓存
    if let Err(e) = save_fonts_cache_internal(&result) {
        eprintln!("保存字体缓存失败: {}", e);
    }

    result
}

/// Tauri 命令入口：扫描字体
#[tauri::command]
pub fn scan_fonts() -> ScanResult {
    // 使用平台抽象接口扫描字体
    // Linux: 使用 fontconfig（scan_fonts_impl）
    // Windows: 使用 fontdb（platform.scan_fonts）
    #[cfg(target_os = "linux")]
    {
        scan_fonts_impl()
    }
    
    #[cfg(target_os = "windows")]
    {
        crate::platform::get_platform()
            .scan_fonts()
            .unwrap_or_else(|e| {
                eprintln!("字体扫描失败: {}", e);
                ScanResult {
                    count: 0,
                    fonts: Vec::new(),
                    elapsed_ms: 0,
                    errors: vec![e.to_string()],
                    stats: ScanStats {
                        system_fonts: 0,
                        user_fonts: 0,
                        by_script: std::collections::HashMap::new(),
                        core_fonts: 0,
                        core_fonts_size: 0,
                    },
                }
            })
    }
}

/// 获取缓存文件路径
fn get_cache_path() -> PathBuf {
    let config_dir = dirs::config_dir().unwrap_or_else(|| PathBuf::from("."));
    config_dir.join("typevault").join("fonts_cache.json")
}

/// 内部函数：保存字体缓存
fn save_fonts_cache_internal(result: &ScanResult) -> Result<(), String> {
    let cache_path = get_cache_path();
    
    // 确保目录存在
    if let Some(parent) = cache_path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("创建缓存目录失败: {}", e))?;
    }
    
    let json = serde_json::to_string_pretty(result)
        .map_err(|e| format!("序列化缓存失败: {}", e))?;
    
    fs::write(&cache_path, json)
        .map_err(|e| format!("写入缓存文件失败: {}", e))?;
    
    Ok(())
}

/// 加载缓存的字体数据
#[tauri::command]
pub fn load_cached_fonts() -> Result<ScanResult, String> {
    let cache_path = get_cache_path();
    
    if !cache_path.exists() {
        return Err("缓存文件不存在".to_string());
    }
    
    let json = fs::read_to_string(&cache_path)
        .map_err(|e| format!("读取缓存文件失败: {}", e))?;
    
    let result: ScanResult = serde_json::from_str(&json)
        .map_err(|e| format!("解析缓存文件失败: {}", e))?;
    
    Ok(result)
}

/// 检查缓存文件是否存在
#[tauri::command]
pub fn has_font_cache() -> bool {
    get_cache_path().exists()
}

/// 已禁用字体信息（包含字体名称）
#[derive(Debug, Serialize)]
pub struct DisabledFontInfo {
    /// 字体家族名（英文）
    pub family: String,
    /// 字体中文名称
    pub family_zh: Option<String>,
    /// 字体样式
    pub style: String,
    /// 文件路径
    pub path: String,
    /// 文件名
    pub file_name: String,
}

/// 获取已禁用的字体列表（包含字体名称）
#[tauri::command]
pub fn get_disabled_fonts_with_info() -> Result<Vec<DisabledFontInfo>, String> {
    let manager = FontConfigManager::global();
    
    let disabled_paths = manager.get_disabled_fonts()
        .map_err(|e| format!("获取禁用字体列表失败: {}", e))?;
    
    // 尝试从缓存加载字体信息
    let cached_fonts = load_cached_fonts().ok();
    
    let result: Vec<DisabledFontInfo> = disabled_paths.into_iter().map(|path| {
        let file_name = PathBuf::from(&path)
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| path.clone());
        
        // 从缓存中查找字体信息
        if let Some(ref cache) = cached_fonts {
            if let Some(font) = cache.fonts.iter().find(|f| f.path == path) {
                return DisabledFontInfo {
                    family: font.family.clone(),
                    family_zh: font.family_zh.clone(),
                    style: font.style.clone(),
                    path: path.clone(),
                    file_name,
                };
            }
        }
        
        // 缓存中没有，使用文件名作为默认值
        let family = file_name.trim_end_matches(".ttf")
            .trim_end_matches(".otf")
            .trim_end_matches(".ttc")
            .to_string();
        
        DisabledFontInfo {
            family,
            family_zh: None,
            style: "未知".to_string(),
            path,
            file_name,
        }
    }).collect();
    
    Ok(result)
}

/// 尝试修复 Big5 编码错误的字体名称
/// 
/// 某些台湾字体（如文鼎細鋼筆行楷）的名称表有编码错误：
/// - 声明为 platform=3 (Windows), encoding=4 (Big5)
/// - 但实际数据格式是 `00 xx 00 yy ...`（每个 Big5 字节前加了 `00`）
/// - 这导致 ttf-parser 按 UTF-16 解码，返回乱码
/// 
/// 此函数检测并修复这种错误：
/// 1. 检测数据格式是否符合 `00 xx 00 yy` 模式
/// 2. 如果是，提取奇数位置字节并用 Big5 解码
fn try_fix_big5_name(name_data: &[u8]) -> Option<String> {
    // 检测是否符合 00 xx 00 yy 格式
    // 条件：长度是偶数，每个偶数位置字节是 00
    if name_data.len() < 4 || name_data.len() % 2 != 0 {
        return None;
    }
    
    let has_00_prefix_pattern = name_data
        .chunks(2)
        .all(|chunk| chunk.len() == 2 && chunk[0] == 0x00);
    
    if !has_00_prefix_pattern {
        return None;
    }
    
    // 提取奇数位置字节
    let big5_bytes: Vec<u8> = name_data
        .chunks(2)
        .filter_map(|chunk| chunk.get(1).copied())
        .collect();
    
    // 使用 encoding_rs 进行 Big5 解码
    // BIG5 编码会将 Big5 字节转换为 UTF-8
    let (decoded, _encoding_used, had_errors) = encoding_rs::BIG5.decode(&big5_bytes);
    
    if had_errors {
        eprintln!("[BIG5_FIX] Big5 decode failed for {} bytes", big5_bytes.len());
        return None;
    }
    
    let result = decoded.to_string();
    
    // 检查解码结果是否包含中文（简单检测：是否有 CJK 字符）
    let has_chinese = result.chars().any(|c| {
        ('\u{4E00}'..='\u{9FFF}').contains(&c)  // CJK 统一表意文字
            || ('\u{3400}'..='\u{4DBF}').contains(&c)  // CJK 扩展 A
    });
    
    if has_chinese {
        eprintln!("[BIG5_FIX] Successfully fixed Big5 name: {}", result);
        Some(result)
    } else {
        eprintln!("[BIG5_FIX] No Chinese found in: {}", result);
        None
    }
}

/// 检测字符串是否包含乱码字符
/// 乱码字符通常是 Latin-1 补充区的符号，如 ¤ å ¹ © ² Ó ¿ û µ § ¦ æ · ¢
fn is_garbled_text(s: &str) -> bool {
    // 常见的乱码字符模式
    let garbled_chars = ['¤', 'å', '¹', '©', '²', 'Ó', '¿', 'û', 'µ', '§', '¦', 'æ', '·', '¢'];
    let garbled_count = s.chars().filter(|c| garbled_chars.contains(c)).count();
    // 如果乱码字符占比超过 20%，认为是乱码
    garbled_count > 0 && s.len() > 0 && (garbled_count as f32 / s.len() as f32) > 0.2
}

/// 从名称记录中解析字体名称，处理编码问题
/// 
/// 优先级：
/// 1. 尝试 Big5 编码修复（针对台湾字体）
/// 2. 使用 ttf-parser 默认解码
/// 3. 检测乱码，使用文件名作为备选
/// 4. 如果 ttf-parser 无法解码（如 Big5 编码），尝试 Big5 修复和文件名备选
fn parse_name_from_record(name: &ttf_parser::name::Name, file_stem: &str) -> Option<String> {
    // 检查是否是 Windows + Big5 编码（platform=Windows, encoding=4）
    // ttf-parser 不支持 Big5 编码，to_string() 会返回 None
    // 需要手动解析
    if name.platform_id == ttf_parser::PlatformId::Windows && name.encoding_id == 4 {
        // 尝试 Big5 编码修复（处理字体文件的编码标记错误）
        if let Some(fixed) = try_fix_big5_name(name.name) {
            return Some(fixed);
        }
        
        // 如果 Big5 修复失败，使用文件名作为备选
        if !file_stem.is_empty() {
            return Some(file_stem.to_string());
        }
        
        return None;
    }
    
    // 使用 ttf-parser 默认解码
    match name.to_string() {
        Some(decoded) => {
            // 检查是否是乱码
            if is_garbled_text(&decoded) {
                // 尝试 Big5 修复（即使不是 platform=Windows, encoding=4）
                if let Some(fixed) = try_fix_big5_name(name.name) {
                    return Some(fixed);
                }
                
                // 使用文件名作为备选
                if !file_stem.is_empty() {
                    return Some(file_stem.to_string());
                }
            }
            Some(decoded)
        }
        None => {
            // ttf-parser 无法解码，尝试 Big5 修复和文件名备选
            if let Some(fixed) = try_fix_big5_name(name.name) {
                return Some(fixed);
            }
            
            // 使用文件名作为备选
            if !file_stem.is_empty() {
                return Some(file_stem.to_string());
            }
            
            None
        }
    }
}

/// 使用 ttf-parser 获取额外的字体信息
/// 返回：(is_variable, parsed_family, family_zh, postscript_name, version)
/// parsed_family: 优先使用 TYPOGRAPHIC_FAMILY，没有则使用 FAMILY
fn parse_font_extra_info(path: &PathBuf, face_index: u32) -> (bool, Option<String>, Option<String>, Option<String>, Option<String>) {
    use std::io::Read;
    use std::fs::File;
    
    let mut file = match File::open(path) {
        Ok(f) => f,
        Err(_) => return (false, None, None, None, None),
    };
    
    let file_size = match file.metadata() {
        Ok(m) => m.len() as usize,
        Err(_) => return (false, None, None, None, None),
    };
    
    // 对于 TTC 文件，需要读取更多数据
    // 某些字体文件的名称表在较后位置，需要读取足够的数据
    let extension = path.extension().and_then(|e| e.to_str()).unwrap_or("");
    let is_ttc = extension == "ttc";
    
    // 动态读取大小策略（确保能解析到名称表）：
    // - 小文件（< 1MB）：全部读取
    // - 中大文件（1MB ~ 20MB）：全部读取（名称表可能在任意位置）
    // - 超大文件（> 20MB）：读取前 4MB（避免内存问题）
    // 
    // 关键修复：ttf-parser 只能解析提供的数据，如果名称表在数据范围外则无法获取
    // 某些字体（如文鼎細鋼筆行楷 6MB）的名称表在文件较后位置，必须读取足够数据
    let read_size = if file_size <= 20 * 1024 * 1024 {
        file_size  // 20MB 以内：全部读取，确保名称表能被解析
    } else if is_ttc {
        file_size  // TTC 文件：全部读取（包含多个字体）
    } else {
        4 * 1024 * 1024  // 超大文件：读取前 4MB
    };
    
    let mut data = vec![0u8; read_size];
    if file.read_exact(&mut data).is_err() {
        return (false, None, None, None, None);
    }
    
    // 获取文件名（不含扩展名）作为备选
    let file_stem = path.file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("");
    
    match ttf_parser::Face::parse(&data, face_index) {
        Ok(face) => {
            let is_variable = face.tables().fvar.is_some();
            
            // 优先使用中文名称，其次英文名称
            // 顺序：TYPOGRAPHIC_FAMILY 中文 -> TYPOGRAPHIC_FAMILY 任意 -> FAMILY 中文 -> FAMILY 任意
            let parsed_family = face.names().into_iter()
                .filter(|name| name.name_id == ttf_parser::name_id::TYPOGRAPHIC_FAMILY)
                .find(|name| {
                    let lang_str = format!("{:?}", name.language()).to_lowercase();
                    is_chinese_lang_str(&lang_str) || is_chinese_lang_id(name.language_id)
                })
                .and_then(|name| parse_name_from_record(&name, file_stem))
                .or_else(|| {
                    face.names().into_iter()
                        .find(|name| name.name_id == ttf_parser::name_id::TYPOGRAPHIC_FAMILY)
                        .and_then(|name| parse_name_from_record(&name, file_stem))
                })
                .or_else(|| {
                    face.names().into_iter()
                        .filter(|name| name.name_id == ttf_parser::name_id::FAMILY)
                        .find(|name| {
                            let lang_str = format!("{:?}", name.language()).to_lowercase();
                            is_chinese_lang_str(&lang_str) || is_chinese_lang_id(name.language_id)
                        })
                        .and_then(|name| parse_name_from_record(&name, file_stem))
                })
                .or_else(|| {
                    face.names().into_iter()
                        .find(|name| name.name_id == ttf_parser::name_id::FAMILY)
                        .and_then(|name| parse_name_from_record(&name, file_stem))
                });
            
            // family_zh 只保留中文名称（用于备用）
            let family_zh = face.names().into_iter()
                .filter(|name| name.name_id == ttf_parser::name_id::TYPOGRAPHIC_FAMILY || name.name_id == ttf_parser::name_id::FAMILY)
                .find(|name| {
                    let lang_str = format!("{:?}", name.language()).to_lowercase();
                    is_chinese_lang_str(&lang_str) || is_chinese_lang_id(name.language_id)
                })
                .and_then(|name| parse_name_from_record(&name, file_stem));
            
            let postscript_name = face.names().into_iter()
                .find(|name| name.name_id == ttf_parser::name_id::POST_SCRIPT_NAME)
                .and_then(|name| name.to_string());
            
            let version = face.names().into_iter()
                .find(|name| name.name_id == ttf_parser::name_id::VERSION)
                .and_then(|name| name.to_string());
            
            (is_variable, parsed_family, family_zh, postscript_name, version)
        }
        Err(_) => (false, None, None, None, None)
    }
}

/// 计算文件 SHA-256 哈希
fn calculate_file_hash(path: &str) -> Option<String> {
    use sha2::{Sha256, Digest};
    
    let data = fs::read(path).ok()?;
    let mut hasher = Sha256::new();
    hasher.update(&data);
    Some(format!("{:x}", hasher.finalize()))
}

/// 检测重复字体
/// 分类检测：格式重复、版本重复、路径重复、名称重复
/// 使用文件哈希确认是否为"真重复"
/// 注意：TTC文件的多face不算重复，可变字体不参与检测
#[tauri::command]
pub fn detect_duplicates(fonts: Vec<FontInfo>) -> DuplicateReport {
    let mut format_duplicates: Vec<DuplicateGroup> = Vec::new();
    let mut version_duplicates: Vec<DuplicateGroup> = Vec::new();
    let mut path_duplicates: Vec<DuplicateGroup> = Vec::new();
    let mut name_duplicates: Vec<DuplicateGroup> = Vec::new();
    
    // 第一步：过滤并构建字体列表
    // 排除可变字体，且对于TTC文件只保留一个代表
    let mut unique_fonts: Vec<&FontInfo> = Vec::new();
    let mut seen_paths: std::collections::HashSet<String> = std::collections::HashSet::new();
    
    for font in &fonts {
        // 排除可变字体（metadata 检测或文件名检测）
        if font.is_variable || is_variable_font_from_path(&font.path) {
            continue;
        }
        // 对于同一个文件路径，只保留第一个（避免TTC文件多face被算作重复）
        if seen_paths.contains(&font.path) {
            continue;
        }
        seen_paths.insert(font.path.clone());
        unique_fonts.push(font);
    }
    
    // 第二步：计算所有字体的哈希，构建 DuplicateFontInfo
    // 核心原则：只有哈希相同才是真重复
    let font_infos: Vec<DuplicateFontInfo> = unique_fonts.iter()
        .map(|f| {
            let path = std::path::Path::new(&f.path);
            let filename = path.file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default();
            let format_ext = path.extension()
                .map(|e| e.to_string_lossy().to_uppercase())
                .unwrap_or_else(|| f.format.clone());
            
            // 计算文件哈希
            let file_hash = calculate_file_hash(&f.path);
            
            DuplicateFontInfo {
                path: f.path.clone(),
                filename,
                version: f.version.clone(),
                is_system: f.is_system,
                file_size: f.file_size,
                postscript_name: f.postscript_name.clone(),
                format: format_ext,
                file_hash,
                is_true_duplicate: true,  // 按哈希分组的都是真重复
            }
        })
        .collect();
    
    // 第三步：按哈希分组
    // 只有哈希相同的字体才进入重复检测
    let mut hash_groups: HashMap<String, Vec<&DuplicateFontInfo>> = HashMap::new();
    
    for info in &font_infos {
        if let Some(ref hash) = info.file_hash {
            hash_groups.entry(hash.clone()).or_default().push(info);
        }
    }
    
    // 第四步：处理每个哈希组
    // 同一哈希组内可能有多个字体（真重复），需要进一步分类
    for (_hash, font_list) in hash_groups {
        // 只有 2+ 个文件才是重复
        if font_list.len() < 2 {
            continue;
        }
        
        // 获取原始 FontInfo 用于获取 family、weight 等信息
        let path_to_font: HashMap<&str, &FontInfo> = unique_fonts.iter()
            .map(|f| (f.path.as_str(), *f))
            .collect();
        
        // 按 (family, weight, is_italic) 子分组
        // 同一哈希可能对应同一字体的多个安装位置
        let mut sub_groups: HashMap<(String, u16, bool), Vec<&DuplicateFontInfo>> = HashMap::new();
        
        for dup_font in &font_list {
            if let Some(original_font) = path_to_font.get(dup_font.path.as_str()) {
                let family_key = original_font.preferred_family.as_ref()
                    .unwrap_or(&original_font.family)
                    .clone();
                let key = (family_key, original_font.weight, original_font.is_italic);
                sub_groups.entry(key).or_default().push(*dup_font);
            }
        }
        
        // 处理每个子组
        for ((family, weight, is_italic), dup_fonts) in sub_groups {
            if dup_fonts.len() < 2 {
                continue;
            }
            
            // 克隆以获取所有权
            let dup_fonts: Vec<DuplicateFontInfo> = dup_fonts.into_iter()
                .map(|df| DuplicateFontInfo {
                    path: df.path.clone(),
                    filename: df.filename.clone(),
                    version: df.version.clone(),
                    is_system: df.is_system,
                    file_size: df.file_size,
                    postscript_name: df.postscript_name.clone(),
                    format: df.format.clone(),
                    file_hash: df.file_hash.clone(),
                    is_true_duplicate: true,
                })
                .collect();
            
            // 判断重复类型
            let dup_type = classify_duplicate_type(&dup_fonts);
            
            let (explanation, suggestion) = generate_duplicate_info_with_hash(&dup_type, &dup_fonts);
            
            let group = DuplicateGroup {
                dup_type: dup_type.clone(),
                family: family.clone(),
                weight,
                is_italic,
                fonts: dup_fonts,
                explanation,
                suggestion,
            };
            
            // 按类型分类
            match dup_type {
                DuplicateType::Format => format_duplicates.push(group),
                DuplicateType::Version => version_duplicates.push(group),
                DuplicateType::Path => path_duplicates.push(group),
                DuplicateType::Name => name_duplicates.push(group),
            }
        }
    }
    
    // 排序
    format_duplicates.sort_by(|a, b| a.family.cmp(&b.family).then(a.weight.cmp(&b.weight)));
    version_duplicates.sort_by(|a, b| a.family.cmp(&b.family).then(a.weight.cmp(&b.weight)));
    path_duplicates.sort_by(|a, b| a.family.cmp(&b.family).then(a.weight.cmp(&b.weight)));
    name_duplicates.sort_by(|a, b| a.family.cmp(&b.family).then(a.weight.cmp(&b.weight)));
    
    // 计算统计
    let format_count = format_duplicates.len();
    let version_count = version_duplicates.len();
    let path_count = path_duplicates.len();
    let name_count = name_duplicates.len();
    let total_count = format_count + version_count + path_count + name_count;
    
    // 计算可节省空间（哈希相同的都可以删除，保留一个）
    let savable_space: u64 = format_duplicates.iter()
        .chain(version_duplicates.iter())
        .chain(path_duplicates.iter())
        .chain(name_duplicates.iter())
        .map(|g| {
            // 所有字体哈希相同，保留最小的一个
            let min_size = g.fonts.iter().map(|f| f.file_size).min().unwrap_or(0);
            g.fonts.iter().map(|f| f.file_size).sum::<u64>() - min_size
        })
        .sum();
    
    DuplicateReport {
        format_duplicates,
        version_duplicates,
        path_duplicates,
        name_duplicates,
        total_count,
        stats: DuplicateStats {
            format_count,
            version_count,
            path_count,
            name_count,
            savable_space,
        },
    }
}

/// 检测宽度变体关键词
/// 用于区分 Condensed/Extended/Narrow 等不同宽度的字体变体
fn detect_width_variant(path: &str) -> String {
    let path_lower = path.to_lowercase();
    
    // 按优先级检测宽度关键词
    // Condensed 系列
    if path_lower.contains("condensedbold") || path_lower.contains("condensed-bold") {
        return "CondensedBold".to_string();
    }
    if path_lower.contains("condensed") {
        return "Condensed".to_string();
    }
    
    // Extended 系列
    if path_lower.contains("extendedbold") || path_lower.contains("extended-bold") {
        return "ExtendedBold".to_string();
    }
    if path_lower.contains("extended") {
        return "Extended".to_string();
    }
    
    // Narrow 系列
    if path_lower.contains("narrowbold") || path_lower.contains("narrow-bold") {
        return "NarrowBold".to_string();
    }
    if path_lower.contains("narrow") {
        return "Narrow".to_string();
    }
    
    // Wide 系列
    if path_lower.contains("wide") {
        return "Wide".to_string();
    }
    
    // SemiCondensed/SemiExtended
    if path_lower.contains("semicondensed") || path_lower.contains("semi-condensed") {
        return "SemiCondensed".to_string();
    }
    if path_lower.contains("semiextended") || path_lower.contains("semi-extended") {
        return "SemiExtended".to_string();
    }
    
    // ExtraCondensed/ExtraExtended
    if path_lower.contains("extracondensed") || path_lower.contains("extra-condensed") {
        return "ExtraCondensed".to_string();
    }
    if path_lower.contains("extraextended") || path_lower.contains("extra-extended") {
        return "ExtraExtended".to_string();
    }
    
    // 默认为普通宽度
    "Normal".to_string()
}

/// 从文件名提取变体标识
/// 用于区分同一字族的不同变体（如 Regular、ConRegular、ExBold、Light、Normal 等）
/// 返回 (weight_variant, width_variant)
/// weight_variant: 字重变体名（如 "Regular", "ConRegular", "ExBold", "Light", "Normal"）
/// width_variant: 宽度变体名（如 "Condensed", "Normal"）
fn extract_font_variant(path: &str) -> (String, String) {
    let path_lower = path.to_lowercase();
    
    // 从文件名提取变体部分（最后一个下划线后、扩展名前）
    let filename = std::path::Path::new(path)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("");
    
    // 移除扩展名
    let name_without_ext = filename.rsplit_once('.')
        .map(|(name, _)| name)
        .unwrap_or(filename);
    
    // 提取最后一个下划线后的部分作为变体标识
    let variant_part = name_without_ext.rsplit_once('_')
        .map(|(_, variant)| variant)
        .unwrap_or("Regular");
    
    let variant_lower = variant_part.to_lowercase();
    
    // 检测宽度变体
    let width_variant = if variant_lower.contains("con") && !variant_lower.contains("bold") {
        "Condensed".to_string()
    } else if variant_lower.contains("ex") && !variant_lower.contains("bold") {
        "Extended".to_string()
    } else {
        detect_width_variant(path)
    };
    
    // 返回原始变体名和宽度变体
    // 原始变体名用于区分不同字重
    (variant_part.to_string(), width_variant)
}

/// 从文件名检测是否为可变字体
/// 可变字体通常包含 [wght]、[wdth]、[slnt] 等轴标识
fn is_variable_font_from_path(path: &str) -> bool {
    let path_lower = path.to_lowercase();
    
    // 检测可变字体的命名模式
    // 如：OpenSans[wght].ttf, OpenSans-Italic[wdth,wght].ttf
    path_lower.contains("[wght]") ||
    path_lower.contains("[wdth]") ||
    path_lower.contains("[slnt]") ||
    path_lower.contains("[ital]") ||
    path_lower.contains("[opsz]") ||
    // 也检测多轴组合
    path_lower.contains("[wght,") ||
    path_lower.contains("[wdth,") ||
    path_lower.contains(",wght]") ||
    path_lower.contains(",wdth]")
}

/// 判断重复类型
fn classify_duplicate_type(fonts: &[DuplicateFontInfo]) -> DuplicateType {
    if fonts.len() < 2 {
        return DuplicateType::Name;
    }
    
    // 检查格式差异（OTF vs T1/PFB 等）
    let formats: std::collections::HashSet<_> = fonts.iter()
        .map(|f| get_format_category(&f.format))
        .collect();
    
    if formats.len() > 1 {
        // 存在不同格式类别
        return DuplicateType::Format;
    }
    
    // 检查版本差异
    let versions: Vec<_> = fonts.iter()
        .filter_map(|f| f.version.as_ref())
        .collect();
    
    if versions.len() > 1 {
        let first_version = versions[0];
        if versions.iter().any(|v| *v != first_version) {
            return DuplicateType::Version;
        }
    }
    
    // 检查路径重复（同一文件名的不同安装位置）
    let filenames: std::collections::HashSet<_> = fonts.iter()
        .map(|f| f.filename.to_lowercase())
        .collect();
    
    if filenames.len() == 1 {
        // 文件名相同，只是路径不同
        return DuplicateType::Path;
    }
    
    // 默认为名称重复
    DuplicateType::Name
}

/// 获取格式类别（用于判断是否为同一格式的不同变种）
fn get_format_category(format: &str) -> String {
    let format_lower = format.to_lowercase();
    
    // Type1 格式归类
    if format_lower.contains("type1") || format_lower.contains("t1") || 
       format_lower.ends_with(".t1") || format_lower.ends_with(".pfb") {
        return "Type1".to_string();
    }
    
    // OpenType 格式
    if format_lower.contains("opentype") || format_lower.contains("otf") ||
       format_lower.ends_with(".otf") {
        return "OpenType".to_string();
    }
    
    // TrueType 格式
    if format_lower.contains("truetype") || format_lower.contains("ttf") ||
       format_lower.ends_with(".ttf") {
        return "TrueType".to_string();
    }
    
    // 其他格式保持原样
    format.to_string()
}

/// 生成重复字体的说明和建议（包含哈希验证信息）
fn generate_duplicate_info_with_hash(dup_type: &DuplicateType, fonts: &[DuplicateFontInfo]) -> (String, String) {
    let explanation = dup_type.explanation().to_string();
    
    // 检查是否有真重复（哈希相同）
    let true_dup_count = fonts.iter().filter(|f| f.is_true_duplicate).count();
    
    let base_suggestion = match dup_type {
        DuplicateType::Format => {
            // 检查格式类型
            let has_modern = fonts.iter().any(|f| {
                let fmt = f.format.to_lowercase();
                fmt.contains("opentype") || fmt.contains("otf") || 
                fmt.contains("truetype") || fmt.contains("ttf") ||
                f.filename.to_lowercase().ends_with(".otf") ||
                f.filename.to_lowercase().ends_with(".ttf")
            });
            
            let has_type1 = fonts.iter().any(|f| {
                let fmt = f.format.to_lowercase();
                fmt.contains("type1") || fmt.contains("t1") || 
                f.filename.to_lowercase().ends_with(".t1") ||
                f.filename.to_lowercase().ends_with(".pfb")
            });
            
            // 检查来源
            let all_system = fonts.iter().all(|f| f.is_system);
            let all_user = fonts.iter().all(|f| !f.is_system);
            let mixed_source = !all_system && !all_user;
            
            if has_modern && has_type1 {
                if all_user {
                    "用户字体同时存在现代格式（OTF/TTF）和旧格式（T1/PFB）。建议删除 T1/PFB 版本，保留 OTF/TTF。"
                } else if all_system {
                    "系统字体同时存在现代格式和旧格式。系统字体建议保留，如确需清理请在高级模式下操作。"
                } else {
                    // 混合来源
                    let user_type1 = fonts.iter().any(|f| !f.is_system && {
                        let fmt = f.format.to_lowercase();
                        fmt.contains("type1") || fmt.contains("t1") || 
                        f.filename.to_lowercase().ends_with(".t1") ||
                        f.filename.to_lowercase().ends_with(".pfb")
                    });
                    if user_type1 {
                        "用户目录的 T1/PFB 旧格式可安全删除。系统目录的字体建议保留。"
                    } else {
                        "建议保留现代格式（OTF/TTF），系统打印功能可能依赖旧格式。"
                    }
                }
            } else if has_type1 && !has_modern {
                // 仅有旧格式
                if all_system {
                    "系统核心字体（仅 Type1 格式）。不建议删除，可能导致系统功能异常。"
                } else if all_user {
                    "旧格式字体（T1/PFB），无现代格式替代。如无特殊排版需求可考虑转换或删除。"
                } else {
                    "仅存在 Type1 旧格式。建议保留系统目录版本，用户目录版本可按需删除。"
                }
            } else if has_modern {
                "存在多种现代格式（OTF/TTF）。建议保留较新或质量更好的版本。"
            } else {
                "建议保留较新或较常用的格式。"
            }
        },
        DuplicateType::Version => {
            // 找出最新版本
            let newest = fonts.iter()
                .filter_map(|f| f.version.as_ref().map(|v| (v, &f.path)))
                .max_by(|a, b| compare_versions(a.0, b.0));
            
            if let Some((version, path)) = newest {
                &format!("建议保留版本 {} ({})", version, get_filename(path))
            } else {
                "建议保留版本号较新的字体文件。"
            }
        },
        DuplicateType::Path => {
            let system_count = fonts.iter().filter(|f| f.is_system).count();
            if system_count > 0 {
                "同一字体在系统和用户目录都有安装。建议保留系统目录中的版本，删除用户目录的副本。"
            } else {
                "同一字体在多处安装。建议只保留一份，删除其他副本以节省空间。"
            }
        },
        DuplicateType::Name => {
            "这些字体名称相同但可能是不同实现。请检查文件内容后再决定是否删除。"
        },
    };
    
    // 如果存在真重复，添加哈希验证信息
    let suggestion = if true_dup_count > 0 {
        format!("{} [已验证：{}个文件内容完全相同（哈希匹配），可安全删除]", 
                base_suggestion, true_dup_count)
    } else {
        base_suggestion.to_string()
    };
    
    (explanation, suggestion)
}

/// 比较版本号
fn compare_versions(a: &str, b: &str) -> std::cmp::Ordering {
    // 提取数字部分进行比较
    let nums_a: Vec<u32> = a.split(|c: char| !c.is_numeric())
        .filter_map(|s| s.parse().ok())
        .collect();
    let nums_b: Vec<u32> = b.split(|c: char| !c.is_numeric())
        .filter_map(|s| s.parse().ok())
        .collect();
    
    for (na, nb) in nums_a.iter().zip(nums_b.iter()) {
        match na.cmp(nb) {
            std::cmp::Ordering::Equal => continue,
            other => return other,
        }
    }
    
    nums_a.len().cmp(&nums_b.len())
}

/// 从路径获取文件名
fn get_filename(path: &str) -> String {
    std::path::Path::new(path)
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_default()
}

/// 检测名称语言ID是否是中文
/// 中文语言ID列表：
/// - 0x0804: 简体中文 (中国大陆)
/// - 0x0404: 繁体中文 (台湾)
/// - 0x0C04: 繁体中文 (香港)
/// - 0x1004: 简体中文 (新加坡)
/// - 0x1404: 繁体中文 (澳门)
fn is_chinese_lang_id(lang_id: u16) -> bool {
    matches!(lang_id, 0x0804 | 0x0404 | 0x0C04 | 0x1004 | 0x1404)
}

/// 检测语言字符串是否是中文
fn is_chinese_lang_str(lang_str: &str) -> bool {
    lang_str.contains("zh") || lang_str.contains("chinese")
}

/// 从 style 名称推断字重值
fn infer_weight_from_style(style: &str) -> u16 {
    let style_lower = style.to_lowercase();
    if style_lower.contains("thin") { 100 }
    else if style_lower.contains("extralight") || style_lower.contains("ultralight") { 200 }
    else if style_lower.contains("light") { 300 }
    else if style_lower.contains("medium") { 500 }
    else if style_lower.contains("semibold") || style_lower.contains("demibold") { 600 }
    else if style_lower.contains("bold") { 700 }
    else if style_lower.contains("extrabold") || style_lower.contains("ultrabold") { 800 }
    else if style_lower.contains("black") || style_lower.contains("heavy") { 900 }
    else { 400 } // Regular
}

/// 快速解析字体详细信息（只读取文件头部，不加载整个字体）
/// 同时检测字体支持的脚本
/// 返回：(is_variable, is_italic, preferred_family, family_zh, postscript_name, scripts, weight)
fn parse_font_details_with_scripts(path: &std::path::Path) -> Option<(bool, bool, Option<String>, Option<String>, Option<String>, Vec<String>, u16, Option<String>)> {
    use std::io::Read;
    use std::fs::File;
    
    // 对于 TTC 文件，需要读取更多数据
    let extension = path.extension().and_then(|e| e.to_str()).unwrap_or("");
    let is_ttc = extension == "ttc";
    
    // TTC 文件需要更大的读取量（包含多个字体的偏移表）
    // 常规字体只需要 64KB 头部
    let header_size = if is_ttc { 512 * 1024 } else { 64 * 1024 };
    
    let mut file = File::open(path).ok()?;
    let file_size = file.metadata().ok()?.len() as usize;
    let read_size = file_size.min(header_size);
    let mut header = vec![0u8; read_size];
    file.read_exact(&mut header).ok()?;
    
    // 尝试解析第一个 face
    match ttf_parser::Face::parse(&header, 0) {
        Ok(face) => {
            let is_variable = face.tables().fvar.is_some();
            let is_italic = face.is_italic();
            
            let postscript_name = face.names().into_iter()
                .find(|name| name.name_id == ttf_parser::name_id::POST_SCRIPT_NAME)
                .and_then(|name| name.to_string());
            
            let preferred_family = face.names().into_iter()
                .find(|name| name.name_id == ttf_parser::name_id::TYPOGRAPHIC_FAMILY)
                .and_then(|name| name.to_string());
            
            // 获取中文名称 - 只使用 TYPOGRAPHIC_FAMILY（纯粹的家族名，不含 style）
            // 避免使用 FAMILY（可能包含 Regular、Bold 等 style 信息）
            let family_zh = face.names().into_iter()
                .filter(|name| name.name_id == ttf_parser::name_id::TYPOGRAPHIC_FAMILY)
                .find(|name| {
                    let lang_str = format!("{:?}", name.language()).to_lowercase();
                    is_chinese_lang_str(&lang_str) || is_chinese_lang_id(name.language_id)
                })
                .and_then(|name| name.to_string())
                .or_else(|| {
                    // 如果没有 TYPOGRAPHIC_FAMILY，再尝试 FAMILY，但需要过滤掉包含 style 的名称
                    face.names().into_iter()
                        .filter(|name| name.name_id == ttf_parser::name_id::FAMILY)
                        .find(|name| {
                            let lang_str = format!("{:?}", name.language()).to_lowercase();
                            is_chinese_lang_str(&lang_str) || is_chinese_lang_id(name.language_id)
                        })
                        .and_then(|name| name.to_string())
                        .and_then(|name| {
                            // 过滤掉常见的 style 后缀
                            let style_keywords = ["Regular", "Bold", "Light", "Medium", "Thin", 
                                                  "Black", "Semibold", "SemiBold", "Heavy",
                                                  "常规", "粗体", "细体", "中等", "黑体", "半粗"];
                            let mut clean_name = name.clone();
                            for keyword in &style_keywords {
                                // 移除英文关键词（空格分隔）
                                if clean_name.ends_with(&format!(" {}", keyword)) {
                                    clean_name = clean_name[..clean_name.len() - keyword.len() - 1].to_string();
                                }
                                // 移除中文关键词（直接连接）
                                if clean_name.ends_with(keyword) {
                                    clean_name = clean_name[..clean_name.len() - keyword.len()].to_string();
                                }
                            }
                            if clean_name.is_empty() { None } else { Some(clean_name) }
                        })
                });
            
            // 检测字体支持的脚本
            let scripts = detect_font_scripts(&header, 0);
            
            // 获取字重：优先从 OS/2 表读取，否则从名称推断
            let weight = if let Some(os2) = face.tables().os2 {
                os2.weight().to_number()
            } else {
                // 从 style 名称推断字重
                let style_name = face.names().into_iter()
                    .find(|name| name.name_id == ttf_parser::name_id::SUBFAMILY)
                    .and_then(|name| name.to_string())
                    .unwrap_or_default();
                infer_weight_from_style(&style_name)
            };
            
            // 获取版本号
            let version = face.names().into_iter()
                .find(|name| name.name_id == ttf_parser::name_id::VERSION)
                .and_then(|name| name.to_string());
            
            Some((is_variable, is_italic, preferred_family, family_zh, postscript_name, scripts, weight, version))
        }
        Err(_) => {
            // 对于 TTC 文件或大文件，如果头部解析失败，回退到读取完整文件
            // 但仅当文件不太大时（< 10MB）
            if file_size < 10 * 1024 * 1024 {
                let data = std::fs::read(path).ok()?;
                if let Ok(face) = ttf_parser::Face::parse(&data, 0) {
                    let is_variable = face.tables().fvar.is_some();
                    let is_italic = face.is_italic();
                    
                    let postscript_name = face.names().into_iter()
                        .find(|name| name.name_id == ttf_parser::name_id::POST_SCRIPT_NAME)
                        .and_then(|name| name.to_string());
                    
                    let preferred_family = face.names().into_iter()
                        .find(|name| name.name_id == ttf_parser::name_id::TYPOGRAPHIC_FAMILY)
                        .and_then(|name| name.to_string());
                    
                    let family_zh = face.names().into_iter()
                        .filter(|name| name.name_id == ttf_parser::name_id::TYPOGRAPHIC_FAMILY)
                        .find(|name| {
                            let lang_str = format!("{:?}", name.language()).to_lowercase();
                            is_chinese_lang_str(&lang_str) || is_chinese_lang_id(name.language_id)
                        })
                        .and_then(|name| name.to_string())
                        .or_else(|| {
                            face.names().into_iter()
                                .filter(|name| name.name_id == ttf_parser::name_id::FAMILY)
                                .find(|name| {
                                    let lang_str = format!("{:?}", name.language()).to_lowercase();
                                    is_chinese_lang_str(&lang_str) || is_chinese_lang_id(name.language_id)
                                })
                                .and_then(|name| name.to_string())
                                .and_then(|name| {
                                    let style_keywords = ["Regular", "Bold", "Light", "Medium", "Thin", 
                                                          "Black", "Semibold", "SemiBold", "Heavy",
                                                          "常规", "粗体", "细体", "中等", "黑体", "半粗"];
                                    let mut clean_name = name.clone();
                                    for keyword in &style_keywords {
                                        if clean_name.ends_with(&format!(" {}", keyword)) {
                                            clean_name = clean_name[..clean_name.len() - keyword.len() - 1].to_string();
                                        }
                                        if clean_name.ends_with(keyword) {
                                            clean_name = clean_name[..clean_name.len() - keyword.len()].to_string();
                                        }
                                    }
                                    if clean_name.is_empty() { None } else { Some(clean_name) }
                                })
                        });
                    
                    let scripts = detect_font_scripts(&data, 0);
                    
                    // 获取字重：优先从 OS/2 表读取，否则从名称推断
                    let weight = if let Some(os2) = face.tables().os2 {
                        os2.weight().to_number()
                    } else {
                        let style_name = face.names().into_iter()
                            .find(|name| name.name_id == ttf_parser::name_id::SUBFAMILY)
                            .and_then(|name| name.to_string())
                            .unwrap_or_default();
                        infer_weight_from_style(&style_name)
                    };
                    
                    // 获取版本号
                    let version = face.names().into_iter()
                        .find(|name| name.name_id == ttf_parser::name_id::VERSION)
                        .and_then(|name| name.to_string());
                    
                    return Some((is_variable, is_italic, preferred_family, family_zh, postscript_name, scripts, weight, version));
                }
            }
            
            // 对于超大文件或解析失败，返回默认值
            None
        }
    }
}

/// 获取字体数量统计
#[tauri::command]
pub fn get_font_stats() -> serde_json::Value {
    let mut db = fontdb::Database::new();
    db.load_system_fonts();
    
    let total = db.len();
    
    serde_json::json!({
        "total_fonts": total,
    })
}

/// 禁用指定字体
#[tauri::command]
pub fn disable_font(path: String) -> Result<(), String> {
    let manager = FontConfigManager::global();
    
    manager.disable_font(&path)
        .map_err(|e| format!("禁用字体失败: {}", e))?;
    
    manager.refresh_cache()
        .map_err(|e| format!("刷新字体缓存失败: {}", e))?;
    
    Ok(())
}

/// 启用指定字体
#[tauri::command]
pub fn enable_font(path: String) -> Result<(), String> {
    let manager = FontConfigManager::global();
    
    manager.enable_font(&path)
        .map_err(|e| format!("启用字体失败: {}", e))?;
    
    manager.refresh_cache()
        .map_err(|e| format!("刷新字体缓存失败: {}", e))?;
    
    Ok(())
}

/// 禁用指定目录
#[tauri::command]
pub fn disable_directory(path: String) -> Result<(), String> {
    let manager = FontConfigManager::global();
    
    manager.disable_directory(&path)
        .map_err(|e| format!("禁用目录失败: {}", e))?;
    
    manager.refresh_cache()
        .map_err(|e| format!("刷新字体缓存失败: {}", e))?;
    
    Ok(())
}

/// 启用指定目录
#[tauri::command]
pub fn enable_directory(path: String) -> Result<(), String> {
    let manager = FontConfigManager::global();
    
    manager.enable_directory(&path)
        .map_err(|e| format!("启用目录失败: {}", e))?;
    
    manager.refresh_cache()
        .map_err(|e| format!("刷新字体缓存失败: {}", e))?;
    
    Ok(())
}

/// 获取已禁用的字体列表
#[tauri::command]
pub fn get_disabled_fonts() -> Result<Vec<String>, String> {
    let manager = FontConfigManager::global();
    
    let disabled = manager.get_disabled_fonts()
        .map_err(|e| format!("获取禁用字体列表失败: {}", e))?;
    
    Ok(disabled.into_iter().collect())
}

/// 手动刷新字体缓存
#[tauri::command]
pub fn refresh_font_cache() -> Result<String, String> {
    let manager = FontConfigManager::global();
    
    manager.refresh_cache()
        .map_err(|e| format!("刷新字体缓存失败: {}", e))
}

/// 批量禁用字体（优化性能，单次读写 + 单次缓存刷新）
#[tauri::command]
pub fn batch_disable_fonts(paths: Vec<String>) -> Result<String, String> {
    if paths.is_empty() {
        return Ok("没有需要禁用的字体".to_string());
    }
    
    let manager = FontConfigManager::global();
    
    manager.batch_disable_fonts(&paths)
        .map_err(|e| format!("批量禁用字体失败: {}", e))?;

    manager.refresh_cache()
        .map_err(|e| format!("刷新字体缓存失败: {}", e))?;

    Ok(format!("成功禁用 {} 个字体", paths.len()))
}

/// 批量启用字体（优化性能，单次读写 + 单次缓存刷新）
#[tauri::command]
pub fn batch_enable_fonts(paths: Vec<String>) -> Result<String, String> {
    if paths.is_empty() {
        return Ok("没有需要启用的字体".to_string());
    }
    
    let manager = FontConfigManager::global();
    
    manager.batch_enable_fonts(&paths)
        .map_err(|e| format!("批量启用字体失败: {}", e))?;
    
    manager.refresh_cache()
        .map_err(|e| format!("刷新字体缓存失败: {}", e))?;
    
    Ok(format!("已启用 {} 个字体", paths.len()))
}

/// 一键禁用非核心字体（保留核心字体和用户字体）
#[tauri::command]
pub fn disable_non_core_fonts() -> Result<DisableNonCoreResult, String> {
    // 1. 扫描所有字体
    let result = scan_fonts();
    let all_fonts = result.fonts;
    
    // 2. 获取核心字体设置
    let settings = get_core_font_settings();
    
    // 3. 筛选非核心字体
    let non_core_paths: Vec<String> = all_fonts
        .iter()
        .filter(|font| {
            // 用户字体保留
            if !font.is_system {
                return false;
            }
            // 核心字体保留
            if font.category == FontCategory::SystemCore {
                return false;
            }
            // 可选核心字体根据设置判断
            if font.category == FontCategory::SystemOptional {
                let family_lower = font.family.to_lowercase();
                // DejaVu 系列
                if family_lower.contains("dejavu") && settings.include_dejavu {
                    return false;
                }
                // Liberation 系列
                if family_lower.contains("liberation") && settings.include_liberation {
                    return false;
                }
            }
            // 其他字体禁用
            true
        })
        .map(|f| f.path.clone())
        .collect();
    
    if non_core_paths.is_empty() {
        return Ok(DisableNonCoreResult {
            count: 0,
            message: "没有需要禁用的字体".to_string(),
        });
    }
    
    // 4. 批量禁用
    let manager = FontConfigManager::global();
    manager.batch_disable_fonts(&non_core_paths)
        .map_err(|e| format!("批量禁用字体失败: {}", e))?;
    
    manager.refresh_cache()
        .map_err(|e| format!("刷新字体缓存失败: {}", e))?;
    
    Ok(DisableNonCoreResult {
        count: non_core_paths.len(),
        message: format!("成功禁用 {} 个非核心字体，保留核心字体和用户字体", non_core_paths.len()),
    })
}

/// 禁用非核心字体结果
#[derive(Debug, serde::Serialize)]
pub struct DisableNonCoreResult {
    pub count: usize,
    pub message: String,
}

/// 生成字体预览图（异步，避免阻塞主线程）
#[tauri::command]
pub async fn get_font_preview(path: String) -> Result<PreviewResult, String> {
    let path_clone = path.clone();
    
    tokio::task::spawn_blocking(move || {
        generate_preview(&path_clone, PreviewOptions::default())
    })
    .await
    .map_err(|e| format!("预览生成失败: {}", e))?
}

/// 生成自定义预览图（异步，避免阻塞主线程）
#[tauri::command]
pub async fn get_font_preview_custom(
    path: String,
    text: Option<String>,
    font_size: Option<f32>,
    width: Option<u32>,
    height: Option<u32>,
) -> Result<PreviewResult, String> {
    let mut options = PreviewOptions::default();
    
    if let Some(t) = text {
        options.text = t;
    }
    if let Some(s) = font_size {
        options.font_size = s;
    }
    if let Some(w) = width {
        options.width = w;
    }
    if let Some(h) = height {
        options.height = h;
    }
    
    let path_clone = path.clone();
    
    tokio::task::spawn_blocking(move || {
        generate_preview(&path_clone, options)
    })
    .await
    .map_err(|e| format!("预览生成失败: {}", e))?
}

/// 获取字体支持的脚本
#[tauri::command]
pub fn get_font_supported_scripts(path: String) -> Result<Vec<String>, String> {
    get_font_scripts(&path)
}

// ==================== 备份/恢复功能 ====================

use crate::backup::{BackupFilter, BackupInfo, CleanupPolicy, get_backup_manager};

/// 备份字体文件
#[tauri::command]
pub fn backup_font(path: String, family: Option<String>, style: Option<String>) -> Result<BackupInfo, String> {
    let manager = get_backup_manager();
    manager.backup_font(&path, family.as_deref(), style.as_deref())
        .map_err(|e| format!("备份失败: {}", e))
}

/// 恢复字体文件
#[tauri::command]
pub fn restore_font(backup_id: String, target_path: Option<String>) -> Result<(), String> {
    let manager = get_backup_manager();
    manager.restore_font(&backup_id, target_path.as_deref())
        .map_err(|e| format!("恢复失败: {}", e))
}

/// 查询备份列表
#[tauri::command]
pub fn query_backups(filter: BackupFilter) -> Result<Vec<BackupInfo>, String> {
    let manager = get_backup_manager();
    manager.query_backups(filter)
        .map_err(|e| format!("查询失败: {}", e))
}

/// 删除备份
#[tauri::command]
pub fn delete_backup(backup_id: String) -> Result<(), String> {
    let manager = get_backup_manager();
    manager.delete_backup(&backup_id)
        .map_err(|e| format!("删除失败: {}", e))
}

/// 清理旧备份
#[tauri::command]
pub fn cleanup_backups(policy: CleanupPolicy) -> Result<u64, String> {
    let manager = get_backup_manager();
    manager.cleanup_backups(policy)
        .map_err(|e| format!("清理失败: {}", e))
}

// ==================== 字体删除/导入功能 ====================

/// 删除字体文件（先自动备份，再删除）
#[tauri::command]
pub fn delete_font(path: String, family: Option<String>, style: Option<String>) -> Result<BackupInfo, String> {
    // 1. 先备份
    let manager = get_backup_manager();
    let backup = manager.backup_font(&path, family.as_deref(), style.as_deref())
        .map_err(|e| format!("备份失败: {}", e))?;
    
    // 2. 从 fontconfig 中移除（如果已禁用）
    let fc_manager = FontConfigManager::global();
    let _ = fc_manager.enable_font(&path); // 先确保从禁用列表移除
    
    // 3. 删除原文件
    std::fs::remove_file(&path)
        .map_err(|e| format!("删除文件失败: {}", e))?;
    
    // 4. 刷新字体缓存
    fc_manager.refresh_cache()
        .map_err(|e| format!("刷新缓存失败: {}", e))?;
    
    Ok(backup)
}

/// 批量删除字体（先备份，再删除）
#[tauri::command]
pub fn batch_delete_fonts(fonts: Vec<(String, Option<String>, Option<String>)>) -> Result<Vec<BackupInfo>, String> {
    let manager = get_backup_manager();
    let fc_manager = FontConfigManager::global();
    let mut backups = Vec::new();
    
    for (path, family, style) in fonts {
        // 备份
        let backup = manager.backup_font(&path, family.as_deref(), style.as_deref())
            .map_err(|e| format!("备份 {} 失败: {}", path, e))?;
        
        // 从禁用列表移除
        let _ = fc_manager.enable_font(&path);
        
        // 删除
        std::fs::remove_file(&path)
            .map_err(|e| format!("删除 {} 失败: {}", path, e))?;
        
        backups.push(backup);
    }
    
    // 刷新缓存
    fc_manager.refresh_cache()
        .map_err(|e| format!("刷新缓存失败: {}", e))?;
    
    Ok(backups)
}

/// 导入字体文件（复制到目标目录）
#[tauri::command]
pub fn import_font(source_path: String, target_dir: Option<String>) -> Result<String, String> {
    // 默认目标目录：用户字体目录
    let target_dir = target_dir.unwrap_or_else(|| {
        let home = std::env::var("HOME").unwrap_or_else(|_| "/home".to_string());
        format!("{}/.local/share/fonts", home)
    });
    
    // 确保目标目录存在
    std::fs::create_dir_all(&target_dir)
        .map_err(|e| format!("创建目录失败: {}", e))?;
    
    // 获取文件名
    let file_name = std::path::Path::new(&source_path)
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or("无效的文件名")?;
    
    let target_path = format!("{}/{}", target_dir, file_name);
    
    // 检查目标文件是否已存在
    if std::path::Path::new(&target_path).exists() {
        return Err(format!("目标文件已存在: {}", target_path));
    }
    
    // 复制文件
    std::fs::copy(&source_path, &target_path)
        .map_err(|e| format!("复制文件失败: {}", e))?;
    
    // 刷新字体缓存
    FontConfigManager::global().refresh_cache()
        .map_err(|e| format!("刷新缓存失败: {}", e))?;
    
    Ok(target_path)
}

/// 批量导入字体
#[tauri::command]
pub fn batch_import_fonts(source_paths: Vec<String>, target_dir: Option<String>) -> Result<Vec<String>, String> {
    let target_dir = target_dir.unwrap_or_else(|| {
        let home = std::env::var("HOME").unwrap_or_else(|_| "/home".to_string());
        format!("{}/.local/share/fonts", home)
    });
    
    std::fs::create_dir_all(&target_dir)
        .map_err(|e| format!("创建目录失败: {}", e))?;
    
    let mut imported = Vec::new();
    
    for source_path in source_paths {
        let file_name = std::path::Path::new(&source_path)
            .file_name()
            .and_then(|n| n.to_str())
            .ok_or("无效的文件名")?;
        
        let target_path = format!("{}/{}", target_dir, file_name);
        
        if !std::path::Path::new(&target_path).exists() {
            std::fs::copy(&source_path, &target_path)
                .map_err(|e| format!("复制 {} 失败: {}", source_path, e))?;
            imported.push(target_path);
        }
    }
    
    FontConfigManager::global().refresh_cache()
        .map_err(|e| format!("刷新缓存失败: {}", e))?;
    
    Ok(imported)
}
// ==================== 性能测试 ====================

/// 性能测试：仅扫描字体数量，不解析详细信息
#[tauri::command]
pub fn perf_test_scan() -> serde_json::Value {
    use std::time::Instant;
    
    // 测试 1：fontdb 原始扫描
    let start = Instant::now();
    let mut db = fontdb::Database::new();
    db.load_system_fonts();
    let fontdb_time = start.elapsed();
    let fontdb_count = db.len();
    
    // 测试 2：完整扫描（含 ttf-parser 解析）
    let start = Instant::now();
    let result = scan_fonts();
    let full_scan_time = start.elapsed();
    
    serde_json::json!({
        "fontdb_scan": {
            "count": fontdb_count,
            "time_ms": fontdb_time.as_millis(),
        },
        "full_scan": {
            "count": result.count,
            "time_ms": full_scan_time.as_millis(),
            "errors": result.errors.len(),
        },
        "avg_time_per_font_ms": full_scan_time.as_millis() as f64 / result.count as f64,
    })
}

/// 打开备份文件夹
#[tauri::command]
pub fn open_backup_folder() -> Result<String, String> {
    let home = std::env::var("HOME").unwrap_or_else(|_| "/home".to_string());
    let backup_dir = format!("{}/.typevault/backup", home);
    
    // 确保目录存在
    std::fs::create_dir_all(&backup_dir)
        .map_err(|e| format!("创建目录失败: {}", e))?;
    
    // 使用 xdg-open 打开文件夹
    std::process::Command::new("xdg-open")
        .arg(&backup_dir)
        .spawn()
        .map_err(|e| format!("打开文件夹失败: {}", e))?;
    
    Ok(backup_dir)
}

// ==================== 应用字体使用检测 ====================

use crate::app_fonts::{self, AppFontUsage};

/// 获取应用的字体使用情况
#[tauri::command]
pub fn get_app_font_usage() -> Vec<AppFontUsage> {
    app_fonts::detect_app_font_usage()
}

/// 检查指定字体是否被应用使用
#[tauri::command]
pub fn check_font_in_use(font_family: String) -> Vec<String> {
    app_fonts::check_font_in_use(&font_family)
}

// ==================== 字体禁用/删除功能 ====================

use serde::Serialize;
use chrono::Local;

#[derive(Serialize)]
pub struct DisableResult {
    pub success: usize,
    pub failed: usize,
    pub message: String,
    pub log_file: String,
}

#[derive(Serialize, Clone)]
pub struct DisableableFont {
    pub family: String,
    pub family_zh: Option<String>,
    pub path: String,
    pub is_system: bool,
}

#[derive(Serialize)]
pub struct PermissionResult {
    pub success: bool,
    pub message: String,
}

/// 安全软件检测结果
#[derive(Debug, Serialize)]
pub struct SecuritySoftwareCheck {
    /// 是否检测到安全软件
    pub detected: bool,
    /// 检测到的安全软件列表
    pub software: Vec<SecuritySoftwareInfo>,
    /// 建议
    pub recommendation: String,
}

/// 安全软件信息
#[derive(Debug, Serialize)]
pub struct SecuritySoftwareInfo {
    /// 软件名称
    pub name: String,
    /// 进程名
    pub process: String,
    /// 描述
    pub description: String,
}

/// 检测系统中运行的安全软件
/// 检测磐石、深度卫士等可能阻止权限申请的安全软件
#[tauri::command]
pub fn check_security_software() -> SecuritySoftwareCheck {
    let known_security_software = [
        // 磐石/深度卫士 (Deepin/UOS)
        ("磐石防护", "deepin-defender", "Deepin/UOS 系统安全防护软件，可能阻止管理员权限申请"),
        ("磐石防护", "panshi", "磐石安全防护进程"),
        ("磐石防护", "defender-daemon", "磐石防护守护进程"),
        // 其他 Linux 安全软件
        ("360安全卫士", "360safe", "360 安全卫士 Linux 版"),
        ("火绒安全", "huorong", "火绒安全软件"),
        ("腾讯电脑管家", "qqmgr", "腾讯电脑管家"),
        ("金山毒霸", "kxetray", "金山毒霸"),
        // 通用安全相关进程
        ("安全审计", "auditd", "Linux 审计守护进程，可能记录敏感操作"),
    ];
    
    let mut detected_software = Vec::new();
    
    // 检查每个已知的安全软件进程
    for (name, process, description) in known_security_software.iter() {
        if is_process_running(process) {
            detected_software.push(SecuritySoftwareInfo {
                name: name.to_string(),
                process: process.to_string(),
                description: description.to_string(),
            });
        }
    }
    
    let detected = !detected_software.is_empty();
    let recommendation = if detected {
        let names: Vec<&str> = detected_software.iter().map(|s| s.name.as_str()).collect();
        let unique_names: Vec<&str> = names.iter().cloned().collect::<std::collections::HashSet<_>>().into_iter().collect();
        format!(
            "检测到 {} 正在运行，建议先关闭或暂停这些安全软件后再申请权限。关闭方式：打开对应安全软件，找到「实时防护」或「自我保护」选项并关闭。",
            unique_names.join("、")
        )
    } else {
        "未检测到已知的安全防护软件，可以正常申请权限。".to_string()
    };
    
    SecuritySoftwareCheck {
        detected,
        software: detected_software,
        recommendation,
    }
}

/// 检查进程是否在运行
fn is_process_running(process_name: &str) -> bool {
    // 方法1: 检查 /proc 目录中的进程
    if let Ok(entries) = std::fs::read_dir("/proc") {
        for entry in entries.flatten() {
            let name = entry.file_name();
            let name_str = name.to_string_lossy();
            
            // 只检查数字目录（进程ID）
            if !name_str.chars().all(|c| c.is_ascii_digit()) {
                continue;
            }
            
            // 读取 cmdline 文件
            let cmdline_path = entry.path().join("cmdline");
            if let Ok(cmdline) = std::fs::read_to_string(&cmdline_path) {
                // cmdline 使用 \0 分隔参数
                let cmdline_lower = cmdline.to_lowercase();
                if cmdline_lower.contains(&process_name.to_lowercase()) {
                    return true;
                }
            }
            
            // 也检查 comm 文件（进程名）
            let comm_path = entry.path().join("comm");
            if let Ok(comm) = std::fs::read_to_string(&comm_path) {
                let comm = comm.trim().to_lowercase();
                if comm == process_name.to_lowercase() {
                    return true;
                }
            }
        }
    }
    
    false
}

/// 检查是否有权限操作系统字体目录
#[tauri::command]
pub fn check_font_permission() -> bool {
    #[cfg(target_os = "linux")]
    {
        let test_path = "/usr/share/fonts";
        let path = std::path::Path::new(test_path);
        
        if !path.exists() {
            return false;
        }
        
        // 尝试创建一个临时文件来测试写权限
        let test_file = path.join(".fontbox_permission_test");
        match std::fs::File::create(&test_file) {
            Ok(_) => {
                let _ = std::fs::remove_file(&test_file);
                true
            }
            Err(_) => false
        }
    }
    
    #[cfg(target_os = "windows")]
    {
        // Windows 版本待实现
        // 需要检查是否有管理员权限（UAC）
        false
    }
    
    #[cfg(not(any(target_os = "linux", target_os = "windows")))]
    {
        false
    }
}

/// 请求字体操作权限
#[tauri::command]
pub fn request_font_permission() -> Result<PermissionResult, String> {
    #[cfg(target_os = "linux")]
    {
        request_font_permission_linux()
    }
    
    #[cfg(target_os = "windows")]
    {
        // Windows 版本待实现
        // 需要使用 ShellExecute 或类似方式触发 UAC
        Err("Windows 版本暂不支持此功能，将在后续版本中提供".to_string())
    }
    
    #[cfg(not(any(target_os = "linux", target_os = "windows")))]
    {
        Err("当前操作系统不支持此功能".to_string())
    }
}

/// Linux 平台请求权限（使用 pkexec）
#[cfg(target_os = "linux")]
fn request_font_permission_linux() -> Result<PermissionResult, String> {
    let test_path = "/usr/share/fonts";
    let path = std::path::Path::new(test_path);
    
    if !path.exists() {
        return Err("系统字体目录不存在".to_string());
    }
    
    // 使用 pkexec 执行一个简单的命令来获取管理员权限
    // 这会弹出系统授权对话框让用户输入密码
    let output = std::process::Command::new("pkexec")
        .arg("touch")
        .arg("/usr/share/fonts/.fontbox_permission_test")
        .output();
    
    match output {
        Ok(result) => {
            if result.status.success() {
                // 成功获取权限，清理测试文件
                let _ = std::fs::remove_file("/usr/share/fonts/.fontbox_permission_test");
                Ok(PermissionResult { success: true, message: "权限获取成功".to_string() })
            } else {
                let stderr = String::from_utf8_lossy(&result.stderr);
                if stderr.contains("Not authorized") || stderr.contains("cancelled") {
                    Err("用户取消了授权".to_string())
                } else {
                    Err(format!("授权失败: {}", stderr))
                }
            }
        }
        Err(e) => {
            if e.kind() == std::io::ErrorKind::NotFound {
                Err("系统未安装 pkexec，无法弹出授权对话框。请手动使用 sudo 启动应用。".to_string())
            } else {
                Err(format!("执行授权命令失败: {}", e))
            }
        }
    }
}

/// 获取可禁用的字体列表
#[tauri::command]
pub fn get_disableable_fonts() -> Result<Vec<DisableableFont>, String> {
    #[cfg(target_os = "linux")]
    {
        get_disableable_fonts_linux()
    }
    
    #[cfg(target_os = "windows")]
    {
        // Windows 版本待实现
        // 需要扫描 C:\Windows\Fonts\ 和 %LOCALAPPDATA%\Microsoft\Windows\Fonts\
        Err("Windows 版本暂不支持此功能，将在后续版本中提供".to_string())
    }
    
    #[cfg(not(any(target_os = "linux", target_os = "windows")))]
    {
        Err("当前操作系统不支持此功能".to_string())
    }
}

/// Linux 平台获取可禁用的字体列表
#[cfg(target_os = "linux")]
fn get_disableable_fonts_linux() -> Result<Vec<DisableableFont>, String> {
    let system_font_dirs = ["/usr/share/fonts", "/usr/local/share/fonts"];
    let mut fonts = Vec::new();
    
    for dir in system_font_dirs.iter() {
        let font_dir = std::path::Path::new(dir);
        if !font_dir.exists() {
            continue;
        }
        
        if let Err(e) = scan_font_dir_for_list(font_dir, &mut fonts, true) {
            eprintln!("扫描目录 {} 失败: {}", dir, e);
        }
    }
    
    Ok(fonts)
}

/// 递归扫描字体目录，获取字体列表
fn scan_font_dir_for_list(dir: &std::path::Path, fonts: &mut Vec<DisableableFont>, is_system: bool) -> Result<(), std::io::Error> {
    for entry in std::fs::read_dir(dir)? {
        let entry = entry?;
        let path = entry.path();
        
        if path.is_dir() {
            scan_font_dir_for_list(&path, fonts, is_system)?;
        } else if path.is_file() {
            // 检查是否是字体文件
            if let Some(ext) = path.extension() {
                let ext_str = ext.to_string_lossy().to_lowercase();
                if ["ttf", "otf", "ttc", "woff", "woff2", "eot", "pfb", "t1"].contains(&ext_str.as_str()) {
                    // 获取文件名作为默认名称
                    let default_name = path.file_stem()
                        .map(|s| s.to_string_lossy().to_string())
                        .unwrap_or_else(|| path.to_string_lossy().to_string());
                    
                    // 尝试解析字体获取名称
                    let (family, family_zh) = match std::fs::read(&path) {
                        Ok(data) => {
                            let family = get_font_family_from_data(&data, default_name.clone());
                            let family_zh = get_font_family_zh_from_data(&data);
                            (family, family_zh)
                        }
                        Err(_) => {
                            // 无法读取文件，使用文件名
                            (default_name, None)
                        }
                    };
                    
                    // 判断字体格式
                    let format = match path.extension().and_then(|e| e.to_str()) {
                        Some(e) if e.eq_ignore_ascii_case("ttf") => "TrueType",
                        Some(e) if e.eq_ignore_ascii_case("otf") => "OpenType",
                        Some(e) if e.eq_ignore_ascii_case("ttc") => "TrueType Collection",
                        Some(e) if e.eq_ignore_ascii_case("woff") => "WOFF",
                        Some(e) if e.eq_ignore_ascii_case("woff2") => "WOFF2",
                        Some(e) if e.eq_ignore_ascii_case("pfb") | e.eq_ignore_ascii_case("pfa") 
                            | e.eq_ignore_ascii_case("t1") | e.eq_ignore_ascii_case("t1a") 
                            | e.eq_ignore_ascii_case("t1b") | e.eq_ignore_ascii_case("afm") 
                            | e.eq_ignore_ascii_case("pfm") => "Type1",
                        _ => "Unknown",
                    };
                    
                    // 检查是否为系统核心字体，如果是则跳过
                    let path_str = path.to_string_lossy();
                    let category = crate::font::get_font_category(&family, &path_str, format);
                    if category == crate::font::FontCategory::SystemCore {
                        continue; // 跳过系统核心字体
                    }
                    
                    fonts.push(DisableableFont {
                        family,
                        family_zh,
                        path: path_str.to_string(),
                        is_system,
                    });
                }
            }
        }
    }
    Ok(())
}

/// 从字体数据中获取字体名称
fn get_font_family_from_data(data: &[u8], default_name: String) -> String {
    match ttf_parser::Face::parse(data, 0) {
        Ok(face) => {
            if let Some(name) = face.names().into_iter().find(|n| n.name_id == ttf_parser::name_id::FAMILY) {
                name.to_string().unwrap_or(default_name)
            } else {
                default_name
            }
        }
        Err(_) => default_name
    }
}

/// 从字体数据中获取中文名称
fn get_font_family_zh_from_data(data: &[u8]) -> Option<String> {
    match ttf_parser::Face::parse(data, 0) {
        Ok(face) => {
            for name in face.names() {
                if name.name_id == ttf_parser::name_id::FAMILY {
                    let lang_str = format!("{:?}", name.language());
                    let is_chinese = lang_str.contains("zh") || lang_str.contains("Chinese") || name.language_id == 0x0804;
                    if is_chinese {
                        if let Some(s) = name.to_string() {
                            return Some(s);
                        }
                    }
                }
            }
            None
        }
        Err(_) => None
    }
}

/// 执行禁用字体操作，生成记录文件
#[tauri::command]
pub fn execute_disable_fonts(font_paths: Vec<String>) -> Result<DisableResult, String> {
    #[cfg(target_os = "linux")]
    {
        execute_disable_fonts_linux(font_paths)
    }
    
    #[cfg(target_os = "windows")]
    {
        // Windows 版本待实现
        // 需要：1. 重命名字体文件 2. 处理注册表项 3. 刷新字体缓存
        Err("Windows 版本暂不支持此功能，将在后续版本中提供".to_string())
    }
    
    #[cfg(not(any(target_os = "linux", target_os = "windows")))]
    {
        Err("当前操作系统不支持此功能".to_string())
    }
}

/// Linux 平台执行禁用字体操作
#[cfg(target_os = "linux")]
fn execute_disable_fonts_linux(font_paths: Vec<String>) -> Result<DisableResult, String> {
    let mut success = 0;
    let mut failed = 0;
    let mut failed_paths: Vec<String> = Vec::new();
    let mut success_paths: Vec<String> = Vec::new();
    
    for path_str in font_paths {
        let path = std::path::Path::new(&path_str);
        if !path.exists() {
            failed += 1;
            failed_paths.push(format!("{} (文件不存在)", path_str));
            continue;
        }
        
        // 重命名为 .disabled 后缀
        let new_path = format!("{}.disabled", path_str);
        match std::fs::rename(path, &new_path) {
            Ok(_) => {
                success += 1;
                success_paths.push(path_str);
            }
            Err(e) => {
                failed += 1;
                failed_paths.push(format!("{} ({})", path_str, e));
            }
        }
    }
    
    // 生成记录文件
    let log_dir = std::env::var("HOME")
        .map(|h| format!("{}/.typevault/logs", h))
        .unwrap_or_else(|_| "/tmp/typevault".to_string());
    
    let _ = std::fs::create_dir_all(&log_dir);
    
    let timestamp = Local::now().format("%Y%m%d_%H%M%S");
    let log_file = format!("{}/disable_log_{}.txt", log_dir, timestamp);
    
    let log_content = format!(
        "字体禁用记录\n================\n时间: {}\n\n成功 ({}) 个:\n{}\n\n失败 ({}) 个:\n{}\n",
        Local::now().format("%Y-%m-%d %H:%M:%S"),
        success,
        success_paths.join("\n"),
        failed,
        failed_paths.join("\n")
    );
    
    if let Err(e) = std::fs::write(&log_file, log_content) {
        eprintln!("写入记录文件失败: {}", e);
    }
    
    let message = format!(
        "成功禁用 {} 个字体，失败 {} 个。\n记录已保存到: {}",
        success, failed, log_file
    );
    
    Ok(DisableResult {
        success,
        failed,
        message,
        log_file,
    })
}

/// 执行删除字体操作（先备份再删除）
#[tauri::command]
pub fn execute_delete_fonts(font_paths: Vec<String>) -> Result<DisableResult, String> {
    #[cfg(target_os = "linux")]
    {
        execute_delete_fonts_linux(font_paths)
    }
    
    #[cfg(target_os = "windows")]
    {
        Err("Windows 版本暂不支持此功能，将在后续版本中提供".to_string())
    }
    
    #[cfg(not(any(target_os = "linux", target_os = "windows")))]
    {
        Err("当前操作系统不支持此功能".to_string())
    }
}

/// Linux 平台执行删除字体操作
#[cfg(target_os = "linux")]
fn execute_delete_fonts_linux(font_paths: Vec<String>) -> Result<DisableResult, String> {
    let mut success = 0;
    let mut failed = 0;
    let mut failed_paths: Vec<String> = Vec::new();
    let mut success_paths: Vec<String> = Vec::new();
    
    // 获取备份管理器
    let manager = get_backup_manager();
    let fc_manager = FontConfigManager::global();
    
    // 先备份所有字体
    for path_str in &font_paths {
        let path = std::path::Path::new(path_str);
        let disabled_path = format!("{}.disabled", path_str);
        
        // 检查文件是否存在
        if !path.exists() && !std::path::Path::new(&disabled_path).exists() {
            failed += 1;
            failed_paths.push(format!("{} (文件不存在)", path_str));
            continue;
        }
        
        // 备份存在的文件
        if path.exists() {
            let backup_result = manager.backup_font(path_str, None, None);
            if let Err(e) = backup_result {
                failed += 1;
                failed_paths.push(format!("{} (备份失败: {})", path_str, e));
                continue;
            }
        } else if std::path::Path::new(&disabled_path).exists() {
            let backup_result = manager.backup_font(&disabled_path, None, None);
            if let Err(e) = backup_result {
                failed += 1;
                failed_paths.push(format!("{} (备份失败: {})", path_str, e));
                continue;
            }
        }
        
        // 从 fontconfig 禁用列表移除
        let _ = fc_manager.enable_font(path_str);
    }
    
    // 收集需要删除的文件路径
    let mut files_to_delete: Vec<String> = Vec::new();
    for path_str in &font_paths {
        let path = std::path::Path::new(path_str);
        let disabled_path = format!("{}.disabled", path_str);
        
        if path.exists() {
            files_to_delete.push(path_str.clone());
        }
        if std::path::Path::new(&disabled_path).exists() {
            files_to_delete.push(disabled_path);
        }
    }
    
    // 使用 pkexec 删除所有文件（统一弹出授权对话框）
    if !files_to_delete.is_empty() {
        let mut args = vec!["rm".to_string(), "-f".to_string()];
        args.extend(files_to_delete.clone());
        
        let result = std::process::Command::new("pkexec")
            .args(&args)
            .output();
        
        match result {
            Ok(output) => {
                if output.status.success() {
                    // 检查文件是否真的被删除了
                    for path_str in &font_paths {
                        let path = std::path::Path::new(path_str);
                        let disabled_path = format!("{}.disabled", path_str);
                        
                        if !path.exists() && !std::path::Path::new(&disabled_path).exists() {
                            success += 1;
                            success_paths.push(path_str.clone());
                        } else {
                            failed += 1;
                            failed_paths.push(format!("{} (删除失败)", path_str));
                        }
                    }
                } else {
                    let stderr = String::from_utf8_lossy(&output.stderr);
                    let exit_code = output.status.code();
                    
                    // 126 = 用户取消，127 = pkexec 未找到
                    if exit_code == Some(126) || exit_code == Some(127) || stderr.contains("Not authorized") || stderr.contains("cancelled") {
                        for path_str in &font_paths {
                            failed += 1;
                            failed_paths.push(format!("{} (用户取消授权)", path_str));
                        }
                    } else {
                        for path_str in &font_paths {
                            failed += 1;
                            failed_paths.push(format!("{} ({})", path_str, stderr.trim()));
                        }
                    }
                }
            }
            Err(e) => {
                for path_str in &font_paths {
                    failed += 1;
                    failed_paths.push(format!("{} (pkexec 执行失败: {})", path_str, e));
                }
            }
        }
    }
    
    // 刷新字体缓存
    let _ = fc_manager.refresh_cache();

    // 生成记录文件（用于调试，不显示给用户）
    let log_dir = std::env::var("HOME")
        .map(|h| format!("{}/.typevault/logs", h))
        .unwrap_or_else(|_| "/tmp/typevault".to_string());

    let _ = std::fs::create_dir_all(&log_dir);

    let timestamp = Local::now().format("%Y%m%d_%H%M%S");
    let log_file = format!("{}/delete_log_{}.txt", log_dir, timestamp);

    let log_content = format!(
        "字体删除记录\n================\n时间: {}\n\n成功 ({}) 个:\n{}\n\n失败 ({}) 个:\n{}\n\n注意：删除前已自动备份到 ~/.typevault/backup/",
        Local::now().format("%Y-%m-%d %H:%M:%S"),
        success,
        success_paths.join("\n"),
        failed,
        failed_paths.join("\n")
    );

    if let Err(e) = std::fs::write(&log_file, log_content) {
        eprintln!("写入记录文件失败: {}", e);
    }

    // 简化返回给用户的消息
    let message = if failed > 0 {
        format!("成功删除 {} 个字体，失败 {} 个。已自动备份。", success, failed)
    } else {
        format!("成功删除 {} 个字体，已自动备份。", success)
    };

    Ok(DisableResult {
        success,
        failed,
        message,
        log_file,
    })
}

/// 打开文件管理器并选中文件
#[tauri::command]
pub async fn open_file_in_manager(path: String) -> Result<(), String> {
    let path = std::path::Path::new(&path);
    
    if !path.exists() {
        return Err(format!("文件不存在: {}", path.display()));
    }
    
    // 获取父目录
    let parent = path.parent().unwrap_or(path);
    let file_name = path.file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("");
    
    // 在 Linux 上，尝试使用常见的文件管理器
    // 优先尝试 dbus 方法（更可靠）
    let result = std::process::Command::new("dbus-send")
        .args([
            "--session",
            "--dest=org.freedesktop.FileManager1",
            "--type=method_call",
            "/org/freedesktop/FileManager1",
            "org.freedesktop.FileManager1.ShowItems",
            format!("array:string:file://{}", path.canonicalize().map(|p| p.display().to_string()).unwrap_or_default()).as_str(),
            "string:",
        ])
        .status();
    
    if result.is_ok() && result.unwrap().success() {
        return Ok(());
    }
    
    // 尝试 nautilus (GNOME)
    let result = std::process::Command::new("nautilus")
        .args(["--select", path.to_str().unwrap_or("")])
        .status();
    
    if result.is_ok() && result.unwrap().success() {
        return Ok(());
    }
    
    // 尝试 dolphin (KDE)
    let result = std::process::Command::new("dolphin")
        .args(["--select", path.to_str().unwrap_or("")])
        .status();
    
    if result.is_ok() && result.unwrap().success() {
        return Ok(());
    }
    
    // 尝试 thunar (XFCE) - 不支持选中，只能打开目录
    let result = std::process::Command::new("thunar")
        .arg(parent)
        .status();
    
    if result.is_ok() && result.unwrap().success() {
        return Ok(());
    }
    
    // 最后尝试 xdg-open 打开目录
    let result = std::process::Command::new("xdg-open")
        .arg(parent)
        .status();
    
    if result.is_ok() && result.unwrap().success() {
        Ok(())
    } else {
        Err("无法打开文件管理器".to_string())
    }
}

/// 字体操作权限检查结果
#[derive(Debug, Serialize)]
pub struct FontOperationCheck {
    /// 是否可以操作
    pub can_operate: bool,
    /// 操作类型
    pub operation: String,
    /// 需要确认的类型
    pub confirm_type: Option<String>,
    /// 警告信息
    pub warning: Option<String>,
    /// 字体分类
    pub category: String,
}

/// 检查字体操作权限
#[tauri::command]
pub fn check_font_operation(
    family: String,
    path: String,
    operation: String, // "disable" | "delete"
) -> FontOperationCheck {
    use crate::font::{get_font_category, FontCategory};
    
    // 根据路径扩展名判断格式
    let format = match std::path::Path::new(&path).extension().and_then(|e| e.to_str()) {
        Some(e) if e.eq_ignore_ascii_case("ttf") => "TrueType",
        Some(e) if e.eq_ignore_ascii_case("otf") => "OpenType",
        Some(e) if e.eq_ignore_ascii_case("ttc") => "TrueType Collection",
        Some(e) if e.eq_ignore_ascii_case("woff") => "WOFF",
        Some(e) if e.eq_ignore_ascii_case("woff2") => "WOFF2",
        Some(e) if e.eq_ignore_ascii_case("pfb") | e.eq_ignore_ascii_case("pfa") 
            | e.eq_ignore_ascii_case("t1") | e.eq_ignore_ascii_case("t1a") 
            | e.eq_ignore_ascii_case("t1b") | e.eq_ignore_ascii_case("afm") 
            | e.eq_ignore_ascii_case("pfm") => "Type1",
        _ => "Unknown",
    };
    
    let category = get_font_category(&family, &path, format);
    let category_str = match category {
        FontCategory::SystemCore => "系统核心",
        FontCategory::SystemOptional => "系统可选",
        FontCategory::SoftwareDependency => "软件依赖",
        FontCategory::UserFont => "用户字体",
    };
    
    let op_text = if operation == "delete" { "删除" } else { "禁用" };
    
    match category {
        FontCategory::SystemCore => {
            // 系统核心字体：禁止所有操作
            // 根据格式区分警告信息
            let warning_msg = if format == "Type1" {
                format!(
                    "「{}」是打印系统依赖的字体（Ghostscript/CUPS），{}后会导致PDF渲染和打印功能异常！",
                    family, op_text
                )
            } else {
                format!(
                    "「{}」是系统核心字体，{}后可能导致系统界面无法正常显示！",
                    family, op_text
                )
            };
            FontOperationCheck {
                can_operate: false,
                operation: operation.clone(),
                confirm_type: None,
                warning: Some(warning_msg),
                category: category_str.to_string(),
            }
        }
        FontCategory::SystemOptional => {
            // 系统可选字体：需要确认
            FontOperationCheck {
                can_operate: true,
                operation: operation.clone(),
                confirm_type: Some("system_optional".to_string()),
                warning: Some(format!(
                    "「{}」是系统字体，{}后可能影响某些语言的网页显示，但不会影响中文界面。",
                    family, op_text
                )),
                category: category_str.to_string(),
            }
        }
        FontCategory::SoftwareDependency => {
            // 软件依赖字体：需要警告
            FontOperationCheck {
                can_operate: true,
                operation: operation.clone(),
                confirm_type: Some("software_dependency".to_string()),
                warning: Some(format!(
                    "「{}」可能是某些软件（如 WPS Office）所需的字体，{}后可能导致软件显示异常！",
                    family, op_text
                )),
                category: category_str.to_string(),
            }
        }
        FontCategory::UserFont => {
            // 用户字体：自由操作
            FontOperationCheck {
                can_operate: true,
                operation,
                confirm_type: None,
                warning: None,
                category: category_str.to_string(),
            }
        }
    }
}

/// 核心字体设置存储路径
fn get_core_font_settings_path() -> std::path::PathBuf {
    let config_dir = std::env::var("XDG_CONFIG_HOME")
        .map(|p| std::path::PathBuf::from(p))
        .unwrap_or_else(|_| {
            let home = std::env::var("HOME").unwrap_or_else(|_| "/".to_string());
            std::path::PathBuf::from(home).join(".config")
        });
    
    config_dir.join("fontbox").join("core_font_settings.json")
}

/// 获取核心字体报告
#[tauri::command]
pub fn get_core_font_report(fonts: Vec<FontInfo>) -> crate::font::CoreFontReport {
    use crate::font::{CoreFontInfo, CoreFontSettings, CoreFontStats, CoreFontReport};
    
    let mut base_fonts: Vec<CoreFontInfo> = Vec::new();
    let mut dejavu_fonts: Vec<CoreFontInfo> = Vec::new();
    let mut liberation_fonts: Vec<CoreFontInfo> = Vec::new();
    
    for font in &fonts {
        let family_lower = font.family.to_lowercase();
        
        // 判断所属组
        let (group, is_base) = if family_lower.starts_with("noto") {
            ("Noto".to_string(), true)
        } else if family_lower.starts_with("国标") {
            // 国标字体（国标黑体、国标宋体、国标仿宋、国标楷体、国标小标宋）
            ("GB".to_string(), true)
        } else if family_lower.starts_with("dejavu") {
            ("DejaVu".to_string(), false)
        } else if family_lower.starts_with("liberation") {
            ("Liberation".to_string(), false)
        } else {
            continue; // 不是核心字体相关
        };
        
        // 获取核心类型（如果有）
        let core_type = font.core_type.clone().unwrap_or(
            crate::font::CoreType::LatinSans
        );
        
        let info = CoreFontInfo {
            family: font.family.clone(),
            path: font.path.clone(),
            file_size: font.file_size,
            core_type,
            is_base,
            group: group.clone(),
        };
        
        if is_base {
            base_fonts.push(info);
        } else if family_lower.starts_with("dejavu") {
            dejavu_fonts.push(info);
        } else if family_lower.starts_with("liberation") {
            liberation_fonts.push(info);
        }
    }
    
    // 读取用户设置
    let settings = get_core_font_settings();
    
    // 计算统计
    let base_count = base_fonts.len();
    let dejavu_count = dejavu_fonts.len();
    let liberation_count = liberation_fonts.len();
    
    let mut total_count = base_count;
    let mut total_size: u64 = base_fonts.iter().map(|f| f.file_size).sum();
    
    if settings.include_dejavu {
        total_count += dejavu_count;
        total_size += dejavu_fonts.iter().map(|f| f.file_size).sum::<u64>();
    }
    if settings.include_liberation {
        total_count += liberation_count;
        total_size += liberation_fonts.iter().map(|f| f.file_size).sum::<u64>();
    }
    
    // 排序
    base_fonts.sort_by(|a, b| a.family.cmp(&b.family));
    dejavu_fonts.sort_by(|a, b| a.family.cmp(&b.family));
    liberation_fonts.sort_by(|a, b| a.family.cmp(&b.family));
    
    CoreFontReport {
        base_fonts,
        dejavu_fonts,
        liberation_fonts,
        settings,
        stats: CoreFontStats {
            base_count,
            dejavu_count,
            liberation_count,
            total_count,
            total_size,
        },
    }
}

/// 获取核心字体设置
#[tauri::command]
pub fn get_core_font_settings() -> crate::font::CoreFontSettings {
    use crate::font::CoreFontSettings;
    
    let settings_path = get_core_font_settings_path();
    
    if settings_path.exists() {
        match std::fs::read_to_string(&settings_path) {
            Ok(content) => {
                match serde_json::from_str::<CoreFontSettings>(&content) {
                    Ok(settings) => {
                        eprintln!("DEBUG: 读取核心字体设置: include_dejavu={}, include_liberation={}", 
                            settings.include_dejavu, settings.include_liberation);
                        return settings;
                    }
                    Err(e) => eprintln!("解析核心字体设置失败: {}", e),
                }
            }
            Err(e) => eprintln!("读取核心字体设置失败: {}", e),
        }
    }
    
    eprintln!("DEBUG: 使用默认核心字体设置");
    CoreFontSettings::default()
}

/// 保存核心字体设置
#[tauri::command]
pub fn save_core_font_settings(settings: crate::font::CoreFontSettings) -> Result<(), String> {
    let settings_path = get_core_font_settings_path();
    
    // 确保目录存在
    if let Some(parent) = settings_path.parent() {
        if let Err(e) = std::fs::create_dir_all(parent) {
            return Err(format!("创建配置目录失败: {}", e));
        }
    }
    
    // 序列化并保存
    match serde_json::to_string_pretty(&settings) {
        Ok(json) => {
            if let Err(e) = std::fs::write(&settings_path, json) {
                return Err(format!("保存设置失败: {}", e));
            }
            Ok(())
        }
        Err(e) => Err(format!("序列化设置失败: {}", e)),
    }
}

/// 一键恢复默认 - 删除 fontconfig 配置文件
#[tauri::command]
pub fn reset_to_default() -> Result<String, String> {
    let config_path: Option<std::path::PathBuf> = dirs::config_dir()
        .map(|p: std::path::PathBuf| p.join("fontconfig").join("conf.d").join("50-typevault-ignore.conf"));
    
    let mut actions: Vec<String> = Vec::new();
    
    // 删除 fontconfig 配置文件
    if let Some(path) = config_path {
        if path.exists() {
            match std::fs::remove_file(&path) {
                Ok(_) => {
                    actions.push("已清除禁用配置".to_string());
                }
                Err(e) => {
                    return Err(format!("删除配置文件失败: {}", e));
                }
            }
        }
    }
    
    // 刷新字体缓存
    let output = std::process::Command::new("fc-cache")
        .arg("-f")
        .output();
    
    match output {
        Ok(result) => {
            if result.status.success() {
                actions.push("已刷新字体缓存".to_string());
            } else {
                actions.push("字体缓存刷新完成".to_string());
            }
        }
        Err(_) => {
            actions.push("请手动执行 fc-cache -f 刷新缓存".to_string());
        }
    }
    
    if actions.is_empty() {
        Ok("设置已重置".to_string())
    } else {
        Ok(actions.join("，"))
    }
}

/// 导出字体文件
#[tauri::command]
pub fn export_font(source_path: String, dest_path: String) -> Result<String, String> {
    let source = std::path::Path::new(&source_path);
    let dest = std::path::Path::new(&dest_path);
    
    if !source.exists() {
        return Err(format!("源文件不存在: {}", source_path));
    }
    
    // 确保目标目录存在
    if let Some(parent) = dest.parent() {
        if !parent.exists() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("创建目录失败: {}", e))?;
        }
    }
    
    // 复制文件
    std::fs::copy(source, dest)
        .map_err(|e| format!("复制文件失败: {}", e))?;
    
    Ok(format!("已导出到: {}", dest_path))
}

/// 检查是否是首次运行（重装后第一次运行）
/// 通过检查应用数据目录下的安装标识文件来判断
/// 返回 true 表示首次运行，false 表示不是首次运行
#[tauri::command]
pub fn check_first_run(app_handle: tauri::AppHandle) -> Result<bool, String> {
    // 获取应用数据目录
    let data_dir = app_handle.path().app_data_dir()
        .map_err(|e| format!("获取数据目录失败: {}", e))?;
    
    let install_marker = data_dir.join(".installed");
    
    // 检查安装标识文件是否存在
    if install_marker.exists() {
        // 文件存在，不是首次运行
        return Ok(false);
    }
    
    // 文件不存在，是首次运行
    // 创建数据目录（如果不存在）
    if !data_dir.exists() {
        std::fs::create_dir_all(&data_dir)
            .map_err(|e| format!("创建数据目录失败: {}", e))?;
    }
    
    // 创建安装标识文件
    let timestamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    
    std::fs::write(&install_marker, format!("installed:{}", timestamp))
        .map_err(|e| format!("创建安装标识失败: {}", e))?;
    
    println!("首次运行检测：创建安装标识文件 {:?}", install_marker);
    
    Ok(true)
}

/// 标记免责声明已同意
#[tauri::command]
pub fn mark_disclaimer_agreed(app_handle: tauri::AppHandle) -> Result<(), String> {
    let data_dir = app_handle.path().app_data_dir()
        .map_err(|e| format!("获取数据目录失败: {}", e))?;
    
    let agreed_marker = data_dir.join(".disclaimer_agreed");
    
    // 创建数据目录（如果不存在）
    if !data_dir.exists() {
        std::fs::create_dir_all(&data_dir)
            .map_err(|e| format!("创建数据目录失败: {}", e))?;
    }
    
    // 创建同意标识文件
    std::fs::write(&agreed_marker, "agreed")
        .map_err(|e| format!("创建同意标识失败: {}", e))?;
    
    Ok(())
}

/// 获取平台名称（供前端判断操作系统）
#[tauri::command]
pub fn get_platform_name() -> String {
    crate::platform::get_platform_name().to_string()
}

/// 获取平台能力（供前端动态渲染 UI）
///
/// 前端根据返回的能力配置决定显示哪些按钮和功能。
/// 例如：Windows 下系统字体只读，不显示"禁用"按钮。
#[tauri::command]
pub fn get_platform_capabilities() -> crate::platform::PlatformCapabilities {
    crate::platform::get_capabilities()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_try_fix_big5_name() {
        // 测试文鼎細鋼筆行楷的名称数据
        // 原始数据是 UTF-16BE 格式，但声明为 Big5 编码
        // 实际数据: 文鼎細鋼筆行楷
        let name_data: &[u8] = &[
            0x00, 0xa4,  // 文
            0x00, 0xe5,  // 鼎
            0x00, 0xb9,  // 細
            0x00, 0xa9,  // 鋼
            0x00, 0xb2,  // 筆
            0x00, 0xd3,  // 行
            0x00, 0xbf,  // （Big5 第1字节）
            0x00, 0xfb,  // 楷（Big5 第2字节）
            0x00, 0xb5,  // （可能还有其他字符）
            0x00, 0xa7,  // （可能还有其他字符）
        ];
        
        let result = try_fix_big5_name(name_data);
        assert!(result.is_some(), "应该成功解析 Big5 名称");
        let name = result.unwrap();
        // 检查是否包含中文字符（不是乱码）
        let has_chinese = name.chars().any(|c| {
            ('\u{4E00}'..='\u{9FFF}').contains(&c)
        });
        assert!(has_chinese, "解析结果应包含中文: {}", name);
        println!("解析结果: {}", name);
    }

    #[test]
    fn test_is_garbled_text() {
        // 测试乱码检测
        let garbled = "¤å¹©²Ó¿ûµ§¦æ·¢";
        assert!(is_garbled_text(garbled), "应该检测到乱码");
        
        let normal = "文鼎細鋼筆行楷";
        assert!(!is_garbled_text(normal), "正常中文不应被检测为乱码");
    }

    #[test]
    fn test_parse_font_extra_info_arphic() {
        // 测试解析文鼎細鋼筆行楷字体
        let path = std::path::PathBuf::from("/home/buyike/.local/share/fonts/文鼎細鋼筆行楷/文鼎細鋼筆行楷.ttf");
        if !path.exists() {
            println!("跳过测试：字体文件不存在");
            return;
        }
        
        let (is_variable, parsed_family, family_zh, postscript_name, _version) = 
            parse_font_extra_info(&path, 0);
        
        println!("is_variable: {}", is_variable);
        println!("parsed_family: {:?}", parsed_family);
        println!("family_zh: {:?}", family_zh);
        println!("postscript_name: {:?}", postscript_name);
        
        // 验证解析结果
        assert!(!is_variable, "文鼎細鋼筆行楷不是可变字体");
        
        if let Some(family) = &parsed_family {
            // 应该包含中文，不是乱码
            assert!(!is_garbled_text(family), "解析的名称不应该是乱码: {}", family);
            println!("成功解析字体名称: {}", family);
        } else {
            // 如果没有解析到，使用文件名
            println!("parsed_family 为 None，将使用文件名");
        }
    }
}

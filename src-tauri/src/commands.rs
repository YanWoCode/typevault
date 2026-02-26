use crate::fontconfig::FontConfigManager;
use crate::preview::{generate_preview, get_font_scripts, PreviewOptions, PreviewResult};
use crate::font::{FontInfo, ScanResult, ScanStats};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::time::Instant;
use rayon::prelude::*;

/// 判断字体是否为系统字体（来自 /usr/share/fonts/ 或 /usr/local/share/fonts/）
fn is_system_font(path: &std::path::Path) -> bool {
    path.starts_with("/usr/share/fonts/") || path.starts_with("/usr/local/share/fonts/")
}

/// 使用 ttf-parser 检测字体支持的脚本（基于字符范围检测）
fn detect_font_scripts(data: &[u8], face_index: u32) -> Vec<String> {
    let mut scripts = Vec::new();
    
    // 尝试解析字体
    match ttf_parser::Face::parse(data, face_index) {
        Ok(face) => {
            // 基本拉丁字母 - 几乎所有字体都支持
            scripts.push("Latin".to_string());
            
            // 获取字符到字形的映射表
            let cmap = match face.tables().cmap {
                Some(cmap) => cmap,
                None => return scripts,
            };
            
            // 检测 CJK 统一汉字区块 (U+4E00 - U+9FFF)
            // 这是判断中文字体的核心依据
            let mut has_cjk = false;
            let mut cjk_count = 0;
            
            // 检查常见汉字区块
            for subtable in cmap.subtables {
                // 抽样检查CJK区块中的多个字符
                let cjk_samples = [
                    // 常用汉字
                    0x4E00, // 一
                    0x4E8C, // 二
                    0x4E09, // 三
                    0x4EBA, // 人
                    0x4E2D, // 中
                    0x56FD, // 国
                    0x6587, // 文
                    0x5B57, // 字
                    0x6C34, // 水
                    0x706B, // 火
                    0x5C71, // 山
                    0x6728, // 木
                    0x7530, // 田
                    0x91D1, // 金
                    0x7684, // 的
                    0x662F, // 是
                    0x4E0D, // 不
                    0x4E86, // 了
                    0x6211, // 我
                    0x4F60, // 你
                ];
                
                for cp in cjk_samples {
                    if subtable.glyph_index(cp).is_some() {
                        cjk_count += 1;
                    }
                }
            }
            
            // 如果支持10个以上的CJK常用字，认为是中文字体
            has_cjk = cjk_count >= 10;
            
            if has_cjk {
                scripts.push("Chinese".to_string());
            }
            
            // 日文假名检测 - 平假名 (U+3040-U+309F) 和 片假名 (U+30A0-U+30FF)
            let mut has_japanese = false;
            let mut kana_count = 0;
            
            for subtable in cmap.subtables {
                // 平假名
                let hiragana_samples = [0x3042, 0x3044, 0x3046, 0x3048, 0x304A]; // あいうえお
                // 片假名
                let katakana_samples = [0x30A2, 0x30A4, 0x30A6, 0x30A8, 0x30AA]; // アイウエオ
                
                for cp in hiragana_samples.iter().chain(katakana_samples.iter()) {
                    if subtable.glyph_index(*cp).is_some() {
                        kana_count += 1;
                    }
                }
            }
            
            // 如果有假名支持，认为是日文支持
            has_japanese = kana_count >= 3;
            
            if has_japanese {
                scripts.push("Japanese".to_string());
            }
            
            // 韩文检测 - 谚文 (U+AC00-U+D7AF)
            let mut has_korean = false;
            let mut hangul_count = 0;
            
            for subtable in cmap.subtables {
                let hangul_samples = [0xAC00, 0xAC01, 0xAE00, 0xC544, 0xD55C]; // 한글 샘플
                
                for cp in hangul_samples {
                    if subtable.glyph_index(cp).is_some() {
                        hangul_count += 1;
                    }
                }
            }
            
            has_korean = hangul_count >= 3;
            
            if has_korean {
                scripts.push("Korean".to_string());
            }
            
            // 西里尔字母检测 (U+0400-U+04FF)
            let mut has_cyrillic = false;
            for subtable in cmap.subtables {
                let cyrillic_samples = [0x0414, 0x0411, 0x0410, 0x0412, 0x0413]; // ДБАВГ
                
                for cp in cyrillic_samples {
                    if subtable.glyph_index(cp).is_some() {
                        has_cyrillic = true;
                        break;
                    }
                }
                if has_cyrillic { break; }
            }
            
            if has_cyrillic {
                scripts.push("Cyrillic".to_string());
            }
            
            // 希腊字母检测 (U+0370-U+03FF)
            let mut has_greek = false;
            for subtable in cmap.subtables {
                let greek_samples = [0x03B1, 0x03B2, 0x03B3, 0x0391, 0x03A9]; // αβγΑΩ
                
                for cp in greek_samples {
                    if subtable.glyph_index(cp).is_some() {
                        has_greek = true;
                        break;
                    }
                }
                if has_greek { break; }
            }
            
            if has_greek {
                scripts.push("Greek".to_string());
            }
            
            // 阿拉伯文检测 (U+0600-U+06FF)
            let mut has_arabic = false;
            for subtable in cmap.subtables {
                let arabic_samples = [0x0627, 0x0628, 0x062C, 0x062F, 0x0631]; // ابجدر
                
                for cp in arabic_samples {
                    if subtable.glyph_index(cp).is_some() {
                        has_arabic = true;
                        break;
                    }
                }
                if has_arabic { break; }
            }
            
            if has_arabic {
                scripts.push("Arabic".to_string());
            }
            
            // 希伯来文检测 (U+0590-U+05FF)
            let mut has_hebrew = false;
            for subtable in cmap.subtables {
                let hebrew_samples = [0x05D0, 0x05D1, 0x05D2, 0x05D3, 0x05D4]; // אבגדה
                
                for cp in hebrew_samples {
                    if subtable.glyph_index(cp).is_some() {
                        has_hebrew = true;
                        break;
                    }
                }
                if has_hebrew { break; }
            }
            
            if has_hebrew {
                scripts.push("Hebrew".to_string());
            }
            
            // 泰文检测 (U+0E00-U+0E7F)
            let mut has_thai = false;
            for subtable in cmap.subtables {
                let thai_samples = [0x0E01, 0x0E02, 0x0E03, 0x0E04, 0x0E05]; // กขฃคฅ
                
                for cp in thai_samples {
                    if subtable.glyph_index(cp).is_some() {
                        has_thai = true;
                        break;
                    }
                }
                if has_thai { break; }
            }
            
            if has_thai {
                scripts.push("Thai".to_string());
            }
            
            // 藏文检测 (U+0F00-U+0FFF)
            let mut has_tibetan = false;
            for subtable in cmap.subtables {
                let tibetan_samples = [0x0F40, 0x0F41, 0x0F42, 0x0F43, 0x0F44]; // ཀཁགངཅ
                
                for cp in tibetan_samples {
                    if subtable.glyph_index(cp).is_some() {
                        has_tibetan = true;
                        break;
                    }
                }
                if has_tibetan { break; }
            }
            
            if has_tibetan {
                scripts.push("Tibetan".to_string());
            }
            
            // 天城文检测 (U+0900-U+097F)
            let mut has_devanagari = false;
            for subtable in cmap.subtables {
                let devanagari_samples = [0x0905, 0x0906, 0x0907, 0x0908, 0x0909]; // अआइईउ
                
                for cp in devanagari_samples {
                    if subtable.glyph_index(cp).is_some() {
                        has_devanagari = true;
                        break;
                    }
                }
                if has_devanagari { break; }
            }
            
            if has_devanagari {
                scripts.push("Devanagari".to_string());
            }
        }
        Err(_) => {
            // 解析失败，使用默认值
            scripts.push("Latin".to_string());
        }
    }
    
    scripts
}

/// 扫描系统字体（优化版：并行处理）
#[tauri::command]
pub fn scan_fonts() -> ScanResult {
    let start = Instant::now();
    let mut errors = Vec::new();

    // 使用 fontdb 扫描系统字体（这步很快）
    let mut db = fontdb::Database::new();
    db.load_system_fonts();

    // 收集所有字体信息（并行处理）
    let faces: Vec<_> = db.faces().collect();
    
    let fonts: Vec<FontInfo> = faces
        .par_iter()  // 并行处理
        .filter_map(|face| {
            // 获取字体路径
            let path: PathBuf = match &face.source {
                fontdb::Source::File(ref p) => p.clone(),
                _ => return None,
            };
            
            // 读取文件大小
            let file_size = fs::metadata(&path).map(|m| m.len()).unwrap_or(0);

            // 判断是否为系统字体
            let is_system = is_system_font(&path);

            // 判断字体格式
            let format = match path.extension().and_then(|e: &std::ffi::OsStr| e.to_str()) {
                Some("ttf") => "TrueType",
                Some("otf") => "OpenType",
                Some("ttc") => "TrueType Collection",
                Some("woff") => "WOFF",
                Some("woff2") => "WOFF2",
                _ => "Unknown",
            };

            // 获取字体家族名
            let family = face.families.first()
                .map(|f| f.0.clone())
                .unwrap_or_else(|| "Unknown".to_string());

            // 获取样式
            let style = match face.style {
                fontdb::Style::Normal => "Regular",
                fontdb::Style::Italic => "Italic",
                fontdb::Style::Oblique => "Oblique",
            };

            // 快速解析：只读取必要的表，不加载整个字体
            let (is_variable, is_italic, preferred_family, family_zh, postscript_name, scripts, weight) = 
                parse_font_details_with_scripts(&path).unwrap_or((false, face.style != fontdb::Style::Normal, None, None, None, vec!["Latin".to_string()], face.weight.0));

            Some(FontInfo {
                family,
                preferred_family,
                family_zh,
                style: style.to_string(),
                weight,
                is_italic,
                path: path.to_string_lossy().to_string(),
                file_size,
                is_variable,
                format: format.to_string(),
                postscript_name,
                is_system,
                scripts,
            })
        })
        .collect();

    // 计算统计信息
    let system_fonts = fonts.iter().filter(|f| f.is_system).count();
    let user_fonts = fonts.len() - system_fonts;
    
    let mut by_script: HashMap<String, usize> = HashMap::new();
    for font in &fonts {
        for script in &font.scripts {
            *by_script.entry(script.clone()).or_insert(0) += 1;
        }
    }

    let elapsed_ms = start.elapsed().as_millis() as u64;

    ScanResult {
        count: fonts.len(),
        fonts,
        elapsed_ms,
        errors,
        stats: ScanStats {
            system_fonts,
            user_fonts,
            by_script,
        },
    }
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
fn parse_font_details_with_scripts(path: &std::path::Path) -> Option<(bool, bool, Option<String>, Option<String>, Option<String>, Vec<String>, u16)> {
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
                    let lang = name.language();
                    let lang_str = format!("{:?}", lang).to_lowercase();
                    let is_chinese = lang_str.contains("zh") || lang_str.contains("chinese");
                    let is_simplified = name.language_id == 0x0804;
                    is_chinese || is_simplified
                })
                .and_then(|name| name.to_string())
                .or_else(|| {
                    // 如果没有 TYPOGRAPHIC_FAMILY，再尝试 FAMILY，但需要过滤掉包含 style 的名称
                    face.names().into_iter()
                        .filter(|name| name.name_id == ttf_parser::name_id::FAMILY)
                        .find(|name| {
                            let lang = name.language();
                            let lang_str = format!("{:?}", lang).to_lowercase();
                            let is_chinese = lang_str.contains("zh") || lang_str.contains("chinese");
                            let is_simplified = name.language_id == 0x0804;
                            is_chinese || is_simplified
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
            
            Some((is_variable, is_italic, preferred_family, family_zh, postscript_name, scripts, weight))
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
                            let lang = name.language();
                            let lang_str = format!("{:?}", lang).to_lowercase();
                            let is_chinese = lang_str.contains("zh") || lang_str.contains("chinese");
                            let is_simplified = name.language_id == 0x0804;
                            is_chinese || is_simplified
                        })
                        .and_then(|name| name.to_string())
                        .or_else(|| {
                            face.names().into_iter()
                                .filter(|name| name.name_id == ttf_parser::name_id::FAMILY)
                                .find(|name| {
                                    let lang = name.language();
                                    let lang_str = format!("{:?}", lang).to_lowercase();
                                    let is_chinese = lang_str.contains("zh") || lang_str.contains("chinese");
                                    let is_simplified = name.language_id == 0x0804;
                                    is_chinese || is_simplified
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
                    
                    return Some((is_variable, is_italic, preferred_family, family_zh, postscript_name, scripts, weight));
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
    
    Ok(format!("已禁用 {} 个字体", paths.len()))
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
                if ["ttf", "otf", "ttc", "woff", "woff2", "eot"].contains(&ext_str.as_str()) {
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
                    
                    fonts.push(DisableableFont {
                        family,
                        family_zh,
                        path: path.to_string_lossy().to_string(),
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
        .map(|h| format!("{}/.local/share/fontbox", h))
        .unwrap_or_else(|_| "/tmp/fontbox".to_string());
    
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
    
    for path_str in font_paths {
        let path = std::path::Path::new(&path_str);
        if !path.exists() {
            // 检查是否是已禁用的文件
            let disabled_path = format!("{}.disabled", path_str);
            if std::path::Path::new(&disabled_path).exists() {
                // 删除已禁用的文件
                match std::fs::remove_file(&disabled_path) {
                    Ok(_) => {
                        success += 1;
                        success_paths.push(format!("{} (已禁用)", path_str));
                    }
                    Err(e) => {
                        failed += 1;
                        failed_paths.push(format!("{} ({})", path_str, e));
                    }
                }
                continue;
            }
            
            failed += 1;
            failed_paths.push(format!("{} (文件不存在)", path_str));
            continue;
        }
        
        // 先备份
        let backup_result = manager.backup_font(&path_str, None, None);
        if let Err(e) = backup_result {
            failed += 1;
            failed_paths.push(format!("{} (备份失败: {})", path_str, e));
            continue;
        }
        
        // 从 fontconfig 禁用列表移除（如果存在）
        let _ = fc_manager.enable_font(&path_str);
        
        // 删除文件
        match std::fs::remove_file(path) {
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
    
    // 刷新字体缓存
    let _ = fc_manager.refresh_cache();
    
    // 生成记录文件
    let log_dir = std::env::var("HOME")
        .map(|h| format!("{}/.local/share/fontbox", h))
        .unwrap_or_else(|_| "/tmp/fontbox".to_string());
    
    let _ = std::fs::create_dir_all(&log_dir);
    
    let timestamp = Local::now().format("%Y%m%d_%H%M%S");
    let log_file = format!("{}/delete_log_{}.txt", log_dir, timestamp);
    
    let log_content = format!(
        "字体删除记录\n================\n时间: {}\n\n成功 ({}) 个:\n{}\n\n失败 ({}) 个:\n{}\n\n注意：删除前已自动备份到 ~/.local/share/fontbox/backups/",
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
        "成功删除 {} 个字体，失败 {} 个。\n已备份到: ~/.local/share/fontbox/backups/\n记录文件: {}",
        success, failed, log_file
    );
    
    Ok(DisableResult {
        success,
        failed,
        message,
        log_file,
    })
}

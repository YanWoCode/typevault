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

/// 使用 ttf-parser 检测字体支持的脚本（基于字符检测）
fn detect_font_scripts(data: &[u8], face_index: u32) -> Vec<String> {
    let mut scripts = Vec::new();
    
    // 尝试解析字体
    match ttf_parser::Face::parse(data, face_index) {
        Ok(face) => {
            // 检查常见字符范围
            // 拉丁字母 (基本总是支持)
            scripts.push("Latin".to_string());
            
            // 中文字符检测
            let chinese_chars = ['中', '文', '字', '体', '国'];
            let has_chinese = chinese_chars.iter().any(|&c| {
                face.glyph_index(c).is_some()
            });
            if has_chinese {
                scripts.push("Chinese".to_string());
                scripts.push("CJK".to_string());
            }
            
            // 日文假名检测
            let japanese_chars = ['あ', 'い', 'う', 'ア', 'イ', 'ウ'];
            let has_japanese = japanese_chars.iter().any(|&c| {
                face.glyph_index(c).is_some()
            });
            if has_japanese {
                scripts.push("Japanese".to_string());
                if !scripts.contains(&"CJK".to_string()) {
                    scripts.push("CJK".to_string());
                }
            }
            
            // 韩文检测
            let korean_chars = ['한', '국', '글', '자'];
            let has_korean = korean_chars.iter().any(|&c| {
                face.glyph_index(c).is_some()
            });
            if has_korean {
                scripts.push("Korean".to_string());
                if !scripts.contains(&"CJK".to_string()) {
                    scripts.push("CJK".to_string());
                }
            }
            
            // 西里尔字母检测
            if face.glyph_index('Д').is_some() || face.glyph_index('Б').is_some() {
                scripts.push("Cyrillic".to_string());
            }
            
            // 希腊字母检测
            if face.glyph_index('α').is_some() || face.glyph_index('Ω').is_some() {
                scripts.push("Greek".to_string());
            }
            
            // 阿拉伯文检测
            if face.glyph_index('ا').is_some() || face.glyph_index('ب').is_some() {
                scripts.push("Arabic".to_string());
            }
            
            // 希伯来文检测
            if face.glyph_index('א').is_some() || face.glyph_index('ב').is_some() {
                scripts.push("Hebrew".to_string());
            }
            
            // 泰文检测
            if face.glyph_index('ก').is_some() || face.glyph_index('ข').is_some() {
                scripts.push("Thai".to_string());
            }
            
            // 天城文检测
            if face.glyph_index('अ').is_some() || face.glyph_index('आ').is_some() {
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

            // 获取字重
            let weight = face.weight.0;

            // 快速解析：只读取必要的表，不加载整个字体
            let (is_variable, is_italic, preferred_family, family_zh, postscript_name, scripts) = 
                parse_font_details_with_scripts(&path).unwrap_or((false, face.style != fontdb::Style::Normal, None, None, None, vec!["Latin".to_string()]));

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

/// 快速解析字体详细信息（只读取文件头部，不加载整个字体）
/// 同时检测字体支持的脚本
fn parse_font_details_with_scripts(path: &std::path::Path) -> Option<(bool, bool, Option<String>, Option<String>, Option<String>, Vec<String>)> {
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
            
            Some((is_variable, is_italic, preferred_family, family_zh, postscript_name, scripts))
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
                    
                    return Some((is_variable, is_italic, preferred_family, family_zh, postscript_name, scripts));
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

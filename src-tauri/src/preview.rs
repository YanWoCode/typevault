// Copyright (c) 2026 buyike (TypeVault)
// SPDX-License-Identifier: GPL-3.0-or-later
//

use ab_glyph::{Font, FontRef, PxScale, ScaleFont};
use image::{ImageBuffer, Rgba, RgbaImage};
use lru::LruCache;
use serde::Serialize;
use std::fs;
use std::num::NonZeroUsize;
use std::sync::Mutex;

/// 字体数据 LRU 缓存（最多缓存 50 个字体文件）
static FONT_DATA_CACHE: once_cell::sync::Lazy<Mutex<LruCache<String, Vec<u8>>>> =
    once_cell::sync::Lazy::new(|| {
        Mutex::new(LruCache::new(NonZeroUsize::new(50).unwrap()))
    });

/// 从缓存获取或加载字体数据
fn get_font_data(path: &str) -> Result<Vec<u8>, String> {
    // 尝试从缓存获取
    {
        let mut cache = FONT_DATA_CACHE.lock().map_err(|_| "缓存锁失败")?;
        if let Some(data) = cache.get(path) {
            return Ok(data.clone());
        }
    }
    
    // 读取文件
    let data = fs::read(path).map_err(|e| format!("无法读取字体文件: {}", e))?;
    
    // 插入缓存
    {
        let mut cache = FONT_DATA_CACHE.lock().map_err(|_| "缓存锁失败")?;
        cache.put(path.to_string(), data.clone());
    }
    
    Ok(data)
}

/// 预览图像结果
#[derive(Debug, Serialize)]
pub struct PreviewResult {
    /// Base64 编码的 PNG 图像
    pub image_base64: String,
    /// 图像宽度
    pub width: u32,
    /// 图像高度
    pub height: u32,
}

/// 预览文本选项
#[derive(Debug, Clone)]
pub struct PreviewOptions {
    /// 预览文本，默认 "ABCDEFGabcdefg12345中文预览"
    pub text: String,
    /// 字体大小，默认 32
    pub font_size: f32,
    /// 图像宽度，默认 400
    pub width: u32,
    /// 图像高度，默认 60
    pub height: u32,
    /// 背景色（RGBA），默认白色
    pub bg_color: [u8; 4],
    /// 文字颜色（RGBA），默认黑色
    pub text_color: [u8; 4],
}

impl Default for PreviewOptions {
    fn default() -> Self {
        Self {
            text: "ABCDEFGabcdefg12345中文预览".to_string(),
            font_size: 24.0,
            width: 400,
            height: 60,
            bg_color: [255, 255, 255, 255],
            text_color: [51, 51, 51, 255],
        }
    }
}

/// 生成字体预览图
pub fn generate_preview(font_path: &str, options: PreviewOptions) -> Result<PreviewResult, String> {
    // 从缓存获取或加载字体数据
    let font_data = get_font_data(font_path)?;

    // 解析字体
    let font = FontRef::try_from_slice(&font_data)
        .map_err(|e| format!("无法解析字体: {:?}", e))?;

    // 创建图像
    let mut img: RgbaImage = ImageBuffer::from_pixel(
        options.width,
        options.height,
        Rgba(options.bg_color),
    );

    // 设置缩放
    let scale = PxScale::from(options.font_size);
    let scaled_font = font.into_scaled(scale);

    // 计算文本起始位置（使用 ascent 确保垂直居中）
    let start_x = 10.0f32;
    let ascent = scaled_font.ascent();
    let start_y = ascent + 5.0; // 基线位置，顶部留 5px 边距

    // 绘制文本
    let mut x = start_x;
    for c in options.text.chars() {
        if x > options.width as f32 - 10.0 {
            break; // 超出宽度，停止绘制
        }

        // 获取字形
        let glyph_id = scaled_font.font.glyph_id(c);
        let glyph = glyph_id.with_scale_and_position(scale, ab_glyph::point(x, start_y));

        // 获取字形轮廓
        if let Some(outline) = scaled_font.outline_glyph(glyph) {
            let bounds = outline.px_bounds();

            // 绘制字形
            outline.draw(|gx, gy, v| {
                let px = bounds.min.x as u32 + gx;
                let py = bounds.min.y as u32 + gy;

                if px < options.width && py < options.height {
                    let alpha = (v * 255.0) as u8;
                    let pixel = img.get_pixel_mut(px, py);
                    let bg = &options.bg_color;
                    let fg = &options.text_color;

                    // Alpha 混合
                    let a = alpha as f32 / 255.0;
                    pixel[0] = (fg[0] as f32 * a + bg[0] as f32 * (1.0 - a)) as u8;
                    pixel[1] = (fg[1] as f32 * a + bg[1] as f32 * (1.0 - a)) as u8;
                    pixel[2] = (fg[2] as f32 * a + bg[2] as f32 * (1.0 - a)) as u8;
                    pixel[3] = 255;
                }
            });

            // 更新 x 位置
            x += scaled_font.h_advance(glyph_id);
        }
    }

    // 转换为 PNG
    let mut png_data: Vec<u8> = Vec::new();
    let dynamic_img = image::DynamicImage::ImageRgba8(img);
    dynamic_img
        .write_to(&mut std::io::Cursor::new(&mut png_data), image::ImageFormat::Png)
        .map_err(|e| format!("无法编码 PNG: {}", e))?;

    // Base64 编码
    let base64_str = base64::Engine::encode(&base64::engine::general_purpose::STANDARD, &png_data);

    Ok(PreviewResult {
        image_base64: base64_str,
        width: options.width,
        height: options.height,
    })
}

/// 生成简单的预览图（使用默认选项）
pub fn generate_simple_preview(font_path: &str) -> Result<PreviewResult, String> {
    generate_preview(font_path, PreviewOptions::default())
}

/// 检查字体是否支持指定字符
pub fn font_supports_char(font_path: &str, c: char) -> Result<bool, String> {
    let font_data = fs::read(font_path)
        .map_err(|e| format!("无法读取字体文件: {}", e))?;

    let font = FontRef::try_from_slice(&font_data)
        .map_err(|e| format!("无法解析字体: {:?}", e))?;

    let glyph_id = font.glyph_id(c);
    Ok(glyph_id.0 != 0)
}

/// 获取字体支持的脚本/语言
pub fn get_font_scripts(font_path: &str) -> Result<Vec<String>, String> {
    let font_data = fs::read(font_path)
        .map_err(|e| format!("无法读取字体文件: {}", e))?;

    let font = FontRef::try_from_slice(&font_data)
        .map_err(|e| format!("无法解析字体: {:?}", e))?;

    let mut scripts = Vec::new();

    // 检查常见字符范围
    let test_chars: [(char, &str); 10] = [
        ('A', "Latin"),
        ('中', "CJK"),
        ('あ', "Japanese"),
        ('한', "Korean"),
        ('α', "Greek"),
        ('Д', "Cyrillic"),
        ('א', "Hebrew"),
        ('ا', "Arabic"),
        ('印', "Devanagari"),
        ('ก', "Thai"),
    ];

    for (c, script) in test_chars {
        let glyph_id = font.glyph_id(c);
        if glyph_id.0 != 0 {
            scripts.push(script.to_string());
        }
    }

    Ok(scripts)
}

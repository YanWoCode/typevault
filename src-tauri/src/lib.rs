// Copyright (c) 2026 buyike (TypeVault)
// SPDX-License-Identifier: GPL-3.0-or-later
//

mod commands;
pub mod font;
mod fontconfig;
mod preview;
mod backup;
mod app_fonts;
mod popup;
pub mod platform;

// 跨平台字体扫描工具（使用 fontdb + ttf-parser）
#[cfg(target_os = "windows")]
mod font_utils;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_shell::init())
        .manage(popup::PendingPopupData::default())
        .setup(|app| {
            // 启动日志 - 版权标记
            println!("TypeVault initialized. Original Project by buyike.");
            
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::scan_fonts,
            commands::get_font_stats,
            commands::disable_font,
            commands::enable_font,
            commands::disable_directory,
            commands::enable_directory,
            commands::get_disabled_fonts,
            commands::get_disabled_fonts_with_info,
            commands::load_cached_fonts,
            commands::has_font_cache,
            commands::refresh_font_cache,
            commands::batch_disable_fonts,
            commands::batch_enable_fonts,
            commands::disable_non_core_fonts,
            commands::get_font_preview,
            commands::get_font_preview_custom,
            commands::get_font_supported_scripts,
            commands::backup_font,
            commands::restore_font,
            commands::query_backups,
            commands::delete_backup,
            commands::cleanup_backups,
            commands::delete_font,
            commands::batch_delete_fonts,
            commands::import_font,
            commands::batch_import_fonts,
            commands::perf_test_scan,
            commands::open_backup_folder,
            commands::get_app_font_usage,
            commands::check_font_in_use,
            commands::check_font_permission,
            commands::check_security_software,
            commands::request_font_permission,
            commands::get_disableable_fonts,
            commands::execute_disable_fonts,
            commands::execute_delete_fonts,
            commands::detect_duplicates,
            commands::open_file_in_manager,
            commands::check_font_operation,
            commands::get_core_font_report,
            commands::get_core_font_settings,
            commands::save_core_font_settings,
            commands::reset_to_default,
            commands::export_font,
            commands::check_first_run,
            commands::mark_disclaimer_agreed,
            commands::get_platform_name,
            commands::get_platform_capabilities,
            popup::create_popup_window,
            popup::close_popup_window,
            popup::send_popup_data,
            popup::send_to_main,
            popup::get_main_window_position,
            popup::set_popup_position,
            popup::set_window_background,
            popup::set_all_popups_always_on_top,
            popup::popup_ready,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

mod commands;
mod font;
mod fontconfig;
mod preview;
mod backup;
mod app_fonts;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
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
            commands::refresh_font_cache,
            commands::batch_disable_fonts,
            commands::batch_enable_fonts,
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
            commands::request_font_permission,
            commands::get_disableable_fonts,
            commands::execute_disable_fonts,
            commands::execute_delete_fonts,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
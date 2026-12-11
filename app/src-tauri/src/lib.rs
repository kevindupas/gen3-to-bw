mod cli;
mod commands;
mod console;
pub mod model;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            commands::classify_saves,
            commands::load_saves,
            commands::check_vc,
            commands::plan_sm,
            commands::apply_sm,
            commands::plan,
            commands::apply,
            commands::default_output_path,
            commands::open_report,
            commands::open_docs,
            commands::read_report,
            commands::export_report,
            commands::reveal,
            commands::sprite,
            commands::journal_info,
            commands::clear_journal,
            commands::console_list,
            commands::console_download,
            commands::console_upload,
            commands::console_list_vc,
            commands::console_download_vc,
            commands::console_upload_vc,
            commands::console_list_gen7,
            commands::console_download_gen7,
            commands::console_upload_gen7,
        ])
        .run(tauri::generate_context!())
        .expect("error while running the application");
}

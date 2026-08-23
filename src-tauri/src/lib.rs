/*
 * Verso Editor -- editor de canciones y poemas en espanol.
 * Copyright (C) 2026 Carlo Alarcon
 *
 * Este programa es software libre: podes redistribuirlo y/o modificarlo bajo
 * los terminos de la Licencia Publica General GNU, version 3, publicada por
 * la Free Software Foundation. Se distribuye SIN NINGUNA GARANTIA.
 * Ver el archivo LICENSE en la raiz del proyecto.
 */
#[cfg(target_os = "windows")]
pub mod imprenta;

/// Mueve un archivo o carpeta a la papelera del sistema (Recycle Bin en
/// Windows, Trash en macOS/Linux) en vez de borrarlo directamente.
#[tauri::command]
fn mover_a_papelera(ruta: String) -> Result<(), String> {
  trash::delete(&ruta).map_err(|e| e.to_string())
}

#[cfg(not(target_os = "windows"))]
#[tauri::command]
async fn exportar_libro_pdf(_ruta_html: String, _ruta_pdf: String) -> Result<(), String> {
  Err("El libro-PDF todavía solo está implementado en Windows.".to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_fs::init())
    .plugin(tauri_plugin_dialog::init())
    .invoke_handler(tauri::generate_handler![
      mover_a_papelera,
      #[cfg(target_os = "windows")]
      imprenta::exportar_libro_pdf,
      #[cfg(not(target_os = "windows"))]
      exportar_libro_pdf
    ])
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
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}

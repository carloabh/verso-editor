/*
 * Verso Editor -- editor de canciones y poemas en espanol.
 * Copyright (C) 2026 Carlo Alarcon
 *
 * Este programa es software libre: podes redistribuirlo y/o modificarlo bajo
 * los terminos de la Licencia Publica General GNU, version 3, publicada por
 * la Free Software Foundation. Se distribuye SIN NINGUNA GARANTIA.
 * Ver el archivo LICENSE en la raiz del proyecto.
 */
//! Fase de exportación 2a (el libro-PDF): imprime un HTML autónomo (ya
//! paginado por Paged.js -- ver src/util/generarLibro.ts y
//! src/persistencia/exportarLibroPdf.ts en el frontend) a un PDF real,
//! usando la funcion nativa de WebView2 `PrintToPdf` sobre una ventana
//! oculta dedicada. No hay dialogo de impresion ni intervencion del
//! usuario: es la version "silenciosa" de imprimir, exactamente lo que
//! Chrome/Chromium exponen para generar PDFs desde HTML+CSS de imprenta.
//!
//! La ventana oculta navega al HTML y esperamos a que Paged.js termine de
//! paginar ANTES de llamar a PrintToPdf -- si no, se imprime lo que sea
//! que el motor tenga renderizado en ese instante (con albumes de varias
//! canciones, eso es casi siempre un documento a medio paginar: el PDF
//! sale incompleto).
//!
//! CÓMO NO esperar esa señal -- dos intentos fallidos, en orden:
//!
//! 1. ExecuteScript sobre una Promise: WebView2 NO espera a que una Promise
//!    devuelta por ExecuteScript se resuelva -- limitación documentada, no
//!    detalle de implementación (ver
//!    https://github.com/MicrosoftEdge/WebView2Feedback/issues/950).
//!    PrintToPdf se disparaba casi de inmediato, con el documento a medio
//!    paginar: el bug original de "el PDF del álbum sale incompleto".
//!
//! 2. WebMessageReceived (`window.chrome.webview.postMessage(...)`): wry
//!    registra SU PROPIO handler interno de WebMessageReceived en cada
//!    webview (para su puente `window.ipc.postMessage` -- ver
//!    wry-0.55.1/src/webview2/mod.rs, `attach_ipc_handler`), que arma un
//!    `http::Request` a partir de la URL de origen del mensaje con
//!    `.unwrap()`. La ventana oculta navega a un HTML por `file://`, y esa
//!    URL de origen no siempre pasa el parser de `http::Uri` que usa
//!    internamente -- el `.unwrap()` entra en pánico DENTRO del callback
//!    COM (un borde `extern "system"`), y un panic no puede desenrollarse a
//!    través de ese borde: Rust aborta el proceso entero
//!    (STATUS_STACK_BUFFER_OVERRUN). Esto pasa segundos aunque NUESTRO
//!    handler nunca falle -- el de wry se dispara igual, siempre, para
//!    cualquier postMessage en cualquier webview. Ya estamos en la última
//!    versión de wry (0.55.1); no hay upgrade que lo evite.
//!
//! La señal real: sondear (poll) `window.__versoPaginacionLista === true`
//! -- un booleano plano, sin Promise -- con ExecuteScript cada 200ms. Un
//! resultado sincrónico de ExecuteScript SÍ funciona (es solo el
//! await-de-promesas lo que WebView2 no soporta), y nunca toca
//! WebMessageReceived. Menos elegante que un evento, pero inmune a los dos
//! bugs de arriba.
//!
//! Los margenes de impresion van en CERO: el HTML ya reserva sus propios
//! margenes de A5 vía CSS (@page) + Paged.js -- un margen extra de
//! WebView2 encima duplicaria el margen visual.
use std::cell::RefCell;
use std::panic::{catch_unwind, AssertUnwindSafe};
use std::rc::Rc;
use std::sync::mpsc;
use std::time::{Duration, Instant};
use tauri::{AppHandle, WebviewUrl, WebviewWindowBuilder};
use webview2_com::Microsoft::Web::WebView2::Win32::{
    ICoreWebView2, ICoreWebView2Environment6, ICoreWebView2_7, COREWEBVIEW2_PRINT_ORIENTATION_PORTRAIT,
};
use webview2_com::{ExecuteScriptCompletedHandler, PrintToPdfCompletedHandler};
use windows::core::{Interface, HSTRING};
use windows::Win32::Foundation::E_FAIL;

const ANCHO_A5_MM: f64 = 148.0;
const ALTO_A5_MM: f64 = 210.0;
const MM_POR_PULGADA: f64 = 25.4;
const LIMITE_ESPERA_PAGINACION: Duration = Duration::from_secs(45);
const INTERVALO_SONDEO: Duration = Duration::from_millis(200);

/// Booleano plano (nunca una Promise -- ver comentario del modulo) que
/// SCRIPT_NUMERACION (exportarLibroPdf.ts) deja en `true` recien cuando
/// Paged.js termina de paginar.
const SCRIPT_CONSULTAR_LISTO: &str = "window.__versoPaginacionLista === true";

#[tauri::command]
pub async fn exportar_libro_pdf(app: AppHandle, ruta_html: String, ruta_pdf: String) -> Result<(), String> {
    let (tx, rx) = mpsc::channel::<Result<(), String>>();

    let etiqueta = format!(
        "impresora-{}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0)
    );

    let ventana = WebviewWindowBuilder::new(&app, &etiqueta, WebviewUrl::External("about:blank".parse().unwrap()))
        .visible(false)
        .inner_size(700.0, 900.0)
        .build()
        .map_err(|e| e.to_string())?;

    let ventana_para_cierre = ventana.clone();

    ventana
        .with_webview(move |webview| {
            // catch_unwind: defensa adicional para cualquier panic de
            // NUESTRO propio codigo Rust (nunca va a atrapar un abort de
            // COM cruzando un borde extern "system", como el de wry que
            // evitamos arriba -- pero cubre bugs comunes: un .unwrap() de
            // mas, un indice fuera de rango, etc. -- para que la
            // exportacion jamas tumbe la app por un error nuestro).
            let resultado = catch_unwind(AssertUnwindSafe(|| imprimir(webview, &ruta_html, &ruta_pdf)))
                .unwrap_or_else(|_| Err("La impresión falló de forma inesperada (panic interno).".to_string()));
            let _ = tx.send(resultado);
        })
        .map_err(|e| e.to_string())?;

    let resultado = tokio::task::spawn_blocking(move || rx.recv_timeout(LIMITE_ESPERA_PAGINACION + Duration::from_secs(15)))
        .await
        .map_err(|e| e.to_string())?
        .map_err(|_| "Tiempo de espera agotado generando el PDF.".to_string())?;

    let _ = ventana_para_cierre.close();

    resultado
}

/// Un resultado sincrónico de ExecuteScript (nunca una Promise) SÍ
/// funciona: pregunta el booleano una vez y devuelve su valor. El closure
/// de finalización de webview2-com siempre devuelve `Result<()>` -- el
/// JSON en sí viaja por este `Rc<RefCell<..>>` en vez de por el retorno.
fn consultar_paginacion_lista(core: &ICoreWebView2) -> Result<bool, String> {
    let core_para_llamada = core.clone();
    let resultado_json = Rc::new(RefCell::new(String::new()));
    let resultado_json_para_closure = Rc::clone(&resultado_json);

    ExecuteScriptCompletedHandler::wait_for_async_operation(
        Box::new(move |handler| {
            unsafe { core_para_llamada.ExecuteScript(&HSTRING::from(SCRIPT_CONSULTAR_LISTO), &handler) }.map_err(webview2_com::Error::from)
        }),
        Box::new(move |resultado: windows::core::Result<()>, json: String| -> windows::core::Result<()> {
            resultado?;
            *resultado_json_para_closure.borrow_mut() = json;
            Ok(())
        }),
    )
    .map_err(|e| format!("{e}"))?;

    let listo = resultado_json.borrow().trim() == "true";
    Ok(listo)
}

/// Sondea `consultar_paginacion_lista` cada `INTERVALO_SONDEO` hasta que
/// responda listo o venza `limite`. Cada consulta ya bombea mensajes por su
/// cuenta (via wait_for_async_operation); el `thread::sleep` entre
/// consultas es la unica pausa sin bombeo, y es corta a proposito.
fn esperar_paginacion(core: &ICoreWebView2, limite: Duration) -> Result<(), String> {
    let inicio = Instant::now();
    loop {
        if consultar_paginacion_lista(core)? {
            return Ok(());
        }
        if inicio.elapsed() > limite {
            return Err("Tiempo de espera agotado paginando el libro (¿el HTML nunca terminó de cargar o de paginar?).".to_string());
        }
        std::thread::sleep(INTERVALO_SONDEO);
    }
}

fn imprimir(webview: tauri::webview::PlatformWebview, ruta_html: &str, ruta_pdf: &str) -> Result<(), String> {
    let controller = webview.controller();
    let core = unsafe { controller.CoreWebView2() }.map_err(|e| format!("No se pudo obtener CoreWebView2: {e}"))?;

    let url_html = HSTRING::from(format!("file:///{}", ruta_html.replace('\\', "/")));
    unsafe { core.Navigate(&url_html) }.map_err(|e| format!("No se pudo navegar al HTML del libro: {e}"))?;

    esperar_paginacion(&core, LIMITE_ESPERA_PAGINACION)?;

    let core7 = core.cast::<ICoreWebView2_7>().map_err(|e| format!("Este WebView2 no soporta imprimir a PDF: {e}"))?;

    let entorno = webview.environment();
    let entorno6 = entorno
        .cast::<ICoreWebView2Environment6>()
        .map_err(|e| format!("Este WebView2 no soporta configurar la impresión: {e}"))?;
    let ajustes = unsafe { entorno6.CreatePrintSettings() }.map_err(|e| format!("{e}"))?;

    unsafe {
        let _ = ajustes.SetOrientation(COREWEBVIEW2_PRINT_ORIENTATION_PORTRAIT);
        let _ = ajustes.SetPageWidth(ANCHO_A5_MM / MM_POR_PULGADA);
        let _ = ajustes.SetPageHeight(ALTO_A5_MM / MM_POR_PULGADA);
        let _ = ajustes.SetMarginTop(0.0);
        let _ = ajustes.SetMarginBottom(0.0);
        let _ = ajustes.SetMarginLeft(0.0);
        let _ = ajustes.SetMarginRight(0.0);
        let _ = ajustes.SetShouldPrintBackgrounds(true);
        let _ = ajustes.SetShouldPrintHeaderAndFooter(false);
    }

    let ruta_pdf_w = HSTRING::from(ruta_pdf);
    PrintToPdfCompletedHandler::wait_for_async_operation(
        Box::new(move |handler| unsafe { core7.PrintToPdf(&ruta_pdf_w, &ajustes, &handler) }.map_err(webview2_com::Error::from)),
        Box::new(|resultado: windows::core::Result<()>, exito: bool| -> windows::core::Result<()> {
            resultado?;
            if exito {
                Ok(())
            } else {
                Err(windows::core::Error::new(E_FAIL, "PrintToPdf terminó sin éxito (isSuccessful=false)."))
            }
        }),
    )
    .map_err(|e| format!("Generando el PDF: {e}"))?;

    Ok(())
}

/*
 * Verso Editor -- editor de canciones y poemas en espanol.
 * Copyright (C) 2026 Carlo Alarcon
 *
 * Este programa es software libre: podes redistribuirlo y/o modificarlo bajo
 * los terminos de la Licencia Publica General GNU, version 3, publicada por
 * la Free Software Foundation. Se distribuye SIN NINGUNA GARANTIA.
 * Ver el archivo LICENSE en la raiz del proyecto.
 */
import "./estilo.css";
import { montarApp } from "./ui/layout";
import { aplicarFuenteEditor } from "./editor/base";
import { leerConfigApp } from "./persistencia/configApp";
import * as autosave from "./persistencia/autosave";
import * as flujoAlbum from "./persistencia/flujoAlbum";
import { estadoApp } from "./estado/estadoApp";
import { esModoE2E } from "./util/entornoE2E";

const raiz = document.getElementById("app");
if (!raiz) {
  throw new Error("No se encontro el contenedor #app");
}

// Monta primero (album arranca en null durante el instante que tarda en
// resolverse abajo) y arranca el autosave antes de reabrir/crear el
// album, que es asincrono: en cuanto termine, el estado se actualiza solo
// y la UI reacciona -- no hay pantalla de espera explicita.
montarApp(raiz);

if (esModoE2E()) {
  flujoAlbum.iniciarAlbumDePrueba();
} else {
  autosave.iniciar();

  void (async () => {
    const config = await leerConfigApp();
    aplicarFuenteEditor(config.fuenteEditor);
    estadoApp.establecerModoRima(config.modoRima);
    estadoApp.establecerAlcanceRima(config.alcanceRima);
    estadoApp.establecerSubmodoRimasInternas(config.submodoRimasInternas);
    estadoApp.establecerModoConteo(config.modoConteo);
    estadoApp.establecerPaletaRima(config.paletaRima);
    estadoApp.establecerDistinguirGruposPorForma(config.distinguirGruposPorForma);
    estadoApp.establecerEstiloEncabezadoCancion(config.estiloEncabezadoCancion);
  })();

  void flujoAlbum.inicializar();
}

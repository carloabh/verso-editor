/*
 * Verso Editor -- editor de canciones y poemas en espanol.
 * Copyright (C) 2026 Carlo Alarcon
 *
 * Este programa es software libre: podes redistribuirlo y/o modificarlo bajo
 * los terminos de la Licencia Publica General GNU, version 3, publicada por
 * la Free Software Foundation. Se distribuye SIN NINGUNA GARANTIA.
 * Ver el archivo LICENSE en la raiz del proyecto.
 */
/**
 * Pantalla de ingreso de la version web. Cubre la app hasta que el
 * servidor acepta correo y clave; la cuenta la crea el administrador en
 * el servidor (ver servidor/README.md).
 */
import { ErrorServidor, SinConexion, type Servidor, type Usuario } from "../plataforma/web/servidor";

export function pedirIngreso(servidor: Servidor, aviso?: string): Promise<Usuario> {
  return new Promise((resolver) => {
    const capa = document.createElement("div");
    capa.className = "ingreso-capa";

    const formulario = document.createElement("form");
    formulario.className = "ingreso-panel";

    const titulo = document.createElement("h1");
    titulo.className = "ingreso-titulo";
    titulo.textContent = "Verso Editor";

    const correo = document.createElement("input");
    correo.type = "email";
    correo.name = "correo";
    correo.autocomplete = "username";
    correo.placeholder = "Correo";
    correo.required = true;

    const clave = document.createElement("input");
    clave.type = "password";
    clave.name = "clave";
    clave.autocomplete = "current-password";
    clave.placeholder = "Clave";
    clave.required = true;

    const mensaje = document.createElement("div");
    mensaje.className = "ingreso-mensaje";
    mensaje.setAttribute("role", "status");
    mensaje.textContent = aviso ?? "";

    const boton = document.createElement("button");
    boton.type = "submit";
    boton.className = "ingreso-boton";
    boton.textContent = "Entrar";

    formulario.append(titulo, correo, clave, boton, mensaje);
    capa.append(formulario);
    document.body.append(capa);
    correo.focus();

    // Que los atajos de la app no reaccionen a lo que se escribe aca.
    capa.addEventListener("keydown", (e) => e.stopPropagation());

    formulario.addEventListener("submit", (evento) => {
      evento.preventDefault();
      boton.disabled = true;
      mensaje.textContent = "Entrando…";
      void (async () => {
        try {
          const usuario = await servidor.iniciarSesion(correo.value.trim().toLowerCase(), clave.value);
          capa.remove();
          resolver(usuario);
        } catch (error) {
          clave.value = "";
          if (error instanceof SinConexion) mensaje.textContent = "No hay conexión con el servidor. Prueba de nuevo en un momento.";
          else if (error instanceof ErrorServidor) mensaje.textContent = error.message;
          else mensaje.textContent = "Correo o clave incorrectos";
          boton.disabled = false;
          clave.focus();
        }
      })();
    });
  });
}

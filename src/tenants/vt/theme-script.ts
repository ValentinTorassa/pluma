import { config } from "./config";

/**
 * El CSS arranca en oscuro. Una elección guardada en `vt:theme` se aplica
 * antes de pintar para que el tema claro también abra sin destello.
 */
export const themeInitScript = `try{var t=localStorage.getItem(${JSON.stringify(`${config.storagePrefix}:theme`)});if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}`;

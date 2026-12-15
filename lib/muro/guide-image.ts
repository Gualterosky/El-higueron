import { R2_BASE_URL } from "@/lib/media/r2-url"

/** Guide of the wall (table and photo) in R2, to show it. */
export const GUIDE_IMAGE_URL = `${R2_BASE_URL}/Rutas%20bendito%20sea.png`

/** Same image from our own domain, to save it: browsers ignore `<a download>` when the file is on
 *  another domain (R2) and open it instead. Answered by app/api/guia-rutas/route.ts. */
export const GUIDE_DOWNLOAD_PATH = "/api/guia-rutas"

export const GUIDE_FILE_NAME = "Rutas-Bendito-Sea.png"

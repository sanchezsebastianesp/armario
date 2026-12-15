// Mensajes entre la hebra principal y el worker de recorte.
export type WorkerIn = { photo: Blob; publicPath: string };
export type WorkerOut =
  | { progress: string }
  | { ok: true; blob: Blob }
  | { ok: false; error: string };

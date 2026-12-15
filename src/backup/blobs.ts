// Blob <-> base64 sin FileReader (funciona igual en el navegador y en Node para las pruebas).
const TROZO = 0x8000;

export async function blobABase64(blob: Blob): Promise<{ type: string; data: string }> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binario = '';
  for (let i = 0; i < bytes.length; i += TROZO) {
    binario += String.fromCharCode(...bytes.subarray(i, i + TROZO));
  }
  return { type: blob.type, data: btoa(binario) };
}

export function base64ABlob({ type, data }: { type: string; data: string }): Blob {
  const binario = atob(data);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return new Blob([bytes], { type });
}

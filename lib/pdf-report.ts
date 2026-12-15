import type { TDocumentDefinitions } from 'pdfmake/interfaces';

export async function downloadPdfReport(definition: (logoDataUrl: string) => TDocumentDefinitions, filename: string) {
  const [pdfModule, fontModule, logoDataUrl] = await Promise.all([import('pdfmake/build/pdfmake'), import('pdfmake/build/vfs_fonts'), loadPdfLogo()]);
  const fonts = fontModule.default as unknown as Record<string, string>;
  const pdf = pdfModule.default.createPdf(definition(logoDataUrl), undefined, undefined, fonts);
  const blob = await new Promise<Blob>((resolve, reject) => {
    try { pdf.getBlob(resolve); } catch (error) { reject(error); }
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function loadPdfLogo(): Promise<string> {
  const response = await fetch(process.env.NEXT_PUBLIC_SCOLA_LOGO_PATH || '/logo-scola.png');
  if (!response.ok) throw new Error('Non se puido cargar o logo.');
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Formato do logo non válido.'));
    };
    reader.onerror = () => reject(new Error('Non se puido ler o logo.'));
    reader.readAsDataURL(blob);
  });
}

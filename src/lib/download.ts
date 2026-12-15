import { reportUsage } from './reportUsage';

export function downloadTextFile(
  filename: string,
  text: string,
  mimeType = 'text/csv;charset=utf-8'
): void {
  downloadBlob(filename, new Blob([text], { type: mimeType }));
}

export function safeFileName(name: string, fallback: string): string {
  return name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || fallback;
}

export function downloadBlob(filename: string, blob: Blob): void {
  reportUsage('file_downloaded', { extension: filename.split('.').pop()?.toLowerCase() ?? '' });
  const url = URL.createObjectURL(blob);
  let anchor: HTMLAnchorElement | undefined;
  try {
    anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = 'none';
    document.body.append(anchor);
    anchor.click();
  } finally {
    anchor?.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

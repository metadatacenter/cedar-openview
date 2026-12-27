/**
 * The part of a file name that says what the file holds, made from an artifact's own name.
 *
 * Letters and digits of every script stay, accents included. Anything else, such as a slash or a
 * quote, becomes a dash, so a name cannot shape the path a browser writes to. The CEDAR Embeddable
 * Editor names its own downloads by the same rule.
 */
export function fileStem(name: string | null | undefined): string {
  const dashed = (name ?? '')
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N}_-]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  return [...dashed].slice(0, 80).join('') || 'cedar';
}

/** Hands a finished file to the browser. */
export function saveFile(content: string, type: string, fileName: string): void {
  const url = URL.createObjectURL(new Blob([content], {type}));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

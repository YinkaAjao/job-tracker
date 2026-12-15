import { findSkills } from '../shared/skills.ts';

const MAX_BYTES = 10 * 1024 * 1024;

async function pdfText(data: ArrayBuffer): Promise<string> {
  const [pdfjs, { default: workerSrc }] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;
  const task = pdfjs.getDocument({ data });
  try {
    const pdf = await task.promise;
    const pages: string[] = [];
    for (let n = 1; n <= Math.min(pdf.numPages, 20); n++) {
      const { items } = await (await pdf.getPage(n)).getTextContent();
      pages.push(items.map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : '') : '')).join(''));
    }
    return pages.join('\n');
  } finally { await task.destroy(); }
}

async function wordText(arrayBuffer: ArrayBuffer): Promise<string> {
  const { default: mammoth } = await import('mammoth');
  return (await mammoth.extractRawText({ arrayBuffer })).value;
}

/** Finds the skills in a CV without it ever leaving the browser. */
export async function skillsFromCv(file: File): Promise<string[]> {
  if (file.size > MAX_BYTES) throw new Error('That file is over 10 MB. Try a smaller copy of your CV.');
  const name = file.name.toLowerCase();
  if (!/\.(pdf|docx|txt)$/.test(name)) throw new Error('Choose a PDF, Word (.docx) or text file.');
  let text: string;
  try {
    text = name.endsWith('.txt') ? await file.text() : await (name.endsWith('.pdf') ? pdfText : wordText)(await file.arrayBuffer());
  } catch { throw new Error("That file couldn't be opened. Try saving your CV as a new PDF."); }
  const skills = findSkills(text);
  if (!skills.length) throw new Error(text.trim() ? 'No skills we recognise in that file. Pick them from the list instead.' : 'That file has no readable text. It may be a scan: pick your skills from the list instead.');
  return skills;
}

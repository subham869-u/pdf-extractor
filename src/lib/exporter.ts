import JSZip from 'jszip';
import { db, type Paper } from './db';
import { verifyPaperQuestions } from './parser/verifier';

export async function exportPaperZip(paper: Paper): Promise<void> {
  const zip = new JSZip();

  // 1. Generate final JSON questions structure
  const jsonContent = JSON.stringify({
    paper: paper.paper,
    questions: paper.questions
  }, null, 2);

  const paperId = paper.paper.id;
  zip.file(`questions/${paperId}.json`, jsonContent);

  // 2. Fetch and add cropped images from IndexedDB
  const imageRecords = await db.images.where('paperId').equals(paper.id).toArray();
  const imagesFolder = zip.folder('question_images');

  if (imagesFolder) {
    for (const record of imageRecords) {
      // Find the relative path inside question_images from the question fields
      // Typically, image JSON path is e.g. "question_images/2024_shift1/q003.png"
      // We strip the "question_images/" prefix to write inside the folder
      const qNumStr = String(record.questionNumber).padStart(3, '0');
      const year = paper.paper.year;
      const shiftNum = paper.paper.shift.match(/\d+/)?.[0] || '1';
      const folderPath = `${year}_shift${shiftNum}`;
      
      let filename = '';
      if (record.type === 'question') {
        filename = `q${qNumStr}.png`;
      } else if (record.type === 'options') {
        filename = `q${qNumStr}_options.png`;
      } else {
        const optId = record.type.split('_')[1].toLowerCase();
        filename = `q${qNumStr}_${optId}.png`;
      }

      // Add to ZIP under e.g. question_images/2024_shift1/q003.png
      zip.file(`question_images/${folderPath}/${filename}`, record.blob);
    }
  }

  // 3. Generate validation report
  const report = verifyPaperQuestions(paper.questions);
  const reportContent = JSON.stringify(report, null, 2);
  zip.file('validation_report.json', reportContent);

  // 4. Generate ZIP blob and trigger browser download
  const content = await zip.generateAsync({ type: 'blob' });
  
  const link = document.createElement('a');
  link.href = URL.createObjectURL(content);
  link.download = `${paperId}_export.zip`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

import * as pdfjs from 'pdfjs-dist';

// Configure local worker
if (typeof window !== 'undefined') {
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
}

export interface ExtractedPage {
  pageNumber: number;
  text: string;
}

export interface ExtractionResult {
  pages: ExtractedPage[];
  fullText: string;
}

interface TextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export async function extractTextFromPDF(
  arrayBuffer: ArrayBuffer,
  onProgress?: (progress: number) => void
): Promise<ExtractionResult> {
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(arrayBuffer) });
  
  const pdfDoc = await loadingTask.promise;
  const numPages = pdfDoc.numPages;
  const pages: ExtractedPage[] = [];
  
  for (let p = 1; p <= numPages; p++) {
    const page = await pdfDoc.getPage(p);
    const textContent = await page.getTextContent();
    const viewport = page.getViewport({ scale: 1.0 });
    const { width: pageWidth, height: pageHeight } = viewport;
    
    // Convert to typed TextItem array
    const rawItems = textContent.items as any[];
    const items: TextItem[] = rawItems
      .filter((item) => item.str && item.str.trim() !== '')
      .map((item) => {
        const transform = item.transform; // [scaleX, skewY, skewX, scaleY, transformX, transformY]
        return {
          str: item.str,
          x: transform[4],
          y: transform[5],
          width: item.width,
          height: item.height || Math.abs(transform[3])
        };
      });

    if (items.length === 0) {
      pages.push({ pageNumber: p, text: '' });
      continue;
    }

    // Determine layout: 1-column or 2-column
    // Heuristic: Check if there's a significant density of text items starting on both left and right sides
    const midX = pageWidth / 2;
    const headerThreshold = pageHeight - 50;
    const footerThreshold = 45;

    // Filter items in the body area for column detection
    const bodyItems = items.filter(
      (item) => item.y > footerThreshold && item.y < headerThreshold
    );

    const leftCount = bodyItems.filter((item) => item.x + item.width / 2 < midX - 10).length;
    const rightCount = bodyItems.filter((item) => item.x + item.width / 2 >= midX + 10).length;
    
    const isTwoColumn = leftCount > 8 && rightCount > 8;

    // Separate items by regions
    const headerItems: TextItem[] = [];
    const bodyLeftItems: TextItem[] = [];
    const bodyRightItems: TextItem[] = [];
    const bodySingleItems: TextItem[] = [];
    const footerItems: TextItem[] = [];

    items.forEach((item) => {
      if (item.y >= headerThreshold) {
        headerItems.push(item);
      } else if (item.y <= footerThreshold) {
        footerItems.push(item);
      } else {
        if (isTwoColumn) {
          if (item.x + item.width / 2 < midX) {
            bodyLeftItems.push(item);
          } else {
            bodyRightItems.push(item);
          }
        } else {
          bodySingleItems.push(item);
        }
      }
    });

    // Helper to group items by line (similar Y coordinate) and sort by X
    const processGroup = (groupItems: TextItem[]): string => {
      if (groupItems.length === 0) return '';
      
      // Sort primarily by Y descending (top to bottom)
      const sortedByY = [...groupItems].sort((a, b) => b.y - a.y);
      
      // Group into lines
      const lines: TextItem[][] = [];
      let currentLine: TextItem[] = [];
      let currentY = -999;
      
      for (const item of sortedByY) {
        if (currentY === -999) {
          currentY = item.y;
          currentLine.push(item);
        } else if (Math.abs(item.y - currentY) < 5) {
          currentLine.push(item);
        } else {
          // Sort current line left-to-right
          currentLine.sort((a, b) => a.x - b.x);
          lines.push(currentLine);
          
          currentLine = [item];
          currentY = item.y;
        }
      }
      if (currentLine.length > 0) {
        currentLine.sort((a, b) => a.x - b.x);
        lines.push(currentLine);
      }

      // Reconstruct text for each line by merging items that are close together
      const lineStrings = lines.map((line) => {
        let lineText = '';
        let prevItem: TextItem | null = null;
        
        for (const item of line) {
          if (!prevItem) {
            lineText = item.str;
          } else {
            const gap = item.x - (prevItem.x + prevItem.width);
            // If they are very close, don't add space (fragmented word)
            if (gap < 2.5) {
              lineText += item.str;
            } else {
              lineText += ' ' + item.str;
            }
          }
          prevItem = item;
        }
        return lineText;
      });

      return lineStrings.join('\n');
    };

    const headerText = processGroup(headerItems);
    const footerText = processGroup(footerItems);
    
    let pageBodyText = '';
    if (isTwoColumn) {
      const leftText = processGroup(bodyLeftItems);
      const rightText = processGroup(bodyRightItems);
      pageBodyText = (leftText ? leftText + '\n' : '') + rightText;
    } else {
      pageBodyText = processGroup(bodySingleItems);
    }

    const fullPageText = [
      headerText,
      pageBodyText,
      footerText
    ].filter(t => t !== '').join('\n');

    pages.push({
      pageNumber: p,
      text: fullPageText
    });

    if (onProgress) {
      onProgress(Math.round((p / numPages) * 100));
    }
  }

  const fullText = pages.map((p) => `--- PAGE ${p.pageNumber} ---\n${p.text}`).join('\n\n');
  return { pages, fullText };
}

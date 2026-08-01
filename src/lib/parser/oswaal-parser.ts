import { type ParsedPaper, type SSCParser } from './types';
import { type Question, type Option } from '../db';

export class OswaalSolvedPaperParser implements SSCParser {
  name = 'Oswaal Solved Paper Parser';
  id = 'oswaal-parser';

  detect(text: string): boolean {
    const uppercaseText = text.toUpperCase();
    return (
      uppercaseText.includes('OSWAAL') ||
      (uppercaseText.includes('SOLVED PAPER') && uppercaseText.includes('ANSWERS WITH EXPLANATIONS'))
    );
  }

  async parse(fullText: string, pagesText: string[]): Promise<ParsedPaper> {
    // 1. Locate offsets for Answer Key and Explanations
    const answerKeyIndex = this.findAnswerKeyOffset(fullText);
    const explanationsIndex = this.findExplanationsOffset(fullText, answerKeyIndex);

    // Segment text
    let questionsText = '';
    let answerKeyText = '';
    let explanationsText = '';

    if (answerKeyIndex !== -1 && explanationsIndex !== -1) {
      questionsText = fullText.substring(0, answerKeyIndex);
      answerKeyText = fullText.substring(answerKeyIndex, explanationsIndex);
      explanationsText = fullText.substring(explanationsIndex);
    } else if (answerKeyIndex !== -1) {
      questionsText = fullText.substring(0, answerKeyIndex);
      answerKeyText = fullText.substring(answerKeyIndex);
    } else {
      questionsText = fullText;
    }

    // 2. Parse Answer Key
    const answerKeyMap = this.parseAnswerKey(answerKeyText);

    // 3. Parse Explanations
    const explanationsMap = this.parseExplanations(explanationsText);

    // 4. Parse Questions
    const questions = this.parseQuestions(questionsText, pagesText, answerKeyMap, explanationsMap);

    // 5. Fill empty questions up to 100 if we got fewer, to ensure robust 100 questions format
    const finalQuestions: Question[] = [];
    const paperSlug = '2024_shift1'; // Temporary fallback, will be overwritten by paper details form

    for (let i = 1; i <= 100; i++) {
      const existingQ = questions.find((q) => q.questionNumber === i);
      if (existingQ) {
        finalQuestions.push(existingQ);
      } else {
        // Create placeholder for missing question
        finalQuestions.push(
          this.createPlaceholderQuestion(i, answerKeyMap.get(i) || '', explanationsMap.get(i) || '')
        );
      }
    }

    // Sort by question number
    finalQuestions.sort((a, b) => a.questionNumber - b.questionNumber);

    // 6. Verification and exception matching
    this.verifyAndLabelQuestions(finalQuestions, explanationsMap);

    const paperMetadata = {
      id: 'ssc_cgl_tier1_' + paperSlug,
      name: 'SSC CGL Tier 1 2024 Shift 1',
      exam: 'SSC CGL',
      tier: 'Tier 1',
      year: 2024,
      shift: 'Shift 1',
      totalQuestions: 100,
      marksPerQuestion: 2,
      negativeMarks: 0.5,
      durationMinutes: 60,
    };

    return {
      paper: paperMetadata,
      questions: finalQuestions,
    };
  }

  private findAnswerKeyOffset(text: string): number {
    const headings = [
      /\bANSWER\s+KEY\b/i,
      /\bANSWERS\b/i,
      /\bAnswer\s+Key\b/i,
      /\bAnswer-Key\b/i
    ];

    for (const regex of headings) {
      const match = text.match(regex);
      if (match && match.index !== undefined) {
        // Ensure it's not a random occurrence in a paragraph
        // Usually, headings have clean surroundings
        return match.index;
      }
    }
    return -1;
  }

  private findExplanationsOffset(text: string, searchFrom: number): number {
    const headings = [
      /\bAnswers\s+with\s+Explanations\b/i,
      /\bDetailed\s+Solutions\b/i,
      /\bDetailed\s+Explanations\b/i,
      /\bSolutions\b/i,
      /\bExplanations\b/i,
      /\bAnswers\s+&\s+Explanations\b/i
    ];

    const searchArea = searchFrom !== -1 ? text.substring(searchFrom) : text;
    let minIndex = -1;

    for (const regex of headings) {
      const match = searchArea.match(regex);
      if (match && match.index !== undefined) {
        const absoluteIndex = (searchFrom !== -1 ? searchFrom : 0) + match.index;
        if (minIndex === -1 || absoluteIndex < minIndex) {
          minIndex = absoluteIndex;
        }
      }
    }
    return minIndex;
  }

  private parseAnswerKey(text: string): Map<number, string> {
    const map = new Map<number, string>();
    // Look for patterns like "1. (4)" or "1. (c)" or "1. c" or "1. (2) 2. (3)"
    // Matches: question number, optional dot/spaces, parenthesis or raw option
    const regex = /(\d{1,3})\s*[\.\)]\s*\(?([a-d1-4A-D])\)?/g;
    let match;

    while ((match = regex.exec(text)) !== null) {
      const qNum = parseInt(match[1], 10);
      const rawAns = match[2];
      
      if (qNum >= 1 && qNum <= 100) {
        const normalized = this.normalizeOptionLetter(rawAns);
        map.set(qNum, normalized);
      }
    }

    return map;
  }

  private parseExplanations(text: string): Map<number, string> {
    const map = new Map<number, string>();
    if (!text || text.trim() === '') return map;

    // We split by solution numbers. A solution starts with a number like "1.", "Sol. 1.", "Solution 1.", "1. (c) Explanation..."
    // Let's find all markers and their index offsets.
    const regex = /(?:^|\n)\s*(?:Sol\.|Solution|Explanation)?\s*(\d{1,3})\s*[\.\s:]+\(?([A-D1-4a-d])?\)?/gi;
    const markers: { qNum: number; index: number; length: number }[] = [];
    
    let match;
    while ((match = regex.exec(text)) !== null) {
      const qNum = parseInt(match[1], 10);
      if (qNum >= 1 && qNum <= 100) {
        markers.push({
          qNum,
          index: match.index,
          length: match[0].length
        });
      }
    }

    // Sort markers by index position
    markers.sort((a, b) => a.index - b.index);

    for (let i = 0; i < markers.length; i++) {
      const current = markers[i];
      const next = markers[i + 1];
      
      const startIdx = current.index + current.length;
      const endIdx = next ? next.index : text.length;
      
      let explanationText = text.substring(startIdx, endIdx).trim();
      // Clean up leading option markers in the explanation body (like "(b)" or "Option (b) is correct")
      explanationText = explanationText.replace(/^\s*\(?[a-d1-4A-D]\)?\s*/, '');
      
      // If we already have an explanation, append to it or keep the longer one. We will overwrite/set it.
      map.set(current.qNum, explanationText);
    }

    return map;
  }

  private parseQuestions(
    questionsZoneText: string,
    pagesText: string[],
    answerKeyMap: Map<number, string>,
    explanationsMap: Map<number, string>
  ): Question[] {
    const questions: Question[] = [];

    // Let's associate lines of text with their page number so we can tag source page.
    const pageLines: { line: string; page: number }[] = [];
    pagesText.forEach((pText, idx) => {
      const pageNum = idx + 1;
      const lines = pText.split('\n');
      lines.forEach((line) => {
        pageLines.push({ line, page: pageNum });
      });
    });

    // Helper: Let's find question starting boundaries.
    // A question starts on a line with: "1.", "Q.1.", "Q. 1.", "1. ", etc.
    const qStartRegex = /^\s*(?:Q\.)?\s*(\d{1,3})\s*[\.\)]\s*(.*)$/i;
    
    interface TempQuestion {
      qNum: number;
      lines: { line: string; page: number }[];
    }
    const tempQuestions: TempQuestion[] = [];
    let currentQ: TempQuestion | null = null;

    for (const pl of pageLines) {
      const textLine = pl.line;
      // Skip page boundary labels
      if (textLine.startsWith('--- PAGE')) continue;

      const match = textLine.match(qStartRegex);
      if (match) {
        const qNum = parseInt(match[1], 10);
        if (qNum >= 1 && qNum <= 100) {
          // Check if it's likely a new question (e.g. not matching random lists or dates inside body)
          // We can commit the previous question
          if (currentQ) {
            tempQuestions.push(currentQ);
          }
          currentQ = {
            qNum,
            lines: [{ line: match[2], page: pl.page }]
          };
          continue;
        }
      }

      if (currentQ) {
        currentQ.lines.push(pl);
      }
    }
    if (currentQ) {
      tempQuestions.push(currentQ);
    }

    // Now convert temp questions to fully-parsed Question objects
    for (const tq of tempQuestions) {
      const qNum = tq.qNum;
      const rawText = tq.lines.map((l) => l.line).join('\n');
      const sourcePage = tq.lines[0]?.page || 1;

      // Extract options from the text
      const { questionText, options } = this.extractQuestionAndOptions(rawText);

      // Subject mapping
      const subject = this.getDefaultSubjectForQuestion(qNum);

      // Topic and confidence
      const { topic, confidence: topicConf } = this.detectTopic(questionText, subject);

      // Difficulty and confidence
      const { difficulty, confidence: diffConf } = this.detectDifficulty(questionText, subject);

      // Figure detection
      const hasFigure = this.detectFigure(questionText, options);
      const figureStatus = hasFigure ? 'needs_crop' : 'not_required';

      // Formula status & latex
      const { hasUncertainFormulas, questionLatex } = this.detectAndNormalizeFormulas(questionText);
      const formulaStatus = hasUncertainFormulas ? 'needs_review' : 'valid';

      const correctOption = (answerKeyMap.get(qNum) || '') as 'A' | 'B' | 'C' | 'D' | '';
      const explanation = explanationsMap.get(qNum) || '';

      questions.push({
        id: qNum,
        questionNumber: qNum,
        subject,
        topic,
        topicConfidence: topicConf,
        difficulty,
        difficultyConfidence: diffConf,
        questionText: questionText.trim(),
        questionLatex: questionLatex,
        questionImage: null,
        optionsImage: null,
        options,
        correctOption,
        explanation,
        explanationLatex: null,
        explanationImage: null,
        marks: 2,
        negativeMarks: 0.5,
        hasFigure,
        figureStatus,
        formulaStatus,
        sourcePage,
        language: 'en',
        verificationStatus: 'extraction_uncertain'
      });
    }

    return questions;
  }

  private extractQuestionAndOptions(text: string): { questionText: string; options: Option[] } {
    // Try to locate option markers in the accumulated question block
    // Common pattern A:
    // (a) Option A text (b) Option B text (c) Option C text (d) Option D text
    // Common pattern B:
    // (1) Option 1 text (2) Option 2 text (3) Option 3 text (4) Option 4 text
    // Common pattern C:
    // Option markers on newlines
    
    const optionMarkers = [
      { start: /\((?:a|1|A)\)/, markers: [/\((?:a|1|A)\)/, /\((?:b|2|B)\)/, /\((?:c|3|C)\)/, /\((?:d|4|D)\)/] },
      { start: /\b(?:A|1)\./, markers: [/\bA\./, /\bB\./, /\bC\./, /\bD\./] }
    ];

    let foundOptions: string[] = [];
    let cleanestQuestionText = text;

    for (const config of optionMarkers) {
      const matchStart = text.search(config.start);
      if (matchStart !== -1) {
        cleanestQuestionText = text.substring(0, matchStart).trim();
        const optionsPart = text.substring(matchStart);

        // Find offsets for all 4 options
        const offsets: number[] = [];
        for (const marker of config.markers) {
          const match = optionsPart.match(marker);
          if (match && match.index !== undefined) {
            offsets.push(match.index);
          }
        }

        // If we found 4 markers in order
        if (offsets.length === 4 && offsets[0] < offsets[1] && offsets[1] < offsets[2] && offsets[2] < offsets[3]) {
          foundOptions = [
            optionsPart.substring(offsets[0], offsets[1]).replace(config.markers[0], '').trim(),
            optionsPart.substring(offsets[1], offsets[2]).replace(config.markers[1], '').trim(),
            optionsPart.substring(offsets[2], offsets[3]).replace(config.markers[2], '').trim(),
            optionsPart.substring(offsets[3]).replace(config.markers[3], '').trim()
          ];
          break;
        }
      }
    }

    // Fallback: If option splitter failed, try regex match for (1), (2), (3), (4) anywhere in text
    if (foundOptions.length === 0) {
      const optRegex = /\((?:a|1|A)\)\s*(.*?)\s*\((?:b|2|B)\)\s*(.*?)\s*\((?:c|3|C)\)\s*(.*?)\s*\((?:d|4|D)\)\s*(.*)/is;
      const match = text.match(optRegex);
      if (match) {
        cleanestQuestionText = text.replace(optRegex, '').trim();
        foundOptions = [match[1].trim(), match[2].trim(), match[3].trim(), match[4].trim()];
      }
    }

    const options: Option[] = [
      { id: 'A', text: foundOptions[0] || '', image: null },
      { id: 'B', text: foundOptions[1] || '', image: null },
      { id: 'C', text: foundOptions[2] || '', image: null },
      { id: 'D', text: foundOptions[3] || '', image: null }
    ];

    return {
      questionText: cleanestQuestionText,
      options
    };
  }

  private normalizeOptionLetter(val: string): 'A' | 'B' | 'C' | 'D' {
    const clean = val.toUpperCase().trim();
    if (clean === '1' || clean === 'A' || clean === 'a') return 'A';
    if (clean === '2' || clean === 'B' || clean === 'b') return 'B';
    if (clean === '3' || clean === 'C' || clean === 'c') return 'C';
    if (clean === '4' || clean === 'D' || clean === 'd') return 'D';
    return 'A';
  }

  private getDefaultSubjectForQuestion(qNum: number): string {
    if (qNum >= 1 && qNum <= 25) return 'Reasoning';
    if (qNum >= 26 && qNum <= 50) return 'General Awareness';
    if (qNum >= 51 && qNum <= 75) return 'Quantitative Aptitude';
    return 'English Comprehension';
  }

  private createPlaceholderQuestion(qNum: number, correctOption: string, explanation: string): Question {
    const subject = this.getDefaultSubjectForQuestion(qNum);
    return {
      id: qNum,
      questionNumber: qNum,
      subject,
      topic: 'Uncategorized',
      topicConfidence: 0,
      difficulty: 'Medium',
      difficultyConfidence: 0.5,
      questionText: `Question ${qNum} details could not be parsed automatically. Please check the source PDF.`,
      questionLatex: null,
      questionImage: null,
      optionsImage: null,
      options: [
        { id: 'A', text: '', image: null },
        { id: 'B', text: '', image: null },
        { id: 'C', text: '', image: null },
        { id: 'D', text: '', image: null }
      ],
      correctOption: (correctOption || '') as any,
      explanation: explanation || '',
      explanationLatex: null,
      explanationImage: null,
      marks: 2,
      negativeMarks: 0.5,
      hasFigure: false,
      figureStatus: 'not_required',
      formulaStatus: 'valid',
      sourcePage: 1,
      language: 'en',
      verificationStatus: 'missing_answer'
    };
  }

  private detectTopic(text: string, subject: string): { topic: string; confidence: number } {
    const textLower = text.toLowerCase();
    
    const keywords: Record<string, Record<string, string[]>> = {
      'Reasoning': {
        'Blood Relation': ['mother', 'father', 'sister', 'brother', 'son', 'daughter', 'wife', 'husband', 'uncle', 'aunt', 'niece', 'nephew', 'grandfather', 'grandmother', 'paternal', 'maternal', 'father-in-law', 'mother-in-law'],
        'Mirror Image': ['mirror', 'reflection', 'mirror image', 'placed on the right'],
        'Dice': ['dice', 'opposite face', 'cube', 'opposite to the face', 'unfolded'],
        'Figure Series': ['figure series', 'next figure', 'series figure', 'replace the question mark'],
        'Syllogism': ['statements:', 'conclusions:', 'some', 'all', 'no', 'syllogism'],
        'Number Series': ['series', 'missing number', 'next number', 'find the missing term'],
        'Letter Series': ['letter', 'alphabet series', 'missing letter', 'letter-cluster'],
        'Coding-Decoding': ['code', 'coded', 'decoding', 'written as', 'stands for'],
        'Mathematical Operations': ['interchanged', 'mathematical signs', 'correct equation', 'operators'],
        'Direction Sense': ['direction', 'north', 'south', 'east', 'west', 'turned left', 'turned right', 'km', 'facing'],
        'Triangle Counting': ['number of triangles', 'count the triangles', 'triangles in the given figure'],
        'Analogy': ['analogy', 'analogous', 'related in the same way', 'select the related']
      },
      'Quantitative Aptitude': {
        'Percentage': ['percentage', 'percent', '%', 'per cent'],
        'Profit and Loss': ['profit', 'loss', 'selling price', 'cost price', 'discount', 'marked price', 'markup', 'gain'],
        'Ratio and Proportion': ['ratio', 'proportion', 'proportional', 'mean proportional', 'third proportional'],
        'Time and Work': ['work', 'days to complete', 'efficiency', 'alone', 'together'],
        'Pipes and Cisterns': ['pipe', 'cistern', 'leak', 'tank', 'inlet', 'outlet'],
        'Geometry': ['geometry', 'triangle', 'circle', 'chord', 'tangent', 'angle', 'congruent', 'similar triangle', 'radius', 'diameter', 'secant', 'bisector', 'isosceles', 'equilateral'],
        'Trigonometry': ['sin', 'cos', 'tan', 'sec', 'cosec', 'cot', 'θ', 'theta', 'height and distance', 'elevation', 'depression'],
        'Algebra': ['algebra', 'x +', 'y =', 'polynomial', 'quadratic', 'identity', 'x^2', 'y^2'],
        'Mensuration': ['mensuration', 'volume', 'surface area', 'cylinder', 'cone', 'sphere', 'cuboid', 'perimeter', 'area of', 'hemisphere'],
        'Average': ['average', 'mean', 'averages'],
        'Simple Interest': ['simple interest', 'principal', 'rate of interest', 'p.a.', 'sum of money'],
        'Compound Interest': ['compound interest', 'compounded', 'annually', 'half-yearly'],
        'Data Interpretation': ['bar chart', 'pie chart', 'line graph', 'data interpretation', 'table shows', 'histogram']
      },
      'English Comprehension': {
        'Synonym': ['synonym', 'similar in meaning', 'closest meaning', 'select the most appropriate synonym'],
        'Antonym': ['antonym', 'opposite in meaning', 'select the most appropriate antonym'],
        'One Word Substitution': ['one word', 'substituted', 'group of words', 'substitute for the given'],
        'Error Spotting': ['spotting error', 'contains an error', 'grammatical error', 'identify the segment'],
        'Active and Passive Voice': ['passive voice', 'active voice', 'passive form', 'active form'],
        'Direct and Indirect Speech': ['indirect speech', 'direct speech', 'reported speech', 'indirect form'],
        'Idioms and Phrases': ['idiom', 'phrase', 'underlined idiom', 'select the meaning of'],
        'Reading Comprehension': ['passage', 'reading comprehension', 'based on the passage', 'passage carefully'],
        'Cloze Test': ['blank', 'cloze test', 'fill in the blank', 'cloze passage'],
        'Sentence Improvement': ['improvement', 'substitute the underlined', 'no improvement', 'correct the sentence'],
        'Spelling': ['incorrectly spelt', 'correctly spelt', 'spelling error', 'spelt word']
      },
      'General Awareness': {
        'History': ['history', 'emperor', 'dynasty', 'battle of', 'mughal', 'sultan', 'freedom struggle', 'gandhi', 'independence', 'ancient', 'medieval', 'harappan', 'ashoka', 'akbar', 'sher shah', 'delhi sultanate', 'viceory', 'governor general'],
        'Geography': ['river', 'mountain', 'soil', 'climate', 'state borders', 'ocean', 'lake', 'agriculture', 'national park', 'latitude', 'longitude', 'monsoon', 'tributary', 'dam', 'biosphere reserve'],
        'Polity': ['constitution', 'article', 'president', 'parliament', 'amendment', 'fundamental rights', 'chief justice', 'governor', 'supreme court', 'high court', 'lok sabha', 'rajya sabha', 'panchayat'],
        'Economy': ['gdp', 'inflation', 'budget', 'rbi', 'fiscal', 'five-year plan', 'demand', 'supply', 'banking', 'revenue', 'deficit', 'macroeconomics', 'microeconomics'],
        'Biology': ['cell', 'hormone', 'vitamin', 'disease', 'blood', 'human body', 'plant', 'photosynthesis', 'bacteria', 'virus', 'digestive', 'nervous system', 'organism', 'mitochondria', 'protein'],
        'Chemistry': ['chemical', 'reaction', 'acid', 'base', 'metal', 'alloy', 'periodic table', 'formula of', 'atoms', 'molecules', 'valency', 'oxidation', 'reduction', 'compound'],
        'Physics': ['force', 'energy', 'motion', 'gravity', 'light', 'lens', 'electricity', 'resistance', 'sound', 'waves', 'newton', 'velocity', 'acceleration', 'wavelength', 'optics'],
        'Art and Culture': ['dance', 'festival', 'music', 'musical instrument', 'painting', 'temple architecture', 'classical dance', 'gharana', 'instrumentalist', 'folk dance'],
        'Sports': ['olympics', 'world cup', 'cricket', 'trophy', 'medal', 'sports', 'athlete', 'tennis', 'commonwealth', 'badminton', 'hockey'],
        'Current Affairs': ['current affairs', 'scheme', 'appointed', 'minister', 'recent', '2023', '2024', '2025', '2026', 'award', 'oscars', 'nobel prize', 'g20', 'summit']
      }
    };

    const subjectKeywords = keywords[subject];
    if (!subjectKeywords) return { topic: 'Uncategorized', confidence: 0 };

    let bestTopic = 'Uncategorized';
    let maxMatches = 0;

    for (const [topicName, list] of Object.entries(subjectKeywords)) {
      let count = 0;
      for (const kw of list) {
        if (textLower.includes(kw)) {
          count++;
        }
      }
      if (count > maxMatches) {
        maxMatches = count;
        bestTopic = topicName;
      }
    }

    if (maxMatches === 0) {
      return { topic: 'Uncategorized', confidence: 0 };
    }

    const confidence = Math.min(0.95, 0.5 + 0.1 * maxMatches);
    return { topic: bestTopic, confidence };
  }

  private detectDifficulty(text: string, subject: string): { difficulty: Question['difficulty']; confidence: number } {
    const textLower = text.toLowerCase();
    
    // Simple length and operation checks
    const charCount = text.length;
    const digitCount = (text.match(/\d/g) || []).length;
    const equationSymbols = (text.match(/[\+\-\*\/=\<\>≠≤≥√πθ²³]/g) || []).length;

    if (subject === 'Quantitative Aptitude') {
      if (charCount > 300 || equationSymbols > 6 || digitCount > 15) {
        return { difficulty: 'Hard', confidence: 0.75 };
      }
      if (charCount < 120 && equationSymbols < 2) {
        return { difficulty: 'Easy', confidence: 0.8 };
      }
      return { difficulty: 'Medium', confidence: 0.7 };
    }

    if (subject === 'Reasoning') {
      if (textLower.includes('blood relation') || textLower.includes('syllogism') || textLower.includes('interchanged')) {
        return { difficulty: 'Medium', confidence: 0.75 };
      }
      if (textLower.includes('mirror') || textLower.includes('dice') || textLower.includes('cube')) {
        return { difficulty: 'Easy', confidence: 0.8 };
      }
      if (charCount > 250) {
        return { difficulty: 'Hard', confidence: 0.7 };
      }
      return { difficulty: 'Medium', confidence: 0.65 };
    }

    if (subject === 'English Comprehension') {
      if (textLower.includes('passage') || textLower.includes('comprehension')) {
        return { difficulty: 'Hard', confidence: 0.8 };
      }
      if (textLower.includes('synonym') || textLower.includes('antonym') || textLower.includes('spelt')) {
        return { difficulty: 'Easy', confidence: 0.8 };
      }
      return { difficulty: 'Medium', confidence: 0.7 };
    }

    // General Awareness
    if (charCount < 80) {
      return { difficulty: 'Easy', confidence: 0.75 };
    }
    if (charCount > 200) {
      return { difficulty: 'Hard', confidence: 0.7 };
    }
    return { difficulty: 'Medium', confidence: 0.6 };
  }

  private detectFigure(questionText: string, options: Option[]): boolean {
    const keywords = [
      /\bfigure\b/i, /\bdiagram\b/i, /\bgraph\b/i, /\bchart\b/i,
      /\bmirror\s+image\b/i, /\bwater\s+image\b/i, /\bdice\b/i, /\bcube\b/i,
      /\bvenn\s+diagram\b/i, /\bpattern\b/i, /\bshown\s+below\b/i,
      /\bgiven\s+below\b/i, /\boption\s+figure\b/i, /\bseries\s+figure\b/i
    ];

    const fullText = (
      questionText + ' ' + options.map((o) => o.text).join(' ')
    ).toLowerCase();

    for (const regex of keywords) {
      if (regex.test(fullText)) {
        return true;
      }
    }
    return false;
  }

  private detectAndNormalizeFormulas(text: string): { hasUncertainFormulas: boolean; questionLatex: string | null } {
    // Normalization character mapping
    const replacements: Record<string, string> = {
      '√': '\\sqrt',
      '∛': '\\sqrt[3]',
      'π': '\\pi',
      'θ': '\\theta',
      '²': '^2',
      '³': '^3',
      '≤': '\\le',
      '≥': '\\ge',
      '≠': '\\ne'
    };

    let hasUncertainFormulas = false;
    let converted = text;
    let hasMathSymbols = false;

    for (const [sym, latex] of Object.entries(replacements)) {
      if (text.includes(sym)) {
        hasMathSymbols = true;
        converted = converted.replaceAll(sym, latex);
      }
    }

    // Check if we have common complex math components that might break OCR or need reviews
    const uncertainSymbols = ['/', '÷', '×', 'fraction', 'sum', 'integral', 'lim'];
    for (const symbol of uncertainSymbols) {
      if (text.includes(symbol)) {
        hasUncertainFormulas = true;
      }
    }

    return {
      hasUncertainFormulas: hasUncertainFormulas && hasMathSymbols,
      questionLatex: hasMathSymbols ? `$${converted}$` : null
    };
  }

  private verifyAndLabelQuestions(questions: Question[], explanationsMap: Map<number, string>) {
    // We check:
    // - question number exists (yes, we have full range 1 to 100)
    // - question text exists
    // - four options exist
    // - answer key entry exists
    // - correct option matches A/B/C/D
    // - explanation exists
    // - consistency checks between answer key and explanation text

    questions.forEach((q) => {
      const qNum = q.questionNumber;
      const explanation = q.explanation;
      const answerKey = q.correctOption;

      // 1. Missing data checks
      const hasQText = q.questionText.trim().length > 30; // standard placeholder is short
      const hasAnswerKey = answerKey !== '';
      const hasExplanation = explanation.trim().length > 0;
      
      const missingOptions = q.options.some((o) => o.text.trim() === '');
      
      if (!hasQText || !hasAnswerKey || !hasExplanation || missingOptions) {
        q.verificationStatus = 'missing_data' as any;
        return;
      }

      // 2. Mismatch checks
      // Search explanation for lines like "Option (2) is correct" or "Option B is correct" or "Hence, option (c) is correct"
      let explanationOption: string | null = null;
      
      const optionExtractors = [
        /option\s*\(?([1-4a-dA-D])\)?\s*is\s+(?:correct|the\s+correct|true)/i,
        /correct\s+option\s+is\s*\(?([1-4a-dA-D])\)?/i,
        /hence,\s+option\s*\(?([1-4a-dA-D])\)?/i,
        /sol\.\s*\(?([1-4a-dA-D])\)?/i
      ];

      for (const rx of optionExtractors) {
        const match = explanation.match(rx);
        if (match) {
          explanationOption = this.normalizeOptionLetter(match[1]);
          break;
        }
      }

      if (explanationOption && explanationOption !== answerKey) {
        q.verificationStatus = 'answer_mismatch';
      } else if (q.hasFigure) {
        q.verificationStatus = 'figure_required' as any;
      } else {
        q.verificationStatus = 'verified';
      }
    });
  }
}

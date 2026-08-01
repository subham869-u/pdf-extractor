import Dexie, { type Table } from 'dexie';

export interface PaperMetadata {
  id: string;
  name: string;
  exam: string;
  tier: string;
  year: number;
  shift: string;
  totalQuestions: number;
  marksPerQuestion: number;
  negativeMarks: number;
  durationMinutes: number;
}

export interface Option {
  id: 'A' | 'B' | 'C' | 'D';
  text: string;
  image: string | null;
}

export interface Question {
  id: number;
  questionNumber: number;
  subject: string;
  topic: string;
  topicConfidence: number;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  difficultyConfidence: number;
  questionText: string;
  questionLatex: string | null;
  questionImage: string | null;
  optionsImage: string | null;
  options: Option[];
  correctOption: 'A' | 'B' | 'C' | 'D' | '';
  explanation: string;
  explanationLatex: string | null;
  explanationImage: string | null;
  marks: number;
  negativeMarks: number;
  hasFigure: boolean;
  figureStatus: 'not_required' | 'needs_crop' | 'cropped';
  formulaStatus: 'valid' | 'needs_review';
  sourcePage: number;
  language: string;
  verificationStatus: 'verified' | 'answer_mismatch' | 'missing_answer' | 'missing_explanation' | 'missing_option' | 'extraction_uncertain' | 'figure_required';
}

export interface Paper {
  id: string; // Paper slug
  paper: PaperMetadata;
  questions: Question[];
  createdAt: number;
}

export interface CroppedImage {
  id: string; // [paperId]_[questionNumber]_[type] where type is 'question' | 'options' | 'option_A' | 'option_B' | 'option_C' | 'option_D' | 'explanation'
  paperId: string;
  questionNumber: number;
  type: 'question' | 'options' | 'option_A' | 'option_B' | 'option_C' | 'option_D' | 'explanation';
  blob: Blob;
  mimeType: string;
  createdAt: number;
}

export class SSPDFImporterDatabase extends Dexie {
  papers!: Table<Paper>;
  images!: Table<CroppedImage>;

  constructor() {
    super('SSPDFImporterDatabase');
    this.version(1).stores({
      papers: 'id, createdAt',
      images: 'id, paperId, [paperId+questionNumber], type'
    });
  }
}

export const db = new SSPDFImporterDatabase();

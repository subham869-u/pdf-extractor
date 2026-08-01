import { type PaperMetadata, type Question } from '../db';

export interface ParsedPaper {
  paper: PaperMetadata;
  questions: Question[];
}

export interface VerificationMessage {
  questionNumber: number;
  status: Question['verificationStatus'];
  message: string;
}

export interface VerificationReport {
  totalQuestions: number;
  verifiedCount: number;
  mismatchCount: number;
  missingDataCount: number;
  brokenFormulaCount: number;
  lowConfidenceCount: number;
  figureRequiredCount: number;
  messages: VerificationMessage[];
}

export interface SSCParser {
  name: string;
  id: string;
  detect(text: string): boolean;
  parse(text: string, pagesText: string[]): Promise<ParsedPaper>;
}

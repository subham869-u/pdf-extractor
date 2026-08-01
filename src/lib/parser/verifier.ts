import { type Question } from '../db';
import { type VerificationReport, type VerificationMessage } from './types';

export function verifyPaperQuestions(questions: Question[]): VerificationReport {
  const messages: VerificationMessage[] = [];
  
  let verifiedCount = 0;
  let mismatchCount = 0;
  let missingDataCount = 0;
  let brokenFormulaCount = 0;
  let lowConfidenceCount = 0;
  let figureRequiredCount = 0;

  questions.forEach((q) => {
    const qNum = q.questionNumber;
    const errors: string[] = [];

    // 1. Missing data checks
    if (!q.questionText || q.questionText.trim() === '' || q.questionText.includes('could not be parsed')) {
      errors.push('Question text is missing or placeholder');
    }

    const missingOpts = q.options.filter(o => !o.text || o.text.trim() === '');
    if (missingOpts.length > 0) {
      errors.push(`Missing option text for option(s): ${missingOpts.map(o => o.id).join(', ')}`);
    }

    if (!q.correctOption || (q.correctOption as string) === '') {
      errors.push('Correct option is missing');
    }

    if (!q.explanation || q.explanation.trim() === '') {
      errors.push('Detailed explanation is missing');
    }

    // Determine if it has missing data status
    if (errors.length > 0) {
      missingDataCount++;
      errors.forEach(err => {
        messages.push({
          questionNumber: qNum,
          status: 'missing_option', // Grouped under missing data status
          message: err
        });
      });
      q.verificationStatus = 'missing_option';
      return;
    }

    // 2. Answer key vs Explanation check
    // Search explanation text for references to options
    let explanationOption: string | null = null;
    const optionExtractors = [
      /option\s*\(?([1-4a-dA-D])\)?\s*is\s+(?:correct|the\s+correct|true)/i,
      /correct\s+option\s+is\s*\(?([1-4a-dA-D])\)?/i,
      /hence,\s+option\s*\(?([1-4a-dA-D])\)?/i,
      /sol\.\s*\(?([1-4a-dA-D])\)?/i
    ];

    for (const rx of optionExtractors) {
      const match = q.explanation.match(rx);
      if (match) {
        explanationOption = normalizeOptionLetter(match[1]);
        break;
      }
    }

    if (explanationOption && explanationOption !== q.correctOption) {
      mismatchCount++;
      const msg = `Answer key lists Option ${q.correctOption}, but explanation suggests Option ${explanationOption}`;
      messages.push({
        questionNumber: qNum,
        status: 'answer_mismatch',
        message: msg
      });
      q.verificationStatus = 'answer_mismatch';
      return;
    }

    // 3. Formula check
    if (q.formulaStatus === 'needs_review') {
      brokenFormulaCount++;
      messages.push({
        questionNumber: qNum,
        status: 'extraction_uncertain',
        message: 'Formula extraction is uncertain and requires verification'
      });
    }

    // 4. Low confidence topic check
    if (q.topicConfidence < 0.6 || q.topic === 'Uncategorized') {
      lowConfidenceCount++;
      messages.push({
        questionNumber: qNum,
        status: 'extraction_uncertain',
        message: `Low confidence topic detection: "${q.topic}" (Confidence: ${(q.topicConfidence * 100).toFixed(0)}%)`
      });
    }

    // 5. Figure crop checks
    if (q.hasFigure) {
      if (q.figureStatus === 'needs_crop') {
        figureRequiredCount++;
        messages.push({
          questionNumber: qNum,
          status: 'figure_required',
          message: 'Question requires manual figure cropping'
        });
        q.verificationStatus = 'figure_required';
        return;
      } else if (q.figureStatus === 'cropped') {
        // Handled as verified since crop is resolved
      }
    }

    // If we reached here without returning, the question is verified
    verifiedCount++;
    q.verificationStatus = 'verified';
  });

  return {
    totalQuestions: questions.length,
    verifiedCount,
    mismatchCount,
    missingDataCount,
    brokenFormulaCount,
    lowConfidenceCount,
    figureRequiredCount,
    messages
  };
}

function normalizeOptionLetter(val: string): 'A' | 'B' | 'C' | 'D' {
  const clean = val.toUpperCase().trim();
  if (clean === '1' || clean === 'A' || clean === 'a') return 'A';
  if (clean === '2' || clean === 'B' || clean === 'b') return 'B';
  if (clean === '3' || clean === 'C' || clean === 'c') return 'C';
  if (clean === '4' || clean === 'D' || clean === 'd') return 'D';
  return 'A';
}

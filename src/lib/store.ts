import { create } from 'zustand';
import { db, type Paper, type Question } from './db';

export type QueueType = 'crop' | 'mismatch' | 'formula' | 'missing' | 'low_confidence' | 'all';

interface StoreState {
  currentPaper: Paper | null;
  processingProgress: number;
  processingStatus: 'idle' | 'extracting_text' | 'parsing_questions' | 'parsing_answers' | 'parsing_explanations' | 'verifying' | 'done' | 'error';
  processingError: string | null;
  selectedQuestionId: number | null;
  activeQueue: QueueType;
  
  // Actions
  setCurrentPaper: (paper: Paper | null) => void;
  updateQuestion: (questionNumber: number, updater: Partial<Question>) => Promise<void>;
  setProcessing: (status: StoreState['processingStatus'], progress: number, error?: string | null) => void;
  setSelectedQuestionId: (id: number | null) => void;
  setActiveQueue: (queue: QueueType) => void;
  reloadPaperFromDB: (paperId: string) => Promise<void>;
}

export const useStore = create<StoreState>((set, get) => ({
  currentPaper: null,
  processingProgress: 0,
  processingStatus: 'idle',
  processingError: null,
  selectedQuestionId: null,
  activeQueue: 'all',

  setCurrentPaper: (paper) => set({ currentPaper: paper }),

  updateQuestion: async (questionNumber, updater) => {
    const { currentPaper } = get();
    if (!currentPaper) return;

    // Update locally in memory
    const updatedQuestions = currentPaper.questions.map((q) => {
      if (q.questionNumber === questionNumber) {
        return { ...q, ...updater };
      }
      return q;
    });

    const updatedPaper = {
      ...currentPaper,
      questions: updatedQuestions,
    };

    // Update in Zustand
    set({ currentPaper: updatedPaper });

    // Persist in Dexie
    await db.papers.put(updatedPaper);
  },

  setProcessing: (status, progress, error = null) => set({
    processingStatus: status,
    processingProgress: progress,
    processingError: error,
  }),

  setSelectedQuestionId: (id) => set({ selectedQuestionId: id }),

  setActiveQueue: (queue) => set({ activeQueue: queue }),

  reloadPaperFromDB: async (paperId) => {
    const paper = await db.papers.get(paperId);
    if (paper) {
      set({ currentPaper: paper });
    }
  },
}));

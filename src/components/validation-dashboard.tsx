'use client';

import React, { useMemo } from 'react';
import { useStore, type QueueType } from '../lib/store';
import { type Question } from '../lib/db';
import { verifyPaperQuestions } from '../lib/parser/verifier';
import { Card, CardContent } from './ui/card';
import { Button } from './ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from './ui/tabs';
import { CheckCircle2, AlertTriangle, HelpCircle, Image, FileJson, ListFilter, RefreshCw, PenSquare } from 'lucide-react';

interface ValidationDashboardProps {
  onStartCropper: (questionId: number) => void;
}

export function ValidationDashboard({ onStartCropper }: ValidationDashboardProps) {
  const { currentPaper, updateQuestion, activeQueue, setActiveQueue } = useStore();

  const questions = currentPaper?.questions || [];

  // Recalculate metrics on the fly
  const report = useMemo(() => {
    return verifyPaperQuestions(questions);
  }, [questions]);

  // Group questions by queue
  const queueData = useMemo(() => {
    const data = {
      crop: [] as Question[],
      mismatch: [] as Question[],
      formula: [] as Question[],
      missing: [] as Question[],
      low_confidence: [] as Question[],
      all: questions
    };

    questions.forEach((q) => {
      // 1. Figures to Crop queue
      if (q.hasFigure && q.figureStatus === 'needs_crop') {
        data.crop.push(q);
      }
      
      // 2. Answer mismatch queue
      if (q.verificationStatus === 'answer_mismatch') {
        data.mismatch.push(q);
      }

      // 3. Broken formula queue
      if (q.formulaStatus === 'needs_review') {
        data.formula.push(q);
      }

      // 4. Missing data queue
      const hasQText = q.questionText && q.questionText.trim().length > 30;
      const hasAnswerKey = q.correctOption !== '';
      const hasExplanation = q.explanation && q.explanation.trim().length > 0;
      const hasMissingOption = q.options.some(o => !o.text || o.text.trim() === '');
      if (!hasQText || !hasAnswerKey || !hasExplanation || hasMissingOption) {
        data.missing.push(q);
      }

      // 5. Low confidence topics
      if (q.topic === 'Uncategorized' || q.topicConfidence < 0.6) {
        data.low_confidence.push(q);
      }
    });

    return data;
  }, [questions]);

  const handleResolveMismatch = async (qNum: number, correctOption: 'A' | 'B' | 'C' | 'D') => {
    await updateQuestion(qNum, {
      correctOption,
      verificationStatus: 'verified'
    });
  };

  const handleFixFormula = async (qNum: number, questionLatex: string, explanationLatex: string) => {
    await updateQuestion(qNum, {
      questionLatex: questionLatex || null,
      explanationLatex: explanationLatex || null,
      formulaStatus: 'valid'
    });
  };

  const handleSaveTopic = async (qNum: number, subject: string, topic: string) => {
    await updateQuestion(qNum, {
      subject,
      topic,
      topicConfidence: 1.0
    });
  };

  const handleFixMissing = async (qNum: number, fields: Partial<Question>) => {
    await updateQuestion(qNum, fields);
  };

  // List of SSC topics for dropdowns
  const sscTopics: Record<string, string[]> = {
    'Reasoning': [
      'Analogy', 'Coding-Decoding', 'Blood Relation', 'Mirror Image', 'Dice',
      'Figure Series', 'Syllogism', 'Number Series', 'Letter Series',
      'Mathematical Operations', 'Direction Sense', 'Triangle Counting', 'Other'
    ],
    'Quantitative Aptitude': [
      'Percentage', 'Profit and Loss', 'Ratio and Proportion', 'Time and Work',
      'Pipes and Cisterns', 'Geometry', 'Trigonometry', 'Algebra', 'Mensuration',
      'Average', 'Simple Interest', 'Compound Interest', 'Data Interpretation', 'Other'
    ],
    'English Comprehension': [
      'Synonym', 'Antonym', 'One Word Substitution', 'Error Spotting',
      'Active and Passive Voice', 'Direct and Indirect Speech', 'Idioms and Phrases',
      'Reading Comprehension', 'Cloze Test', 'Sentence Improvement', 'Spelling', 'Other'
    ],
    'General Awareness': [
      'History', 'Geography', 'Polity', 'Economy', 'Biology', 'Chemistry',
      'Physics', 'Art and Culture', 'Sports', 'Current Affairs', 'Other'
    ]
  };

  return (
    <div className="space-y-6">
      {/* 1. Metric Stats Banner */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <Card className="bg-zinc-900 border-zinc-850">
          <CardContent className="p-4 flex flex-col justify-between">
            <span className="text-xs text-zinc-400 font-semibold uppercase">Total Questions</span>
            <span className="text-3xl font-extrabold text-zinc-100 mt-2">{report.totalQuestions}</span>
          </CardContent>
        </Card>
        <Card className="bg-emerald-950/20 border-emerald-900/30">
          <CardContent className="p-4 flex flex-col justify-between">
            <span className="text-xs text-emerald-400 font-semibold uppercase flex items-center space-x-1">
              <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
              <span>Verified</span>
            </span>
            <span className="text-3xl font-extrabold text-emerald-300 mt-2">{report.verifiedCount}</span>
          </CardContent>
        </Card>
        <Card className="bg-amber-950/20 border-amber-900/30">
          <CardContent className="p-4 flex flex-col justify-between">
            <span className="text-xs text-amber-400 font-semibold uppercase flex items-center space-x-1">
              <Image className="w-3.5 h-3.5 mr-1" />
              <span>Needs Figure Crop</span>
            </span>
            <span className="text-3xl font-extrabold text-amber-300 mt-2">{queueData.crop.length}</span>
          </CardContent>
        </Card>
        <Card className="bg-rose-950/20 border-rose-900/30">
          <CardContent className="p-4 flex flex-col justify-between">
            <span className="text-xs text-rose-400 font-semibold uppercase flex items-center space-x-1">
              <AlertTriangle className="w-3.5 h-3.5 mr-1" />
              <span>Mismatches</span>
            </span>
            <span className="text-3xl font-extrabold text-rose-300 mt-2">{report.mismatchCount}</span>
          </CardContent>
        </Card>
        <Card className="bg-blue-950/20 border-blue-900/30">
          <CardContent className="p-4 flex flex-col justify-between">
            <span className="text-xs text-blue-400 font-semibold uppercase flex items-center space-x-1">
              <HelpCircle className="w-3.5 h-3.5 mr-1" />
              <span>Missing Data</span>
            </span>
            <span className="text-3xl font-extrabold text-blue-300 mt-2">{report.missingDataCount}</span>
          </CardContent>
        </Card>
        <Card className="bg-violet-950/20 border-violet-900/30">
          <CardContent className="p-4 flex flex-col justify-between">
            <span className="text-xs text-violet-400 font-semibold uppercase flex items-center space-x-1">
              <PenSquare className="w-3.5 h-3.5 mr-1" />
              <span>Formula Review</span>
            </span>
            <span className="text-3xl font-extrabold text-violet-300 mt-2">{report.brokenFormulaCount}</span>
          </CardContent>
        </Card>
      </div>

      {/* 2. Interactive Queues Container */}
      <Tabs defaultValue="crop" value={activeQueue} onValueChange={(val) => setActiveQueue(val as QueueType)}>
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3 flex-wrap gap-2">
          <TabsList className="bg-zinc-900 border-zinc-800">
            <TabsTrigger value="crop" className="relative">
              <span>Figures to Crop</span>
              {queueData.crop.length > 0 && (
                <span className="absolute -top-1 -right-1 bg-amber-500 text-zinc-950 text-[10px] px-1.5 py-0.5 rounded-full font-extrabold scale-90">
                  {queueData.crop.length}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="mismatch" className="relative">
              <span>Answer Mismatches</span>
              {queueData.mismatch.length > 0 && (
                <span className="absolute -top-1 -right-1 bg-rose-500 text-white text-[10px] px-1.5 py-0.5 rounded-full font-extrabold scale-90">
                  {queueData.mismatch.length}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="formula" className="relative">
              <span>Broken Formulas</span>
              {queueData.formula.length > 0 && (
                <span className="absolute -top-1 -right-1 bg-violet-500 text-white text-[10px] px-1.5 py-0.5 rounded-full font-extrabold scale-90">
                  {queueData.formula.length}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="missing" className="relative">
              <span>Missing Data</span>
              {queueData.missing.length > 0 && (
                <span className="absolute -top-1 -right-1 bg-blue-500 text-white text-[10px] px-1.5 py-0.5 rounded-full font-extrabold scale-90">
                  {queueData.missing.length}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="low_confidence" className="relative">
              <span>Low-Confidence Topics</span>
              {queueData.low_confidence.length > 0 && (
                <span className="absolute -top-1 -right-1 bg-zinc-600 text-white text-[10px] px-1.5 py-0.5 rounded-full font-extrabold scale-90">
                  {queueData.low_confidence.length}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="all">
              <span>All Questions</span>
            </TabsTrigger>
          </TabsList>

          <span className="text-xs text-zinc-400 font-semibold flex items-center space-x-1 bg-zinc-900 border border-zinc-800 px-3 py-1.5 rounded-lg">
            <ListFilter className="w-3.5 h-3.5 text-zinc-500" />
            <span>Showing: {queueData[activeQueue].length} items</span>
          </span>
        </div>

        {/* Queues Content */}

        {/* 1. Figures to Crop Queue */}
        <TabsContent value="crop">
          {queueData.crop.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-12 text-center bg-zinc-900/35 border border-zinc-800 rounded-xl">
              <CheckCircle2 className="w-10 h-10 text-emerald-400 mb-3" />
              <h3 className="text-zinc-100 font-bold text-base">Figure Crops Complete</h3>
              <p className="text-xs text-zinc-500 max-w-sm mt-1">No questions are currently flagged for cropping.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-4">
              {queueData.crop.map((q) => (
                <Card key={q.id} className="bg-zinc-900 border-zinc-850 hover:border-zinc-700 transition duration-200">
                  <CardContent className="p-4 flex flex-col justify-between h-full space-y-4">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                          Q. {q.questionNumber}
                        </span>
                        <span className="text-[10px] text-zinc-500">Source Page: {q.sourcePage}</span>
                      </div>
                      <p className="text-sm text-zinc-200 line-clamp-3 mt-2 font-medium">
                        {q.questionText}
                      </p>
                    </div>
                    <Button
                      onClick={() => onStartCropper(q.id)}
                      className="bg-amber-600 hover:bg-amber-500 text-zinc-950 font-bold text-xs w-full py-2"
                    >
                      <Image className="w-3.5 h-3.5 mr-1.5" />
                      Start Cropping
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* 2. Answer Mismatches Queue */}
        <TabsContent value="mismatch">
          {queueData.mismatch.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-12 text-center bg-zinc-900/35 border border-zinc-800 rounded-xl">
              <CheckCircle2 className="w-10 h-10 text-emerald-400 mb-3" />
              <h3 className="text-zinc-100 font-bold text-base">No Answer Mismatches</h3>
              <p className="text-xs text-zinc-500 max-w-sm mt-1">All extracted explanation references align with the Answer Key.</p>
            </div>
          ) : (
            <div className="space-y-4 mt-4">
              {queueData.mismatch.map((q) => (
                <Card key={q.id} className="bg-zinc-900 border-zinc-850 p-5">
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                    <div className="space-y-2 flex-1">
                      <div className="flex items-center space-x-2">
                        <span className="text-xs font-bold text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded border border-rose-500/20">
                          Question {q.questionNumber}
                        </span>
                        <span className="text-xs text-zinc-400 font-semibold">{q.subject}</span>
                      </div>
                      <p className="text-sm text-zinc-200 font-medium">{q.questionText}</p>
                      <div className="bg-zinc-950/60 p-3 rounded-lg border border-zinc-850 text-xs text-zinc-400 space-y-2">
                        <div className="flex items-center space-x-2">
                          <span className="font-bold text-rose-300">Answer Key:</span>
                          <span className="bg-zinc-900 px-2 py-0.5 rounded text-zinc-200">Option {q.correctOption}</span>
                        </div>
                        <div>
                          <span className="font-bold text-zinc-300 block mb-1">Explanation text:</span>
                          <span className="italic block leading-relaxed">"... {q.explanation} ..."</span>
                        </div>
                      </div>
                    </div>

                    <div className="bg-zinc-950 p-4 rounded-xl border border-zinc-850 flex flex-col space-y-3 min-w-[200px]">
                      <span className="text-xs text-zinc-400 font-bold uppercase tracking-wider block">Resolve Answer</span>
                      <div className="grid grid-cols-2 gap-2">
                        {(['A', 'B', 'C', 'D'] as const).map((opt) => (
                          <Button
                            key={opt}
                            onClick={() => handleResolveMismatch(q.id, opt)}
                            variant={q.correctOption === opt ? 'default' : 'outline'}
                            className={`text-xs py-1.5 ${q.correctOption === opt ? 'bg-indigo-600 hover:bg-indigo-500 text-white' : 'border-zinc-800 text-zinc-300'}`}
                          >
                            Option {opt}
                          </Button>
                        ))}
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* 3. Broken Formulas Queue */}
        <TabsContent value="formula">
          {queueData.formula.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-12 text-center bg-zinc-900/35 border border-zinc-800 rounded-xl">
              <CheckCircle2 className="w-10 h-10 text-emerald-400 mb-3" />
              <h3 className="text-zinc-100 font-bold text-base">No Broken Formulas</h3>
              <p className="text-xs text-zinc-500 max-w-sm mt-1">All mathematical expressions have been successfully validated.</p>
            </div>
          ) : (
            <div className="space-y-4 mt-4">
              {queueData.formula.map((q) => (
                <Card key={q.id} className="bg-zinc-900 border-zinc-850 p-5">
                  <div className="space-y-4">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-bold text-violet-400 bg-violet-500/10 px-2 py-0.5 rounded border border-violet-500/20">
                        Question {q.questionNumber}
                      </span>
                      <span className="text-xs text-zinc-400 font-semibold">{q.subject}</span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <span className="text-xs font-bold text-zinc-400 block mb-1">Question Body</span>
                        <p className="text-xs bg-zinc-950 p-3 rounded-lg border border-zinc-850 text-zinc-300 font-medium whitespace-pre-wrap">
                          {q.questionText}
                        </p>
                      </div>
                      <div>
                        <span className="text-xs font-bold text-zinc-400 block mb-1">Explanation Body</span>
                        <p className="text-xs bg-zinc-950 p-3 rounded-lg border border-zinc-850 text-zinc-300 line-clamp-4 leading-relaxed">
                          {q.explanation}
                        </p>
                      </div>
                    </div>

                    {/* Editor Form */}
                    <div className="bg-zinc-950/60 p-4 rounded-xl border border-zinc-850 grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs font-bold text-zinc-400 block mb-1">Question Latex (Optional)</label>
                        <input
                          type="text"
                          defaultValue={q.questionLatex || ''}
                          id={`q-latex-${q.id}`}
                          placeholder="e.g. $x^2 + y^2 = 25$"
                          className="bg-zinc-950 border border-zinc-850 rounded-lg px-3 py-2 w-full text-xs text-zinc-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-zinc-400 block mb-1">Explanation Latex (Optional)</label>
                        <input
                          type="text"
                          defaultValue={q.explanationLatex || ''}
                          id={`e-latex-${q.id}`}
                          placeholder="e.g. $\\sqrt{x}$ is defined"
                          className="bg-zinc-950 border border-zinc-850 rounded-lg px-3 py-2 w-full text-xs text-zinc-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        />
                      </div>
                      <div className="md:col-span-2 flex justify-end">
                        <Button
                          onClick={() => {
                            const qL = (document.getElementById(`q-latex-${q.id}`) as HTMLInputElement)?.value;
                            const eL = (document.getElementById(`e-latex-${q.id}`) as HTMLInputElement)?.value;
                            handleFixFormula(q.id, qL, eL);
                          }}
                          className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs px-4"
                        >
                          Mark Valid & Save Latex
                        </Button>
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* 4. Missing Data Queue */}
        <TabsContent value="missing">
          {queueData.missing.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-12 text-center bg-zinc-900/35 border border-zinc-800 rounded-xl">
              <CheckCircle2 className="w-10 h-10 text-emerald-400 mb-3" />
              <h3 className="text-zinc-100 font-bold text-base">No Missing Data</h3>
              <p className="text-xs text-zinc-500 max-w-sm mt-1">All questions contain valid text, options, answers, and solutions.</p>
            </div>
          ) : (
            <div className="space-y-4 mt-4">
              {queueData.missing.map((q) => (
                <Card key={q.id} className="bg-zinc-900 border-zinc-850 p-5">
                  <div className="space-y-4">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-bold text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded border border-blue-500/20">
                        Question {q.questionNumber}
                      </span>
                      <span className="text-xs text-zinc-400 font-semibold">{q.subject}</span>
                    </div>

                    <div className="bg-zinc-950/60 p-4 rounded-xl border border-zinc-850 grid grid-cols-1 gap-4">
                      <div>
                        <label className="text-xs font-bold text-zinc-400 block mb-1">Question Text</label>
                        <textarea
                          id={`missing-text-${q.id}`}
                          defaultValue={q.questionText}
                          rows={3}
                          className="bg-zinc-950 border border-zinc-850 rounded-lg px-3 py-2 w-full text-xs text-zinc-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 resize-y"
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {q.options.map((opt) => (
                          <div key={opt.id}>
                            <label className="text-xs font-bold text-zinc-400 block mb-1">Option {opt.id}</label>
                            <input
                              type="text"
                              id={`missing-opt-${opt.id}-${q.id}`}
                              defaultValue={opt.text}
                              className="bg-zinc-950 border border-zinc-850 rounded-lg px-3 py-2 w-full text-xs text-zinc-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                            />
                          </div>
                        ))}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="text-xs font-bold text-zinc-400 block mb-1">Correct Answer (A/B/C/D)</label>
                          <input
                            type="text"
                            id={`missing-ans-${q.id}`}
                            defaultValue={q.correctOption}
                            maxLength={1}
                            placeholder="e.g. A"
                            className="bg-zinc-950 border border-zinc-850 rounded-lg px-3 py-2 w-20 text-xs text-center font-bold text-zinc-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-xs font-bold text-zinc-400 block mb-1">Explanation</label>
                        <textarea
                          id={`missing-expl-${q.id}`}
                          defaultValue={q.explanation}
                          rows={4}
                          className="bg-zinc-950 border border-zinc-850 rounded-lg px-3 py-2 w-full text-xs text-zinc-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 resize-y"
                        />
                      </div>

                      <div className="flex justify-end pt-2">
                        <Button
                          onClick={() => {
                            const text = (document.getElementById(`missing-text-${q.id}`) as HTMLTextAreaElement)?.value;
                            const correctOption = (document.getElementById(`missing-ans-${q.id}`) as HTMLInputElement)?.value.toUpperCase() as any;
                            const explanation = (document.getElementById(`missing-expl-${q.id}`) as HTMLTextAreaElement)?.value;
                            const optA = (document.getElementById(`missing-opt-A-${q.id}`) as HTMLInputElement)?.value;
                            const optB = (document.getElementById(`missing-opt-B-${q.id}`) as HTMLInputElement)?.value;
                            const optC = (document.getElementById(`missing-opt-C-${q.id}`) as HTMLInputElement)?.value;
                            const optD = (document.getElementById(`missing-opt-D-${q.id}`) as HTMLInputElement)?.value;
                            
                            handleFixMissing(q.id, {
                              questionText: text,
                              correctOption,
                              explanation,
                              options: [
                                { id: 'A', text: optA, image: q.options[0]?.image || null },
                                { id: 'B', text: optB, image: q.options[1]?.image || null },
                                { id: 'C', text: optC, image: q.options[2]?.image || null },
                                { id: 'D', text: optD, image: q.options[3]?.image || null }
                              ]
                            });
                          }}
                          className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs px-4"
                        >
                          Save Question Details
                        </Button>
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* 5. Low-Confidence Topics Queue */}
        <TabsContent value="low_confidence">
          {queueData.low_confidence.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-12 text-center bg-zinc-900/35 border border-zinc-800 rounded-xl">
              <CheckCircle2 className="w-10 h-10 text-emerald-400 mb-3" />
              <h3 className="text-zinc-100 font-bold text-base">All Topics Categorized</h3>
              <p className="text-xs text-zinc-500 max-w-sm mt-1">Every question has received high-confidence subject and topic mappings.</p>
            </div>
          ) : (
            <div className="space-y-4 mt-4">
              {queueData.low_confidence.map((q) => (
                <Card key={q.id} className="bg-zinc-900 border-zinc-850 p-5">
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
                    <div className="space-y-2 flex-1">
                      <div className="flex items-center space-x-2">
                        <span className="text-xs font-bold text-zinc-400 bg-zinc-850 px-2 py-0.5 rounded border border-zinc-850">
                          Question {q.questionNumber}
                        </span>
                        <span className="text-xs text-zinc-500">Confidence: {(q.topicConfidence * 100).toFixed(0)}%</span>
                      </div>
                      <p className="text-sm text-zinc-200 font-medium">{q.questionText}</p>
                      <div className="bg-zinc-950 p-2.5 rounded border border-zinc-850 inline-block text-[11px] text-zinc-400">
                        Current categorization: <strong className="text-indigo-400 font-bold">{q.subject} &rarr; {q.topic}</strong>
                      </div>
                    </div>

                    <div className="bg-zinc-950 p-4 rounded-xl border border-zinc-850 flex flex-col space-y-3 min-w-[260px]">
                      <span className="text-xs text-zinc-400 font-bold uppercase tracking-wider block">Re-classify Topic</span>
                      <div className="space-y-2">
                        <div>
                          <label className="text-[10px] font-bold text-zinc-500 block mb-1">Subject</label>
                          <select
                            id={`subject-select-${q.id}`}
                            defaultValue={q.subject}
                            onChange={(e) => {
                              const sub = e.target.value;
                              const selectTopic = document.getElementById(`topic-select-${q.id}`) as HTMLSelectElement;
                              if (selectTopic) {
                                selectTopic.innerHTML = '';
                                sscTopics[sub].forEach(t => {
                                  const opt = document.createElement('option');
                                  opt.value = t;
                                  opt.text = t;
                                  selectTopic.appendChild(opt);
                                });
                              }
                            }}
                            className="bg-zinc-900 border border-zinc-800 rounded px-2.5 py-1.5 w-full text-xs text-zinc-200 focus:outline-none"
                          >
                            {Object.keys(sscTopics).map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="text-[10px] font-bold text-zinc-500 block mb-1">Topic</label>
                          <select
                            id={`topic-select-${q.id}`}
                            defaultValue={q.topic}
                            className="bg-zinc-900 border border-zinc-800 rounded px-2.5 py-1.5 w-full text-xs text-zinc-200 focus:outline-none"
                          >
                            {sscTopics[q.subject]?.map((t) => (
                              <option key={t} value={t}>{t}</option>
                            )) || <option value="Other">Other</option>}
                          </select>
                        </div>

                        <Button
                          onClick={() => {
                            const sub = (document.getElementById(`subject-select-${q.id}`) as HTMLSelectElement).value;
                            const top = (document.getElementById(`topic-select-${q.id}`) as HTMLSelectElement).value;
                            handleSaveTopic(q.id, sub, top);
                          }}
                          className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs w-full mt-2"
                        >
                          Save Mapping
                        </Button>
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* 6. All Questions List Queue */}
        <TabsContent value="all">
          <div className="bg-zinc-900/60 border border-zinc-850 rounded-xl overflow-hidden mt-4">
            <div className="max-h-[500px] overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-zinc-950 border-b border-zinc-800 text-zinc-400 font-bold uppercase tracking-wider">
                    <th className="p-3.5 pl-6">Q#</th>
                    <th className="p-3.5">Subject</th>
                    <th className="p-3.5">Topic</th>
                    <th className="p-3.5">Difficulty</th>
                    <th className="p-3.5">Answer</th>
                    <th className="p-3.5">Has Figure?</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5 pr-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-850">
                  {questions.map((q) => (
                    <tr key={q.id} className="hover:bg-zinc-900/40 text-zinc-300">
                      <td className="p-3.5 pl-6 font-bold text-zinc-100">{q.questionNumber}</td>
                      <td className="p-3.5 font-semibold text-indigo-400">{q.subject}</td>
                      <td className="p-3.5">{q.topic}</td>
                      <td className="p-3.5">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          q.difficulty === 'Easy' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/25' :
                          q.difficulty === 'Hard' ? 'bg-rose-500/10 text-rose-400 border border-rose-500/25' :
                          'bg-zinc-800 text-zinc-400 border border-zinc-700/50'
                        }`}>
                          {q.difficulty}
                        </span>
                      </td>
                      <td className="p-3.5 font-bold text-zinc-200">Option {q.correctOption || '-'}</td>
                      <td className="p-3.5 text-zinc-400">
                        {q.hasFigure ? (
                          <span className="text-amber-400 font-bold">Yes ({q.figureStatus})</span>
                        ) : 'No'}
                      </td>
                      <td className="p-3.5">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          q.verificationStatus === 'verified' ? 'bg-emerald-500/10 text-emerald-400' :
                          q.verificationStatus === 'answer_mismatch' ? 'bg-rose-500/10 text-rose-400' :
                          'bg-zinc-800 text-zinc-400'
                        }`}>
                          {q.verificationStatus}
                        </span>
                      </td>
                      <td className="p-3.5 pr-6 text-right">
                        <div className="flex items-center justify-end space-x-2">
                          {q.hasFigure && q.figureStatus === 'needs_crop' && (
                            <Button
                              onClick={() => onStartCropper(q.id)}
                              size="sm"
                              className="bg-amber-600 hover:bg-amber-500 text-zinc-950 font-bold text-[10px] px-2.5 h-7"
                            >
                              Crop
                            </Button>
                          )}
                          <Button
                            onClick={() => {
                              // Expand details or trigger view
                              setActiveQueue('missing');
                              setTimeout(() => {
                                const cardEl = document.getElementById(`missing-text-${q.id}`);
                                if (cardEl) {
                                  cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                  cardEl.focus();
                                }
                              }, 150);
                            }}
                            variant="outline"
                            size="sm"
                            className="border-zinc-800 text-zinc-350 hover:bg-zinc-850 text-[10px] px-2.5 h-7"
                          >
                            Edit
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

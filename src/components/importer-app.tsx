'use client';

import React, { useState, useEffect } from 'react';
import { useStore } from '../lib/store';
import { db, type Paper, type PaperMetadata } from '../lib/db';
import { extractTextFromPDF } from '../lib/parser/pdf-extractor';
import { OswaalSolvedPaperParser } from '../lib/parser/oswaal-parser';
import { verifyPaperQuestions } from '../lib/parser/verifier';
import { exportPaperZip } from '../lib/exporter';
import { ValidationDashboard } from './validation-dashboard';
import { FigureCropper } from './figure-cropper';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from './ui/card';
import { Button } from './ui/button';
import { FileUp, BookOpen, Clock, AlertCircle, FileText, CheckCircle2, ChevronRight, History } from 'lucide-react';
import * as pdfjs from 'pdfjs-dist';

export function ImporterApp() {
  const {
    currentPaper,
    processingProgress,
    processingStatus,
    processingError,
    setCurrentPaper,
    setProcessing,
    setSelectedQuestionId
  } = useStore();

  const [pdfDocument, setPdfDocument] = useState<any>(null);
  const [isCropperOpen, setIsCropperOpen] = useState(false);
  const [historyPapers, setHistoryPapers] = useState<Paper[]>([]);

  // Metadata form states
  const [examName, setExamName] = useState('SSC CGL');
  const [tier, setTier] = useState('Tier 1');
  const [year, setYear] = useState(2024);
  const [shift, setShift] = useState('Shift 1');
  const [paperName, setPaperName] = useState('SSC CGL Tier 1 2024 Shift 1');
  const [paperSlug, setPaperSlug] = useState('2024_shift1');
  const [duration, setDuration] = useState(60);
  const [marksPerQuestion, setMarksPerQuestion] = useState(2);
  const [negativeMarks, setNegativeMarks] = useState(0.5);

  // Auto-generate name and slug when related fields change
  useEffect(() => {
    const formattedShift = shift.replace(/\s+/g, '').toLowerCase();
    const cleanShift = formattedShift.match(/\d+/)?.[0] || '1';
    
    setPaperName(`${examName} ${tier} ${year} ${shift}`);
    setPaperSlug(`${year}_shift${cleanShift}`);
  }, [examName, tier, year, shift]);

  // Load history from DB
  const loadHistory = async () => {
    const list = await db.papers.orderBy('createdAt').reverse().toArray();
    setHistoryPapers(list);
  };

  useEffect(() => {
    loadHistory();
  }, [currentPaper]);

  // Handle PDF file upload and processing
  const handleProcessPDF = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const file = formData.get('pdf-file') as File;
    if (!file) return;

    setProcessing('extracting_text', 0);
    setPdfDocument(null);
    
    try {
      const arrayBuffer = await file.arrayBuffer();
      
      // Load document proxy for cropping renderer
      const loadingTask = pdfjs.getDocument({ data: new Uint8Array(arrayBuffer) });
      const docProxy = await loadingTask.promise;
      setPdfDocument(docProxy);

      // Extract text content
      const extraction = await extractTextFromPDF(arrayBuffer, (p) => {
        setProcessing('extracting_text', Math.round(p * 0.8)); // 80% weight for raw extraction
      });

      setProcessing('parsing_questions', 85);
      const oswaalParser = new OswaalSolvedPaperParser();
      
      // Parse questions, key, solutions
      const parsed = await oswaalParser.parse(extraction.fullText, extraction.pages.map(p => p.text));
      
      // Overwrite with metadata values filled by user
      const finalMetadata: PaperMetadata = {
        id: `ssc_${examName.toLowerCase().replace(/\s+/g, '_')}_${tier.toLowerCase().replace(/\s+/g, '_')}_${paperSlug}`,
        name: paperName,
        exam: examName,
        tier: tier,
        year: Number(year),
        shift: shift,
        totalQuestions: 100,
        marksPerQuestion: Number(marksPerQuestion),
        negativeMarks: Number(negativeMarks),
        durationMinutes: Number(duration)
      };

      // Set metadata on all parsed questions
      const updatedQuestions = parsed.questions.map(q => ({
        ...q,
        marks: finalMetadata.marksPerQuestion,
        negativeMarks: finalMetadata.negativeMarks
      }));

      const finalPaper: Paper = {
        id: finalMetadata.id,
        paper: finalMetadata,
        questions: updatedQuestions,
        createdAt: Date.now()
      };

      // Store in Dexie & Zustand
      await db.papers.put(finalPaper);
      setCurrentPaper(finalPaper);
      setProcessing('done', 100);
      loadHistory();
    } catch (err: any) {
      console.error(err);
      setProcessing('error', 0, err.message || 'An unknown error occurred during PDF ingestion');
    }
  };

  const handleSelectHistory = async (paper: Paper) => {
    setCurrentPaper(paper);
    setProcessing('done', 100);
    
    // Check if we need to load or prompt a PDF file for cropping
    setPdfDocument(null);
    setIsCropperOpen(false);
  };

  const handleUploadForExisting = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const arrayBuffer = await file.arrayBuffer();
      const loadingTask = pdfjs.getDocument({ data: new Uint8Array(arrayBuffer) });
      const docProxy = await loadingTask.promise;
      setPdfDocument(docProxy);
    } catch (err) {
      console.error('Failed to load PDF worker for existing paper:', err);
    }
  };

  const handleExport = async () => {
    if (!currentPaper) return;
    await exportPaperZip(currentPaper);
  };

  return (
    <div className="flex-1 flex flex-col w-full max-w-7xl mx-auto px-4 py-8 space-y-8">
      {/* Header Banner */}
      <header className="flex flex-col md:flex-row md:items-center justify-between border-b border-zinc-800 pb-6 gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-zinc-100 via-indigo-200 to-indigo-400 bg-clip-text text-transparent">
            SSC PDF Importer
          </h1>
          <p className="text-sm text-zinc-400 mt-1 max-w-2xl">
            Upload solved PDF papers to automatically extract question layouts, answer keys, solutions, and categorize topics. Manual task is restricted to cropping figures.
          </p>
        </div>

        {currentPaper && (
          <div className="flex items-center space-x-3">
            <Button
              onClick={() => setCurrentPaper(null)}
              variant="outline"
              className="text-xs border-zinc-800 hover:bg-zinc-900"
            >
              Upload Another Paper
            </Button>
            <Button
              onClick={handleExport}
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-lg shadow-indigo-600/10"
            >
              Export JSON + ZIP Package
            </Button>
          </div>
        )}
      </header>

      {/* Main Container splits based on app state */}
      {!currentPaper && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Block: Ingestion & Paper Details form */}
          <div className="lg:col-span-8 space-y-6">
            <Card className="bg-zinc-900/40 border-zinc-800">
              <CardHeader>
                <CardTitle className="text-zinc-100 flex items-center space-x-2">
                  <FileText className="w-5 h-5 text-indigo-400" />
                  <span>Configure Paper & Upload</span>
                </CardTitle>
                <CardDescription>
                  Enter paper specifications and select the solved Oswaal PDF to begin parsing.
                </CardDescription>
              </CardHeader>

              <CardContent>
                <form onSubmit={handleProcessPDF} className="space-y-6">
                  {/* Metadata Input Fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div>
                      <label className="text-xs font-bold text-zinc-400 block mb-1">Exam Name</label>
                      <input
                        type="text"
                        value={examName}
                        onChange={(e) => setExamName(e.target.value)}
                        className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 w-full text-xs text-zinc-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-zinc-400 block mb-1">Tier</label>
                      <input
                        type="text"
                        value={tier}
                        onChange={(e) => setTier(e.target.value)}
                        className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 w-full text-xs text-zinc-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-zinc-400 block mb-1">Year</label>
                      <input
                        type="number"
                        value={year}
                        onChange={(e) => setYear(Number(e.target.value))}
                        className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 w-full text-xs text-zinc-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-zinc-400 block mb-1">Shift</label>
                      <input
                        type="text"
                        value={shift}
                        onChange={(e) => setShift(e.target.value)}
                        placeholder="e.g. Shift 1"
                        className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 w-full text-xs text-zinc-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-zinc-400 block mb-1">Duration (minutes)</label>
                      <input
                        type="number"
                        value={duration}
                        onChange={(e) => setDuration(Number(e.target.value))}
                        className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 w-full text-xs text-zinc-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-zinc-400 block mb-1">Marks per Question</label>
                      <input
                        type="number"
                        step="0.5"
                        value={marksPerQuestion}
                        onChange={(e) => setMarksPerQuestion(Number(e.target.value))}
                        className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 w-full text-xs text-zinc-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-zinc-400 block mb-1">Negative Marks</label>
                      <input
                        type="number"
                        step="0.05"
                        value={negativeMarks}
                        onChange={(e) => setNegativeMarks(Number(e.target.value))}
                        className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 w-full text-xs text-zinc-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        required
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-xs font-bold text-zinc-400 block mb-1">Paper Name</label>
                      <input
                        type="text"
                        value={paperName}
                        onChange={(e) => setPaperName(e.target.value)}
                        className="bg-zinc-950 border border-zinc-850 rounded-lg px-3 py-2 w-full text-xs text-zinc-450 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-zinc-400 block mb-1">Paper Slug</label>
                      <input
                        type="text"
                        value={paperSlug}
                        onChange={(e) => setPaperSlug(e.target.value)}
                        className="bg-zinc-950 border border-zinc-850 rounded-lg px-3 py-2 w-full text-xs text-zinc-450 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        required
                      />
                    </div>
                  </div>

                  {/* PDF Upload File Area */}
                  <div className="border-2 border-dashed border-zinc-800 hover:border-zinc-700 transition rounded-xl p-8 flex flex-col items-center justify-center bg-zinc-950/45 cursor-pointer relative group">
                    <input
                      type="file"
                      name="pdf-file"
                      accept=".pdf"
                      className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                      required
                    />
                    <FileUp className="w-10 h-10 text-indigo-400 group-hover:scale-105 transition mb-3" />
                    <span className="text-sm font-semibold text-zinc-350">Choose Solved SSC PDF File</span>
                    <span className="text-xs text-zinc-550 mt-1">Oswaal solved-paper format preferred</span>
                  </div>

                  {/* Submit Button & Ingestion Status */}
                  <div className="flex items-center justify-between border-t border-zinc-850 pt-4 flex-wrap gap-4">
                    <div className="flex items-center space-x-2 text-xs text-zinc-400">
                      <span className="font-semibold text-indigo-400">Parser Template:</span>
                      <span className="bg-indigo-950/20 px-2 py-0.5 rounded border border-indigo-900/35">OswaalSolvedPaperParser</span>
                    </div>
                    
                    <Button
                      type="submit"
                      disabled={processingStatus !== 'idle' && processingStatus !== 'done' && processingStatus !== 'error'}
                      className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs"
                    >
                      Ingest & Extract Paper
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

            {/* In-progress banner */}
            {processingStatus !== 'idle' && processingStatus !== 'done' && processingStatus !== 'error' && (
              <Card className="bg-zinc-900 border-zinc-800 animate-pulse">
                <CardContent className="p-6 flex flex-col space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-indigo-400 font-bold uppercase flex items-center">
                      <Clock className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                      <span>{processingStatus.replace('_', ' ')}</span>
                    </span>
                    <span className="text-xs font-bold text-zinc-300">{processingProgress}%</span>
                  </div>
                  <div className="w-full bg-zinc-950 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-indigo-500 h-full rounded-full transition-all duration-300"
                      style={{ width: `${processingProgress}%` }}
                    ></div>
                  </div>
                  <p className="text-xs text-zinc-500 italic">
                    Reading lines, analyzing columns, matching questions with solutions...
                  </p>
                </CardContent>
              </Card>
            )}

            {processingStatus === 'error' && (
              <Card className="bg-rose-950/10 border-rose-900/30">
                <CardContent className="p-6 flex items-start space-x-3">
                  <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-sm font-bold text-rose-300">Extraction Error</h4>
                    <p className="text-xs text-rose-400 mt-1 leading-relaxed">{processingError}</p>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Right Block: Past Ingestions (History) */}
          <div className="lg:col-span-4 space-y-6">
            <Card className="bg-zinc-900/40 border-zinc-800">
              <CardHeader className="pb-4">
                <CardTitle className="text-zinc-100 flex items-center space-x-2 text-base">
                  <History className="w-4 h-4 text-zinc-400" />
                  <span>Ingestion History</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  Reload previously parsed documents to resume cropping or export.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-3">
                {historyPapers.length === 0 ? (
                  <div className="text-zinc-650 text-xs text-center py-6">
                    No papers imported yet
                  </div>
                ) : (
                  historyPapers.map((paper) => (
                    <div
                      key={paper.id}
                      onClick={() => handleSelectHistory(paper)}
                      className="group flex items-center justify-between p-3 rounded-lg bg-zinc-950/60 border border-zinc-850 hover:border-zinc-700 hover:bg-zinc-900/25 transition cursor-pointer"
                    >
                      <div className="space-y-1">
                        <span className="text-xs font-bold text-zinc-200 block truncate max-w-[200px]">
                          {paper.paper.name}
                        </span>
                        <span className="text-[10px] text-indigo-400 block font-medium">
                          {paper.paper.year} &bull; {paper.paper.shift}
                        </span>
                      </div>
                      <ChevronRight className="w-4 h-4 text-zinc-500 group-hover:translate-x-0.5 transition" />
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* Editor & Crop Dashboard view */}
      {currentPaper && (
        <div className="space-y-6">
          {/* Paper Info Bar */}
          <div className="bg-zinc-900/35 border border-zinc-800 rounded-xl p-4 flex flex-wrap gap-4 items-center justify-between">
            <div className="flex items-center space-x-4">
              <div className="bg-indigo-600/10 border border-indigo-500/20 p-2.5 rounded-lg">
                <BookOpen className="w-5 h-5 text-indigo-400" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-zinc-200">{currentPaper.paper.name}</h3>
                <span className="text-xs text-zinc-500">
                  {currentPaper.paper.exam} &bull; {currentPaper.paper.tier} &bull; {currentPaper.paper.year}
                </span>
              </div>
            </div>

            {/* Check if PDF is ready or needs upload for cropping */}
            {!pdfDocument ? (
              <div className="flex items-center space-x-3 bg-zinc-950 p-2.5 rounded-lg border border-zinc-850">
                <span className="text-xs text-zinc-400">PDF not loaded for cropping:</span>
                <Button variant="outline" className="text-[10px] py-1 h-auto border-zinc-800 bg-zinc-900 relative">
                  <span>Load PDF</span>
                  <input
                    type="file"
                    accept=".pdf"
                    onChange={handleUploadForExisting}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                  />
                </Button>
              </div>
            ) : (
              <div className="flex items-center space-x-2 text-emerald-400 text-xs font-semibold bg-emerald-500/5 border border-emerald-500/10 px-3 py-1.5 rounded-lg">
                <CheckCircle2 className="w-4 h-4" />
                <span>PDF Loaded (Worker Active)</span>
              </div>
            )}
          </div>

          {/* Interactive Figure Cropper view (Overlay or inline block) */}
          {isCropperOpen && pdfDocument && (
            <div className="bg-zinc-950 p-4 border border-zinc-800 rounded-2xl shadow-2xl relative z-10">
              <FigureCropper
                pdfDocument={pdfDocument}
                onClose={() => {
                  setIsCropperOpen(false);
                  loadHistory(); // Reload to pick up updates
                }}
              />
            </div>
          )}

          {/* Dashboard containing reporting metrics & queues */}
          {!isCropperOpen && (
            <ValidationDashboard
              onStartCropper={(qId) => {
                setSelectedQuestionId(qId);
                if (!pdfDocument) {
                  alert('Please load the PDF file in the Paper Info Bar first to allow interactive cropping.');
                  return;
                }
                setIsCropperOpen(true);
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}

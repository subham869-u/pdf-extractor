'use client';

import React, { useState, useEffect } from 'react';
import Cropper from 'react-easy-crop';
import { db, type Question } from '../lib/db';
import { useStore } from '../lib/store';
import { renderPageToDataUrl, getCroppedImageBlob, type CropAreaPixels } from '../lib/crop-canvas';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { ChevronLeft, ChevronRight, Check, Image as ImageIcon, Sparkles, AlertCircle } from 'lucide-react';

interface FigureCropperProps {
  pdfDocument: any; // PDFDocumentProxy from pdfjs
  onClose?: () => void;
}

type CropType = 'question' | 'options' | 'option_A' | 'option_B' | 'option_C' | 'option_D' | 'explanation';

export function FigureCropper({ pdfDocument, onClose }: FigureCropperProps) {
  const { currentPaper, selectedQuestionId, updateQuestion, setSelectedQuestionId } = useStore();
  
  // Find queue questions
  const queueQuestions = currentPaper?.questions.filter(q => q.hasFigure && q.figureStatus === 'needs_crop') || [];
  
  // Get active question
  const activeQuestion = currentPaper?.questions.find(q => q.id === selectedQuestionId) || queueQuestions[0];
  const qNum = activeQuestion?.questionNumber;

  const [cropType, setCropType] = useState<CropType>('question');
  const [pageNumber, setPageNumber] = useState<number>(activeQuestion?.sourcePage || 1);
  const [pageImage, setPageImage] = useState<string | null>(null);
  const [loadingPage, setLoadingPage] = useState<boolean>(false);
  const [pdfPageObj, setPdfPageObj] = useState<any>(null);

  // Cropper states
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<CropAreaPixels | null>(null);
  const [cropPreviewUrl, setCropPreviewUrl] = useState<string | null>(null);

  // Sync page number when question changes
  useEffect(() => {
    if (activeQuestion) {
      setPageNumber(activeQuestion.sourcePage);
      setSelectedQuestionId(activeQuestion.id);
    }
  }, [activeQuestion, setSelectedQuestionId]);

  // Load PDF page and render as image data URL
  useEffect(() => {
    if (!pdfDocument || !pageNumber) return;

    let isMounted = true;
    const loadPage = async () => {
      setLoadingPage(true);
      try {
        const page = await pdfDocument.getPage(pageNumber);
        if (!isMounted) return;
        setPdfPageObj(page);

        // Render page at 1.5x scale for cropping view
        const dataUrl = await renderPageToDataUrl(page, 1.5);
        if (!isMounted) return;
        setPageImage(dataUrl);
      } catch (err) {
        console.error('Error loading PDF page:', err);
      } finally {
        if (isMounted) setLoadingPage(false);
      }
    };

    loadPage();
    return () => {
      isMounted = false;
    };
  }, [pdfDocument, pageNumber]);

  // Generate crop preview whenever crop completes
  const onCropComplete = async (croppedArea: any, pixels: CropAreaPixels) => {
    setCroppedAreaPixels(pixels);
  };

  // Generate a live preview when croppedAreaPixels or pageImage changes
  useEffect(() => {
    if (!pageImage || !croppedAreaPixels) return;

    const img = new Image();
    img.src = pageImage;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = croppedAreaPixels.width;
      canvas.height = croppedAreaPixels.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(
          img,
          croppedAreaPixels.x,
          croppedAreaPixels.y,
          croppedAreaPixels.width,
          croppedAreaPixels.height,
          0,
          0,
          croppedAreaPixels.width,
          croppedAreaPixels.height
        );
        setCropPreviewUrl(canvas.toDataURL('image/png'));
      }
    };
  }, [pageImage, croppedAreaPixels]);

  if (!activeQuestion) {
    return (
      <div className="flex flex-col items-center justify-center p-8 bg-zinc-900 border border-zinc-800 rounded-2xl text-center">
        <Sparkles className="w-12 h-12 text-indigo-400 mb-4 animate-pulse" />
        <h3 className="text-xl font-bold text-zinc-100 mb-2">No Figures Left to Crop</h3>
        <p className="text-sm text-zinc-400 max-w-md">
          All questions flagged with figures are completed! You can close this screen and export your package.
        </p>
        <Button onClick={onClose} className="mt-4 bg-indigo-600 hover:bg-indigo-500 text-white">
          Back to Dashboard
        </Button>
      </div>
    );
  }

  const handleSaveCrop = async () => {
    if (!pdfPageObj || !croppedAreaPixels || !currentPaper) return;

    try {
      // Find the image wrapper dimensions of the cropper container
      // Since react-easy-crop scales the image, we need to pass the container width/height
      const imgElements = document.getElementsByClassName('react-easy-crop_Image');
      if (imgElements.length === 0) return;
      const img = imgElements[0] as HTMLImageElement;
      const displayWidth = img.clientWidth;
      const displayHeight = img.clientHeight;

      // Extract high resolution crop Blob
      const blob = await getCroppedImageBlob(pdfPageObj, croppedAreaPixels, displayWidth, displayHeight);

      // Generate filename based on question number and type
      const paperSlug = currentPaper.paper.shift ? currentPaper.paper.id.split('_').slice(3).join('_') : currentPaper.id;
      const qStr = `q${String(qNum).padStart(3, '0')}`;
      
      let filename = '';
      let jsonPath = '';
      let updateFields: Partial<Question> = {};

      if (cropType === 'question') {
        filename = `${qStr}.png`;
        jsonPath = `question_images/${currentPaper.paper.year}_shift${currentPaper.paper.shift.match(/\d+/)?.[0] || '1'}/${filename}`;
        updateFields = { questionImage: jsonPath };
      } else if (cropType === 'options') {
        filename = `${qStr}_options.png`;
        jsonPath = `question_images/${currentPaper.paper.year}_shift${currentPaper.paper.shift.match(/\d+/)?.[0] || '1'}/${filename}`;
        updateFields = { optionsImage: jsonPath };
      } else {
        const optionId = cropType.split('_')[1]; // A, B, C, D
        filename = `${qStr}_${optionId.toLowerCase()}.png`;
        jsonPath = `question_images/${currentPaper.paper.year}_shift${currentPaper.paper.shift.match(/\d+/)?.[0] || '1'}/${filename}`;
        
        // Update specific option item
        const updatedOptions = activeQuestion.options.map(opt => {
          if (opt.id === optionId) {
            return { ...opt, image: jsonPath };
          }
          return opt;
        });
        updateFields = { options: updatedOptions };
      }

      // Save to IndexedDB (images table)
      const imageId = `${currentPaper.id}_${qNum}_${cropType}`;
      await db.images.put({
        id: imageId,
        paperId: currentPaper.id,
        questionNumber: qNum,
        type: cropType,
        blob: blob,
        mimeType: 'image/png',
        createdAt: Date.now()
      });

      // Update question figure state
      // If we finished cropping the primary figure, set as cropped
      const hasQImageNow = cropType === 'question' || activeQuestion.questionImage !== null;
      
      const newFields = {
        ...updateFields,
        figureStatus: hasQImageNow ? 'cropped' : 'needs_crop' as any
      };

      await updateQuestion(qNum, newFields);

      // Move to next question or select next type
      handleNext();
    } catch (err) {
      console.error('Failed to crop and save:', err);
    }
  };

  const handleMarkNotRequired = async () => {
    await updateQuestion(qNum, {
      hasFigure: false,
      figureStatus: 'not_required'
    });
    handleNext();
  };

  const handleSkip = () => {
    handleNext();
  };

  const handleNext = () => {
    const currentIndex = queueQuestions.findIndex(q => q.id === activeQuestion.id);
    if (currentIndex !== -1 && currentIndex < queueQuestions.length - 1) {
      setSelectedQuestionId(queueQuestions[currentIndex + 1].id);
    } else if (queueQuestions.length > 1) {
      // Wrap around
      setSelectedQuestionId(queueQuestions[0].id);
    } else {
      // Trigger update to check list
      setSelectedQuestionId(null);
    }
  };

  const handlePrev = () => {
    const currentIndex = queueQuestions.findIndex(q => q.id === activeQuestion.id);
    if (currentIndex > 0) {
      setSelectedQuestionId(queueQuestions[currentIndex - 1].id);
    } else if (queueQuestions.length > 0) {
      setSelectedQuestionId(queueQuestions[queueQuestions.length - 1].id);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 bg-zinc-950 p-6 rounded-2xl border border-zinc-800 text-zinc-100 max-w-7xl mx-auto">
      {/* Left panel: Info & Type selection */}
      <div className="lg:col-span-4 flex flex-col space-y-4">
        <div className="flex items-center justify-between border-b border-zinc-850 pb-3">
          <div className="flex items-center space-x-2">
            <span className="bg-amber-500/10 text-amber-400 font-semibold px-2.5 py-1 rounded-md text-xs border border-amber-500/25">
              Crop Queue
            </span>
            <span className="text-zinc-400 text-xs">
              {queueQuestions.findIndex(q => q.id === activeQuestion.id) + 1} of {queueQuestions.length} remaining
            </span>
          </div>
          <Button onClick={onClose} variant="ghost" className="text-zinc-400 hover:text-zinc-200 text-xs py-1 h-auto">
            Close Cropper
          </Button>
        </div>

        <div>
          <h2 className="text-lg font-bold text-zinc-100">Question {qNum}</h2>
          <p className="text-xs text-zinc-400 mt-1 uppercase font-semibold text-indigo-400">
            {activeQuestion.subject} — {activeQuestion.topic}
          </p>
        </div>

        <Card className="bg-zinc-900 border-zinc-800 p-4 flex-1 overflow-y-auto max-h-[300px]">
          <p className="text-sm text-zinc-200 whitespace-pre-wrap leading-relaxed">
            {activeQuestion.questionText}
          </p>
          {activeQuestion.options.some(o => o.text !== '') && (
            <div className="mt-4 space-y-2">
              {activeQuestion.options.map((opt) => (
                <div key={opt.id} className="text-xs text-zinc-400 flex items-start space-x-2">
                  <span className="font-bold text-zinc-300">({opt.id})</span>
                  <span>{opt.text || <span className="italic text-zinc-650">[Visual Option]</span>}</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Selection of Crop Type */}
        <div className="space-y-2">
          <label className="text-xs font-bold text-zinc-400 uppercase tracking-wider">Crop Target</label>
          <div className="grid grid-cols-2 gap-2">
            <Button
              onClick={() => setCropType('question')}
              variant={cropType === 'question' ? 'default' : 'outline'}
              className={`text-xs justify-start space-x-2 ${cropType === 'question' ? 'bg-indigo-600 hover:bg-indigo-500 text-white' : 'border-zinc-800 text-zinc-300 hover:bg-zinc-850'}`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Question Figure</span>
            </Button>
            <Button
              onClick={() => setCropType('options')}
              variant={cropType === 'options' ? 'default' : 'outline'}
              className={`text-xs justify-start space-x-2 ${cropType === 'options' ? 'bg-indigo-600 hover:bg-indigo-500 text-white' : 'border-zinc-800 text-zinc-300 hover:bg-zinc-850'}`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Options Block</span>
            </Button>
            {(['A', 'B', 'C', 'D'] as const).map((opt) => (
              <Button
                key={opt}
                onClick={() => setCropType(`option_${opt}` as CropType)}
                variant={cropType === `option_${opt}` ? 'default' : 'outline'}
                className={`text-xs justify-start space-x-2 ${cropType === `option_${opt}` ? 'bg-indigo-600 hover:bg-indigo-500 text-white' : 'border-zinc-800 text-zinc-300 hover:bg-zinc-850'}`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Option {opt}</span>
              </Button>
            ))}
          </div>
        </div>

        {/* Crop preview box */}
        <div className="space-y-2">
          <label className="text-xs font-bold text-zinc-400 uppercase tracking-wider">Live Preview</label>
          <div className="aspect-[4/3] bg-zinc-900 border border-zinc-800 rounded-lg flex items-center justify-center overflow-hidden relative">
            {cropPreviewUrl ? (
              <img src={cropPreviewUrl} alt="Crop Preview" className="max-w-full max-h-full object-contain" />
            ) : (
              <div className="text-zinc-600 text-xs flex flex-col items-center">
                <ImageIcon className="w-8 h-8 mb-2" />
                <span>Select crop region</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right panel: High-res PDF viewer & Crop interface */}
      <div className="lg:col-span-8 flex flex-col space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-zinc-900 p-3 rounded-lg border border-zinc-800">
          {/* Page controls */}
          <div className="flex items-center space-x-2">
            <span className="text-xs text-zinc-400">PDF Page:</span>
            <input
              type="number"
              min={1}
              max={pdfDocument?.numPages || 100}
              value={pageNumber}
              onChange={(e) => setPageNumber(parseInt(e.target.value, 10) || 1)}
              className="bg-zinc-950 border border-zinc-800 rounded px-2 py-1 w-16 text-xs text-center font-bold text-zinc-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
            <span className="text-xs text-zinc-500">of {pdfDocument?.numPages || 100}</span>
          </div>

          {/* Zoom guide */}
          <div className="flex items-center space-x-4">
            <div className="flex items-center space-x-2">
              <span className="text-xs text-zinc-400">Zoom:</span>
              <input
                type="range"
                min={1}
                max={3}
                step={0.1}
                value={zoom}
                onChange={(e) => setZoom(parseFloat(e.target.value))}
                className="w-24 accent-indigo-500 h-1 bg-zinc-800 rounded-lg appearance-none cursor-pointer"
              />
              <span className="text-xs text-zinc-400 font-semibold">{zoom.toFixed(1)}x</span>
            </div>
            <span className="text-xs text-zinc-500 italic hidden sm:inline">
              Drag image to pan, drag box corners to crop
            </span>
          </div>
        </div>

        {/* Cropper Container */}
        <div className="relative aspect-[16/10] bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden min-h-[350px]">
          {loadingPage ? (
            <div className="absolute inset-0 flex items-center justify-center bg-zinc-900/80 z-20">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-400"></div>
            </div>
          ) : pageImage ? (
            <Cropper
              image={pageImage}
              crop={crop}
              zoom={zoom}
              aspect={undefined}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={onCropComplete}
              showGrid={false}
              cropSize={{ width: 180, height: 120 }}
              style={{
                containerStyle: { background: '#18181b' },
                cropAreaStyle: { border: '2px solid #6366f1', boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.65)' }
              }}
            />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-zinc-650 text-sm">
              <AlertCircle className="w-8 h-8 mb-2" />
              <span>Could not load PDF page</span>
            </div>
          )}
        </div>

        {/* Navigation / Action bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-zinc-850 pt-4">
          <div className="flex items-center space-x-2">
            <Button
              onClick={handlePrev}
              variant="outline"
              size="icon"
              className="border-zinc-800 hover:bg-zinc-850 text-zinc-300"
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <Button
              onClick={handleNext}
              variant="outline"
              size="icon"
              className="border-zinc-800 hover:bg-zinc-850 text-zinc-300"
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
            <Button onClick={handleSkip} variant="outline" className="text-xs border-zinc-800 text-zinc-400 hover:bg-zinc-850">
              Skip Question
            </Button>
          </div>

          <div className="flex items-center space-x-2">
            <Button
              onClick={handleMarkNotRequired}
              variant="outline"
              className="text-xs border-zinc-800 text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
            >
              Not a Figure Question
            </Button>
            <Button
              onClick={handleSaveCrop}
              disabled={loadingPage || !cropPreviewUrl}
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs px-4"
            >
              <Check className="w-3.5 h-3.5 mr-1.5" />
              Save Crop ({cropType === 'question' ? 'Q Figure' : cropType})
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

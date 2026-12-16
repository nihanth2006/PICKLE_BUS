import React, { useMemo, useRef, useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter, useSegments } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, Shadows, StatusTone, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { useAppStore } from '@/store/useAppStore';
import { supabase } from '@/lib/supabase';
import { NotebookDigitizationRecord, NotebookExtractedEntry } from '@/types';
import {
  computeNotebookSummary,
  downloadNotebookExcelFile,
  roundAmount,
} from '@/services/notebookExcelService';
import { classifyNonJsonOcrResponse } from '@/services/notebookOcrParser';
import {
  entryRequiresManualReview,
  NotebookPdfPageResult,
} from '@/services/newNotebookPdfRules';
import { inspectNotebookPdf, InspectedNotebookPdf } from '@/services/newPdfPageProcessor';
import {
  createNotebookPdfSession,
  processNotebookPdfPages,
  syncNotebookPdfSessionProgress,
} from '@/services/newNotebookPdfService';
import { NewNotebookPdfUpload } from '@/components/manufacturer/newNotebookPdfUpload';
import { translateStatus, useTranslation } from '@/lib/i18n';

const SAMPLE_LEDGER_ASSET = '/assets/aistudio/Handwritten_Pickle_Sales_Register_de547fc2.png';
const SAMPLE_LEDGER_FILENAME = 'Handwritten_Pickle_Sales_Register.png';
const MAX_FILE_BYTES = 10 * 1024 * 1024;

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read file contents.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(blob);
  });
}

function getConfidenceTone(confidence: NotebookExtractedEntry['confidence']): StatusTone {
  if (confidence === 'High') return 'green';
  if (confidence === 'Medium') return 'amber';
  return 'red';
}

export default function NotebookDigitizationScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const segments = useSegments();
  const isInsideTabs = (segments as string[]).includes('(tabs)');
  const showToast = useAppStore((s) => s.showToast);
  const customerUser = useAppStore((s) => s.customerUser);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);
  const digitizedNotebooks = useAppStore((s) => s.digitizedNotebooks);
  const saveDigitizedNotebookRecord = useAppStore((s) => s.saveDigitizedNotebookRecord);
  const updateNotebookApprovalStatus = useAppStore((s) => s.updateNotebookApprovalStatus);

  const [previewUri, setPreviewUri] = useState<string>(SAMPLE_LEDGER_ASSET);
  const [base64Data, setBase64Data] = useState<string>('');
  const [mimeType, setMimeType] = useState<string>('image/png');
  const [fileName, setFileName] = useState<string>(SAMPLE_LEDGER_FILENAME);
  const [hasCustomUpload, setHasCustomUpload] = useState(false);

  const [processingAI, setProcessingAI] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [isExtracted, setIsExtracted] = useState(false);

  const [registerTitle, setRegisterTitle] = useState('Pickle Sales Register');
  const [detectedColumns, setDetectedColumns] = useState<string[]>([]);
  const [reportedTotalQty, setReportedTotalQty] = useState('');
  const [reportedTotalSales, setReportedTotalSales] = useState('');
  const [ocrNotes, setOcrNotes] = useState('');
  const [entries, setEntries] = useState<NotebookExtractedEntry[]>([]);
  const [isSaved, setIsSaved] = useState(false);

  // Multi-Page PDF state (reuses existing entries, review table, and Excel export)
  const [selectedPdf, setSelectedPdf] = useState<InspectedNotebookPdf | null>(null);
  const [pdfPages, setPdfPages] = useState<NotebookPdfPageResult[]>([]);
  const [pdfProcessing, setPdfProcessing] = useState(false);
  const [pdfHasProcessedOnce, setPdfHasProcessedOnce] = useState(false);
  const [pdfSessionId, setPdfSessionId] = useState<string | null>(null);
  const [pdfStoragePath, setPdfStoragePath] = useState<string | null>(null);
  const [pdfDuplicateCount, setPdfDuplicateCount] = useState(0);
  const [pageFilter, setPageFilter] = useState<'all' | 'review' | 'duplicates' | number>('all');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  const summary = useMemo(() => computeNotebookSummary(entries), [entries]);
  const reviewCount = useMemo(
    () => entries.filter((item) => entryRequiresManualReview(item)).length,
    [entries]
  );
  const duplicateRowsCount = useMemo(
    () => entries.filter((item) => item.extractionStatus === 'Duplicate Flagged').length,
    [entries]
  );
  const availableSourcePages = useMemo(() => {
    const nums = new Set<number>();
    for (const e of entries) {
      if (e.sourcePageNumber != null) nums.add(e.sourcePageNumber);
    }
    return Array.from(nums).sort((a, b) => a - b);
  }, [entries]);
  const visibleEntries = useMemo(() => {
    if (pageFilter === 'all') return entries;
    if (pageFilter === 'review') return entries.filter((e) => entryRequiresManualReview(e));
    if (pageFilter === 'duplicates') {
      return entries.filter((e) => e.extractionStatus === 'Duplicate Flagged');
    }
    return entries.filter((e) => e.sourcePageNumber === pageFilter);
  }, [entries, pageFilter]);

  const actorDisplayName =
    manufacturerProfile?.companyName ||
    customerUser?.fullName ||
    customerUser?.email ||
    'Manufacturer';

  const avatarInitials = (actorDisplayName || 'PP')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'PP';

  const clearPdfState = () => {
    setSelectedPdf(null);
    setPdfPages([]);
    setPdfProcessing(false);
    setPdfHasProcessedOnce(false);
    setPdfSessionId(null);
    setPdfStoragePath(null);
    setPdfDuplicateCount(0);
    setPageFilter('all');
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    // Route PDF files automatically to the multi-page PDF inspector
    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      await handlePdfFileObject(file);
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setOcrError('Selected image exceeds 10 MB. Please upload a smaller image.');
      return;
    }

    const normalizedType =
      file.type === 'image/jpg' ? 'image/jpeg' : file.type || 'image/jpeg';

    try {
      clearPdfState();
      const dataUrl = await readBlobAsDataUrl(file);
      setBase64Data(dataUrl);
      setMimeType(normalizedType);
      setFileName(file.name);
      setPreviewUri(dataUrl);
      setHasCustomUpload(true);
      setOcrError(null);
      setIsExtracted(false);
      setIsSaved(false);
      showToast(`${t('manufacturer.notebookOcr.runAiOcr')}: ${file.name}`);
    } catch (err: any) {
      setOcrError(err?.message || t('manufacturer.notebookOcr.ocrFailed'));
    }
  };

  const handlePdfFileObject = async (file: File) => {
    setOcrError(null);
    try {
      const arrayBuf = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuf);
      const inspected = await inspectNotebookPdf(bytes, file.name, file.type);
      if (!inspected.ok || !inspected.pdf) {
        setOcrError(inspected.error || 'Invalid or unreadable PDF file.');
        return;
      }

      setSelectedPdf(inspected.pdf);
      setPdfPages(
        Array.from({ length: inspected.pdf.pageCount }, (_, i) => ({
          pageNumber: i + 1,
          status: 'pending' as const,
          extractedCount: 0,
          reviewCount: 0,
          entries: [],
        }))
      );
      setPdfHasProcessedOnce(false);
      setPdfSessionId(null);
      setPdfStoragePath(null);
      setPdfDuplicateCount(0);
      setPageFilter('all');

      setBase64Data('');
      setMimeType('application/pdf');
      setFileName(file.name);
      setPreviewUri('');
      setHasCustomUpload(true);
      setIsExtracted(false);
      setIsSaved(false);
      setEntries([]);
      showToast(
        `Loaded PDF "${file.name}" (${inspected.pdf.pageCount} ${inspected.pdf.pageCount === 1 ? 'page' : 'pages'}).`
      );
    } catch (err: any) {
      setOcrError(err?.message || 'Unable to inspect selected PDF document.');
    }
  };

  const handlePdfInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    await handlePdfFileObject(file);
  };

  const handleProcessSelectedPdf = async (specificPages?: number[]) => {
    if (!selectedPdf || pdfProcessing) return;
    setOcrError(null);
    setPdfProcessing(true);
    setIsSaved(false);

    try {
      let activeSessionId = pdfSessionId;
      if (!activeSessionId) {
        const sessionInfo = await createNotebookPdfSession(selectedPdf);
        activeSessionId = sessionInfo.sessionId;
        setPdfSessionId(sessionInfo.sessionId);
        setPdfStoragePath(sessionInfo.storagePath);
      }

      const isRetry = Boolean(specificPages && specificPages.length > 0);
      const result = await processNotebookPdfPages({
        pdf: selectedPdf,
        existingPages: isRetry ? pdfPages : undefined,
        pageNumbersToProcess: specificPages,
        sessionId: activeSessionId || undefined,
        onProgress: (nextPages, combined) => {
          setPdfPages(nextPages);
          setEntries(combined.entries);
          setRegisterTitle(combined.registerTitle);
          setDetectedColumns(combined.detectedColumns);
          setReportedTotalQty(combined.reportedTotalQty);
          setReportedTotalSales(combined.reportedTotalSales);
          setOcrNotes(combined.notes);
          setPdfDuplicateCount(combined.duplicateFlaggedCount);
          if (combined.entries.length > 0) {
            setIsExtracted(true);
          }
        },
      });

      setPdfPages(result.pages);
      setPdfHasProcessedOnce(true);
      setEntries(result.combined.entries);
      setRegisterTitle(result.combined.registerTitle);
      setDetectedColumns(result.combined.detectedColumns);
      setReportedTotalQty(result.combined.reportedTotalQty);
      setReportedTotalSales(result.combined.reportedTotalSales);
      setOcrNotes(result.combined.notes);
      setPdfDuplicateCount(result.combined.duplicateFlaggedCount);
      setIsExtracted(true);

      if (result.combined.entries.length === 0 && result.combined.failedPages === 0) {
        setOcrError('No handwritten ledger rows were detected across the PDF pages.');
      } else if (result.combined.failedPages > 0) {
        showToast(
          `Processed ${result.combined.completedPages} of ${result.combined.totalPages} pages (${result.combined.entries.length} records). You can retry failed pages.`
        );
      } else {
        showToast(
          `PDF processing completed: ${result.combined.entries.length} records from ${result.combined.totalPages} pages.`
        );
      }
    } catch (err: any) {
      setOcrError(err?.message || 'PDF processing failed. Please try again.');
    } finally {
      setPdfProcessing(false);
    }
  };

  const handleRetryFailedPdfPages = async () => {
    const failedNums = pdfPages
      .filter((p) => p.status === 'failed')
      .map((p) => p.pageNumber);
    if (failedNums.length === 0) return;
    await handleProcessSelectedPdf(failedNums);
  };

  const handleLoadSampleLedger = () => {
    clearPdfState();
    setPreviewUri(SAMPLE_LEDGER_ASSET);
    setBase64Data('');
    setMimeType('image/png');
    setFileName(SAMPLE_LEDGER_FILENAME);
    setHasCustomUpload(false);
    setOcrError(null);
    setIsExtracted(false);
    setIsSaved(false);
    showToast(SAMPLE_LEDGER_FILENAME);
  };

  const handleRunAiOcr = async () => {
    setOcrError(null);
    setProcessingAI(true);
    setIsSaved(false);

    try {
      let payloadBase64 = base64Data;
      let payloadMime = mimeType;

      if (!payloadBase64) {
        if (!previewUri) {
          throw new Error(t('manufacturer.notebookOcr.noImageSelected'));
        }
        const assetRes = await fetch(previewUri, { cache: 'no-store' });
        if (!assetRes.ok) {
          throw new Error(t('manufacturer.notebookOcr.ocrFailed'));
        }
        const blob = await assetRes.blob();
        if (!blob.type.startsWith('image/') && blob.type !== 'application/pdf') {
          throw new Error(t('manufacturer.notebookOcr.ocrFailed'));
        }
        payloadMime = blob.type || mimeType || 'image/png';
        payloadBase64 = await readBlobAsDataUrl(blob);
        setBase64Data(payloadBase64);
        setMimeType(payloadMime);
      }

      let bearerToken = '';
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        bearerToken = data?.session?.access_token ?? '';
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };
      if (bearerToken) {
        headers.Authorization = `Bearer ${bearerToken}`;
      }

      const requestBody = JSON.stringify({
        base64Data: payloadBase64,
        mimeType: payloadMime,
        fileName,
      });

      let response: Response | null = null;
      let rawBody = '';
      let data: any = null;

      for (let attempt = 0; attempt < 2; attempt++) {
        response = await fetch('/api/manufacturer/tools/notebook-ocr', {
          method: 'POST',
          headers,
          cache: 'no-store',
          body: requestBody,
        });

        rawBody = await response.text();
        try {
          data = rawBody ? JSON.parse(rawBody) : null;
          break;
        } catch {
          const isWarmup =
            rawBody.toLowerCase().includes('starting server') ||
            rawBody.toLowerCase().includes('warmup');
          if (isWarmup && attempt === 0) {
            await new Promise((resolve) => setTimeout(resolve, 1500));
            continue;
          }
          throw new Error(classifyNonJsonOcrResponse(rawBody, response.status));
        }
      }

      if (!response) {
        throw new Error(t('manufacturer.notebookOcr.ocrFailed'));
      }

      if (!response.ok || !data?.ok) {
        throw new Error(
          data?.error || t('manufacturer.notebookOcr.ocrFailed')
        );
      }

      const extractedRows: NotebookExtractedEntry[] = Array.isArray(data.entries)
        ? data.entries
        : [];

      setRegisterTitle(data.registerTitle || t('manufacturer.notebookOcr.title'));
      setDetectedColumns(Array.isArray(data.detectedColumns) ? data.detectedColumns : []);
      setReportedTotalQty(data.reportedTotalQty || '');
      setReportedTotalSales(data.reportedTotalSales || '');
      setOcrNotes(data.notes || '');
      setEntries(extractedRows);
      setIsExtracted(true);

      if (extractedRows.length === 0) {
        setOcrError(t('manufacturer.notebookOcr.emptyRowsHint'));
      } else {
        showToast(t('manufacturer.notebookOcr.ocrSuccess', { count: extractedRows.length }));
      }
    } catch (err: any) {
      setOcrError(err?.message || t('manufacturer.notebookOcr.ocrFailed'));
    } finally {
      setProcessingAI(false);
    }
  };

  const handleUpdateEntry = (id: string, patch: Partial<NotebookExtractedEntry>) => {
    setIsSaved(false);
    setEntries((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const handleUpdateExtraField = (id: string, label: string, value: string) => {
    setIsSaved(false);
    setEntries((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const nextFields = (item.extraFields ?? []).map((ef) =>
          ef.label === label ? { ...ef, value } : ef
        );
        return { ...item, extraFields: nextFields };
      })
    );
  };

  const handleAddMissedRow = () => {
    setIsSaved(false);
    const nextSerial = String(entries.length + 1);
    const newRow: NotebookExtractedEntry = {
      id: `manual-${Date.now()}`,
      serialNo: nextSerial,
      date: '',
      month: '',
      productName: '',
      quantity: 0,
      unit: 'kg',
      unitPrice: 0,
      totalAmount: 0,
      customerName: '',
      remarks: '',
      confidence: 'High',
      extraFields: [],
    };
    setEntries((prev) => [...prev, newRow]);
    setIsExtracted(true);
  };

  const handleDeleteRow = (id: string) => {
    setIsSaved(false);
    setEntries((prev) => prev.filter((item) => item.id !== id));
  };

  const handleDownloadExcel = (record?: NotebookDigitizationRecord) => {
    const completedPdfCount = pdfPages.filter(
      (p) => p.status === 'completed' || p.status === 'empty'
    ).length;
    const failedPdfCount = pdfPages.filter((p) => p.status === 'failed').length;

    const result = downloadNotebookExcelFile(
      record
        ? {
            registerTitle: record.title,
            sourceFileName: record.sourceFileName,
            detectedColumns: record.detectedColumns,
            reportedTotalQty: record.reportedTotalQty,
            reportedTotalSales: record.reportedTotalSales,
            entries: record.entries,
            exportedBy: record.confirmedBy,
            totalPages: record.sourcePageCount,
          }
        : {
            registerTitle,
            sourceFileName: fileName,
            detectedColumns,
            reportedTotalQty,
            reportedTotalSales,
            entries,
            exportedBy: actorDisplayName,
            totalPages: selectedPdf?.pageCount,
            completedPages: selectedPdf ? completedPdfCount : undefined,
            failedPages: selectedPdf ? failedPdfCount : undefined,
          }
    );

    if (result.ok && result.filename) {
      showToast(`Downloaded Excel workbook: ${result.filename}`);
    } else {
      setOcrError(result.error || 'Could not generate Excel workbook.');
    }
  };

  const handleSaveLedger = (approveImmediately: boolean) => {
    if (entries.length === 0) {
      setOcrError('Add or extract at least one ledger row before saving.');
      return;
    }
    const saved = saveDigitizedNotebookRecord({
      title: registerTitle.trim() || 'Handwritten Sales Register',
      sourceFileName: fileName,
      mimeType,
      detectedColumns:
        detectedColumns.length > 0
          ? detectedColumns
          : ['S.No', 'Date', 'Month', 'Pickle Name', 'Qty', 'Unit', 'Price', 'Amount', 'Customer'],
      entries,
      reportedTotalQty: reportedTotalQty || undefined,
      reportedTotalSales: reportedTotalSales || undefined,
      confirmedBy: actorDisplayName,
      approveImmediately,
      pdfSessionId: pdfSessionId || undefined,
      sourcePageCount: selectedPdf?.pageCount,
      sourcePdfStoragePath: pdfStoragePath || undefined,
    });
    if (pdfSessionId && selectedPdf) {
      const completedCount = pdfPages.filter(
        (p) => p.status === 'completed' || p.status === 'empty'
      ).length;
      const failedCount = pdfPages.filter((p) => p.status === 'failed').length;
      syncNotebookPdfSessionProgress({
        sessionId: pdfSessionId,
        pages: pdfPages,
        combined: {
          entries,
          registerTitle,
          detectedColumns,
          reportedTotalQty,
          reportedTotalSales,
          notes: ocrNotes,
          totalPages: selectedPdf.pageCount,
          completedPages: completedCount,
          failedPages: failedCount,
          emptyPages: pdfPages.filter((p) => p.status === 'empty').length,
          duplicateFlaggedCount: duplicateRowsCount,
          reviewRequiredCount: reviewCount,
        },
        processingStatus: failedCount > 0 ? 'completed_with_errors' : 'completed',
        linkedDigitizationId: saved.id,
      }).catch(() => {});
    }
    setIsSaved(true);
  };

  const handleLoadSavedRecord = (record: NotebookDigitizationRecord) => {
    clearPdfState();
    setRegisterTitle(record.title);
    setFileName(record.sourceFileName);
    setMimeType(record.mimeType);
    setDetectedColumns(record.detectedColumns);
    setReportedTotalQty(record.reportedTotalQty || '');
    setReportedTotalSales(record.reportedTotalSales || '');
    setOcrNotes(`Loaded saved ledger from ${record.createdAt.slice(0, 10)}`);
    setEntries(record.entries);
    setIsExtracted(true);
    setIsSaved(true);
    setOcrError(null);
    showToast(`Loaded "${record.title}" (${record.entries.length} rows).`);
  };

  const isMultiPagePdfMode = Boolean(selectedPdf);
  const isPdfSelected = mimeType === 'application/pdf';

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar
        title={t('manufacturer.notebookOcr.title')}
        showBack={!isInsideTabs}
        avatarText={avatarInitials}
      />
      <ScrollView
        contentContainerStyle={[styles.scroll, isInsideTabs && { paddingBottom: 116 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* STEP 1 & 2: CAPTURE PAGE, UPLOAD IMAGE, OR UPLOAD MULTI-PAGE PDF */}
        <View style={styles.card}>
          <FrostedBackdrop />
          <Text style={styles.stepKicker}>{t('manufacturer.notebookOcr.kicker')}</Text>
          <Text style={styles.cardTitle}>{t('manufacturer.notebookOcr.stepUpload')}</Text>
          <Text style={styles.cardSub}>
            Capture a notebook photo, upload an image, or upload a multi-page handwritten PDF — all pages flow into the same OCR extraction and single Excel workbook.
          </Text>

          {/* 3 Explicit Upload Options */}
          <View style={styles.uploadOptionsRow}>
            <Pressable
              onPress={() => {
                if (Platform.OS === 'web') {
                  cameraInputRef.current?.click();
                } else {
                  showToast(t('manufacturer.notebookOcr.chooseImageSub'));
                }
              }}
              disabled={pdfProcessing || processingAI}
              style={({ pressed }) => [styles.uploadOptionCard, pressed && styles.optionPressed]}
              accessibilityRole="button"
            >
              <Ionicons name="camera-outline" size={20} color={Burgundy.goldLight} />
              <Text style={styles.uploadOptionLabel}>Capture Notebook Page</Text>
            </Pressable>

            <Pressable
              onPress={() => {
                if (Platform.OS === 'web') {
                  fileInputRef.current?.click();
                } else {
                  showToast(t('manufacturer.notebookOcr.chooseImageSub'));
                }
              }}
              disabled={pdfProcessing || processingAI}
              style={({ pressed }) => [
                styles.uploadOptionCard,
                !isMultiPagePdfMode && hasCustomUpload && styles.uploadOptionActive,
                pressed && styles.optionPressed,
              ]}
              accessibilityRole="button"
            >
              <Ionicons name="image-outline" size={20} color={Burgundy.goldLight} />
              <Text style={styles.uploadOptionLabel}>Upload Image</Text>
            </Pressable>

            <Pressable
              onPress={() => {
                if (Platform.OS === 'web') {
                  pdfInputRef.current?.click();
                } else {
                  showToast('Select a multi-page PDF from your device.');
                }
              }}
              disabled={pdfProcessing || processingAI}
              style={({ pressed }) => [
                styles.uploadOptionCard,
                isMultiPagePdfMode && styles.uploadOptionActive,
                pressed && styles.optionPressed,
              ]}
              accessibilityRole="button"
              testID="upload-pdf-option"
            >
              <Ionicons name="document-text-outline" size={20} color={Burgundy.goldLight} />
              <Text style={styles.uploadOptionLabel}>Upload PDF</Text>
              <Text style={styles.uploadOptionSub}>Multi-page</Text>
            </Pressable>
          </View>

          {isMultiPagePdfMode && selectedPdf ? (
            <NewNotebookPdfUpload
              pdf={selectedPdf}
              pages={pdfPages}
              processing={pdfProcessing}
              hasProcessedOnce={pdfHasProcessedOnce}
              totalExtractedRecords={entries.length}
              reviewRequiredCount={reviewCount}
              duplicateCount={pdfDuplicateCount}
              errorMessage={ocrError}
              onReplacePdf={() => {
                if (Platform.OS === 'web') {
                  pdfInputRef.current?.click();
                }
              }}
              onRemovePdf={handleLoadSampleLedger}
              onProcessPdf={() => handleProcessSelectedPdf()}
              onRetryFailedPages={handleRetryFailedPdfPages}
              onRetrySinglePage={(pageNum) => handleProcessSelectedPdf([pageNum])}
              onExportAllPagesExcel={() => handleDownloadExcel()}
            />
          ) : (
            <>
              <View style={styles.previewBox}>
                {isPdfSelected ? (
                  <View style={styles.pdfPreview}>
                    <Ionicons name="document-text-outline" size={40} color={Burgundy.goldLight} />
                    <Text style={styles.pdfName}>{fileName}</Text>
                    <Text style={styles.pdfMeta}>PDF</Text>
                  </View>
                ) : (
                  <Image source={{ uri: previewUri }} style={styles.previewImg} resizeMode="cover" />
                )}

                <View style={styles.badgeOverlay}>
                  <FrostedBackdrop variant="capsule" intensity={24} />
                  <Ionicons name="checkmark-circle" size={14} color={Burgundy.cream} />
                  <Text style={styles.badgeText}>{t('chat.ready')}</Text>
                </View>
              </View>

              <View style={styles.fileMetaRow}>
                <Ionicons name="attach-outline" size={15} color={Burgundy.creamMuted} />
                <Text style={styles.fileMetaText} numberOfLines={1}>
                  {fileName}
                </Text>
                {hasCustomUpload && (
                  <Pressable onPress={handleLoadSampleLedger} style={styles.resetInlineBtn}>
                    <Text style={styles.resetInlineText}>{t('actions.reset')}</Text>
                  </Pressable>
                )}
              </View>
            </>
          )}

          {Platform.OS === 'web' && (
            <>
              <input
                type="file"
                ref={cameraInputRef}
                style={{ display: 'none' }}
                accept="image/*"
                capture="environment"
                onChange={handleFileSelected}
              />
              <input
                type="file"
                ref={fileInputRef}
                style={{ display: 'none' }}
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                onChange={handleFileSelected}
              />
              <input
                type="file"
                ref={pdfInputRef}
                style={{ display: 'none' }}
                accept=".pdf,application/pdf"
                onChange={handlePdfInputChange}
              />
            </>
          )}
        </View>

        {/* STEP 3 & 4: RUN AI OCR (SINGLE IMAGE MODE) */}
        {!isMultiPagePdfMode && (
          <View style={styles.card}>
            <FrostedBackdrop />
            <Text style={styles.stepKicker}>{t('manufacturer.notebookOcr.stepRunOcr')}</Text>
            <Text style={styles.cardTitle}>{t('manufacturer.notebookOcr.headline')}</Text>
            <Text style={styles.cardSub}>{t('manufacturer.notebookOcr.chooseImageSub')}</Text>

            {ocrError && (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle" size={18} color={Burgundy.redText} />
                <Text style={styles.errorText}>{ocrError}</Text>
              </View>
            )}

            <Button
              title={
                processingAI
                  ? t('manufacturer.notebookOcr.runningOcr')
                  : t('manufacturer.notebookOcr.runAiOcr')
              }
              variant="turmeric"
              fullWidth
              loading={processingAI}
              disabled={processingAI}
              leftIcon={<Ionicons name="sparkles" size={16} color={Burgundy.creamBtnText} />}
              onPress={handleRunAiOcr}
            />
          </View>
        )}

        {/* STEP 5 & 6: SUMMARY, INLINE EDITING, EXCEL EXPORT & SAVE */}
        {isExtracted && (
          <View style={styles.card}>
            <FrostedBackdrop />
            <View style={styles.headerRow}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={styles.stepKicker}>{t('manufacturer.notebookOcr.stepVerify')}</Text>
                <Text style={styles.cardTitle}>{t('manufacturer.notebookOcr.verifySection')}</Text>
                <Text style={styles.cardSub}>
                  {t('manufacturer.notebookOcr.summaryRows', {
                    count: entries.length,
                    total: `₹${summary.totalSales.toLocaleString('en-IN')}`,
                  })}
                </Text>
              </View>
              <StatusBadge label={`${entries.length}`} tone="green" />
            </View>

            {/* Register Title & Quick Excel Action */}
            <View style={styles.summaryBox}>
              <Text style={styles.lbl}>Register / Workbook Title</Text>
              <TextInput
                value={registerTitle}
                onChangeText={(val) => {
                  setRegisterTitle(val);
                  setIsSaved(false);
                }}
                style={styles.input}
                placeholder="e.g. Sales Register — Jan to Dec"
              />

              {detectedColumns.length > 0 && (
                <View style={styles.colListWrap}>
                  <Text style={styles.lbl}>Auto-Detected Columns</Text>
                  <View style={styles.colChipsRow}>
                    {detectedColumns.map((col, idx) => (
                      <View key={`${col}-${idx}`} style={styles.colChip}>
                        <Text style={styles.colChipText}>{col}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              <View style={styles.kpiRow}>
                <View style={styles.kpiTile}>
                  <Text style={styles.kpiLabel}>Calculated Qty</Text>
                  <Text style={styles.kpiValue}>{summary.totalQty.toLocaleString('en-IN')}</Text>
                  {Boolean(reportedTotalQty) && (
                    <Text style={styles.kpiSub}>Sheet Footer: {reportedTotalQty}</Text>
                  )}
                </View>
                <View style={styles.kpiTile}>
                  <Text style={styles.kpiLabel}>Calculated Sales</Text>
                  <Text style={[styles.kpiValue, { color: Burgundy.goldLight }]}>
                    ₹{summary.totalSales.toLocaleString('en-IN')}
                  </Text>
                  {Boolean(reportedTotalSales) && (
                    <Text style={styles.kpiSub}>Sheet Footer: {reportedTotalSales}</Text>
                  )}
                </View>
              </View>

              {Boolean(ocrNotes) && (
                <Text style={styles.ocrNoteText}>AI Note: {ocrNotes}</Text>
              )}
            </View>

            {/* Primary Download Excel + Save Pending / Approve Row */}
            <View style={styles.actionStack}>
              <Button
                title={
                  availableSourcePages.length > 0
                    ? 'Export All Pages to Excel'
                    : t('manufacturer.notebookOcr.downloadExcel')
                }
                variant="turmeric"
                fullWidth
                disabled={entries.length === 0}
                leftIcon={<Ionicons name="download-outline" size={17} color={Burgundy.creamBtnText} />}
                onPress={() => handleDownloadExcel()}
              />
              <Button
                title={
                  isSaved
                    ? t('manufacturer.notebookOcr.importedSuccess', { count: entries.length })
                    : t('manufacturer.notebookOcr.confirmAndImport')
                }
                variant="primary"
                fullWidth
                disabled={isSaved || entries.length === 0}
                leftIcon={
                  <Ionicons
                    name={isSaved ? 'checkmark-done-outline' : 'shield-checkmark-outline'}
                    size={17}
                    color={Burgundy.creamBtnText}
                  />
                }
                onPress={() => handleSaveLedger(true)}
              />
              {!isSaved && (
                <Button
                  title={t('manufacturer.createBatch.saveDraftBtn')}
                  variant="secondary"
                  fullWidth
                  disabled={entries.length === 0}
                  onPress={() => handleSaveLedger(false)}
                />
              )}
            </View>

            {/* Source Page Filter Bar for Multi-Page Review */}
            {availableSourcePages.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.pageFilterRow}
              >
                <Pressable
                  onPress={() => setPageFilter('all')}
                  style={[styles.filterChip, pageFilter === 'all' && styles.filterChipActive]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      pageFilter === 'all' && styles.filterChipTextActive,
                    ]}
                  >
                    All Pages ({entries.length})
                  </Text>
                </Pressable>
                {reviewCount > 0 && (
                  <Pressable
                    onPress={() => setPageFilter('review')}
                    style={[styles.filterChip, pageFilter === 'review' && styles.filterChipActive]}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        pageFilter === 'review' && styles.filterChipTextActive,
                      ]}
                    >
                      Needs Review ({reviewCount})
                    </Text>
                  </Pressable>
                )}
                {duplicateRowsCount > 0 && (
                  <Pressable
                    onPress={() => setPageFilter('duplicates')}
                    style={[
                      styles.filterChip,
                      pageFilter === 'duplicates' && styles.filterChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        pageFilter === 'duplicates' && styles.filterChipTextActive,
                      ]}
                    >
                      Duplicates ({duplicateRowsCount})
                    </Text>
                  </Pressable>
                )}
                {availableSourcePages.map((pNum) => {
                  const pCount = entries.filter((e) => e.sourcePageNumber === pNum).length;
                  const active = pageFilter === pNum;
                  return (
                    <Pressable
                      key={pNum}
                      onPress={() => setPageFilter(pNum)}
                      style={[styles.filterChip, active && styles.filterChipActive]}
                    >
                      <Text
                        style={[styles.filterChipText, active && styles.filterChipTextActive]}
                      >
                        Page {pNum} ({pCount})
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}

            {/* Editable Extracted Rows */}
            <View style={styles.rowsHeader}>
              <Text style={styles.sectionSubTitle}>
                {t('manufacturer.notebookOcr.verifySection')} ({visibleEntries.length})
              </Text>
              <Pressable onPress={handleAddMissedRow} style={styles.addRowBtn}>
                <Ionicons name="add-circle-outline" size={16} color={Burgundy.goldLight} />
                <Text style={styles.addRowText}>{t('manufacturer.notebookOcr.addRow')}</Text>
              </Pressable>
            </View>

            {visibleEntries.map((entry, idx) => {
              const needsReview = entryRequiresManualReview(entry);
              const isDupFlagged = entry.extractionStatus === 'Duplicate Flagged';
              return (
                <View
                  key={entry.id}
                  style={[
                    styles.entryBox,
                    needsReview && styles.entryBoxWarning,
                  ]}
                >
                  {(entry.sourcePageNumber != null || isDupFlagged) && (
                    <View style={styles.traceBannerRow}>
                      {entry.sourcePageNumber != null && (
                        <View style={styles.pageOriginPill}>
                          <Ionicons name="document-outline" size={11} color={Burgundy.goldLight} />
                          <Text style={styles.pageOriginText}>
                            PDF Page {entry.sourcePageNumber}
                          </Text>
                        </View>
                      )}
                      {isDupFlagged && (
                        <View style={styles.dupFlagPill}>
                          <Ionicons name="copy-outline" size={11} color={Burgundy.redText} />
                          <Text style={styles.dupFlagText}>
                            Possible duplicate of Page {entry.duplicateOfPage ?? '?'} — review or delete
                          </Text>
                        </View>
                      )}
                    </View>
                  )}
                  <View style={styles.entryTop}>
                    <View style={{ width: 54 }}>
                      <Text style={styles.lbl}>#</Text>
                      <TextInput
                        value={entry.serialNo}
                        onChangeText={(val) => handleUpdateEntry(entry.id, { serialNo: val })}
                        style={styles.input}
                        placeholder={String(idx + 1)}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.lbl}>DD-MM-YY</Text>
                      <TextInput
                        value={entry.date}
                        onChangeText={(val) => handleUpdateEntry(entry.id, { date: val })}
                        style={styles.input}
                        placeholder="DD-MM-YY"
                      />
                    </View>
                    <View style={{ width: 68 }}>
                      <Text style={styles.lbl}>MM</Text>
                      <TextInput
                        value={entry.month}
                        onChangeText={(val) => handleUpdateEntry(entry.id, { month: val })}
                        style={styles.input}
                        placeholder="Jan"
                      />
                    </View>
                    <View style={styles.badgeActions}>
                      <StatusBadge
                        label={entry.confidence}
                        tone={getConfidenceTone(entry.confidence)}
                      />
                      <Pressable
                        onPress={() => handleDeleteRow(entry.id)}
                        style={styles.deleteBtn}
                        accessibilityLabel={t('manufacturer.notebookOcr.deleteRow')}
                      >
                        <Ionicons name="trash-outline" size={16} color={Burgundy.redText} />
                      </Pressable>
                    </View>
                  </View>

                  <View style={styles.gridRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.lbl}>{t('manufacturer.notebookOcr.customerName')}</Text>
                      <TextInput
                        value={entry.customerName}
                        onChangeText={(val) => handleUpdateEntry(entry.id, { customerName: val })}
                        style={[styles.input, { fontFamily: Fonts.sansBold }]}
                        placeholder={t('manufacturer.notebookOcr.customerName')}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.lbl}>{t('manufacturer.notebookOcr.product')}</Text>
                      <TextInput
                        value={entry.productName}
                        onChangeText={(val) => handleUpdateEntry(entry.id, { productName: val })}
                        style={styles.input}
                        placeholder={t('manufacturer.notebookOcr.product')}
                      />
                    </View>
                  </View>

                  <View style={styles.gridRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.lbl}>{t('manufacturer.notebookOcr.quantity')}</Text>
                      <View style={{ flexDirection: 'row', gap: 4 }}>
                        <TextInput
                          value={String(entry.quantity)}
                          onChangeText={(val) => {
                            const q = Number(val);
                            const safeQ = Number.isFinite(q) ? q : 0;
                            handleUpdateEntry(entry.id, {
                              quantity: safeQ,
                              totalAmount: roundAmount(safeQ * entry.unitPrice),
                            });
                          }}
                          keyboardType="numeric"
                          style={[styles.input, { flex: 1 }]}
                        />
                        <TextInput
                          value={entry.unit}
                          onChangeText={(val) => handleUpdateEntry(entry.id, { unit: val })}
                          style={[styles.input, { width: 48 }]}
                          placeholder="kg"
                        />
                      </View>
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text style={styles.lbl}>{t('manufacturer.notebookOcr.unitPrice')}</Text>
                      <TextInput
                        value={String(entry.unitPrice)}
                        onChangeText={(val) => {
                          const p = Number(val);
                          const safeP = Number.isFinite(p) ? p : 0;
                          handleUpdateEntry(entry.id, {
                            unitPrice: safeP,
                            totalAmount: roundAmount(entry.quantity * safeP),
                          });
                        }}
                        keyboardType="numeric"
                        style={styles.input}
                      />
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text style={styles.lbl}>{t('manufacturer.notebookOcr.totalAmount')}</Text>
                      <TextInput
                        value={String(entry.totalAmount)}
                        onChangeText={(val) => {
                          const amt = Number(val);
                          handleUpdateEntry(entry.id, {
                            totalAmount: Number.isFinite(amt) ? amt : 0,
                          });
                        }}
                        keyboardType="numeric"
                        style={[styles.input, { fontFamily: Fonts.sansBold, color: Burgundy.goldLight }]}
                      />
                    </View>
                  </View>

                  <View>
                    <Text style={styles.lbl}>Remarks</Text>
                    <TextInput
                      value={entry.remarks}
                      onChangeText={(val) => handleUpdateEntry(entry.id, { remarks: val })}
                      style={styles.input}
                      placeholder="Optional note / payment remark"
                    />
                  </View>

                  {(entry.extraFields ?? []).length > 0 && (
                    <View style={styles.gridRow}>
                      {(entry.extraFields ?? []).map((ef) => (
                        <View key={ef.label} style={{ flex: 1 }}>
                          <Text style={styles.lbl}>{ef.label}</Text>
                          <TextInput
                            value={ef.value}
                            onChangeText={(val) => handleUpdateExtraField(entry.id, ef.label, val)}
                            style={styles.input}
                          />
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}

        {/* SAVED DIGITIZED LEDGERS HISTORY */}
        {digitizedNotebooks.length > 0 && (
          <View style={styles.card}>
            <FrostedBackdrop />
            <View style={styles.headerRow}>
              <View>
                <Text style={styles.stepKicker}>{t('manufacturer.notebookOcr.stepImport')}</Text>
                <Text style={styles.cardTitle}>{t('manufacturer.notebookOcr.importedTitle')}</Text>
              </View>
              <StatusBadge label={`${digitizedNotebooks.length}`} tone="blue" />
            </View>

            {digitizedNotebooks.map((rec) => {
              const status = rec.approvalStatus || 'Pending Approval';
              const tone: StatusTone =
                status === 'Approved' ? 'green' : status === 'Rejected' ? 'red' : 'amber';
              return (
                <View key={rec.id} style={styles.historyRow}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <Text style={styles.historyTitle}>{rec.title}</Text>
                      <StatusBadge label={translateStatus(t, status)} tone={tone} />
                    </View>
                    <Text style={styles.historyMeta}>
                      {t('manufacturer.notebookOcr.summaryRows', {
                        count: rec.entries.length,
                        total: `₹${rec.calculatedTotalSales.toLocaleString('en-IN')}`,
                      })}
                    </Text>
                    <Text style={styles.historySub}>
                      {rec.sourceFileName} · {rec.createdAt.slice(0, 10)}
                      {rec.approvedBy ? ` · ${rec.approvedBy}` : ''}
                    </Text>
                    <View style={[styles.historyBtns, { marginTop: 4, flexWrap: 'wrap' }]}>
                      <Button
                        title={t('actions.viewAll')}
                        variant="secondary"
                        compact
                        onPress={() => handleLoadSavedRecord(rec)}
                      />
                      <Button
                        title=".xlsx"
                        variant="turmeric"
                        compact
                        onPress={() => handleDownloadExcel(rec)}
                      />
                      {status !== 'Approved' ? (
                        <Button
                          title={t('actions.approve')}
                          variant="primary"
                          compact
                          onPress={() => updateNotebookApprovalStatus(rec.id, 'Approved')}
                        />
                      ) : (
                        <Button
                          title={t('manufacturer.forecast.heroTitle')}
                          variant="secondary"
                          compact
                          onPress={() => router.push('/manufacturer/demand-forecasting' as any)}
                        />
                      )}
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { padding: 18, paddingBottom: 44, gap: 16 },
  card: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 16,
    gap: 12,
    ...Shadows.card,
    ...WebGlassStyle.card(Radii.lg),
  },
  stepKicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1, color: Burgundy.goldLight },
  cardTitle: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream, marginTop: 2 },
  cardSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, lineHeight: 17 },
  previewBox: {
    height: 210,
    borderRadius: Radii.md,
    overflow: 'hidden',
    backgroundColor: Burgundy.glassDark,
    position: 'relative',
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
  },
  previewImg: { width: '100%', height: '100%' },
  pdfPreview: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    gap: 6,
  },
  pdfName: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream, textAlign: 'center' },
  pdfMeta: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  badgeOverlay: {
    position: 'absolute',
    overflow: 'hidden',
    top: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    ...WebGlassStyle.capsule(Radii.pill),
  },
  badgeText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.cream },
  fileMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  fileMetaText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.creamMuted, flex: 1 },
  btnRow: { flexDirection: 'row', gap: 10 },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: Burgundy.redBg,
    borderWidth: 1,
    borderColor: 'rgba(255, 180, 172, 0.35)',
    borderRadius: Radii.md,
    padding: 10,
  },
  errorText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.redText, flex: 1, lineHeight: 17 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  summaryBox: {
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 12,
    gap: 10,
    ...WebGlassStyle.card(Radii.md),
  },
  colListWrap: { gap: 4 },
  colChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  colChip: {
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  colChipText: { fontFamily: Fonts.sansSemiBold, fontSize: 10, color: Burgundy.goldLight },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiTile: {
    flex: 1,
    backgroundColor: Burgundy.glass,
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 10,
    gap: 2,
  },
  kpiLabel: { fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.creamMuted },
  kpiValue: { fontFamily: Fonts.serif, fontSize: 19, color: Burgundy.cream },
  kpiSub: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.goldLight },
  ocrNoteText: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted, fontStyle: 'italic' },
  actionStack: { gap: 8 },
  rowsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  sectionSubTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  addRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radii.sm,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
  },
  addRowText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  entryBox: {
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 12,
    gap: 8,
    ...WebGlassStyle.card(Radii.md),
  },
  entryBoxWarning: {
    backgroundColor: Burgundy.amberBg,
    borderColor: Burgundy.glassBorderStrong,
  },
  entryTop: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  badgeActions: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingBottom: 6 },
  deleteBtn: {
    width: 30,
    height: 30,
    borderRadius: Radii.sm,
    backgroundColor: Burgundy.redBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridRow: { flexDirection: 'row', gap: 8 },
  lbl: { fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.creamMuted, marginBottom: 2 },
  input: {
    height: 36,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.sm,
    paddingHorizontal: 8,
    backgroundColor: Burgundy.glassInput,
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: Burgundy.cream,
    ...WebGlassStyle.input(Radii.sm),
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 12,
    ...WebGlassStyle.card(Radii.md),
  },
  historyTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  historyMeta: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Burgundy.goldLight },
  historySub: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted },
  historyBtns: { flexDirection: 'row', gap: 6 },
  uploadOptionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  uploadOptionCard: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 12,
    paddingHorizontal: 8,
    minHeight: 74,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
  },
  uploadOptionActive: {
    borderColor: Burgundy.goldLight,
    backgroundColor: Burgundy.goldSoft,
  },
  optionPressed: { opacity: 0.85 },
  uploadOptionLabel: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: Burgundy.cream,
    textAlign: 'center',
  },
  uploadOptionSub: {
    fontFamily: Fonts.sans,
    fontSize: 9.5,
    color: Burgundy.goldLight,
  },
  resetInlineBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radii.sm,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
  },
  resetInlineText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: Burgundy.goldLight,
  },
  pageFilterRow: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 2,
  },
  filterChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
  },
  filterChipActive: {
    backgroundColor: Burgundy.goldSoft,
    borderColor: Burgundy.goldLight,
  },
  filterChipText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: Burgundy.creamSoft,
  },
  filterChipTextActive: {
    color: Burgundy.goldLight,
  },
  traceBannerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  pageOriginPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  pageOriginText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    color: Burgundy.goldLight,
  },
  dupFlagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Burgundy.redBg,
    borderWidth: 1,
    borderColor: 'rgba(255, 180, 172, 0.45)',
    borderRadius: Radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  dupFlagText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    color: Burgundy.redText,
  },
});

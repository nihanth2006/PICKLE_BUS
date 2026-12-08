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

  const fileInputRef = useRef<HTMLInputElement>(null);

  const summary = useMemo(() => computeNotebookSummary(entries), [entries]);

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

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    if (file.size > MAX_FILE_BYTES) {
      setOcrError('Selected file exceeds 10 MB. Please upload a smaller image or PDF.');
      return;
    }

    const normalizedType =
      file.type === 'image/jpg'
        ? 'image/jpeg'
        : file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');

    try {
      const dataUrl = await readBlobAsDataUrl(file);
      setBase64Data(dataUrl);
      setMimeType(normalizedType);
      setFileName(file.name);
      setPreviewUri(normalizedType === 'application/pdf' ? '' : dataUrl);
      setHasCustomUpload(true);
      setOcrError(null);
      setIsExtracted(false);
      setIsSaved(false);
      showToast(`Ready for AI OCR: ${file.name}`);
    } catch (err: any) {
      setOcrError(err?.message || 'Unable to read the selected file.');
    }
  };

  const handleLoadSampleLedger = () => {
    setPreviewUri(SAMPLE_LEDGER_ASSET);
    setBase64Data('');
    setMimeType('image/png');
    setFileName(SAMPLE_LEDGER_FILENAME);
    setHasCustomUpload(false);
    setOcrError(null);
    setIsExtracted(false);
    setIsSaved(false);
    showToast('Loaded sample handwritten pickle sales register.');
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
          throw new Error('Please upload a notebook image or PDF before running AI OCR.');
        }
        const assetRes = await fetch(previewUri, { cache: 'no-store' });
        if (!assetRes.ok) {
          throw new Error('Could not load the sample notebook image. Please upload a file directly.');
        }
        const blob = await assetRes.blob();
        if (!blob.type.startsWith('image/') && blob.type !== 'application/pdf') {
          throw new Error('Sample notebook asset was not an image. Please upload an image or PDF file.');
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

      const response = await fetch('/api/manufacturer/tools/notebook-ocr', {
        method: 'POST',
        headers,
        cache: 'no-store',
        body: JSON.stringify({
          base64Data: payloadBase64,
          mimeType: payloadMime,
          fileName,
        }),
      });

      const rawBody = await response.text();
      let data: any = null;
      try {
        data = rawBody ? JSON.parse(rawBody) : null;
      } catch {
        throw new Error(
          `OCR endpoint returned non-JSON response (HTTP ${response.status}). Please refresh and retry.`
        );
      }

      if (!response.ok || !data?.ok) {
        throw new Error(
          data?.error || `OCR request failed (HTTP ${response.status}). Please retry.`
        );
      }

      const extractedRows: NotebookExtractedEntry[] = Array.isArray(data.entries)
        ? data.entries
        : [];

      setRegisterTitle(data.registerTitle || 'Handwritten Sales Register');
      setDetectedColumns(Array.isArray(data.detectedColumns) ? data.detectedColumns : []);
      setReportedTotalQty(data.reportedTotalQty || '');
      setReportedTotalSales(data.reportedTotalSales || '');
      setOcrNotes(data.notes || '');
      setEntries(extractedRows);
      setIsExtracted(true);

      if (extractedRows.length === 0) {
        setOcrError(
          'Gemini Vision processed the file but found no ledger rows. You can add rows manually below or upload a clearer photo.'
        );
      } else {
        showToast(`Extracted ${extractedRows.length} ledger rows via Gemini Vision AI.`);
      }
    } catch (err: any) {
      setOcrError(err?.message || 'Unable to run Gemini Vision OCR. Please try again.');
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
          }
        : {
            registerTitle,
            sourceFileName: fileName,
            detectedColumns,
            reportedTotalQty,
            reportedTotalSales,
            entries,
            exportedBy: actorDisplayName,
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
    saveDigitizedNotebookRecord({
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
    });
    setIsSaved(true);
  };

  const handleLoadSavedRecord = (record: NotebookDigitizationRecord) => {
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

  const isPdfSelected = mimeType === 'application/pdf';

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar
        title="AI Notebook Digitization"
        showBack={!isInsideTabs}
        avatarText={avatarInitials}
      />
      <ScrollView
        contentContainerStyle={[styles.scroll, isInsideTabs && { paddingBottom: 116 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* STEP 1 & 2: UPLOAD NOTEBOOK PAGE OR PDF */}
        <View style={styles.card}>
          <FrostedBackdrop />
          <Text style={styles.stepKicker}>STEP 1 & 2</Text>
          <Text style={styles.cardTitle}>Upload Notebook Image or PDF</Text>
          <Text style={styles.cardSub}>
            Upload a handwritten pickle sales register photo or PDF. Gemini Vision AI auto-detects columns, quantities, rates, amounts, and customer accounts.
          </Text>

          <View style={styles.previewBox}>
            {isPdfSelected ? (
              <View style={styles.pdfPreview}>
                <Ionicons name="document-text-outline" size={40} color={Burgundy.goldLight} />
                <Text style={styles.pdfName}>{fileName}</Text>
                <Text style={styles.pdfMeta}>PDF Document Ready for Gemini Vision OCR</Text>
              </View>
            ) : (
              <Image source={{ uri: previewUri }} style={styles.previewImg} resizeMode="cover" />
            )}

            <View style={styles.badgeOverlay}>
              <FrostedBackdrop variant="capsule" intensity={24} />
              <Ionicons name="checkmark-circle" size={14} color={Burgundy.cream} />
              <Text style={styles.badgeText}>
                {hasCustomUpload ? 'File Ready' : 'Sample Ledger Ready'}
              </Text>
            </View>
          </View>

          <View style={styles.fileMetaRow}>
            <Ionicons name="attach-outline" size={15} color={Burgundy.creamMuted} />
            <Text style={styles.fileMetaText} numberOfLines={1}>
              {fileName}
            </Text>
          </View>

          <View style={styles.btnRow}>
            <View style={{ flex: 1 }}>
              <Button
                title="Upload Image / PDF"
                variant="secondary"
                fullWidth
                leftIcon={<Ionicons name="cloud-upload-outline" size={16} color={Burgundy.cream} />}
                onPress={() => {
                  if (Platform.OS === 'web') {
                    fileInputRef.current?.click();
                  } else {
                    showToast('File picker upload is available in the web portal.');
                  }
                }}
              />
            </View>
            {hasCustomUpload && (
              <View style={{ flex: 1 }}>
                <Button
                  title="Use Sample Ledger"
                  variant="ghost"
                  fullWidth
                  onPress={handleLoadSampleLedger}
                />
              </View>
            )}
          </View>

          {Platform.OS === 'web' && (
            <input
              type="file"
              ref={fileInputRef}
              style={{ display: 'none' }}
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf"
              onChange={handleFileSelected}
            />
          )}
        </View>

        {/* STEP 3 & 4: RUN AI OCR */}
        <View style={styles.card}>
          <FrostedBackdrop />
          <Text style={styles.stepKicker}>STEP 3 & 4</Text>
          <Text style={styles.cardTitle}>Run Gemini Vision AI OCR</Text>
          <Text style={styles.cardSub}>
            Automatically reads both pages, detects register columns, extracts handwritten rows, and builds an editable ledger ready for multi-sheet Excel export.
          </Text>

          {ocrError && (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle" size={18} color={Burgundy.redText} />
              <Text style={styles.errorText}>{ocrError}</Text>
            </View>
          )}

          <Button
            title={processingAI ? 'Reading Handwriting via Gemini AI...' : 'Run AI OCR'}
            variant="turmeric"
            fullWidth
            loading={processingAI}
            disabled={processingAI}
            leftIcon={<Ionicons name="sparkles" size={16} color={Burgundy.creamBtnText} />}
            onPress={handleRunAiOcr}
          />
        </View>

        {/* STEP 5 & 6: SUMMARY, INLINE EDITING, EXCEL EXPORT & SAVE */}
        {isExtracted && (
          <View style={styles.card}>
            <FrostedBackdrop />
            <View style={styles.headerRow}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={styles.stepKicker}>STEP 5 & 6</Text>
                <Text style={styles.cardTitle}>Verify, Edit & Export Excel</Text>
                <Text style={styles.cardSub}>
                  Review extracted entries below. Download a two-sheet Excel (.xlsx) file anytime or save confirmed rows to records.
                </Text>
              </View>
              <StatusBadge label={`${entries.length} Rows`} tone="green" />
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
                title="Download Excel (.xlsx)"
                variant="turmeric"
                fullWidth
                disabled={entries.length === 0}
                leftIcon={<Ionicons name="download-outline" size={17} color={Burgundy.creamBtnText} />}
                onPress={() => handleDownloadExcel()}
              />
              <Button
                title={isSaved ? 'Saved & Approved for Forecasting' : 'Approve & Save to Records'}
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
                  title="Save as Pending Approval (Exclude from Forecast)"
                  variant="secondary"
                  fullWidth
                  disabled={entries.length === 0}
                  onPress={() => handleSaveLedger(false)}
                />
              )}
            </View>

            {/* Editable Extracted Rows */}
            <View style={styles.rowsHeader}>
              <Text style={styles.sectionSubTitle}>Extracted Ledger Rows</Text>
              <Pressable onPress={handleAddMissedRow} style={styles.addRowBtn}>
                <Ionicons name="add-circle-outline" size={16} color={Burgundy.goldLight} />
                <Text style={styles.addRowText}>Add Missed Row</Text>
              </Pressable>
            </View>

            {entries.map((entry, idx) => {
              const needsReview = entry.confidence !== 'High';
              return (
                <View
                  key={entry.id}
                  style={[
                    styles.entryBox,
                    needsReview && styles.entryBoxWarning,
                  ]}
                >
                  <View style={styles.entryTop}>
                    <View style={{ width: 54 }}>
                      <Text style={styles.lbl}>S.No</Text>
                      <TextInput
                        value={entry.serialNo}
                        onChangeText={(val) => handleUpdateEntry(entry.id, { serialNo: val })}
                        style={styles.input}
                        placeholder={String(idx + 1)}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.lbl}>Date</Text>
                      <TextInput
                        value={entry.date}
                        onChangeText={(val) => handleUpdateEntry(entry.id, { date: val })}
                        style={styles.input}
                        placeholder="DD-MM-YY"
                      />
                    </View>
                    <View style={{ width: 68 }}>
                      <Text style={styles.lbl}>Month</Text>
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
                        accessibilityLabel="Delete row"
                      >
                        <Ionicons name="trash-outline" size={16} color={Burgundy.redText} />
                      </Pressable>
                    </View>
                  </View>

                  <View style={styles.gridRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.lbl}>Customer / Account</Text>
                      <TextInput
                        value={entry.customerName}
                        onChangeText={(val) => handleUpdateEntry(entry.id, { customerName: val })}
                        style={[styles.input, { fontFamily: Fonts.sansBold }]}
                        placeholder="Customer / Shop Name"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.lbl}>Pickle Name</Text>
                      <TextInput
                        value={entry.productName}
                        onChangeText={(val) => handleUpdateEntry(entry.id, { productName: val })}
                        style={styles.input}
                        placeholder="Pickle Variety"
                      />
                    </View>
                  </View>

                  <View style={styles.gridRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.lbl}>Qty & Unit</Text>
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
                      <Text style={styles.lbl}>Rate (₹)</Text>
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
                      <Text style={styles.lbl}>Amount (₹)</Text>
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
                <Text style={styles.stepKicker}>SAVED LEDGERS</Text>
                <Text style={styles.cardTitle}>Digitized Notebook History</Text>
              </View>
              <StatusBadge label={`${digitizedNotebooks.length} Saved`} tone="blue" />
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
                      <StatusBadge label={status} tone={tone} />
                    </View>
                    <Text style={styles.historyMeta}>
                      {rec.entries.length} rows · Qty {rec.calculatedTotalQty.toLocaleString('en-IN')} · ₹
                      {rec.calculatedTotalSales.toLocaleString('en-IN')}
                    </Text>
                    <Text style={styles.historySub}>
                      {rec.sourceFileName} · {rec.createdAt.slice(0, 10)}
                      {rec.approvedBy ? ` · Approved by ${rec.approvedBy}` : ''}
                    </Text>
                    <View style={[styles.historyBtns, { marginTop: 4, flexWrap: 'wrap' }]}>
                      <Button
                        title="Load"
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
                          title="Approve for Forecast"
                          variant="primary"
                          compact
                          onPress={() => updateNotebookApprovalStatus(rec.id, 'Approved')}
                        />
                      ) : (
                        <Button
                          title="Open Forecast"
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
});

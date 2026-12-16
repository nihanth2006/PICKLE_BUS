import React from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, StatusTone, WebGlassStyle } from '@/constants/theme';
import { Button } from '@/components/common/Button';
import { StatusBadge } from '@/components/common/StatusBadge';
import {
  computePdfOverallProgress,
  formatPdfBytes,
  NotebookPdfPageResult,
} from '@/services/newNotebookPdfRules';
import type { InspectedNotebookPdf } from '@/services/newPdfPageProcessor';

interface NewNotebookPdfUploadProps {
  pdf: InspectedNotebookPdf;
  pages: NotebookPdfPageResult[];
  processing: boolean;
  hasProcessedOnce: boolean;
  totalExtractedRecords: number;
  reviewRequiredCount: number;
  duplicateCount: number;
  errorMessage?: string | null;
  onReplacePdf: () => void;
  onRemovePdf: () => void;
  onProcessPdf: () => void;
  onRetryFailedPages: () => void;
  onRetrySinglePage: (pageNumber: number) => void;
  onExportAllPagesExcel?: () => void;
}

function getPageTone(status: NotebookPdfPageResult['status']): StatusTone {
  switch (status) {
    case 'completed':
      return 'green';
    case 'empty':
      return 'grey';
    case 'rendering':
    case 'extracting':
      return 'blue';
    case 'failed':
      return 'red';
    default:
      return 'amber';
  }
}

function getPageStatusLabel(page: NotebookPdfPageResult, totalPages: number): string {
  switch (page.status) {
    case 'rendering':
      return `Page ${page.pageNumber} of ${totalPages} – Rendering image`;
    case 'extracting':
      return `Page ${page.pageNumber} of ${totalPages} – Extracting text`;
    case 'completed':
      return `Page ${page.pageNumber} of ${totalPages} – ${page.extractedCount} record${page.extractedCount === 1 ? '' : 's'} extracted`;
    case 'empty':
      return `Page ${page.pageNumber} of ${totalPages} – Empty page (0 records)`;
    case 'failed':
      return `Page ${page.pageNumber} of ${totalPages} – Failed`;
    default:
      return `Page ${page.pageNumber} of ${totalPages} – Queued`;
  }
}

export function NewNotebookPdfUpload({
  pdf,
  pages,
  processing,
  hasProcessedOnce,
  totalExtractedRecords,
  reviewRequiredCount,
  duplicateCount,
  errorMessage,
  onReplacePdf,
  onRemovePdf,
  onProcessPdf,
  onRetryFailedPages,
  onRetrySinglePage,
  onExportAllPagesExcel,
}: NewNotebookPdfUploadProps) {
  const progress = computePdfOverallProgress(pages);
  const failedPages = pages.filter((p) => p.status === 'failed');
  const isComplete = hasProcessedOnce && !processing && pages.length > 0;

  return (
    <View style={styles.wrap}>
      {/* Selected PDF Metadata Card */}
      <View style={styles.fileCard}>
        <View style={styles.fileRow}>
          <View style={styles.pdfIconBox}>
            <Ionicons name="document-text" size={26} color={Burgundy.goldLight} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.kicker}>MULTI-PAGE PDF READY</Text>
            <Text style={styles.fileName} numberOfLines={2}>
              {pdf.fileName}
            </Text>
            <Text style={styles.fileStats}>
              {pdf.pageCount} {pdf.pageCount === 1 ? 'page' : 'pages'} · {formatPdfBytes(pdf.fileSizeBytes)}
            </Text>
          </View>
          <StatusBadge label={`${pdf.pageCount} PG`} tone="blue" />
        </View>

        <View style={styles.fileActions}>
          <Pressable
            onPress={onReplacePdf}
            disabled={processing}
            style={({ pressed }) => [styles.smallActionBtn, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <Ionicons name="swap-horizontal-outline" size={14} color={Burgundy.cream} />
            <Text style={styles.smallActionText}>Replace PDF</Text>
          </Pressable>
          <Pressable
            onPress={onRemovePdf}
            disabled={processing}
            style={({ pressed }) => [styles.smallDangerBtn, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <Ionicons name="trash-outline" size={14} color={Burgundy.redText} />
            <Text style={styles.smallDangerText}>Remove PDF</Text>
          </Pressable>
        </View>
      </View>

      {Boolean(errorMessage) && (
        <View style={styles.errorBanner}>
          <Ionicons name="alert-circle" size={18} color={Burgundy.redText} />
          <Text style={styles.errorText}>{errorMessage}</Text>
        </View>
      )}

      {/* Primary Process PDF CTA */}
      <Button
        title={
          processing
            ? progress.activeStatusLabel
            : hasProcessedOnce
            ? `Re-Process All ${pdf.pageCount} Pages`
            : `Process PDF (${pdf.pageCount} ${pdf.pageCount === 1 ? 'Page' : 'Pages'})`
        }
        variant="turmeric"
        fullWidth
        loading={processing}
        disabled={processing}
        leftIcon={<Ionicons name="sparkles" size={16} color={Burgundy.creamBtnText} />}
        onPress={onProcessPdf}
      />

      {/* Live Progress & Page-by-Page Breakdown */}
      {(processing || hasProcessedOnce) && pages.length > 0 && (
        <View style={styles.progressBox}>
          <View style={styles.progressHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.progressKicker}>PAGE-BY-PAGE OCR PIPELINE</Text>
              <Text style={styles.progressTitle}>{progress.activeStatusLabel}</Text>
            </View>
            <Text style={styles.percentText}>{progress.percent}%</Text>
          </View>

          {/* Progress Bar */}
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progress.percent}%` }]} />
          </View>

          {/* Live Numeric Counters */}
          <View style={styles.metricsRow}>
            <View style={styles.metricCell}>
              <Text style={styles.metricLabel}>Total Pages</Text>
              <Text style={styles.metricValue}>{progress.totalPages}</Text>
            </View>
            <View style={styles.metricCell}>
              <Text style={styles.metricLabel}>Completed</Text>
              <Text style={[styles.metricValue, { color: '#86EFAC' }]}>
                {progress.completedPages}
              </Text>
            </View>
            <View style={styles.metricCell}>
              <Text style={styles.metricLabel}>Failed</Text>
              <Text
                style={[
                  styles.metricValue,
                  { color: progress.failedPages > 0 ? Burgundy.redText : Burgundy.cream },
                ]}
              >
                {progress.failedPages}
              </Text>
            </View>
            <View style={styles.metricCell}>
              <Text style={styles.metricLabel}>Records</Text>
              <Text style={[styles.metricValue, { color: Burgundy.goldLight }]}>
                {totalExtractedRecords}
              </Text>
            </View>
          </View>

          {/* Page-by-Page Status List */}
          <View style={styles.pageList}>
            {pages.map((page) => {
              const isBusy = page.status === 'rendering' || page.status === 'extracting';
              return (
                <View
                  key={page.pageNumber}
                  style={[
                    styles.pageRow,
                    page.status === 'failed' && styles.pageRowFailed,
                    isBusy && styles.pageRowActive,
                  ]}
                >
                  {page.previewImageDataUrl ? (
                    <Image
                      source={{ uri: page.previewImageDataUrl }}
                      style={styles.pageThumb}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={styles.pageNumBadge}>
                      {isBusy ? (
                        <ActivityIndicator size="small" color={Burgundy.goldLight} />
                      ) : (
                        <Text style={styles.pageNumText}>P{page.pageNumber}</Text>
                      )}
                    </View>
                  )}

                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.pageRowTitle}>
                      {getPageStatusLabel(page, pdf.pageCount)}
                    </Text>
                    {page.status === 'failed' && page.errorMessage ? (
                      <Text style={styles.pageErrorText} numberOfLines={2}>
                        {page.errorMessage}
                      </Text>
                    ) : page.status === 'completed' && page.reviewCount > 0 ? (
                      <Text style={styles.pageSubText}>
                        {page.reviewCount} record{page.reviewCount === 1 ? '' : 's'} flagged for review
                      </Text>
                    ) : null}
                  </View>

                  {page.status === 'failed' && !processing ? (
                    <Pressable
                      onPress={() => onRetrySinglePage(page.pageNumber)}
                      style={styles.retryPageBtn}
                      accessibilityRole="button"
                    >
                      <Ionicons name="refresh" size={13} color={Burgundy.cream} />
                      <Text style={styles.retryPageBtnText}>Retry</Text>
                    </Pressable>
                  ) : (
                    <StatusBadge
                      label={page.status.toUpperCase()}
                      tone={getPageTone(page.status)}
                    />
                  )}
                </View>
              );
            })}
          </View>

          {/* Completion Summary Banner */}
          {isComplete && (
            <View style={styles.completionCard}>
              <View style={styles.completionTop}>
                <Ionicons
                  name={failedPages.length > 0 ? 'warning-outline' : 'checkmark-circle'}
                  size={20}
                  color={failedPages.length > 0 ? Burgundy.goldLight : '#86EFAC'}
                />
                <Text style={styles.completionTitle}>
                  {failedPages.length > 0
                    ? 'PDF Processing Completed (Partial)'
                    : 'PDF Processing Completed'}
                </Text>
              </View>

              <Text style={styles.completionBody}>
                • {progress.completedPages} of {progress.totalPages} pages processed{'\n'}
                • Extracted records: {totalExtractedRecords}{'\n'}
                • Failed pages: {progress.failedPages}{'\n'}
                • Records requiring review: {reviewRequiredCount}
                {duplicateCount > 0 ? ` (includes ${duplicateCount} cross-page duplicate${duplicateCount === 1 ? '' : 's'})` : ''}
              </Text>

              <View style={styles.completionActions}>
                {failedPages.length > 0 && (
                  <Button
                    title={`Retry Failed Pages (${failedPages.length})`}
                    variant="secondary"
                    fullWidth
                    leftIcon={<Ionicons name="refresh-outline" size={16} color={Burgundy.cream} />}
                    onPress={onRetryFailedPages}
                  />
                )}
                {totalExtractedRecords > 0 && onExportAllPagesExcel && (
                  <Button
                    title="Export All Pages to Excel"
                    variant="turmeric"
                    fullWidth
                    leftIcon={<Ionicons name="download-outline" size={16} color={Burgundy.creamBtnText} />}
                    onPress={onExportAllPagesExcel}
                  />
                )}
              </View>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 12,
  },
  fileCard: {
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    padding: 12,
    gap: 10,
    ...WebGlassStyle.card(Radii.md),
  },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pdfIconBox: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 9.5,
    letterSpacing: 0.9,
    color: Burgundy.goldLight,
  },
  fileName: {
    fontFamily: Fonts.sansBold,
    fontSize: 13.5,
    color: Burgundy.cream,
  },
  fileStats: {
    fontFamily: Fonts.sansMedium,
    fontSize: 11.5,
    color: Burgundy.creamMuted,
  },
  fileActions: {
    flexDirection: 'row',
    gap: 8,
  },
  smallActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 38,
    borderRadius: Radii.sm,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
  },
  smallActionText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Burgundy.cream,
  },
  smallDangerBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 38,
    borderRadius: Radii.sm,
    backgroundColor: Burgundy.redBg,
    borderWidth: 1,
    borderColor: 'rgba(255, 180, 172, 0.35)',
  },
  smallDangerText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Burgundy.redText,
  },
  pressed: { opacity: 0.85 },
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
  errorText: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: Burgundy.redText,
    flex: 1,
    lineHeight: 17,
  },
  progressBox: {
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 12,
    gap: 10,
  },
  progressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  progressKicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 9.5,
    letterSpacing: 0.8,
    color: Burgundy.goldLight,
  },
  progressTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: Burgundy.cream,
    marginTop: 2,
  },
  percentText: {
    fontFamily: Fonts.serif,
    fontSize: 20,
    color: Burgundy.goldLight,
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.14)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: '#D4AF37',
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  metricCell: {
    flex: 1,
    backgroundColor: Burgundy.glass,
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    paddingVertical: 7,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  metricLabel: {
    fontFamily: Fonts.sansBold,
    fontSize: 9.5,
    color: Burgundy.creamMuted,
  },
  metricValue: {
    fontFamily: Fonts.serif,
    fontSize: 17,
    color: Burgundy.cream,
    marginTop: 1,
  },
  pageList: {
    gap: 7,
  },
  pageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.sm,
    padding: 9,
  },
  pageRowActive: {
    borderColor: Burgundy.goldLight,
  },
  pageRowFailed: {
    backgroundColor: Burgundy.redBg,
    borderColor: 'rgba(255, 180, 172, 0.4)',
  },
  pageThumb: {
    width: 36,
    height: 44,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
  },
  pageNumBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageNumText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: Burgundy.goldLight,
  },
  pageRowTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Burgundy.cream,
  },
  pageSubText: {
    fontFamily: Fonts.sans,
    fontSize: 10.5,
    color: Burgundy.goldLight,
  },
  pageErrorText: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: Burgundy.redText,
  },
  retryPageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.goldLight,
    borderRadius: Radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
    minHeight: 32,
  },
  retryPageBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: Burgundy.cream,
  },
  completionCard: {
    backgroundColor: 'rgba(14, 102, 38, 0.28)',
    borderWidth: 1.2,
    borderColor: Burgundy.goldLight,
    borderRadius: Radii.md,
    padding: 12,
    gap: 8,
  },
  completionTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  completionTitle: {
    fontFamily: Fonts.serif,
    fontSize: 16,
    color: Burgundy.cream,
  },
  completionBody: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    lineHeight: 19,
    color: Burgundy.creamSoft,
  },
  completionActions: {
    gap: 8,
    marginTop: 2,
  },
});

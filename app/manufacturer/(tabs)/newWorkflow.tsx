import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import {
  ManufacturerDesignTokens,
  getWorkflowStatusStyle,
} from '@/components/manufacturer/newManufacturerThemeTokens';
import {
  NewLeafSprigIcon,
  NewWorkflowDottedConnector,
  NewWorkflowStageIllustration,
} from '@/components/manufacturer/newWorkflowIllustrations';
import {
  ManufacturerWorkflowOverview,
  fetchManufacturerWorkflowOverview,
} from '@/services/newManufacturerWorkflowService';
import { useAppStore } from '@/store/useAppStore';

export default function ManufacturerWorkflowTabScreen() {
  const router = useRouter();
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);
  const [overview, setOverview] = useState<ManufacturerWorkflowOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadWorkflow = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading((prev) => (overview ? false : prev));
    try {
      const data = await fetchManufacturerWorkflowOverview();
      setOverview(data);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [overview]);

  useFocusEffect(
    useCallback(() => {
      void loadWorkflow(false);
    }, [])
  );

  const orgTitle =
    manufacturerProfile?.companyName || 'Sri Lakshmi Foods & Hemavathi Stores';
  const avatarInitials =
    orgTitle
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'SL';

  const steps = overview?.steps ?? [];
  const completedCount = overview?.completedCount ?? 0;
  const overallProgressPct = overview?.overallProgressPct ?? 0;

  return (
    <View style={styles.root} testID="manufacturer-workflow-screen">
      <TopBar
        avatarText={avatarInitials}
        rightAction={
          <Pressable
            onPress={() => router.push('/manufacturer/(tabs)/newBusinessChat')}
            style={({ pressed }) => [styles.topChatBtn, pressed && { opacity: 0.78 }]}
            accessibilityLabel="Business Chat"
          >
            <Ionicons name="chatbubbles-outline" size={20} color="#FFFFFF" />
          </Pressable>
        }
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadWorkflow(true)}
            tintColor={ManufacturerDesignTokens.forestGreen}
            colors={[ManufacturerDesignTokens.forestGreen]}
          />
        }
      >
        {/* Reference Title Header flanked by traditional green leaves */}
        <View style={styles.headingWrap}>
          <View style={styles.leafLeft}>
            <NewLeafSprigIcon size={34} />
          </View>
          <View style={styles.headingCenter}>
            <Text style={styles.pageTitle}>8-Step Manufacturer Workflow</Text>
            <Text style={styles.pageSub}>
              From Raw Materials to Customer Stock Release
            </Text>
          </View>
          <View style={styles.leafRight}>
            <NewLeafSprigIcon flipped size={34} />
          </View>
        </View>

        {/* Overall Progress Summary Strip */}
        <View style={styles.progressSummaryCard}>
          <View style={styles.progressSummaryTop}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.summaryTitle}>
                {completedCount} of 8 Steps Completed · {overallProgressPct}% Overall
              </Text>
              <Text style={styles.summarySub}>
                {overview
                  ? `Active Focus: Step ${overview.currentStepNumber} — ${overview.currentStep.title}`
                  : 'Syncing live workflow status from Supabase...'}
              </Text>
            </View>
            <Pressable
              onPress={() => void loadWorkflow(true)}
              style={({ pressed }) => [styles.refreshPill, pressed && { opacity: 0.8 }]}
              accessibilityLabel="Refresh workflow status"
            >
              {refreshing ? (
                <ActivityIndicator size="small" color={ManufacturerDesignTokens.deepGreen} />
              ) : (
                <Ionicons
                  name="refresh-outline"
                  size={15}
                  color={ManufacturerDesignTokens.deepGreen}
                />
              )}
              <Text style={styles.refreshText}>Sync</Text>
            </Pressable>
          </View>

          <View style={styles.overallTrack}>
            <View
              style={[
                styles.overallFill,
                { width: `${Math.max(4, overallProgressPct)}%` },
              ]}
            />
          </View>
        </View>

        {/* 8 Individually Clickable Workflow Stage Cards */}
        {loading && steps.length === 0 ? (
          <View style={styles.loadingCard}>
            <ActivityIndicator size="small" color={ManufacturerDesignTokens.forestGreen} />
            <Text style={styles.loadingText}>Loading 8-Step production workflow...</Text>
          </View>
        ) : (
          <View style={styles.pipelineList}>
            {steps.map((step, index) => {
              const statusTone = getWorkflowStatusStyle(step.status);
              const isCurrent = overview?.currentStepNumber === step.stepNumber;
              return (
                <View key={step.id}>
                  <Pressable
                    onPress={() => router.push(step.route as any)}
                    testID={`workflow-step-card-${step.stepNumber}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Step ${step.stepNumber}: ${step.title}, ${step.status}`}
                    style={({ pressed }) => [
                      styles.cardRow,
                      isCurrent && styles.cardRowActive,
                      pressed && styles.cardPressed,
                    ]}
                  >
                    {/* Numbered Forest-Green & Gold Step Circle */}
                    <View
                      style={[
                        styles.stepCircle,
                        step.status === 'Completed' && styles.stepCircleCompleted,
                        step.status === 'Blocked' && styles.stepCircleBlocked,
                      ]}
                    >
                      <Text style={styles.stepNumText}>{step.stepNumber}</Text>
                    </View>

                    {/* Domain Illustration */}
                    <View style={styles.illustrationBox}>
                      <NewWorkflowStageIllustration
                        type={step.illustrationKey}
                        size={56}
                      />
                    </View>

                    {/* Center Copy, Status Pill & Progress Bar */}
                    <View style={styles.cardBody}>
                      <Text style={styles.cardTitle} numberOfLines={2}>
                        {step.title}
                      </Text>
                      <Text style={styles.cardDesc} numberOfLines={2}>
                        {step.description}
                      </Text>

                      <View style={styles.statusMetaRow}>
                        <View
                          style={[
                            styles.statusBadge,
                            {
                              backgroundColor: statusTone.bg,
                              borderColor: statusTone.border,
                            },
                          ]}
                        >
                          <Ionicons
                            name={statusTone.icon}
                            size={11}
                            color={statusTone.text}
                          />
                          <Text style={[styles.statusText, { color: statusTone.text }]}>
                            {step.status}
                          </Text>
                        </View>
                        <Text style={styles.metricNote} numberOfLines={1}>
                          {step.metricSummary}
                        </Text>
                      </View>

                      <View style={styles.stepProgressRow}>
                        <View style={styles.stepProgressTrack}>
                          <View
                            style={[
                              styles.stepProgressFill,
                              {
                                width: `${step.progressPct}%`,
                                backgroundColor: statusTone.barColor,
                              },
                            ]}
                          />
                        </View>
                        <Text style={styles.stepProgressPct}>{step.progressPct}%</Text>
                      </View>

                      {step.blockerReason && step.status === 'Blocked' ? (
                        <Text style={styles.blockerHint} numberOfLines={2}>
                          Requires: {step.blockerReason}
                        </Text>
                      ) : null}
                    </View>

                    {/* Circular Right Arrow Button */}
                    <View style={styles.arrowCircle}>
                      <Ionicons
                        name="chevron-forward"
                        size={18}
                        color={ManufacturerDesignTokens.goldBright}
                      />
                    </View>
                  </Pressable>

                  {index < steps.length - 1 && (
                    <NewWorkflowDottedConnector index={index} />
                  )}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: ManufacturerDesignTokens.warmCreamBg,
  },
  topChatBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 118,
  },
  headingWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginBottom: 12,
  },
  leafLeft: {
    marginTop: 2,
  },
  leafRight: {
    marginTop: 2,
  },
  headingCenter: {
    flex: 1,
    alignItems: 'center',
  },
  pageTitle: {
    fontFamily: Fonts.serif,
    fontSize: 21,
    lineHeight: 26,
    color: ManufacturerDesignTokens.deepGreen,
    textAlign: 'center',
  },
  pageSub: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: ManufacturerDesignTokens.bodyText,
    textAlign: 'center',
    marginTop: 2,
  },
  progressSummaryCard: {
    backgroundColor: ManufacturerDesignTokens.cardWhiteSurface,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: ManufacturerDesignTokens.gold,
    padding: 13,
    gap: 8,
    marginBottom: 14,
    ...Platform.select({
      web: {
        boxShadow: '0 4px 12px rgba(6, 77, 32, 0.07)',
      } as any,
      default: {
        shadowColor: '#064D20',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.08,
        shadowRadius: 8,
        elevation: 2,
      },
    }),
  },
  progressSummaryTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  summaryTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: ManufacturerDesignTokens.deepGreen,
  },
  summarySub: {
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    color: ManufacturerDesignTokens.mutedText,
  },
  refreshPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: ManufacturerDesignTokens.gold,
  },
  refreshText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: ManufacturerDesignTokens.deepGreen,
  },
  overallTrack: {
    height: 7,
    borderRadius: 4,
    backgroundColor: '#E5E7EB',
    overflow: 'hidden',
  },
  overallFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: ManufacturerDesignTokens.forestGreen,
  },
  loadingCard: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 8,
    backgroundColor: ManufacturerDesignTokens.cardCreamSurface,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: ManufacturerDesignTokens.gold,
  },
  loadingText: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12.5,
    color: ManufacturerDesignTokens.mutedText,
  },
  pipelineList: {
    gap: 0,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: ManufacturerDesignTokens.cardCreamSurface,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: ManufacturerDesignTokens.gold,
    paddingVertical: 11,
    paddingHorizontal: 10,
    gap: 9,
    ...Platform.select({
      web: {
        boxShadow: '0 4px 14px rgba(6, 77, 32, 0.08)',
      } as any,
      default: {
        shadowColor: '#064D20',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.09,
        shadowRadius: 8,
        elevation: 3,
      },
    }),
  },
  cardRowActive: {
    backgroundColor: '#FFFFFF',
    borderColor: ManufacturerDesignTokens.forestGreen,
    borderWidth: 2,
  },
  cardPressed: {
    opacity: 0.92,
    transform: [{ scale: 0.99 }],
  },
  stepCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderWidth: 1.8,
    borderColor: ManufacturerDesignTokens.gold,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  stepCircleCompleted: {
    backgroundColor: ManufacturerDesignTokens.deepGreen,
  },
  stepCircleBlocked: {
    backgroundColor: '#7F1D1D',
  },
  stepNumText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13.5,
    color: '#FFFFFF',
  },
  illustrationBox: {
    width: 58,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  cardBody: {
    flex: 1,
    gap: 4,
  },
  cardTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 14,
    lineHeight: 18,
    color: ManufacturerDesignTokens.deepGreen,
  },
  cardDesc: {
    fontFamily: Fonts.sans,
    fontSize: 11.2,
    lineHeight: 15.5,
    color: ManufacturerDesignTokens.bodyText,
  },
  statusMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 8,
    borderWidth: 1,
  },
  statusText: {
    fontFamily: Fonts.sansBold,
    fontSize: 9.5,
  },
  metricNote: {
    flex: 1,
    fontFamily: Fonts.sansMedium,
    fontSize: 10,
    color: ManufacturerDesignTokens.mutedText,
  },
  stepProgressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 1,
  },
  stepProgressTrack: {
    flex: 1,
    height: 4.5,
    borderRadius: 3,
    backgroundColor: '#E5E7EB',
    overflow: 'hidden',
  },
  stepProgressFill: {
    height: '100%',
    borderRadius: 3,
  },
  stepProgressPct: {
    fontFamily: Fonts.sansBold,
    fontSize: 9.5,
    color: ManufacturerDesignTokens.deepGreen,
    minWidth: 26,
    textAlign: 'right',
  },
  blockerHint: {
    fontFamily: Fonts.sans,
    fontSize: 10,
    color: '#991B1B',
    lineHeight: 13.5,
  },
  arrowCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderWidth: 1.5,
    borderColor: ManufacturerDesignTokens.gold,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
});

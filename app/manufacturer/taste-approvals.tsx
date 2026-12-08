import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '@/components/common/Button';
import { TopBar } from '@/components/common/TopBar';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { manufacturerSupabaseRepository } from '@/data/repositories/manufacturerSupabaseRepository';
import { useAppStore } from '@/store/useAppStore';
import { TasteAttributeSubmission } from '@/types';
import { useTranslation } from '@/lib/i18n';

export default function AdminTasteApprovalsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const customerUser = useAppStore((state) => state.customerUser);
  const showToast = useAppStore((state) => state.showToast);
  const isAdmin = Boolean(customerUser?.isAdmin || customerUser?.role === 'admin');
  const [submissions, setSubmissions] = useState<TasteAttributeSubmission[]>([]);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSubmissions = async () => {
    setLoading(true);
    setError(null);
    const result = await manufacturerSupabaseRepository.adminListTasteSubmissions();
    setLoading(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setSubmissions(result.submissions);
  };

  useEffect(() => {
    if (isAdmin) void loadSubmissions();
  }, [isAdmin]);

  const review = async (submission: TasteAttributeSubmission, approve: boolean) => {
    const note = reviewNotes[submission.id]?.trim() ?? '';
    if (!approve && !note) {
      showToast('Add a review note before rejecting a submission.');
      return;
    }
    setReviewingId(submission.id);
    const result = await manufacturerSupabaseRepository.adminReviewTasteSubmission({
      submissionId: submission.id,
      approve,
      note,
    });
    setReviewingId(null);
    if (!result.ok) {
      showToast(result.error ?? 'Unable to review taste submission.');
      return;
    }
    showToast(approve ? 'Taste attributes approved and published' : 'Taste submission rejected');
    await loadSubmissions();
  };

  if (!isAdmin) {
    return (
      <BurgundyCanvas>
        <TopBar title={t('manufacturer.screens.tasteApprovals')} showBack />
        <View style={styles.center}>
          <Ionicons name="shield-outline" size={34} color={Burgundy.redText} />
          <Text style={styles.title}>{t('manufacturer.catalog.tasteAppHeroTitle')}</Text>
          <Text style={styles.body}>
            {t('register.adminNotice')}
          </Text>
          <Button title={t('actions.goBack')} onPress={() => router.back()} />
        </View>
      </BurgundyCanvas>
    );
  }

  return (
    <BurgundyCanvas>
      <TopBar title={t('manufacturer.screens.tasteApprovals')} showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{t('manufacturer.catalog.tasteAppHeroTitle')}</Text>
            <Text style={styles.body}>
              {t('manufacturer.more.tasteApprovalsSub')}
            </Text>
          </View>
          <Button
            title={t('actions.refresh')}
            variant="secondary"
            compact
            loading={loading}
            onPress={() => void loadSubmissions()}
          />
        </View>

        {error && <Text style={styles.error}>{error}</Text>}
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={Burgundy.gold} />
          </View>
        ) : submissions.length === 0 ? (
          <View style={styles.empty}>
            <FrostedBackdrop />
            <Ionicons name="checkmark-done-outline" size={30} color={Burgundy.mintText} />
            <Text style={styles.emptyTitle}>{t('actions.none')}</Text>
            <Text style={styles.body}>{t('manufacturer.more.tasteApprovalsSub')}</Text>
          </View>
        ) : (
          submissions.map((submission) => (
            <View key={submission.id} style={styles.card}>
              <FrostedBackdrop />
              <Text style={styles.product}>{submission.productName}</Text>
              <Text style={styles.manufacturer}>Submitted by {submission.manufacturerName}</Text>
              <Text style={styles.attributes}>
                Heat: {submission.attributes.spiceLevel} · Tang: {submission.attributes.tanginess}
              </Text>
              <Text style={styles.attributes}>
                Oil: {submission.attributes.oilBase} · Garlic:{' '}
                {submission.attributes.containsGarlic ? 'Yes' : 'No'}
              </Text>
              <Text style={styles.attributes}>
                Hero ingredients: {submission.attributes.heroIngredients.join(', ')}
              </Text>
              <TextInput
                value={reviewNotes[submission.id] ?? ''}
                onChangeText={(value) =>
                  setReviewNotes((current) => ({ ...current, [submission.id]: value }))
                }
                placeholder={t('manufacturer.catalog.decisionReasonPlaceholder')}
                placeholderTextColor={Burgundy.creamMuted}
                style={styles.input}
              />
              <View style={styles.actions}>
                <View style={styles.actionButton}>
                  <Button
                    title={t('manufacturer.catalog.tasteAppApproveBtn')}
                    compact
                    loading={reviewingId === submission.id}
                    disabled={reviewingId !== null && reviewingId !== submission.id}
                    onPress={() => void review(submission, true)}
                  />
                </View>
                <View style={styles.actionButton}>
                  <Button
                    title={t('manufacturer.catalog.tasteAppRejectBtn')}
                    variant="danger"
                    compact
                    loading={reviewingId === submission.id}
                    disabled={reviewingId !== null && reviewingId !== submission.id}
                    onPress={() => void review(submission, false)}
                  />
                </View>
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    padding: 18,
    paddingBottom: 36,
  },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 8 },
  center: {
    flex: 1,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    padding: 28,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  title: { fontFamily: Fonts.serif, fontSize: 24, lineHeight: 29, color: Burgundy.cream },
  body: {
    marginTop: 6,
    marginBottom: 10,
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 18,
    color: Burgundy.creamMuted,
  },
  error: {
    marginVertical: 10,
    padding: 10,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.redBg,
    borderWidth: 1,
    borderColor: 'rgba(255, 180, 172, 0.35)',
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Burgundy.redText,
  },
  empty: {
    position: 'relative',
    overflow: 'hidden',
    marginTop: 20,
    padding: 22,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    backgroundColor: Burgundy.glass,
    ...WebGlassStyle.card(Radii.lg),
  },
  emptyTitle: { marginTop: 8, fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.cream },
  card: {
    position: 'relative',
    overflow: 'hidden',
    marginTop: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    backgroundColor: Burgundy.glass,
    ...WebGlassStyle.card(Radii.lg),
  },
  product: { fontFamily: Fonts.serif, fontSize: 20, color: Burgundy.cream },
  manufacturer: { marginTop: 3, marginBottom: 10, fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  attributes: { marginBottom: 4, fontFamily: Fonts.sans, fontSize: 12, lineHeight: 17, color: Burgundy.creamSoft },
  input: {
    minHeight: 42,
    marginTop: 8,
    paddingHorizontal: 11,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glassInput,
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Burgundy.cream,
    ...WebGlassStyle.input(Radii.md),
  },
  actions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  actionButton: { flex: 1 },
});

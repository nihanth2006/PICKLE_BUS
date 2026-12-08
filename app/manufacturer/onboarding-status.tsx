import React, { useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, StatusTone, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { ManufacturerOnboardingWizard } from '@/components/manufacturer/ManufacturerOnboardingWizard';
import { useAppStore } from '@/store/useAppStore';
import { ManufacturerApplicationStatus } from '@/types';

const STATUS_META: Record<
  ManufacturerApplicationStatus,
  {
    tone: StatusTone;
    headline: string;
    description: string;
    icon: keyof typeof Ionicons.glyphMap;
  }
> = {
  Draft: {
    tone: 'grey',
    headline: 'Registration Draft Saved',
    description:
      'Complete all 4 onboarding steps and upload required FSSAI & business documents to submit for Admin review.',
    icon: 'document-outline',
  },
  Pending: {
    tone: 'amber',
    headline: 'Application Submitted · Pending Review',
    description:
      'Your manufacturer registration has been received. Operational modules unlock automatically once an administrator approves your plant.',
    icon: 'time-outline',
  },
  'Under Review': {
    tone: 'blue',
    headline: 'Verification In Progress',
    description:
      'An administrator is inspecting your business details, FSSAI certificate, and plant documents.',
    icon: 'shield-checkmark-outline',
  },
  Approved: {
    tone: 'green',
    headline: 'Verified & Approved Manufacturer',
    description:
      'Your PicklePro manufacturer workspace is fully active. Production batches, inventory, B2B procurement, and product management are enabled.',
    icon: 'checkmark-circle',
  },
  Rejected: {
    tone: 'red',
    headline: 'Application Needs Correction',
    description:
      'Your submission was not approved yet. Review the administrator reason below, update your details or documents, and resubmit.',
    icon: 'alert-circle',
  },
  Suspended: {
    tone: 'red',
    headline: 'Manufacturer Account Suspended',
    description:
      'Operational access is temporarily restricted by administrator governance. Contact PicklePro compliance for reactivation.',
    icon: 'ban',
  },
};

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function ManufacturerOnboardingStatusScreen() {
  const router = useRouter();
  const customerUser = useAppStore((s) => s.customerUser);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);
  const manufacturerDocuments = useAppStore((s) => s.manufacturerDocuments);
  const manufacturerAuditLogs = useAppStore((s) => s.manufacturerOnboardingAuditLogs);
  const hydrateCustomerFromSupabase = useAppStore((s) => s.hydrateCustomerFromSupabase);
  const hydrateManufacturerFromSupabase = useAppStore((s) => s.hydrateManufacturerFromSupabase);
  const signOut = useAppStore((s) => s.signOut);
  const showToast = useAppStore((s) => s.showToast);

  const [refreshing, setRefreshing] = useState(false);
  const [editingWizard, setEditingWizard] = useState(false);

  useEffect(() => {
    hydrateManufacturerFromSupabase().catch(() => {});
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    await hydrateCustomerFromSupabase();
    setRefreshing(false);
    showToast('Verification status refreshed');
  };

  if (editingWizard) {
    const startStep =
      manufacturerProfile?.status === 'Rejected' && manufacturerProfile.requestedDocsNote
        ? 4
        : manufacturerProfile?.id
        ? Math.min(4, Math.max(2, manufacturerProfile.currentStep || 2))
        : 1;
    return (
      <BurgundyCanvas>
        <TopBar
          title="Update Application"
          showBack
          onBack={() => setEditingWizard(false)}
          avatarText="SL"
        />
        <ManufacturerOnboardingWizard
          initialStep={startStep}
          onSubmitted={() => {
            setEditingWizard(false);
          }}
        />
      </BurgundyCanvas>
    );
  }

  const status: ManufacturerApplicationStatus = manufacturerProfile?.status ?? 'Draft';
  const meta = STATUS_META[status];
  const canEditAndResubmit =
    status === 'Draft' ||
    status === 'Rejected' ||
    (status === 'Under Review' && Boolean(manufacturerProfile?.requestedDocsNote));

  return (
    <BurgundyCanvas>
      <TopBar
        title="Manufacturer Verification"
        showBack={status === 'Approved' || Boolean(customerUser?.isAdmin)}
        avatarText={(manufacturerProfile?.companyName || customerUser?.fullName || 'SL')
          .slice(0, 2)
          .toUpperCase()}
      />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={Burgundy.gold} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.innerColumn}>
          {/* Status Banner */}
          <View
            style={[
              styles.bannerCard,
              meta.tone === 'green' && styles.bannerGreen,
              meta.tone === 'red' && styles.bannerRed,
              meta.tone === 'amber' && styles.bannerAmber,
              meta.tone === 'blue' && styles.bannerBlue,
            ]}
          >
            <FrostedBackdrop variant="elevated" intensity={28} />
            <View style={styles.bannerTop}>
              <Ionicons
                name={meta.icon}
                size={24}
                color={
                  meta.tone === 'green'
                    ? Burgundy.mintText
                    : meta.tone === 'red'
                    ? Burgundy.redText
                    : meta.tone === 'blue'
                    ? Burgundy.blueText
                    : Burgundy.goldLight
                }
              />
              <View style={{ flex: 1 }}>
                <StatusBadge label={status.toUpperCase()} tone={meta.tone} />
                <Text style={styles.bannerHeadline}>{meta.headline}</Text>
              </View>
            </View>
            <Text style={styles.bannerDesc}>{meta.description}</Text>

            <View style={styles.bannerActions}>
              <Button
                title="Refresh status"
                variant="secondary"
                compact
                loading={refreshing}
                onPress={handleRefresh}
              />
              {canEditAndResubmit && (
                <Button
                  title={
                    status === 'Draft'
                      ? 'Continue application'
                      : status === 'Rejected'
                      ? 'Edit & resubmit'
                      : 'Upload requested docs'
                  }
                  compact
                  onPress={() => setEditingWizard(true)}
                />
              )}
              {status === 'Approved' && (
                <Button
                  title="Open workspace"
                  compact
                  onPress={() => router.replace('/manufacturer/(tabs)')}
                />
              )}
            </View>
          </View>

          {Boolean(manufacturerProfile?.rejectionReason) && (
            <View style={styles.alertBox}>
              <FrostedBackdrop />
              <Text style={styles.alertTitle}>Administrator Feedback / Rejection Reason</Text>
              <Text style={styles.alertBody}>{manufacturerProfile?.rejectionReason}</Text>
            </View>
          )}

          {Boolean(manufacturerProfile?.requestedDocsNote) && (
            <View style={styles.warnBox}>
              <FrostedBackdrop />
              <Text style={styles.warnTitle}>Requested Additional Documents</Text>
              <Text style={styles.warnBody}>{manufacturerProfile?.requestedDocsNote}</Text>
            </View>
          )}

          {/* Application Summary */}
          <View style={styles.card}>
            <FrostedBackdrop />
            <Text style={styles.cardTitle}>Application & Regulatory Summary</Text>
            {manufacturerProfile ? (
              [
                ['Company / Plant', manufacturerProfile.companyName || 'Not entered yet'],
                ['Business Type', manufacturerProfile.businessType],
                ['Owner / Contact', manufacturerProfile.contactPersonName || manufacturerProfile.fullName],
                ['Business Email', `${manufacturerProfile.businessEmail} (${manufacturerProfile.emailVerified ? 'Verified' : 'Pending'})`],
                ['Mobile Number', `${manufacturerProfile.mobileNumber} (${manufacturerProfile.mobileVerified ? 'Verified' : 'Pending'})`],
                ['PAN / GSTIN', `${manufacturerProfile.panNumber || '—'} · ${manufacturerProfile.gstin || 'No GSTIN'}`],
                ['FSSAI License', manufacturerProfile.fssaiNumber || 'Not entered yet'],
                ['Production Capacity', manufacturerProfile.productionCapacity || '—'],
                ['City / State', [manufacturerProfile.city, manufacturerProfile.state].filter(Boolean).join(', ') || '—'],
                ['Submitted At', formatDateTime(manufacturerProfile.submittedAt)],
                ['Last Reviewed', formatDateTime(manufacturerProfile.reviewedAt)],
                ['Approved At', formatDateTime(manufacturerProfile.approvedAt)],
              ].map(([k, v], idx, arr) => (
                <View key={k} style={[styles.row, idx === arr.length - 1 && styles.rowLast]}>
                  <Text style={styles.lbl}>{k}</Text>
                  <Text style={styles.val}>{v}</Text>
                </View>
              ))
            ) : (
              <View style={{ gap: 10 }}>
                <Text style={styles.emptyCopy}>
                  No manufacturer onboarding record found for {customerUser?.email ?? 'your account'}. Complete onboarding to activate your plant workspace.
                </Text>
                <Button title="Start Manufacturer Onboarding" onPress={() => setEditingWizard(true)} />
              </View>
            )}
          </View>

          {/* Uploaded Docs Summary */}
          {manufacturerDocuments.length > 0 && (
            <View style={styles.card}>
              <FrostedBackdrop />
              <Text style={styles.cardTitle}>
                Uploaded Verification Documents ({manufacturerDocuments.length})
              </Text>
              {manufacturerDocuments.map((doc, idx) => (
                <View
                  key={doc.id}
                  style={[
                    styles.docRow,
                    idx === manufacturerDocuments.length - 1 && styles.rowLast,
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.docName}>{doc.fileName}</Text>
                    <Text style={styles.docType}>
                      {doc.docType.replace(/_/g, ' ').toUpperCase()}
                      {doc.adminNote ? ` · ${doc.adminNote}` : ''}
                    </Text>
                  </View>
                  <StatusBadge
                    label={doc.verificationStatus}
                    tone={
                      doc.verificationStatus === 'Verified'
                        ? 'green'
                        : doc.verificationStatus === 'Needs Resubmission'
                        ? 'red'
                        : 'blue'
                    }
                  />
                </View>
              ))}
            </View>
          )}

          {/* Audit Timeline */}
          {manufacturerAuditLogs.length > 0 && (
            <View style={styles.card}>
              <FrostedBackdrop />
              <Text style={styles.cardTitle}>Verification Activity Timeline</Text>
              {manufacturerAuditLogs.map((log, idx) => (
                <View
                  key={log.id}
                  style={[
                    styles.auditRow,
                    idx === manufacturerAuditLogs.length - 1 && styles.rowLast,
                  ]}
                >
                  <View style={styles.auditHead}>
                    <Text style={styles.auditAction}>{log.action}</Text>
                    <Text style={styles.auditTime}>{formatDateTime(log.createdAt)}</Text>
                  </View>
                  <Text style={styles.auditMeta}>
                    Actor: {log.actorRole === 'admin' ? 'PicklePro Admin' : 'Manufacturer'}
                    {log.toStatus ? ` · Status → ${log.toStatus}` : ''}
                  </Text>
                  {Boolean(log.note) && <Text style={styles.auditNote}>{log.note}</Text>}
                </View>
              ))}
            </View>
          )}

          {customerUser?.isAdmin && (
            <Pressable
              onPress={() => router.push('/manufacturer/admin-approvals')}
              style={styles.adminQuickBtn}
            >
              <FrostedBackdrop variant="elevated" intensity={24} />
              <Ionicons name="shield-checkmark" size={18} color={Burgundy.goldLight} />
              <Text style={styles.adminQuickText}>Open Admin Manufacturer Approvals</Text>
              <Ionicons name="chevron-forward" size={16} color={Burgundy.goldLight} />
            </Pressable>
          )}

          <Button
            title="Sign out"
            variant="secondary"
            fullWidth
            onPress={() => {
              signOut();
              router.replace('/auth/login');
            }}
            style={{ marginTop: 14 }}
          />
        </View>
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 18, paddingBottom: 36, paddingTop: 14 },
  innerColumn: { width: '100%', maxWidth: 460, alignSelf: 'center', gap: 12 },
  bannerCard: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: Radii.xl,
    padding: 18,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glass,
    gap: 10,
    ...WebGlassStyle.elevated(Radii.xl),
  },
  bannerGreen: { backgroundColor: Burgundy.mintBg, borderColor: 'rgba(167, 227, 184, 0.35)' },
  bannerRed: { backgroundColor: Burgundy.redBg, borderColor: 'rgba(255, 180, 172, 0.35)' },
  bannerAmber: { backgroundColor: Burgundy.goldSoft, borderColor: Burgundy.glassBorderStrong },
  bannerBlue: { backgroundColor: Burgundy.blueBg, borderColor: 'rgba(188, 224, 247, 0.35)' },
  bannerTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bannerHeadline: {
    fontFamily: Fonts.serif,
    fontSize: 22,
    color: Burgundy.cream,
    marginTop: 4,
  },
  bannerDesc: { fontFamily: Fonts.sans, fontSize: 12, lineHeight: 18, color: Burgundy.creamSoft },
  bannerActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  alertBox: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.redBg,
    borderWidth: 1,
    borderColor: 'rgba(255, 180, 172, 0.35)',
    borderRadius: Radii.lg,
    padding: 14,
    gap: 4,
    ...WebGlassStyle.card(Radii.lg),
  },
  alertTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.redText },
  alertBody: { fontFamily: Fonts.sans, fontSize: 12, lineHeight: 17, color: Burgundy.creamSoft },
  warnBox: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.lg,
    padding: 14,
    gap: 4,
    ...WebGlassStyle.card(Radii.lg),
  },
  warnTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  warnBody: { fontFamily: Fonts.sans, fontSize: 12, lineHeight: 17, color: Burgundy.creamSoft },
  card: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 8,
    ...WebGlassStyle.card(Radii.lg),
  },
  cardTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream, marginBottom: 2 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Burgundy.glassBorder,
  },
  rowLast: { borderBottomWidth: 0, paddingBottom: 0 },
  lbl: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted },
  val: {
    fontFamily: Fonts.sansSemiBold,
    fontSize: 12,
    color: Burgundy.cream,
    textAlign: 'right',
    flex: 1,
    marginLeft: 12,
  },
  emptyCopy: { fontFamily: Fonts.sans, fontSize: 12, lineHeight: 18, color: Burgundy.creamMuted },
  docRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Burgundy.glassBorder,
  },
  docName: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  docType: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted },
  auditRow: {
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Burgundy.glassBorder,
    gap: 2,
  },
  auditHead: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  auditAction: { flex: 1, fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  auditTime: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted },
  auditMeta: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Burgundy.goldLight },
  auditNote: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  adminQuickBtn: {
    position: 'relative',
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: Radii.lg,
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    ...WebGlassStyle.card(Radii.lg),
  },
  adminQuickText: { flex: 1, fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
});

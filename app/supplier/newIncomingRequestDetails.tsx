import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BrandPalette } from '@/constants/newTheme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { SectionTitle } from '@/components/common/SectionTitle';
import { Button } from '@/components/common/Button';
import { newOpenRequestService } from '@/services/newOpenRequestService';
import { useAppStore } from '@/store/useAppStore';

export default function NewIncomingRequestDetailsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const requestId = params.id as string;
  const showToast = useAppStore((s) => s.showToast);
  const supplierUser = useAppStore((s) => s.customerUser);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);

  const [request, setRequest] = useState<any>(null);
  const [responseMsg, setResponseMsg] = useState('');
  const [offeredQty, setOfferedQty] = useState('');
  const [offeredPrice, setOfferedPrice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!requestId) return;
    newOpenRequestService
      .getAllPublishedRequests({
        userId: manufacturerProfile?.id || supplierUser?.id,
        companyName: manufacturerProfile?.companyName,
        fullName:
          manufacturerProfile?.contactPersonName ||
          manufacturerProfile?.fullName ||
          supplierUser?.fullName,
      })
      .then((list) => {
        const found = list.find((r) => r.id === requestId);
        setRequest(found);
      });
  }, [requestId, manufacturerProfile?.companyName, supplierUser?.id]);

  const handleContactChat = () => {
    router.push({
      pathname: '/supplier/newDirectManufacturerChat',
      params: { requestId },
    });
  };

  const handleSubmitResponse = async () => {
    if (!responseMsg.trim()) {
      showToast('Enter a message or quotation notes for the manufacturer.');
      return;
    }
    setSubmitting(true);
    const supplierId = supplierUser?.id || 'supplier-demo-user';
    const res = await newOpenRequestService.submitResponse(
      requestId,
      supplierId,
      responseMsg,
      offeredQty ? parseFloat(offeredQty) : undefined,
      offeredPrice ? parseFloat(offeredPrice) : undefined
    );
    setSubmitting(false);

    if (!res.ok) {
      showToast(res.error || 'Failed to submit response.');
      return;
    }

    showToast('Quotation & response submitted to Manufacturer successfully!');
    router.back();
  };

  if (!request) {
    return (
      <BurgundyCanvas style={styles.root}>
        <TopBar title="Incoming Request Details" showBack />
        <View style={styles.centerBox}>
          <Text style={styles.errorText}>Request details not found.</Text>
          <Button title="Back" onPress={() => router.back()} />
        </View>
      </BurgundyCanvas>
    );
  }

  const ingredientName = request.ingredientName ?? request.ingredient_name;
  const ingredientCategory = request.ingredientCategory ?? request.ingredient_category;
  const requiredQuantity = request.requiredQuantity ?? request.required_quantity;
  const deliveryLocation = request.deliveryLocation ?? request.delivery_location;
  const requiredDeliveryDate = request.requiredDeliveryDate ?? request.required_delivery_date;
  const qualityGrade = request.qualityGrade ?? request.quality_grade;

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title={ingredientName} showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.card, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
          <View style={styles.rowBetween}>
            <Text style={styles.catText}>{ingredientCategory}</Text>
            <StatusBadge label="OPEN REQUIREMENT" tone="green" />
          </View>
          <Text style={styles.ingName}>{ingredientName}</Text>
          <Text style={styles.qtyText}>
            Required: {requiredQuantity} {request.unit}
          </Text>

          <View style={styles.divider} />

          {request.manufacturerName && (
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Manufacturer:</Text>
              <Text style={styles.metaVal}>{request.manufacturerName}</Text>
            </View>
          )}
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Delivery Location:</Text>
            <Text style={styles.metaVal}>{deliveryLocation}</Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Required Date:</Text>
            <Text style={styles.metaVal}>{requiredDeliveryDate}</Text>
          </View>
          {qualityGrade && (
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Quality Grade:</Text>
              <Text style={styles.metaVal}>{qualityGrade}</Text>
            </View>
          )}
          {request.specifications && (
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Specifications:</Text>
              <Text style={styles.metaVal}>{request.specifications}</Text>
            </View>
          )}

          <Button
            title="Contact Manufacturer via Business Chat"
            onPress={handleContactChat}
          />
        </View>

        <SectionTitle title="Submit Quotation / Response" />
        <View style={[styles.card, WebGlassStyle.card(20)]}>
          <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
          <View style={styles.field}>
            <Text style={styles.label}>Offered Quantity</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. 500"
              placeholderTextColor={BrandPalette.textMuted}
              keyboardType="numeric"
              value={offeredQty}
              onChangeText={setOfferedQty}
            />
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>Offered Price per Unit (₹)</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. 45"
              placeholderTextColor={BrandPalette.textMuted}
              keyboardType="numeric"
              value={offeredPrice}
              onChangeText={setOfferedPrice}
            />
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>Message to Manufacturer *</Text>
            <TextInput
              style={[styles.input, styles.multiline]}
              placeholder="Describe your stock availability, quality guarantees or delivery terms..."
              placeholderTextColor={BrandPalette.textMuted}
              multiline
              numberOfLines={3}
              value={responseMsg}
              onChangeText={setResponseMsg}
            />
          </View>
          <Button
            title="Submit Quotation & Message"
            loading={submitting}
            onPress={handleSubmitResponse}
          />
        </View>
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 116, gap: 14 },
  centerBox: { padding: 32, alignItems: 'center', gap: 12 },
  errorText: { fontFamily: Fonts.sansBold, fontSize: 14, color: BrandPalette.textDark },
  card: {
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.border,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  catText: { fontFamily: Fonts.sansBold, fontSize: 10, color: BrandPalette.blue, letterSpacing: 0.8 },
  ingName: { fontFamily: Fonts.serif, fontSize: 22, color: BrandPalette.textDark },
  qtyText: { fontFamily: Fonts.sansBold, fontSize: 15, color: BrandPalette.emeraldDark },
  divider: { height: 1, backgroundColor: BrandPalette.border, marginVertical: 6 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 },
  metaLabel: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary },
  metaVal: { fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.textDark, textAlign: 'right', flex: 1, marginLeft: 12 },
  field: { gap: 4 },
  label: { fontFamily: Fonts.sansBold, fontSize: 11, color: BrandPalette.blue, letterSpacing: 0.6 },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: BrandPalette.border,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: BrandPalette.textDark,
  },
  multiline: { height: 72, textAlignVertical: 'top' },
});

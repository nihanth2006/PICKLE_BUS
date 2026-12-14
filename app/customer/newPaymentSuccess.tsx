import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BrandPalette, Fonts, Radii } from '@/constants/theme';
import {
  CustomerThemePalette,
  NewCustomerThemeCanvas,
} from '@/components/common/newCustomerThemeCanvas';
import { formatINR } from '@/utils/format';

function formatPaymentDate(raw?: string): string {
  const date = raw ? new Date(raw) : new Date();
  if (Number.isNaN(date.getTime())) {
    return new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function NewPaymentSuccessScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    orderId?: string;
    paymentId?: string;
    amount?: string;
    paidAt?: string;
  }>();

  const orderId = typeof params.orderId === 'string' && params.orderId.trim() ? params.orderId.trim() : 'PP-C-CONFIRMED';
  const paymentId = typeof params.paymentId === 'string' && params.paymentId.trim() ? params.paymentId.trim() : 'Verified';
  const amountValue = Number(params.amount ?? 0);
  const formattedAmount = Number.isFinite(amountValue) && amountValue > 0 ? formatINR(amountValue) : 'Paid';
  const formattedDate = formatPaymentDate(typeof params.paidAt === 'string' ? params.paidAt : undefined);

  const checkScale = useRef(new Animated.Value(0.45)).current;
  const checkOpacity = useRef(new Animated.Value(0)).current;
  const ringScale = useRef(new Animated.Value(0.82)).current;
  const useNativeDriver = Platform.OS !== 'web';

  useEffect(() => {
    Animated.parallel([
      Animated.timing(checkOpacity, {
        toValue: 1,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver,
      }),
      Animated.spring(checkScale, {
        toValue: 1,
        friction: 5,
        tension: 120,
        useNativeDriver,
      }),
      Animated.sequence([
        Animated.timing(ringScale, {
          toValue: 1.08,
          duration: 320,
          easing: Easing.out(Easing.cubic),
          useNativeDriver,
        }),
        Animated.spring(ringScale, {
          toValue: 1,
          friction: 6,
          tension: 90,
          useNativeDriver,
        }),
      ]),
    ]).start();
  }, [checkOpacity, checkScale, ringScale, useNativeDriver]);

  const handleViewOrder = () => {
    if (orderId && orderId !== 'PP-C-CONFIRMED') {
      router.replace(`/customer/order/${orderId}`);
      return;
    }
    router.replace('/customer/orders');
  };

  const handleContinueShopping = () => {
    router.replace('/customer/(tabs)/explore');
  };

  return (
    <NewCustomerThemeCanvas variant="shopping" style={styles.canvas}>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.heroCard}>
            <View style={styles.brandHeader}>
              <Text style={styles.brandName}>MA INTI PACHALLU</Text>
              <Text style={styles.brandSub}>PICKLEPRO · AUTHENTIC HOMESTYLE PICKLES</Text>
            </View>

            <Animated.View
              style={[
                styles.checkOuter,
                {
                  opacity: checkOpacity,
                  transform: [{ scale: ringScale }],
                },
              ]}
            >
              <Animated.View style={[styles.checkInner, { transform: [{ scale: checkScale }] }]}>
                <Ionicons name="checkmark" size={42} color="#FFFFFF" />
              </Animated.View>
            </Animated.View>

            <Text style={styles.title}>Payment Successful!</Text>
            <Text style={styles.subtitle}>
              Thank you for your order. Your payment has been verified and sent straight to our kitchen.
            </Text>
          </View>

        <View style={styles.amountPill}>
          <Text style={styles.amountLabel}>AMOUNT PAID</Text>
          <Text style={styles.amountValue}>{formattedAmount}</Text>
        </View>

        <View style={styles.receiptCard}>
          <View style={styles.receiptHeader}>
            <Ionicons name="shield-checkmark" size={18} color="#15803D" />
            <Text style={styles.receiptHeaderText}>VERIFIED PAYMENT RECEIPT</Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Order ID</Text>
            <Text style={styles.detailValue} selectable>
              #{orderId}
            </Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Razorpay Payment ID</Text>
            <Text style={styles.detailValue} selectable numberOfLines={1}>
              {paymentId}
            </Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Payment Date</Text>
            <Text style={styles.detailValue}>{formattedDate}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Status</Text>
            <View style={styles.statusTag}>
              <Text style={styles.statusTagText}>CONFIRMED</Text>
            </View>
          </View>
        </View>

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            onPress={handleViewOrder}
            style={({ pressed }) => [styles.primaryBtn, pressed && styles.btnPressed]}
          >
            <Ionicons name="receipt-outline" size={18} color={BrandPalette.white} />
            <Text style={styles.primaryBtnText}>View My Order</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={handleContinueShopping}
            style={({ pressed }) => [styles.secondaryBtn, pressed && styles.btnPressed]}
          >
            <Ionicons name="bag-handle-outline" size={18} color={BrandPalette.purple} />
            <Text style={styles.secondaryBtnText}>Continue Shopping</Text>
          </Pressable>
        </View>
        </ScrollView>
      </SafeAreaView>
    </NewCustomerThemeCanvas>
  );
}

const styles = StyleSheet.create({
  canvas: {
    flex: 1,
  },
  root: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  heroCard: {
    width: '100%',
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.xl,
    paddingVertical: 20,
    paddingHorizontal: 16,
    alignItems: 'center',
    marginBottom: 16,
  },
  scroll: {
    paddingHorizontal: 22,
    paddingTop: 28,
    paddingBottom: 36,
    alignItems: 'center',
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  brandHeader: {
    alignItems: 'center',
    marginBottom: 24,
  },
  brandName: {
    fontFamily: Fonts.serif,
    fontSize: 20,
    color: BrandPalette.emeraldDark,
    letterSpacing: 0.8,
  },
  brandSub: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    color: BrandPalette.textSecondary,
    letterSpacing: 1.1,
    marginTop: 3,
  },
  checkOuter: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: BrandPalette.emeraldSoft,
    borderWidth: 2,
    borderColor: BrandPalette.borderEmerald,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  checkInner: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: BrandPalette.emerald,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 30,
    lineHeight: 34,
    color: BrandPalette.textDark,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    lineHeight: 19,
    color: BrandPalette.textSecondary,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 18,
    paddingHorizontal: 10,
  },
  amountPill: {
    backgroundColor: BrandPalette.white,
    borderWidth: 1.5,
    borderColor: BrandPalette.blue,
    borderRadius: Radii.xl,
    paddingVertical: 12,
    paddingHorizontal: 24,
    alignItems: 'center',
    marginBottom: 18,
    width: '100%',
  },
  amountLabel: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 1,
    color: BrandPalette.blue,
  },
  amountValue: {
    fontFamily: Fonts.serif,
    fontSize: 34,
    color: BrandPalette.textDark,
    marginTop: 2,
  },
  receiptCard: {
    width: '100%',
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 12,
    marginBottom: 24,
  },
  receiptHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  receiptHeaderText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    letterSpacing: 0.8,
    color: BrandPalette.emeraldDark,
  },
  divider: {
    height: 1,
    backgroundColor: BrandPalette.borderLight,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  detailLabel: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: BrandPalette.textSecondary,
  },
  detailValue: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: BrandPalette.textDark,
    textAlign: 'right',
    flexShrink: 1,
  },
  statusTag: {
    backgroundColor: BrandPalette.emeraldSoft,
    borderWidth: 1,
    borderColor: BrandPalette.borderEmerald,
    borderRadius: Radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusTagText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    color: BrandPalette.emeraldDeep,
    letterSpacing: 0.6,
  },
  actions: {
    width: '100%',
    gap: 12,
  },
  primaryBtn: {
    width: '100%',
    minHeight: 52,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.emerald,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 20,
  },
  primaryBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 15,
    color: BrandPalette.white,
  },
  secondaryBtn: {
    width: '100%',
    minHeight: 50,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.white,
    borderWidth: 1.5,
    borderColor: BrandPalette.purple,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 20,
  },
  secondaryBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 14,
    color: BrandPalette.purple,
  },
  btnPressed: {
    opacity: 0.86,
  },
});

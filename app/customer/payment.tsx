import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandPalette, Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import {
  CustomerThemePalette,
  NewCustomerThemeCanvas,
} from '@/components/common/newCustomerThemeCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';
import { useTranslation } from '@/lib/i18n';
import { buildRazorpayCheckoutOptions } from '@/services/newRazorpayCheckoutContract';
import { resolvePaymentEndpointUrls } from '@/services/newPaymentApiClient';
import { openRazorpayMobileCheckout } from '@/services/newRazorpayMobileSdk';
import { getComboOffer } from '@/data/mock/comboOffers';
import { newOutOfStockService } from '@/services/newOutOfStockService';
import { placeCustomerOrderApi } from '@/services/newCustomerOrderService';

type CachedPendingOrder = {
  fingerprint: string;
  orderId: string;
  razorpayOrderId: string;
  amount: number;
  currency: string;
  keyId: string;
  createdAt: number;
};

type PendingVerification = {
  orderId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
};

type PaymentFailureState = {
  title: string;
  message: string;
  code?: string;
  orderId?: string;
  canRetryVerification?: boolean;
};

const ORDER_CACHE_TTL_MS = 15 * 60 * 1000;

export default function CustomerPaymentScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const cart = useAppStore((s) => s.cart);
  const promoCode = useAppStore((s) => s.promoCode);
  const selectedAddress = useAppStore((s) => s.selectedAddress);
  const placeCustomerOrder = useAppStore((s) => s.placeCustomerOrder);
  const showToast = useAppStore((s) => s.showToast);

  const methods = [
    {
      key: 'Razorpay',
      title: t('customer.checkout.razorpay', 'Razorpay Secure Payment'),
      sub: t('customer.checkout.razorpaySub', 'UPI, Debit/Credit Cards, NetBanking, Wallets'),
      icon: 'shield-checkmark-outline' as const,
    },
    {
      key: 'Cash on Delivery',
      title: t('customer.checkout.cod', 'Cash on Delivery'),
      sub: t('customer.checkout.codSub', 'Pay with cash upon doorstep delivery'),
      icon: 'cash-outline' as const,
    },
  ];

  const [method, setMethod] = useState(methods[0].key);
  const [processing, setProcessing] = useState(false);
  const [processingLabel, setProcessingLabel] = useState<string | null>(null);
  const [failureState, setFailureState] = useState<PaymentFailureState | null>(null);
  const [navigatingToSuccess, setNavigatingToSuccess] = useState(false);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingOrderRef = useRef<CachedPendingOrder | null>(null);
  const pendingVerificationRef = useRef<PendingVerification | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const subtotal = cart.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const discount = promoCode ? Math.round(subtotal * 0.1) : 0;
  const tax = Math.round((subtotal - discount) * 0.085);
  const total = subtotal - discount + tax;

  const orderFingerprint = JSON.stringify({
    address: selectedAddress,
    promoCode: promoCode || '',
    items: cart.map((i) => ({
      id: i.productId,
      size: i.sizeLabel,
      qty: i.quantity,
      unitPrice: i.unitPrice,
    })),
  });

  if (cart.length === 0 && !processing && !navigatingToSuccess) {
    return (
      <NewCustomerThemeCanvas variant="shopping" style={styles.root}>
        <TopBar title={t('customer.checkout.simulatedPaymentTitle', 'Checkout & Pay')} showBack />
        <EmptyState
          icon="cart-outline"
          title={t('customer.checkout.noPayItemsTitle', 'No items to pay for')}
          description={t(
            'customer.checkout.noPayItemsDesc',
            'Your cart is currently empty. Add pickle jars before completing payment.'
          )}
          actionLabel={t('customer.cart.browsePickles', 'Explore pickles')}
          onAction={() => router.replace('/customer/(tabs)/explore')}
        />
      </NewCustomerThemeCanvas>
    );
  }

  const getAccessToken = async (): Promise<string> => {
    const { supabase } = await import('@/lib/supabase');
    if (!supabase) return '';
    const { data: sessionRes } = await supabase.auth.getSession();
    return sessionRes.session?.access_token || '';
  };

  const getPaymentEndpoints = () =>
    resolvePaymentEndpointUrls({
      platformOS: Platform.OS,
      apiBaseUrl:
        process.env.EXPO_PUBLIC_API_URL ||
        (Constants.expoConfig?.extra?.apiBaseUrl as string | undefined),
      supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
      supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    });

  const verifyPaymentWithBackend = async (
    payload: PendingVerification,
    token: string
  ): Promise<void> => {
    const endpoints = getPaymentEndpoints();
    setProcessingLabel('Verifying payment...');

    const verifyRes = await fetch(endpoints.verifyPaymentUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...endpoints.extraHeaders,
      },
      body: JSON.stringify({
        razorpay_order_id: payload.razorpayOrderId,
        razorpay_payment_id: payload.razorpayPaymentId,
        razorpay_signature: payload.razorpaySignature,
        orderId: payload.orderId,
      }),
    });

    const verifyData = await verifyRes.json().catch(() => ({}));
    if (!verifyRes.ok || !verifyData.ok) {
      pendingVerificationRef.current = payload;
      throw new Error(verifyData.error || 'Payment signature verification failed.');
    }

    pendingOrderRef.current = null;
    pendingVerificationRef.current = null;
    setNavigatingToSuccess(true);

    useAppStore.setState((state) => ({
      cart: [],
      promoCode: '',
      customerOrders: verifyData.order
        ? [verifyData.order, ...state.customerOrders.filter((o) => o.id !== verifyData.order.id)]
        : state.customerOrders,
      toastMessage: `Order #${payload.orderId} paid & confirmed`,
    }));

    setProcessing(false);
    setProcessingLabel(null);
    router.replace({
      pathname: '/customer/newPaymentSuccess',
      params: {
        orderId: payload.orderId,
        paymentId: payload.razorpayPaymentId,
        amount: String(total),
        paidAt: new Date().toISOString(),
      },
    });
  };

  const handleRetryVerification = async () => {
    const pending = pendingVerificationRef.current;
    if (!pending || processing) return;

    setFailureState(null);
    setProcessing(true);
    try {
      const token = await getAccessToken();
      if (!token) {
        throw new Error('Please sign in to your customer account to verify this payment.');
      }
      await verifyPaymentWithBackend(pending, token);
    } catch (err: any) {
      const msg = err?.message || 'Unable to verify payment signature.';
      setProcessing(false);
      setProcessingLabel(null);
      setFailureState({
        title: 'Verification Incomplete',
        message: msg,
        orderId: pending.orderId,
        canRetryVerification: true,
      });
      showToast(msg);
    }
  };

  const handlePay = async () => {
    if (processing) return;
    setFailureState(null);
    setProcessing(true);
    setProcessingLabel('Verifying live product availability...');

    const stockRes = await newOutOfStockService.validateCartLive(
      useAppStore.getState().cart,
      useAppStore.getState().customerProducts,
      (pid) => {
        const offer = getComboOffer(pid);
        return offer ? offer.items.map((i) => i.productId) : null;
      }
    );
    if (stockRes.liveProducts && stockRes.liveProducts.length > 0) {
      useAppStore.getState().syncLiveProductAvailability(
        stockRes.liveProducts.map((p) => ({
          id: p.id,
          isAvailable: p.isAvailable,
          manualOutOfStock: p.manualOutOfStock,
        }))
      );
    }
    if (!stockRes.validation.valid) {
      const msg =
        stockRes.validation.summaryMessage ||
        'One or more items in your cart are currently Out of Stock.';
      setProcessing(false);
      setProcessingLabel(null);
      setFailureState({
        title: 'Item Out of Stock',
        message: msg,
        code: 'PRODUCT_OUT_OF_STOCK',
      });
      showToast(msg);
      return;
    }

    setProcessingLabel(method === 'Razorpay' ? 'Preparing secure checkout...' : 'Placing order...');

    if (method === 'Razorpay') {
      try {
        const token = await getAccessToken();
        if (!token) {
          throw new Error('Please sign in to your customer account before paying with Razorpay.');
        }

        const endpoints = getPaymentEndpoints();
        const cached = pendingOrderRef.current;
        const canReuseCachedOrder =
          cached !== null &&
          cached.fingerprint === orderFingerprint &&
          Date.now() - cached.createdAt < ORDER_CACHE_TTL_MS;

        let activeOrder: CachedPendingOrder;
        if (canReuseCachedOrder && cached) {
          activeOrder = cached;
        } else {
          setProcessingLabel('Creating payment order...');
          const createRes = await fetch(endpoints.createOrderUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
              ...endpoints.extraHeaders,
            },
            body: JSON.stringify({
              address: useAppStore.getState().selectedAddress,
              items: useAppStore.getState().cart,
              promoCode: useAppStore.getState().promoCode,
            }),
          });
          const createData = await createRes.json().catch(() => ({}));
          if (!createRes.ok || !createData.ok) {
            throw new Error(createData.error || 'Failed to initialize Razorpay order.');
          }

          activeOrder = {
            fingerprint: orderFingerprint,
            orderId: String(createData.orderId),
            razorpayOrderId: String(createData.razorpayOrderId),
            amount: Number(createData.amount),
            currency: String(createData.currency || 'INR'),
            keyId: String(createData.keyId),
            createdAt: Date.now(),
          };
          pendingOrderRef.current = activeOrder;
        }

        const customerUser = useAppStore.getState().customerUser;
        const checkoutOptions = buildRazorpayCheckoutOptions({
          keyId: activeOrder.keyId,
          amountInPaise: activeOrder.amount,
          currency: activeOrder.currency,
          razorpayOrderId: activeOrder.razorpayOrderId,
          customerName: customerUser?.fullName,
          customerEmail: customerUser?.email,
          customerMobile: customerUser?.mobile,
        });

        setProcessingLabel('Waiting for Razorpay...');
        const sdkResult = await openRazorpayMobileCheckout(checkoutOptions);

        if (sdkResult.status === 'cancelled') {
          setProcessing(false);
          setProcessingLabel(null);
          setFailureState(null);
          showToast(sdkResult.message);
          if (router.canGoBack()) {
            router.back();
          }
          return;
        }

        if (sdkResult.status === 'failed') {
          setProcessing(false);
          setProcessingLabel(null);
          setFailureState({
            title: 'Payment Failed',
            message: sdkResult.message,
            code: sdkResult.code,
            orderId: activeOrder.orderId,
          });
          showToast(sdkResult.message);
          return;
        }

        await verifyPaymentWithBackend(
          {
            orderId: activeOrder.orderId,
            razorpayOrderId: sdkResult.razorpayOrderId || activeOrder.razorpayOrderId,
            razorpayPaymentId: sdkResult.razorpayPaymentId,
            razorpaySignature: sdkResult.razorpaySignature,
          },
          token
        );
        return;
      } catch (err: any) {
        const msg = err?.message || 'Razorpay payment could not be completed.';
        setProcessing(false);
        setProcessingLabel(null);
        setFailureState({
          title: 'Payment Failed',
          message: msg,
          orderId: pendingOrderRef.current?.orderId,
          canRetryVerification: Boolean(pendingVerificationRef.current),
        });
        showToast(msg);
        return;
      }
    }

    // Cash on Delivery — Real Supabase-backed order placement with stock reservation,
    // manufacturer routing, authoritative invoice creation, and notifications.
    try {
      const token = await getAccessToken();
      if (!token) {
        throw new Error('Please sign in to your customer account to place an order.');
      }
      const state = useAppStore.getState();
      const placed = await placeCustomerOrderApi({
        items: state.cart.map((c) => ({
          productId: c.productId,
          name: c.name,
          maker: c.maker,
          sizeLabel: c.sizeLabel,
          unitPrice: c.unitPrice,
          quantity: c.quantity,
          image: c.image,
        })),
        address: state.selectedAddress,
        paymentMethod: method,
        promoCode: state.promoCode || undefined,
        customerName: state.customerUser?.fullName,
        customerPhone: state.customerUser?.mobile,
        customerEmail: state.customerUser?.email,
      });

      const primary = placed.order;
      setNavigatingToSuccess(true);
      useAppStore.setState((prev) => ({
        cart: [],
        promoCode: '',
        customerOrders: [
          {
            id: primary.id,
            date: primary.dateLabel,
            status: primary.statusLabel as any,
            expectedDate: primary.expectedDate,
            items: primary.items.map((it) => ({
              productId: it.productId,
              name: it.name,
              maker: it.maker,
              sizeLabel: it.sizeLabel,
              unitPrice: it.unitPrice,
              quantity: it.quantity,
              image: it.image,
            })),
            subtotal: primary.subtotal,
            discount: primary.discount,
            tax: primary.tax,
            total: primary.total,
            address: primary.deliveryAddress,
            paymentMethod: primary.paymentMethod,
            timeline: primary.timeline.map((step) => ({
              label: step.label,
              timestamp: step.timestamp,
              completed: step.completed,
              current: step.current,
              note: step.note,
            })),
          },
          ...prev.customerOrders.filter((o) => o.id !== primary.id),
        ],
        toastMessage: `Order #${primary.orderNumber} placed successfully`,
      }));

      setProcessing(false);
      setProcessingLabel(null);
      router.replace({
        pathname: '/customer/order-confirmation',
        params: { orderId: primary.id, total: String(primary.total) },
      });
    } catch (err: any) {
      const msg = err?.message || 'Unable to place your order right now.';
      setProcessing(false);
      setProcessingLabel(null);
      setFailureState({
        title: 'Order Placement Failed',
        message: msg,
      });
      showToast(msg);
    }
  };

  return (
    <NewCustomerThemeCanvas variant="shopping" style={styles.root}>
      <TopBar title={t('customer.checkout.simulatedPaymentTitle', 'Checkout & Pay')} showBack />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={[styles.amountBox, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
          <Text style={styles.amountLabel}>{t('customer.checkout.amountPayable', 'AMOUNT PAYABLE')}</Text>
          <Text style={styles.amountValue}>{formatINR(total)}</Text>
        </View>

        {failureState ? (
          <View style={styles.failureCard} accessibilityRole="alert">
            <View style={styles.failureHeader}>
              <View style={styles.failureIconCircle}>
                <Ionicons name="close-circle" size={26} color="#DC2626" />
              </View>
              <View style={styles.failureCopy}>
                <Text style={styles.failureBrand}>MA INTI PACHALLU</Text>
                <Text style={styles.failureTitle}>{failureState.title}</Text>
              </View>
              {failureState.code ? (
                <View style={styles.failureCodePill}>
                  <Text style={styles.failureCodeText}>{failureState.code}</Text>
                </View>
              ) : null}
            </View>

            <Text style={styles.failureMessage}>{failureState.message}</Text>

            {failureState.orderId ? (
              <Text style={styles.failureOrderRef}>Order Ref: #{failureState.orderId}</Text>
            ) : null}

            <View style={styles.failureActions}>
              {failureState.canRetryVerification ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={handleRetryVerification}
                  style={({ pressed }) => [styles.retryBtn, pressed && styles.btnPressed]}
                >
                  <Ionicons name="shield-checkmark-outline" size={17} color={BrandPalette.white} />
                  <Text style={styles.retryBtnText}>Retry Verification</Text>
                </Pressable>
              ) : null}

              <Pressable
                accessibilityRole="button"
                onPress={handlePay}
                style={({ pressed }) => [styles.retryBtn, pressed && styles.btnPressed]}
              >
                <Ionicons name="refresh" size={17} color={BrandPalette.white} />
                <Text style={styles.retryBtnText}>Retry Payment</Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={() => setFailureState(null)}
                style={({ pressed }) => [styles.dismissFailureBtn, pressed && styles.btnPressed]}
              >
                <Text style={styles.dismissFailureText}>Change Payment Method</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        <Text style={styles.sectionTitle}>{t('customer.checkout.selectMethod', 'Select payment method')}</Text>

        <View style={styles.list}>
          {methods.map((m) => {
            const active = m.key === method;
            return (
              <Pressable
                key={m.key}
                onPress={() => {
                  setFailureState(null);
                  setMethod(m.key);
                }}
                style={[
                  styles.methodCard,
                  WebGlassStyle.card(20),
                  active && styles.methodActive,
                ]}
              >
                <FrostedBackdrop
                  intensity={active ? 28 : 22}
                  variant={active ? 'elevated' : 'default'}
                  highlightOpacity={active ? 0.24 : 0.18}
                />
                <View style={styles.iconBox}>
                  <Ionicons name={m.icon} size={20} color={Burgundy.goldLight} />
                </View>
                <View style={styles.methodCopy}>
                  <Text style={styles.methodTitle}>{m.title}</Text>
                  <Text style={styles.methodSub}>{m.sub}</Text>
                </View>
                <Ionicons
                  name={active ? 'checkmark-circle' : 'ellipse-outline'}
                  size={20}
                  color={active ? Burgundy.goldLight : Burgundy.creamMuted}
                />
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }, WebGlassStyle.capsule(26)]}>
        <FrostedBackdrop intensity={36} variant="capsule" highlightOpacity={0.2} />
        <View style={styles.footerInner}>
          <Button
            title={
              processing && processingLabel
                ? processingLabel
                : t('customer.checkout.payNow', 'Confirm & pay · {{amount}}', { amount: formatINR(total) })
            }
            loading={processing}
            fullWidth
            onPress={handlePay}
          />
        </View>
      </View>
    </NewCustomerThemeCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 108,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  failureCard: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1.5,
    borderColor: '#FCA5A5',
    borderRadius: Radii.xl,
    padding: 16,
    marginBottom: 18,
    gap: 10,
  },
  failureHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  failureIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  failureCopy: {
    flex: 1,
    gap: 1,
  },
  failureBrand: {
    fontFamily: Fonts.sansBold,
    fontSize: 9,
    letterSpacing: 0.9,
    color: '#B91C1C',
  },
  failureTitle: {
    fontFamily: Fonts.serif,
    fontSize: 20,
    color: '#7F1D1D',
  },
  failureCodePill: {
    backgroundColor: '#FEE2E2',
    borderRadius: Radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  failureCodeText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    color: '#991B1B',
  },
  failureMessage: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    lineHeight: 19,
    color: '#7F1D1D',
  },
  failureOrderRef: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: '#B91C1C',
  },
  failureActions: {
    gap: 8,
    marginTop: 4,
  },
  retryBtn: {
    minHeight: 46,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.emerald,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  retryBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 14,
    color: BrandPalette.white,
  },
  dismissFailureBtn: {
    minHeight: 42,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.blue,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  dismissFailureText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: BrandPalette.blue,
  },
  btnPressed: {
    opacity: 0.85,
  },
  amountBox: {
    backgroundColor: BrandPalette.blue,
    borderWidth: 1,
    borderColor: BrandPalette.blueDark,
    borderRadius: Radii.xl,
    padding: 18,
    marginBottom: 20,
    overflow: 'hidden',
    position: 'relative',
  },
  amountLabel: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 0.8, color: 'rgba(255,255,255,0.85)' },
  amountValue: { fontFamily: Fonts.serif, fontSize: 34, color: BrandPalette.white, marginTop: 4 },
  sectionTitle: { fontFamily: Fonts.serif, fontSize: 20, color: BrandPalette.textDark, marginBottom: 10 },
  list: { gap: 10 },
  methodCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    borderRadius: Radii.lg,
    padding: 14,
    overflow: 'hidden',
    position: 'relative',
  },
  methodActive: {
    borderWidth: 1.5,
    borderColor: BrandPalette.blue,
    backgroundColor: BrandPalette.blueSoft,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: BrandPalette.blueSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  methodCopy: { flex: 1, gap: 2 },
  methodTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: BrandPalette.textDark },
  methodSub: { fontFamily: Fonts.sans, fontSize: 11, color: BrandPalette.textSecondary },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: BrandPalette.purple,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 18,
    paddingTop: 12,
    alignItems: 'center',
    overflow: 'hidden',
  },
  footerInner: {
    width: '100%',
    maxWidth: 460,
  },
});


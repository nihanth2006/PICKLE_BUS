import RazorpayCheckout from 'react-native-razorpay';
import {
  classifyRazorpaySdkError,
  type RazorpaySdkExecutionResult,
  type RazorpaySdkOptionsPayload,
} from './newRazorpayCheckoutContract';

export async function openRazorpayMobileCheckout(
  options: RazorpaySdkOptionsPayload
): Promise<RazorpaySdkExecutionResult> {
  try {
    const response = await RazorpayCheckout.open({
      ...options,
      amount: String(options.amount),
    });

    const paymentId = String(response?.razorpay_payment_id || '').trim();
    const orderId = String(response?.razorpay_order_id || options.order_id || '').trim();
    const signature = String(response?.razorpay_signature || '').trim();

    if (!paymentId || !signature) {
      return {
        status: 'failed',
        message: 'Razorpay returned an incomplete payment response.',
      };
    }

    return {
      status: 'success',
      razorpayPaymentId: paymentId,
      razorpayOrderId: orderId,
      razorpaySignature: signature,
    };
  } catch (err: any) {
    const classified = classifyRazorpaySdkError(err);
    if (classified.cancelled) {
      return {
        status: 'cancelled',
        message: classified.message,
      };
    }
    return {
      status: 'failed',
      code: classified.code,
      message: classified.message,
    };
  }
}

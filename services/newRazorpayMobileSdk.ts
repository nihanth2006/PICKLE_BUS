import {
  classifyRazorpaySdkError,
  type RazorpaySdkExecutionResult,
  type RazorpaySdkOptionsPayload,
} from './newRazorpayCheckoutContract';

function loadRazorpayWebScript(): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      resolve(false);
      return;
    }
    if ((window as any).Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean((window as any).Razorpay)), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean((window as any).Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export async function openRazorpayMobileCheckout(
  options: RazorpaySdkOptionsPayload
): Promise<RazorpaySdkExecutionResult> {
  const loaded = await loadRazorpayWebScript();
  if (!loaded || typeof window === 'undefined' || !(window as any).Razorpay) {
    return {
      status: 'failed',
      message:
        'Unable to load Razorpay Checkout. On mobile devices, please use the PicklePro Android/iOS development build.',
    };
  }

  return new Promise<RazorpaySdkExecutionResult>((resolve) => {
    let settled = false;
    const finish = (result: RazorpaySdkExecutionResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    try {
      const rzp = new (window as any).Razorpay({
        ...options,
        handler: (response: any) => {
          const paymentId = String(response?.razorpay_payment_id || '').trim();
          const orderId = String(response?.razorpay_order_id || options.order_id || '').trim();
          const signature = String(response?.razorpay_signature || '').trim();
          if (!paymentId || !signature) {
            finish({
              status: 'failed',
              message: 'Razorpay returned an incomplete payment response.',
            });
            return;
          }
          finish({
            status: 'success',
            razorpayPaymentId: paymentId,
            razorpayOrderId: orderId,
            razorpaySignature: signature,
          });
        },
        modal: {
          ondismiss: () => {
            finish({
              status: 'cancelled',
              message: 'Payment cancelled. Your order was not charged.',
            });
          },
        },
      });

      if (typeof rzp.on === 'function') {
        rzp.on('payment.failed', (resp: any) => {
          const classified = classifyRazorpaySdkError(resp);
          finish({
            status: classified.cancelled ? 'cancelled' : 'failed',
            code: classified.code,
            message: classified.message,
          });
        });
      }

      rzp.open();
    } catch (err: any) {
      const classified = classifyRazorpaySdkError(err);
      finish({
        status: classified.cancelled ? 'cancelled' : 'failed',
        code: classified.code,
        message: classified.message,
      });
    }
  });
}

export type SupportMessageSender = 'user' | 'support' | 'admin';

export interface SupportMessage {
  id: string;
  sender: SupportMessageSender;
  text: string;
  timestamp: number;
  ticketRef?: string;
  topic?: string;
}

export interface SupportTopicChip {
  id:
    | 'fare'
    | 'refund'
    | 'driver'
    | 'lost_item'
    | 'account'
    | 'booking'
    | 'safety';
  label: string;
  promptText: string;
}

export const SUPPORT_TOPIC_CHIPS: SupportTopicChip[] = [
  {
    id: 'fare',
    label: 'Fare / Price',
    promptText: 'I have a question about my ride fare or pricing.',
  },
  {
    id: 'refund',
    label: 'Refund / Wallet',
    promptText: 'I need help with a wallet refund or payment issue.',
  },
  {
    id: 'driver',
    label: 'Driver Late / No-Show',
    promptText: 'My driver is late or did not arrive at pickup.',
  },
  {
    id: 'lost_item',
    label: 'Lost Item',
    promptText: 'I left an item inside the vehicle after my ride.',
  },
  {
    id: 'account',
    label: 'Account / Login',
    promptText: 'I need help with my account, login, or verification.',
  },
  {
    id: 'booking',
    label: 'Booking / Cancellation',
    promptText: 'I need help cancelling or managing a ride booking.',
  },
  {
    id: 'safety',
    label: 'Safety / Emergency',
    promptText: 'I need urgent safety help regarding a ride.',
  },
];

export function generateTicketRef(): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  return `SUP-${num}`;
}

export function formatSupportTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString('en-PK', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function buildInitialSupportMessage(
  ticketRef: string,
  userRole: 'customer' | 'driver'
): SupportMessage {
  return {
    id: `sup_welcome_${Date.now()}`,
    sender: 'support',
    ticketRef,
    topic: 'welcome',
    timestamp: Date.now(),
    text:
      userRole === 'driver'
        ? `Assalam-o-Alaikum Captain! Welcome to BidDrive / Arifwala PK In-App Support (${ticketRef}). Send a message or tap a topic below for an instant reply.`
        : `Assalam-o-Alaikum! Welcome to BidDrive / Arifwala PK In-App Support (${ticketRef}). Send your message below or tap a quick topic for an instant reply — no phone call needed.`,
  };
}

export interface AutoReplyResult {
  topic: string;
  replyText: string;
}

export function generateSupportAutoReply(
  rawText: string,
  ticketRef: string
): AutoReplyResult {
  const text = rawText.trim().toLowerCase();

  // 1. Safety / Emergency
  if (
    /\b(safety|emergency|danger|unsafe|accident|crash|harass|threat|sos|urgent|police|15|1122|bachao|khatra)\b/i.test(
      text
    )
  ) {
    return {
      topic: 'safety',
      replyText: `Message received [${ticketRef}]. Your safety request has been flagged for priority in-app review and our team will follow up here.\n\nNext steps:\n• If you are in immediate danger, contact Rescue 1122 or Police 15 right away.\n• Open the Safety panel from the side menu to start audio recording or send an Emergency SMS with your live location.\n• Reply here with your pickup/drop-off route so our Safety Desk can lock the trip record.`,
    };
  }

  // 2. Lost Item
  if (
    /\b(lost|forgot|left|item|bag|phone|mobile|wallet item|keys|purse|laptop|parcel|saman|bhool|chhoot|reh gaya)\b/i.test(
      text
    )
  ) {
    return {
      topic: 'lost_item',
      replyText: `Message received [${ticketRef}]. Our team has logged your lost-item report and will respond right here in-app.\n\nNext steps:\n• Open My Rides from the side menu to view the driver's name, vehicle model, and number plate.\n• Reply here with your ride date/route and a short description of the item so Support can coordinate with the driver in-app.`,
    };
  }

  // 3. Driver Late / No-Show
  if (
    /\b(late|no-show|no show|did not arrive|didn't arrive|not coming|waiting|delay|driver|captain|wait|der|nahi aaya|nahi aya)\b/i.test(
      text
    )
  ) {
    return {
      topic: 'driver',
      replyText: `Message received [${ticketRef}]. We have recorded your driver-delay report and our dispatch team will review it in-app.\n\nNext steps:\n• Check the driver's live map location on your active trip screen.\n• If the driver has not moved for 3–5 minutes or did not arrive, cancel the trip and choose another nearby offer.\n• If a cancellation fee was applied due to a driver no-show, reply with the route here and we will review a fee waiver in-app.`,
    };
  }

  // 4. Refund / Wallet / Payment
  if (
    /\b(refund|wallet|easypaisa|jazzcash|bank|cashout|cash out|payout|deduct|charged twice|double charge|balance|money|paise|payment|topup|top-up|withdraw)\b/i.test(
      text
    )
  ) {
    return {
      topic: 'refund',
      replyText: `Message received [${ticketRef}]. Your wallet/refund query is queued for our Finance desk and we will reply in-app.\n\nNext steps:\n• Wallet top-ups, ride deductions, and payouts are listed under Wallet -> Transactions.\n• Reply here with the transaction date, Rs. amount, and payment method (EasyPaisa, JazzCash, Bank, or Cash) so we can verify or credit any adjustment.`,
    };
  }

  // 5. Fare / Price
  if (
    /\b(fare|price|kiraya|rate|overcharge|expensive|estimate|bid|cost|fee|tax|pricing|zyda|zyada)\b/i.test(
      text
    )
  ) {
    return {
      topic: 'fare',
      replyText: `Message received [${ticketRef}]. Our team has logged your fare inquiry and will respond in-app.\n\nNext steps:\n• BidDrive uses passenger fare offers alongside live Admin base/per-km estimates (shown in your Ride History receipt).\n• If a driver asked for more than the agreed fare, reply here with the pickup/drop-off and amount paid so we can audit the trip.`,
    };
  }

  // 6. Account / Login / Verification
  if (
    /\b(account|login|log in|sign in|signin|signup|sign up|otp|verify|verification|cnic|profile|password|blocked|suspended|gmail|document|license)\b/i.test(
      text
    )
  ) {
    return {
      topic: 'account',
      replyText: `Message received [${ticketRef}]. Your account/verification request is saved and our onboarding team will respond here in-app.\n\nNext steps:\n• Sign-in requires Google authentication with a verified Gmail address.\n• For CNIC, photo, or driver document checks, verify all required slots are uploaded in your Profile/Registration tab — Admin approval updates automatically in-app.`,
    };
  }

  // 7. Booking / Cancellation
  if (
    /\b(book|booking|cancel|cancelled|canceled|schedule|intercity|courier|freight|reschedule|ride)\b/i.test(
      text
    )
  ) {
    return {
      topic: 'booking',
      replyText: `Message received [${ticketRef}]. Your booking/cancellation message has been received and our team will follow up in-app.\n\nNext steps:\n• You can adjust your offered fare or tap Cancel on the active bidding screen before a driver arrives.\n• Need help with a specific City Ride, City-to-City, or Courier order? Reply here with your pickup and destination.`,
    };
  }

  // 8. Acknowledgement Fallback
  return {
    topic: 'general',
    replyText: `Message received [${ticketRef}]. Thank you for contacting BidDrive / Arifwala PK Support — our team has received your message and will respond here in-app.\n\nYou can also tap one of the quick topic buttons above (Fare, Refund/Wallet, Driver Delay, Lost Item, Account, Booking, or Safety) or share your ride route and Rs. amount for faster assistance.`,
  };
}

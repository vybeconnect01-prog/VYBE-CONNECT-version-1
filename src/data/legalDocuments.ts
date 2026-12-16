export interface LegalSection {
  number: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

export const SUPPORT_EMAILS = {
  general: 'Vybeconnect01@gmail.com',
  payments: 'vybepaymentshq@gmail.com',
} as const;

export const TERMS_META = {
  platform: 'VYBE CONNECT',
  version: '1.1',
  effectiveDate: '19 November 2026',
  governingLaw: 'Republic of Kenya',
  email: SUPPORT_EMAILS.general,
  paymentsEmail: SUPPORT_EMAILS.payments,
  website: 'https://vybeconnect.app',
  tagline: 'WATCH + MATCH + CHAT + CREATE + EARN.',
};

export const TERMS_AND_CONDITIONS: LegalSection[] = [
  {
    number: '1',
    title: 'INTRODUCTION',
    paragraphs: [
      'Welcome to Vybe Connect.',
      'Vybe Connect is an international social networking and digital entertainment platform providing services including short-form videos, content discovery, friends & social matching, messaging, communities, live streaming, virtual gifts, digital creator monetisation and other related services.',
      'These Terms and Conditions govern access to and use of Vybe Connect.',
      'By creating an account, accessing or using the platform, you agree to comply with these Terms and Conditions and all applicable platform policies.',
      'If you do not agree, you must not use the platform.',
    ],
  },
  {
    number: '2',
    title: 'AGE REQUIREMENTS',
    paragraphs: [
      'Vybe Connect is intended for users aged 18 years and above.',
      'By registering, you confirm that:',
      'Vybe Connect may request age or identity verification where necessary. Accounts found to violate age requirements may be restricted or terminated in accordance with applicable law. Users must not falsify their age or bypass age-verification systems.',
    ],
    bullets: [
      'You are at least 18 years old.',
      'You have the legal capacity to enter into these terms.',
      'Your registration information is accurate.',
      "You will comply with the platform's policies.",
    ],
  },
  {
    number: '3',
    title: 'ACCOUNT REGISTRATION',
    paragraphs: [
      'Users are responsible for maintaining accurate account information and protecting their login credentials.',
      'Vybe Connect may restrict accounts involved in suspicious or prohibited activities. For account access, login, or profile support, contact Vybeconnect01@gmail.com.',
    ],
    bullets: [
      'Create accounts using false identities.',
      'Impersonate another individual.',
      'Sell or rent your account.',
      'Share access without authorisation.',
      "Access another person's account without permission.",
      'Use the platform for fraudulent activities.',
    ],
  },
  {
    number: '4',
    title: 'PLATFORM OWNERSHIP',
    paragraphs: [
      'Vybe Connect and its respective rights holders retain ownership of their intellectual property, including:',
      'Users are prohibited from copying, reproducing, modifying, reverse engineering or commercially exploiting protected platform materials without written permission, except where permitted by law. Nothing in these terms transfers ownership of Vybe Connect intellectual property to users.',
    ],
    bullets: [
      'Platform name, brand identity, logos, and trademarks.',
      'Original software, application architecture, and proprietary designs.',
      'Original graphics, animations, digital assets, and platform documentation.',
    ],
  },
  {
    number: '5',
    title: 'USER-GENERATED CONTENT',
    paragraphs: [
      'Users retain ownership of content they create and upload, subject to applicable third-party rights.',
      'By uploading content, you grant Vybe Connect a non-exclusive, worldwide, royalty-free licence to host, store, reproduce, display, distribute and technically adapt that content as reasonably necessary to operate, maintain, improve and promote the platform.',
      'Vybe Connect may remove content that violates these terms or creates legal or safety risks.',
    ],
    bullets: [
      'You own your content or have permission to use it.',
      "Your content does not unlawfully infringe another person's rights.",
      'You have obtained necessary permissions.',
      'Your content complies with applicable laws and platform policies.',
    ],
  },
  {
    number: '6',
    title: 'USER RESPONSIBILITIES',
    paragraphs: [
      'Users are responsible for their own conduct and content, subject to applicable law.',
    ],
    bullets: [
      'Respect other users, privacy, and consent.',
      'Provide accurate information and protect account credentials.',
      'Follow community guidelines and respect intellectual property.',
      'Avoid fraudulent activities and use platform features responsibly.',
    ],
  },
  {
    number: '7',
    title: 'PROHIBITED ACTIVITIES',
    paragraphs: [
      'Vybe Connect reserves the right to investigate suspected violations and take appropriate action.',
    ],
    bullets: [
      'Fraud, scams, payment manipulation, and fake creator earnings.',
      'Harassment, intimidation, impersonation, and unauthorised account access.',
      'Artificial engagement, malicious software, and exploitation of vulnerabilities.',
      'Intellectual property infringement, unlawful content distribution, and security circumvention.',
    ],
  },
  {
    number: '8',
    title: 'PLATFORM FEATURES',
    paragraphs: [
      'Vybe Connect may introduce, modify, suspend or discontinue features where reasonably necessary, subject to applicable law and appropriate notice.',
    ],
    bullets: [
      'Home video feed, Discover, Friends, Match, Create, Communities, and Inbox & messaging.',
      'Live streaming, Virtual gifting, Creator Centre, Wallet, Premium subscriptions, Notifications, Leaderboards, and Advertising services.',
    ],
  },
  {
    number: '9',
    title: 'VIRTUAL CURRENCY – VYBE COINS',
    paragraphs: [
      'Vybe Connect operates a virtual currency known as Vybe Coins (VC). Vybe Coins may be purchased and used for eligible digital features, including virtual gifts.',
      'Vybe Connect may modify coin packages and prices with appropriate notice, subject to applicable law. Purchased coins and creator earnings are maintained separately. For missing coins or wallet balance issues, contact vybepaymentshq@gmail.com.',
    ],
    bullets: [
      '1. Vybe Coins are digital platform credits.',
      '2. They are not legal tender.',
      '3. They are not bank deposits.',
      '4. They do not represent company ownership.',
      '5. They do not automatically have cash redemption value.',
      '6. Their use is subject to applicable platform conditions.',
      '7. Promotional bonus coins are tracked separately from purchased coins and are not automatically redeemable for cash.',
    ],
  },
  {
    number: '10',
    title: 'VIRTUAL GIFTS',
    paragraphs: [
      'Users may send eligible virtual gifts to creators and other permitted recipients. Gift purchases and transactions are subject to the displayed coin prices and applicable payment conditions.',
      'Once a gift transaction has been successfully completed, it may not be reversible except where a refund is required by law or authorised under the applicable refund policy.',
      'Vybe Connect may investigate suspicious gifting activity and fraudulent transactions.',
    ],
  },
  {
    number: '11',
    title: 'CREATOR MONETISATION',
    paragraphs: [
      'Vybe Connect may provide eligible creators with opportunities to earn through virtual gifts and other approved monetisation programmes.',
      'The standard revenue-sharing arrangement on eligible monetary gifts is: VYBE CONNECT: 30% | CREATOR: 70%.',
      'Example: For $200.00 USD in eligible gross gift value, the creator receives $140.00 USD (70%) and Vybe Connect receives $60.00 USD (30%). Promotional bonus coin gifts do not generate cash withdrawal entitlements unless explicitly authorised.',
      'Applicable payment fees, taxes, refunds and other permitted adjustments must be disclosed in the Creator Monetisation Policy. Vybe Connect does not guarantee any particular creator income.',
    ],
    bullets: [
      'Earnings are based on qualifying transactions and eligibility requirements.',
      'Pending earnings may require verification; fraudulent transactions may be investigated.',
      'Withdrawals are subject to approval and applicable requirements.',
    ],
  },
  {
    number: '12',
    title: 'CREATOR WITHDRAWALS',
    paragraphs: [
      'Eligible creators may request withdrawals of available earnings.',
      'Vybe Connect may temporarily delay withdrawals where reasonably necessary to investigate suspicious transactions, fraud, payment disputes or legal compliance matters. Users will be informed of applicable withdrawal conditions. For creator payment and withdrawal enquiries, email vybepaymentshq@gmail.com.',
    ],
    bullets: [
      'Identity verification and account verification.',
      'Minimum withdrawal thresholds and accurate payout information.',
      'Transaction verification and compliance checks.',
    ],
  },
  {
    number: '13',
    title: 'PAYMENT PROCESSING',
    paragraphs: [
      'Vybe Connect uses authorised third-party payment providers, including Paystack, PayPal, and other supported payment services.',
      'All payment transactions must be independently verified by the platform backend before coins or subscriptions are credited. Third-party payment providers may apply separate fees and conditions.',
      'For all payment-related enquiries — including coin purchases, Paystack or PayPal transactions, failed payments, duplicate charges, missing coins, wallet balance discrepancies, or refund requests — contact vybepaymentshq@gmail.com.',
    ],
    bullets: [
      'Do not use stolen payment credentials or submit fraudulent payment claims.',
      'Do not manipulate payment notifications, exploit errors, or attempt duplicate wallet credits.',
    ],
  },
  {
    number: '14',
    title: 'PREMIUM SUBSCRIPTIONS',
    paragraphs: [
      'Vybe Connect may offer paid subscription services, including Basic Premium, Pro and Ultimate.',
      'Subscription information clearly discloses price, billing frequency, included benefits, renewal conditions, cancellation procedures, and applicable refund terms. Users are responsible for reviewing subscription conditions before purchasing. Billing support is handled via vybepaymentshq@gmail.com.',
    ],
  },
  {
    number: '15',
    title: 'ACCOUNT SUSPENSION AND TERMINATION',
    paragraphs: [
      'Vybe Connect reserves the right to investigate policy violations and take proportionate enforcement action, including content removal, feature restrictions, temporary suspension, monetisation suspension, withdrawal review, or permanent account termination.',
      'Where reasonably practicable, users will receive explanations for significant enforcement decisions and access to an appropriate appeal process via Vybeconnect01@gmail.com. Termination does not automatically remove legitimate financial obligations or legally enforceable creator earnings.',
    ],
  },
  {
    number: '16',
    title: 'CONTENT MODERATION',
    paragraphs: [
      'Vybe Connect uses automated systems and human moderation to identify and review prohibited content. The platform may remove or restrict content that violates these Terms and Conditions, Community Guidelines, applicable laws, intellectual property rights, or user safety requirements.',
      'Users may report inappropriate content in-app or by emailing Vybeconnect01@gmail.com and appeal eligible moderation decisions.',
    ],
  },
  {
    number: '17',
    title: 'LIVE STREAMING',
    paragraphs: [
      'Users who access live-streaming services must follow platform rules. Creators must not use live streaming for fraudulent, unlawful, exploitative or abusive activities.',
      'Vybe Connect may restrict or terminate broadcasts where necessary to protect users or enforce platform policies. Live-streaming monetisation is subject to creator eligibility and the applicable revenue-sharing conditions.',
    ],
  },
  {
    number: '18',
    title: 'PRIVACY AND PERSONAL INFORMATION',
    paragraphs: [
      'Vybe Connect processes personal information in accordance with its Privacy Policy and applicable data protection laws, including the Kenya Data Protection Act, 2019 and international privacy standards.',
      'Vybe Connect implements appropriate technical and organisational safeguards to protect personal information. Users may exercise applicable data protection rights through the official support email: Vybeconnect01@gmail.com.',
    ],
  },
  {
    number: '19',
    title: 'THIRD-PARTY SERVICES',
    paragraphs: [
      'Vybe Connect integrates third-party providers for payment processing, cloud hosting, video infrastructure, analytics and notifications. Such providers operate under separate terms and privacy policies. Vybe Connect is not responsible for independent third-party services beyond its legal responsibilities.',
    ],
  },
  {
    number: '20',
    title: 'PLATFORM AVAILABILITY',
    paragraphs: [
      'Vybe Connect aims to provide reliable services but does not guarantee uninterrupted operation. Temporary interruptions may result from maintenance, technical failures, network interruptions, security updates, third-party outages, or infrastructure problems. The platform will take reasonable steps to restore affected services.',
    ],
  },
  {
    number: '21',
    title: 'LIMITATION OF LIABILITY',
    paragraphs: [
      'To the maximum extent permitted by applicable law, Vybe Connect shall not be responsible for indirect or consequential losses arising from circumstances beyond its reasonable control.',
      'Vybe Connect does not guarantee specific follower numbers, video views, creator income, continuous availability, guaranteed engagement, or accuracy of all user-generated content. Nothing in these terms excludes liability that cannot legally be excluded or limited under applicable law.',
    ],
  },
  {
    number: '22',
    title: 'INDEMNIFICATION',
    paragraphs: [
      "To the extent permitted by applicable law, users may be responsible for reasonable claims, losses and expenses arising directly from their unlawful conduct, infringement of third-party rights or material breach of these terms. This does not apply to losses caused by Vybe Connect's own unlawful conduct.",
    ],
  },
  {
    number: '23',
    title: 'CHANGES TO TERMS',
    paragraphs: [
      "Vybe Connect reserves the right to update these Terms and Conditions when reasonably necessary. Material changes will be communicated through appropriate notification methods. The latest version and effective date will be displayed through the platform's legal information section. Where fresh consent is legally required, Vybe Connect will request it.",
    ],
  },
  {
    number: '24',
    title: 'ACCOUNT CLOSURE',
    paragraphs: [
      'Users may request account closure through the available account settings or by contacting Vybeconnect01@gmail.com. Personal information will be handled according to the Privacy Policy and applicable legal requirements. Certain financial and legal records may be retained where necessary or legally required.',
    ],
  },
  {
    number: '25',
    title: 'GOVERNING LAW AND DISPUTES',
    paragraphs: [
      'These Terms and Conditions are governed by the laws of the Republic of Kenya. Disputes should first be addressed through appropriate communication and dispute-resolution procedures. Where necessary, disputes may be referred to the competent courts of Kenya. Mandatory consumer rights and statutory protections remain unaffected.',
    ],
  },
  {
    number: '26',
    title: 'SEVERABILITY',
    paragraphs: [
      'If any provision of these terms is found unenforceable, the remaining provisions will continue to apply to the extent permitted by law.',
    ],
  },
  {
    number: '27',
    title: 'ENTIRE AGREEMENT',
    paragraphs: [
      'These Terms and Conditions, together with the Privacy Policy, Community Guidelines, Creator Monetisation Policy and applicable supplementary agreements, govern the relationship between Vybe Connect and its users.',
    ],
  },
  {
    number: '28',
    title: 'OFFICIAL CONTACT INFORMATION',
    paragraphs: [
      'For account, profile, reporting, harassment, content, technical, legal, and general customer support: Vybeconnect01@gmail.com',
      'For payment complaints (coin purchases, Paystack, PayPal, failed transactions, missing coins, wallet balances, refunds, duplicate charges, and creator payouts): vybepaymentshq@gmail.com',
      'Platform Operator: VYBE CONNECT | Official Portal: https://vybeconnect.app',
    ],
  },
];

export const PRIVACY_POLICY_SUMMARY = [
  {
    title: '1. Data Controller & Lawful Basis (Kenya Data Protection Act, 2019)',
    detail:
      'Vybe Connect acts as the data controller for personal information processed across our social networking, messaging, live streaming, and creator economy services. Personal identifiers (email, authentication tokens, birth year, and privacy preferences) are stored separately from public creator profiles and processed lawfully for account operation, safety moderation, payment verification, and legal compliance.',
  },
  {
    title: '2. Mobile Contact Synchronization & Hash Privacy',
    detail:
      'Contact access on Vybe Connect is strictly optional and only requested after explicit operating system permission. Phone numbers are never uploaded in plain text, never publicly exposed to other users, and are converted locally on your device using one-way SHA-256 cryptographic hashing solely to suggest friends you already know. Friend requests and invitations are never sent automatically, and you may revoke permission and clear synced hashes at any time inside Friends > Contacts.',
  },
  {
    title: '3. Age, Messaging & Discover Protections',
    detail:
      'Users must be 18+ to access creator monetisation, live broadcasting, Paystack/PayPal coin top-ups, and open discovery. Users control who can send them messages (Everyone, Followers, or Nobody) and profile visibility (Public or Followers Only).',
  },
  {
    title: '4. Payment & Financial Record Security',
    detail:
      'Card, mobile money, and PayPal checkout credentials are processed directly by PCI-compliant payment partners (Paystack and PayPal). Vybe Connect verifies payment references server-side and retains only non-sensitive transaction references, coin ledger entries, and creator payout receipts as required by tax and anti-fraud laws.',
  },
  {
    title: '5. User Rights, Deletion & Privacy Support',
    detail:
      'You may request access, correction, portability, restriction, or deletion of your personal data at any time through Settings or by emailing Vybeconnect01@gmail.com. For payment billing data or refund records, contact vybepaymentshq@gmail.com.',
  },
];

export const COMMUNITY_GUIDELINES_SUMMARY = [
  'Respect every creator, friend, and viewer: harassment, bullying, hate speech, non-consensual sharing, and intimidation are strictly prohibited. Report harassment or user misconduct via the in-app Report tool or Vybeconnect01@gmail.com.',
  '18+ Safety & Authentic Identity: Maintain an accurate account age (18+), protect your credentials, and do not impersonate individuals, creators, or Vybe Connect representatives.',
  'Original Content & Intellectual Property: Only upload videos, images, and custom audio tracks for which you hold full copyright or commercial rights.',
  'Financial & Payment Integrity: Never manipulate engagement, stage fake creator earnings, submit fraudulent Paystack/PayPal disputes, or attempt duplicate wallet credits. Report payment or coin balance issues exclusively to vybepaymentshq@gmail.com.',
  'Live Streaming & Match Standards: Keep live broadcasts, friend connections, and Discover interactions safe, consensual, and free from scams, phishing links, or harmful behaviour.',
  'Enforcement & Fair Appeals: Vybe Connect enforces violations proportionally through content removal, feature limits, or account suspension. Submit content or moderation appeals to Vybeconnect01@gmail.com.',
];

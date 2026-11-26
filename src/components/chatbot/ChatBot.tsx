import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { useLocation } from 'react-router-dom';
import { X, RotateCcw, Minimize2, Truck, Headphones } from 'lucide-react';
import { AnimatedIcon } from '../icons/AnimatedIcon';
import { useRegion } from '../../hooks/useRegion';
import { useApp } from '../../hooks/useApp';
import { useAuth } from '../../hooks/useAuth';
import { useCart } from '../../hooks/useCart';
import { REGION_INFO } from '../../config/regionInfo';
import { GeminiChatSession, executeTool, getFallbackChatResponse, getResolvedIntentChatResponse, type ChatMessage, type ChatProduct } from '../../services/geminiChatService';
import { mcpService } from '../../services/mcpService';
import {
  personalizationService,
  type AIBundleResponse,
  type CoffeeQuizOption,
  type CoffeeQuizQuestion,
  type CoffeeQuizStatus,
  type CustomerCoffeeProfile,
  type SmartReorderSuggestion,
} from '../../services/personalizationService';
import { coffeePassportService, type CoffeePassportProfile } from '../../services/coffeePassportService';
import { chatbotIntentService } from '../../services/chatbotIntentService';
import { chatbotAssistantService, type ChatbotAssistantAction } from '../../services/chatbotAssistantService';
import { planAssistantAction } from '../../services/chatbotAssistantResolver';
import { ChatMessageComponent } from './ChatMessage';
import { TypingIndicator } from './TypingIndicator';
import { cleanCustomerEmail } from '../../lib/chatbotProductResults';
import { getBundleRefinementPrompt } from '../../lib/chatbotProductResults';
import { buildHoursMessage, buildLocationMessage, buildSupportPrefix, buildToolLimitMessage } from '../../lib/chatbotBusinessMessages';
import { runProductLookup, type ProductLookupKind } from '../../lib/chatbotProductLookup';
import { ToolLoopLimitError } from '../../lib/chatbotToolLoop';
import { formatPrice as formatRegionalPrice } from '../../lib/regionUtils';

const session = new GeminiChatSession();
const RATE_LIMIT_COOLDOWN_MS = 60_000;
const CHATBOT_LOGO = '/images/logo-s.webp';

const QUICK_SUGGESTIONS = {
  ar: [
    '\u0627\u0644\u0623\u0643\u062b\u0631 \u0645\u0628\u064a\u0639\u0627',
    '\u0648\u0635\u0644 \u062c\u062f\u064a\u062f',
    '\u0647\u062f\u0627\u064a\u0627 \u0645\u0645\u064a\u0632\u0629',
    '\u0628\u0627\u0642\u0627\u062a \u0648\u0635\u0646\u0627\u062f\u064a\u0642 \u0647\u062f\u0627\u064a\u0627',
  ],
  en: ['Best sellers', 'New arrivals', 'Gift ideas', 'Bundles & Boxes'],
};

const WELCOME_MESSAGES = {
  ar: '\u0645\u0631\u062d\u0628\u0627\u064b \ud83d\udc4b',
  en: 'Hello! How can I help you find the perfect coffee?',
};

const CHATBOT_TEXT = {
  busy: {
    ar: '\u0627\u0644\u0645\u0633\u0627\u0639\u062f \u0645\u0634\u063a\u0648\u0644 \u062d\u0627\u0644\u064a\u0627. \u062d\u0627\u0648\u0644 \u0645\u0631\u0629 \u0623\u062e\u0631\u0649 \u0628\u0639\u062f \u0642\u0644\u064a\u0644.',
    en: 'The assistant is busy right now. Please try again in a moment.',
  },
  keyMissing: {
    ar: '\u0639\u0630\u0631\u0627\u064b\u060c \u0644\u0627 \u064a\u0645\u0643\u0646\u0646\u064a \u0627\u0644\u0631\u062f \u0639\u0644\u0649 \u0647\u0630\u0627 \u0627\u0644\u0633\u0624\u0627\u0644 \u0627\u0644\u0622\u0646. \u064a\u0645\u0643\u0646\u0646\u064a \u0645\u0633\u0627\u0639\u062f\u062a\u0643 \u0641\u064a \u0627\u062e\u062a\u064a\u0627\u0631 \u0627\u0644\u0642\u0647\u0648\u0629\u060c \u0628\u0646\u0627\u0621 \u0628\u0627\u0642\u0629\u060c \u0623\u0648 \u0627\u0644\u062a\u0648\u0627\u0635\u0644 \u0645\u0639 \u0627\u0644\u062f\u0639\u0645.',
    en: 'Sorry, I cannot answer that question right now. I can still help you choose coffee, build a bundle, or contact support.',
  },
  genericError: {
    ar: '\u0639\u0630\u0631\u0627\u060c \u062d\u062f\u062b \u062e\u0637\u0623. \u062d\u0627\u0648\u0644 \u0645\u062c\u062f\u062f\u0627.',
    en: 'Sorry, something went wrong. Please try again.',
  },
  quizStart: {
    ar: '\u0623\u0643\u064a\u062f. \u062e\u0644\u064a\u0646\u0627 \u0646\u062e\u062a\u0627\u0631 \u0627\u0644\u0642\u0647\u0648\u0629 \u0627\u0644\u0645\u0646\u0627\u0633\u0628\u0629 \u0644\u0643 \u0628\u062e\u0637\u0648\u0627\u062a \u0628\u0633\u064a\u0637\u0629.',
    en: 'Of course. Let us find the right coffee for you with a quick quiz.',
  },
  quizDone: {
    ar: '\u0647\u0630\u0647 \u0623\u0641\u0636\u0644 \u062a\u0631\u0634\u064a\u062d\u0627\u062a \u0627\u0644\u0642\u0647\u0648\u0629 \u0627\u0644\u0645\u0646\u0627\u0633\u0628\u0629 \u0644\u0625\u062c\u0627\u0628\u0627\u062a\u0643:',
    en: 'Here are the best coffee matches for your answers:',
  },
  bundleIntro: {
    ar: '\u062d\u0636\u0631\u062a \u0644\u0643 \u0628\u0627\u0642\u0629 \u0645\u0646\u0627\u0633\u0628\u0629. \u064a\u0645\u0643\u0646\u0643 \u062a\u0639\u062f\u064a\u0644\u0647\u0627 \u0623\u0648 \u0625\u0636\u0627\u0641\u062a\u0647\u0627 \u0644\u0644\u0633\u0644\u0629.',
    en: 'I built a bundle for you. You can refine it or add it to cart.',
  },
  cartAdded: {
    ar: '\u062a\u0645\u062a \u0625\u0636\u0627\u0641\u0629 \u0627\u0644\u0627\u062e\u062a\u064a\u0627\u0631 \u0625\u0644\u0649 \u0627\u0644\u0633\u0644\u0629.',
    en: 'Added to your cart.',
  },
  reorderSnoozed: {
    ar: '\u062a\u0645\u0627\u0645\u060c \u0633\u0623\u0630\u0643\u0631\u0643 \u0644\u0627\u062d\u0642\u0627\u064b.',
    en: 'Done. I will remind you later.',
  },
  reorderDismissed: {
    ar: '\u062a\u0645\u0627\u0645\u060c \u0644\u0646 \u0623\u0638\u0647\u0631 \u0647\u0630\u0627 \u0627\u0644\u0627\u0642\u062a\u0631\u0627\u062d \u0627\u0644\u0622\u0646.',
    en: 'No problem. I will hide this suggestion for now.',
  },
  profileHint: {
    ar: '\u0644\u0627\u062d\u0638\u062a \u062a\u0641\u0636\u064a\u0644\u0627\u062a\u0643 \u0627\u0644\u0633\u0627\u0628\u0642\u0629\u060c \u0644\u0630\u0644\u0643 \u0633\u0623\u062c\u0639\u0644 \u0627\u0644\u062a\u0631\u0634\u064a\u062d\u0627\u062a \u0623\u0642\u0631\u0628 \u0644\u0630\u0648\u0642\u0643.',
    en: 'I will tailor recommendations around your recent coffee preferences.',
  },
  placeholder: {
    ar: '\u0627\u0643\u062a\u0628 \u0631\u0633\u0627\u0644\u062a\u0643...',
    en: 'Type your message...',
  },
};

const UNKNOWN_COFFEE_PATTERN = /don't know what coffee to choose|do not know what coffee to choose|not sure what coffee|help me choose coffee|which coffee should i choose|\u0645\u0627\s*\u0623\u0639\u0631\u0641.*\u0623\u062e\u062a\u0627\u0631.*\u0642\u0647\u0648\u0629|\u0645\u0634\s*\u0639\u0627\u0631\u0641.*\u0623\u062e\u062a\u0627\u0631.*\u0642\u0647\u0648\u0629|\u0645\u0627\s*\u0627\u062f\u0631\u064a.*\u0623\u062e\u062a\u0627\u0631.*\u0642\u0647\u0648\u0629|\u0623\u064a\s*\u0642\u0647\u0648\u0629.*\u0623\u062e\u062a\u0627\u0631/i;
const DELIVERY_TIME_PATTERN = /how long.*(deliver|arrive|ship|take)|delivery time|shipping time|when.*(arrive|receive|deliver)|\u0643\u0645\s*(?:\u064a\u0648\u0645|\u0648\u0642\u062a|\u0645\u062f\u0629).*(?:\u062a\u0648\u0635\u064a\u0644|\u0634\u062d\u0646|\u064a\u0648\u0635\u0644)|\u0645\u062a\u0649.*\u064a\u0635\u0644|\u0645\u062f\u0629\s*\u0627\u0644\u062a\u0648\u0635\u064a\u0644/i;
const BUNDLE_PATTERN = /bundle|gift box|build (?:me )?(?:a )?(?:box|gift)|wholesale bundle|\u0628\u0627\u0642\u0629|\u0628\u0627\u0642\u0627\u062a|\u0628\u0648\u0643\u0633|\u0635\u0646\u062f\u0648\u0642 \u0647\u062f\u064a\u0629/i;
const GIFT_PATTERN = /gift|\u0647\u062f\u064a\u0629|\u0647\u062f\u0627\u064a\u0627/i;
const WHOLESALE_PATTERN = /wholesale|\u062c\u0645\u0644\u0629|\u062a\u0648\u0631\u064a\u062f/i;
const LOCAL_QUIZ_SESSION_ID = -1;
const FRUITY_COFFEE_PATTERN = /fruity|fruit|berry|citrus|\u0642\u0647\u0648\u0629.*\u0641\u0627\u0643\u0647|\u0641\u0627\u0643\u0647|\u0641\u0648\u0627\u0643\u0647|\u062d\u0645\u0636|\u062a\u0648\u062a/i;
const GRIND_OPTION_RESPONSE = {
  ar: 'نوفر القهوة حبوب كاملة أو مطحونة. إذا اخترت المطحونة، أخبرني بطريقة التحضير مثل الإسبريسو، V60، فرنش برس، إيروبرس، فلتر أو قهوة تركية لنحدد درجة الطحن المناسبة.',
  en: 'We offer whole-bean and ground coffee. If you prefer ground coffee, tell me your brewing method so I can recommend the correct grind: espresso, V60, French press, AeroPress, filter, or Turkish.',
};
const NO_PRODUCTS_RESPONSE_PATTERN = /could not find|couldn't find|no products|no matching products|no products with|لم أجد|لا توجد منتجات/i;

const AR_QUICK_TEXT = {
  startQuiz: '\u0627\u0628\u062f\u0623 \u0627\u062e\u062a\u0628\u0627\u0631 \u0627\u0644\u0642\u0647\u0648\u0629',
  continueQuiz: '\u062a\u0627\u0628\u0639 \u0627\u062e\u062a\u0628\u0627\u0631 \u0627\u0644\u0642\u0647\u0648\u0629',
  buildBundle: '\u0635\u0645\u0651\u0645 \u0628\u0627\u0642\u062a\u064a',
  espresso: '\u0625\u0633\u0628\u0631\u064a\u0633\u0648',
  fruity: '\u0641\u0627\u0643\u0647\u064a\u0629',
  gifts: '\u0647\u062f\u0627\u064a\u0627',
  capsules: '\u0643\u0628\u0633\u0648\u0644\u0627\u062a',
  wholesale: '\u062c\u0645\u0644\u0629',
  contact: '\u062a\u0648\u0627\u0635\u0644',
  chooseNext: '\u0627\u062e\u062a\u0631 \u0645\u0627 \u064a\u0646\u0627\u0633\u0628\u0643 \u0627\u0644\u0622\u0646:',
  learnTaste: '\u0645\u0627 \u0632\u0644\u062a \u0623\u062a\u0639\u0644\u0645 \u0630\u0648\u0642\u0643. \u0647\u0644 \u0646\u0628\u062f\u0623 \u0628\u0627\u062e\u062a\u0628\u0627\u0631 \u0642\u0647\u0648\u0629 \u0633\u0631\u064a\u0639\u061f',
};

const toBundlePrompt = (messageText: string): string => {
  if (/^\s*(?:\u0635\u0645\u0651\u0645|\u0635\u0645\u0645).*\u0628\u0627\u0642\u062a\u064a\s*$/i.test(messageText)) return 'Build my bundle';
  if (/\u0625\u0633\u0628\u0631\u064a\u0633\u0648|\u0627\u0633\u0628\u0631\u064a\u0633\u0648/i.test(messageText)) return 'Espresso coffee bundle';
  if (/\u0647\u062f\u064a\u0629|\u0647\u062f\u0627\u064a\u0627/i.test(messageText)) return 'Coffee gifts bundle';
  if (/\u0643\u0628\u0633\u0648\u0644\u0627\u062a/i.test(messageText)) return 'Coffee capsules bundle';
  if (/\u062c\u0645\u0644\u0629|\u062a\u0648\u0631\u064a\u062f/i.test(messageText)) return 'Wholesale coffee bundle';
  if (/\u0641\u0644\u062a\u0631/i.test(messageText)) return 'Filter coffee bundle';
  return messageText;
};

const buildLocalQuizSearchPrompt = (answers: string[]): string => {
  const values = answers.map((answer) => answer.toLowerCase());

  if (values.includes('capsules')) return 'coffee capsules';
  if (values.includes('filter')) return 'filter coffee';
  if (values.includes('espresso')) return 'espresso coffee';
  if (values.includes('fruity') || values.includes('bright')) return 'fruity coffee';
  if (values.includes('floral')) return 'floral coffee';
  if (values.includes('chocolate') || values.includes('classic') || values.includes('low_acidity')) return 'classic espresso coffee';

  return 'best selling coffee';
};

const LOCAL_QUIZ_QUESTIONS: CoffeeQuizQuestion[] = [
  {
    key: 'taste_notes',
    textEn: 'What tasting notes do you usually enjoy?',
    textAr: '\u0645\u0627 \u0646\u0648\u0639 \u0627\u0644\u0646\u0643\u0647\u0627\u062a \u0627\u0644\u062a\u064a \u062a\u0641\u0636\u0644\u0647\u0627\u061f',
    options: [
      { value: 'classic', labelEn: 'Classic', labelAr: '\u0643\u0644\u0627\u0633\u064a\u0643\u064a\u0629' },
      { value: 'fruity', labelEn: 'Fruity', labelAr: '\u0641\u0627\u0643\u0647\u064a\u0629' },
      { value: 'floral', labelEn: 'Floral', labelAr: '\u0632\u0647\u0631\u064a\u0629' },
      { value: 'chocolate', labelEn: 'Chocolate', labelAr: '\u0634\u0648\u0643\u0648\u0644\u0627\u062a\u0629' },
    ],
  },
  {
    key: 'brew_method',
    textEn: 'How do you usually brew your coffee?',
    textAr: '\u0643\u064a\u0641 \u062a\u062d\u0636\u0631 \u0642\u0647\u0648\u062a\u0643 \u063a\u0627\u0644\u0628\u0627\u061f',
    options: [
      { value: 'espresso', labelEn: 'Espresso', labelAr: '\u0625\u0633\u0628\u0631\u064a\u0633\u0648' },
      { value: 'filter', labelEn: 'Filter', labelAr: '\u0641\u0644\u062a\u0631' },
      { value: 'capsules', labelEn: 'Capsules', labelAr: '\u0643\u0628\u0633\u0648\u0644\u0627\u062a' },
      { value: 'not_sure', labelEn: 'Not sure', labelAr: '\u0644\u0633\u062a \u0645\u062a\u0623\u0643\u062f\u0627' },
    ],
  },
  {
    key: 'acidity',
    textEn: 'What acidity level feels right for you?',
    textAr: '\u0645\u0627 \u0645\u0633\u062a\u0648\u0649 \u0627\u0644\u062d\u0645\u0648\u0636\u0629 \u0627\u0644\u0645\u0646\u0627\u0633\u0628 \u0644\u0643\u061f',
    options: [
      { value: 'low_acidity', labelEn: 'Low acidity', labelAr: '\u062d\u0645\u0648\u0636\u0629 \u0645\u0646\u062e\u0641\u0636\u0629' },
      { value: 'balanced', labelEn: 'Balanced', labelAr: '\u0645\u062a\u0648\u0627\u0632\u0646\u0629' },
      { value: 'bright', labelEn: 'Bright', labelAr: '\u062d\u0645\u0648\u0636\u0629 \u0648\u0627\u0636\u062d\u0629' },
      { value: 'not_sure', labelEn: 'Not sure', labelAr: '\u0644\u0633\u062a \u0645\u062a\u0623\u0643\u062f\u0627' },
    ],
  },
];

const TRUST_ITEMS = [
  {
    icon: Truck,
    arTitle: '\u062a\u0648\u0635\u064a\u0644 \u0633\u0631\u064a\u0639',
    arSubtitle: '\u0641\u064a \u062c\u0645\u064a\u0639 \u0623\u0646\u062d\u0627\u0621 \u0639\u0645\u0627\u0646',
    enTitle: 'Fast delivery',
    enSubtitle: 'Across Oman',
  },
  {
    icon: Headphones,
    arTitle: '\u062f\u0639\u0645 \u0627\u0644\u0639\u0645\u0644\u0627\u0621',
    arSubtitle: '\u0645\u062a\u0648\u0641\u0631 \u062f\u0627\u0626\u0645\u0627',
    enTitle: 'Customer support',
    enSubtitle: 'Always available',
  },
];

const buildProfileContext = (profile: CustomerCoffeeProfile | null, isAr: boolean): string | undefined => {
  if (!profile || (profile.profileConfidenceScore ?? 0) <= 0) return undefined;

  const notes = isAr ? profile.favoriteNotesAr : profile.favoriteNotesEn;
  const parts = [
    notes?.length ? `favorite notes: ${notes.slice(0, 4).join(', ')}` : '',
    profile.favoriteBrewMethods?.length ? `brew methods: ${profile.favoriteBrewMethods.slice(0, 3).join(', ')}` : '',
    profile.favoriteCategories?.length ? `categories: ${profile.favoriteCategories.slice(0, 3).join(', ')}` : '',
    profile.lastSearchedTerms?.length ? `recent searches: ${profile.lastSearchedTerms.slice(0, 3).join(', ')}` : '',
    profile.topInterests?.length ? `interests: ${profile.topInterests.slice(0, 3).join(', ')}` : '',
  ].filter(Boolean);

  return parts.length ? parts.join('; ') : undefined;
};

const buildContactMessage = (regionCode: keyof typeof REGION_INFO, isAr: boolean): string => {
  const contact = REGION_INFO[regionCode]?.contact ?? REGION_INFO.om.contact;
  const address = isAr ? contact.address.ar : contact.address.en;
  const workingHours = isAr ? contact.workingHours.ar : contact.workingHours.en;
  const wholesaleLabel = contact.phone3Label?.[isAr ? 'ar' : 'en'] ?? (isAr ? '\u0628\u064a\u0639 \u0628\u0627\u0644\u062c\u0645\u0644\u0629' : 'Wholesale');
  const email = cleanCustomerEmail(contact.email);

  return isAr
    ? [
        '\u0623\u0643\u064a\u062f\u060c \u0647\u0630\u0647 \u062a\u0641\u0627\u0635\u064a\u0644 \u0627\u0644\u062a\u0648\u0627\u0635\u0644 \u0645\u0639 \u0633\u0628\u064a\u0631\u064a\u062a \u0647\u0628:',
        '',
        `- **\u0627\u0644\u0627\u062a\u0635\u0627\u0644:** ${contact.phone}`,
        contact.phone2 ? `- **\u0631\u0642\u0645 \u0625\u0636\u0627\u0641\u064a:** ${contact.phone2}` : '',
        contact.phone3 ? `- **${wholesaleLabel}:** ${contact.phone3}` : '',
        `- **\u0648\u0627\u062a\u0633\u0627\u0628:** +${contact.whatsapp}`,
        `- **\u0627\u0644\u0628\u0631\u064a\u062f:** ${email}`,
        `- **\u0627\u0644\u0645\u0648\u0642\u0639:** ${address}`,
        `- **\u0627\u0644\u0639\u0645\u0644:** ${workingHours}`,
        `- **\u0627\u0644\u062e\u0631\u064a\u0637\u0629:** ${contact.googleMapsUrl}`,
      ].filter(Boolean).join('\n')
    : [
        'Sure, here are the SpiritHub contact details:',
        '',
        `- **Phone:** ${contact.phone}`,
        contact.phone2 ? `- **Second phone:** ${contact.phone2}` : '',
        contact.phone3 ? `- **${wholesaleLabel}:** ${contact.phone3}` : '',
        `- **WhatsApp:** +${contact.whatsapp}`,
        `- **Email:** ${email}`,
        `- **Location:** ${address}`,
        `- **Working hours:** ${workingHours}`,
        `- **Google Maps:** ${contact.googleMapsUrl}`,
      ].filter(Boolean).join('\n');
};

const buildDeliveryTimeMessage = (regionCode: keyof typeof REGION_INFO, isAr: boolean): string => {
  const isOman = regionCode === 'om';

  if (isAr) {
    return [
      '\u0623\u0643\u064a\u062f\u060c \u0645\u062f\u0629 \u0627\u0644\u062a\u0648\u0635\u064a\u0644 \u062a\u0639\u062a\u0645\u062f \u0639\u0644\u0649 \u0637\u0631\u064a\u0642\u0629 \u0627\u0644\u0634\u062d\u0646 \u0627\u0644\u0645\u062e\u062a\u0627\u0631\u0629 \u0639\u0646\u062f \u0625\u062a\u0645\u0627\u0645 \u0627\u0644\u0637\u0644\u0628:',
      '',
      isOman ? '- **\u0627\u0644\u0627\u0633\u062a\u0644\u0627\u0645 (\u0645\u0633\u0642\u0637):** \u062e\u0644\u0627\u0644 24 \u0633\u0627\u0639\u0629 \u2013 \u0645\u062c\u0627\u0646\u064b\u0627' : '',
      isOman ? '- **\u062a\u0648\u0635\u064a\u0644 \u0646\u0648\u0644 (\u0645\u0633\u0642\u0637/\u0627\u0644\u0642\u0631\u0645):** 1-2 \u064a\u0648\u0645 \u0639\u0645\u0644' : '',
      '- **\u0623\u0631\u0627\u0645\u0643\u0633:** 2-4 \u0623\u064a\u0627\u0645 \u0639\u0645\u0644 (\u0639\u0645\u0627\u0646 \u0648\u062f\u0648\u0644 \u0627\u0644\u062e\u0644\u064a\u062c)',
      '',
      isOman
        ? '\u0627\u0644\u0645\u062f\u0629 \u0648\u0627\u0644\u0633\u0639\u0631 \u0627\u0644\u0646\u0647\u0627\u0626\u064a\u0627\u0646 \u064a\u0638\u0647\u0631\u0627\u0646 \u0639\u0646\u062f \u0627\u0644\u062f\u0641\u0639\u060c \u0648\u0642\u062f \u062a\u0635\u0644 \u0628\u0639\u0636 \u0645\u0646\u0627\u0637\u0642 \u0645\u0633\u0642\u0637 \u0641\u064a \u0646\u0641\u0633 \u0627\u0644\u064a\u0648\u0645 \u0645\u0639 \u0646\u0648\u0644.'
        : '\u0627\u0644\u0645\u062f\u0629 \u0648\u0627\u0644\u0633\u0639\u0631 \u0627\u0644\u0646\u0647\u0627\u0626\u064a\u0627\u0646 \u064a\u0638\u0647\u0631\u0627\u0646 \u0639\u0646\u062f \u0627\u0644\u062f\u0641\u0639.',
    ].filter(Boolean).join('\n');
  }

  return [
    "Sure, here's how delivery timing works when you check out:",
    '',
    isOman ? '- **Pickup (Muscat):** ready within 24 hours \u2013 free' : '',
    isOman ? '- **Nool delivery (Muscat/Qurum):** 1-2 business days' : '',
    '- **Aramex courier:** 2-4 business days (Oman & GCC)',
    '',
    isOman
      ? 'Final ETA and cost show at checkout – some Muscat areas may even get same-day Nool delivery.'
      : 'Final ETA and cost show at checkout.',
  ].filter(Boolean).join('\n');
};

const hasProfileSignals = (profile: CustomerCoffeeProfile | null, recommendationsCount: number): boolean => {
  if (recommendationsCount > 0) return true;
  if (!profile) return false;
  return Boolean(
    (profile.profileConfidenceScore ?? 0) > 0 ||
    profile.favoriteCategories?.length ||
    profile.favoriteNotesEn?.length ||
    profile.favoriteNotesAr?.length ||
    profile.favoriteBrewMethods?.length ||
    profile.lastSearchedTerms?.length ||
    profile.topInterests?.length
  );
};

const buildOpeningActionMessage = (
  isAr: boolean,
  hasIncompleteQuiz: boolean,
  hasProfileData: boolean,
  hasCoffeePassport: boolean = false,
): ChatMessage => {
  const actions: NonNullable<ChatMessage['openingActions']> = [];

  if (!hasProfileData) {
    actions.push({
      key: 'start-quiz',
      label: isAr ? AR_QUICK_TEXT.startQuiz : 'Start Coffee Quiz',
      intent: '__start_quiz__',
      primary: true,
    });
  }

  if (hasIncompleteQuiz) {
    actions.push({
      key: 'continue-quiz',
      label: isAr ? AR_QUICK_TEXT.continueQuiz : 'Continue Coffee Quiz',
      intent: '__continue_quiz__',
      primary: true,
    });
  }

  if (hasCoffeePassport) {
    actions.push({
      key: 'view-passport',
      label: isAr ? 'عرض جواز القهوة' : 'Coffee Passport',
      intent: '__view_passport__',
      primary: hasProfileData && !hasIncompleteQuiz,
    });
  }

  actions.push({
    key: 'build-bundle',
    label: isAr ? AR_QUICK_TEXT.buildBundle : 'Build My Bundle',
    intent: '__build_bundle__',
    primary: hasProfileData && !hasIncompleteQuiz && !hasCoffeePassport,
  });

  [
    [isAr ? AR_QUICK_TEXT.espresso : 'Espresso', '__espresso__'],
    [isAr ? AR_QUICK_TEXT.fruity : 'Fruity', '__fruity__'],
    [isAr ? AR_QUICK_TEXT.gifts : 'Gifts', '__gifts__'],
    [isAr ? AR_QUICK_TEXT.capsules : 'Capsules', '__capsules__'],
    [isAr ? AR_QUICK_TEXT.wholesale : 'Wholesale', '__wholesale__'],
    [isAr ? AR_QUICK_TEXT.contact : 'Contact', '__contact__'],
  ].forEach(([label, intent]) => {
    actions.push({
      key: String(intent),
      label: String(label),
      intent: String(intent),
    });
  });

  return {
    role: 'model',
    text: hasProfileData
      ? (isAr ? AR_QUICK_TEXT.chooseNext : 'Choose what you would like to do next:')
      : (isAr ? AR_QUICK_TEXT.learnTaste : 'I am still learning your taste. Start a quick coffee quiz?'),
    openingActions: actions,
    timestamp: new Date(),
  };
};

export const ChatBot: React.FC = () => {
  const { language } = useApp();
  const { currentRegion } = useRegion();
  const { isAuthenticated, user } = useAuth();
  const { addToCart, openCart } = useCart();
  const isAr = language === 'ar';
  const regionPrefix = currentRegion.code === 'om' ? '/om' : currentRegion.code === 'sa' ? '/sa' : '';
  const assistantTitle = isAr
    ? '\u0645\u0633\u0627\u0639\u062f\u0643 \u0627\u0644\u0630\u0643\u064a'
    : 'SPIRITHUB AI';

  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: 'model', text: isAr ? WELCOME_MESSAGES.ar : WELCOME_MESSAGES.en, timestamp: new Date() },
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [retryAfter, setRetryAfter] = useState(0);
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [profile, setProfile] = useState<CustomerCoffeeProfile | null>(null);
  const [openingQuizStatus, setOpeningQuizStatus] = useState<CoffeeQuizStatus | null>(null);
  const [quizSessionId, setQuizSessionId] = useState<number | null>(null);
  const [quizQuestions, setQuizQuestions] = useState<CoffeeQuizQuestion[]>([]);
  const [quizIndex, setQuizIndex] = useState(0);
  const [localQuizAnswers, setLocalQuizAnswers] = useState<string[]>([]);

  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const wasVisibleRef = useRef(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const openPersonalizationLoadedRef = useRef(false);
  const awaitingRephraseRef = useRef(false);

  const localizedText = useCallback(
    (key: keyof typeof CHATBOT_TEXT) => CHATBOT_TEXT[key][isAr ? 'ar' : 'en'],
    [isAr]
  );

  useEffect(() => {
    const nextWelcome = isAr ? WELCOME_MESSAGES.ar : WELCOME_MESSAGES.en;

    setMessages((prev) => {
      const isUntouchedWelcome =
        prev.length === 1 &&
        prev[0].role === 'model' &&
        (prev[0].text === WELCOME_MESSAGES.ar || prev[0].text === WELCOME_MESSAGES.en);

      if (!isUntouchedWelcome || prev[0].text === nextWelcome) return prev;

      return [{ ...prev[0], text: nextWelcome }];
    });
  }, [isAr]);

  // Scrolls only the messages list (scrollIntoView also scrolled the panel/page).
  const scrollToBottom = useCallback((behavior: ScrollBehavior) => {
    const container = messagesContainerRef.current;
    if (container) container.scrollTo({ top: container.scrollHeight, behavior });
  }, []);

  useEffect(() => {
    const visible = isOpen && !isMinimized;
    const justOpened = visible && !wasVisibleRef.current;
    wasVisibleRef.current = visible;
    if (!visible) return;
    // Opening content (welcome, quick actions, personalisation) snaps into place;
    // a smooth scroll there made the panel visibly jump. Smooth only for the
    // conversation itself.
    const hasUserMessage = messages.some((message) => message.role === 'user');
    scrollToBottom(justOpened || !hasUserMessage ? 'auto' : 'smooth');
  }, [messages, isOpen, isMinimized, scrollToBottom]);

  useEffect(() => {
    if (isOpen && !isMinimized && !window.matchMedia('(max-width: 640px)').matches) {
      inputRef.current?.focus();
    }
  }, [isOpen, isMinimized]);

  useEffect(() => {
    if (!isOpen || openPersonalizationLoadedRef.current) return;
    openPersonalizationLoadedRef.current = true;

    const showDefaultOpeningActions = () => {
      setMessages((prev) => {
        const hasOpeningActions = prev.some((message) => message.openingActions?.length);
        if (hasOpeningActions) return prev;

        const canAppendToWelcome =
          prev.length === 1 &&
          prev[0].role === 'model' &&
          (prev[0].text === WELCOME_MESSAGES.ar || prev[0].text === WELCOME_MESSAGES.en);

        if (!canAppendToWelcome) return prev;
        return [...prev, buildOpeningActionMessage(isAr, false, false)];
      });
    };

    if (!personalizationService.isEnabled() || !isAuthenticated || !user?.id) {
      showDefaultOpeningActions();
      return;
    }

    let cancelled = false;

    const loadOpenPersonalization = async () => {
      setIsLoading(true);
      try {
        const data = await personalizationService.getOpeningPersonalization({
          customerId: user.id,
          language,
          country: currentRegion.code,
        });

        if (cancelled) return;

        setProfile(data.preferences);
        setOpeningQuizStatus(data.quizStatus);

        const hasIncompleteQuiz = Boolean(data.quizStatus?.hasStarted && !data.quizStatus?.isComplete);
        const hasProfileData = hasProfileSignals(data.preferences, data.recommendations.length);
        const nextMessages: ChatMessage[] = [];

        nextMessages.push({
          role: 'model',
          text: hasProfileData
            ? (isAr
                ? 'مرحباً بعودتك 👋 بناءً على تفضيلاتك الأخيرة، اخترنا لك بعض القهوة المناسبة.'
                : 'Welcome back 👋 Based on your recent coffee preferences, I found a few coffees you may enjoy.')
            : (isAr
                ? 'ما زلت أتعلم ذوقك. ابدأ اختبار قهوة سريع لأقترح عليك اختيارات أدق.'
                : 'I am still learning your taste. Start a quick coffee quiz so I can recommend better matches.'),
          timestamp: new Date(),
        });

        const reorderSuggestion = data.smartReorder?.suggestions?.[0];
        if (reorderSuggestion) {
          nextMessages.push({
            role: 'model',
            text: isAr
              ? 'يبدو أن قهوتك المعتادة قد توشك على النفاد. هل تريد إعادة طلبها؟'
              : 'You may be running low on your usual coffee. Would you like to reorder?',
            reorderSuggestion,
            timestamp: new Date(),
          });
        }

        // Fetch and display Coffee Passport profile
        const passportProfile = await coffeePassportService.getProfile();
        if (passportProfile) {
          // Add Coffee Passport card as a custom component
          nextMessages.push({
            role: 'model',
            text: '', // Empty text, component will be shown in ChatMessage
            coffeePassportCard: passportProfile,
            timestamp: new Date(),
          } as ChatMessage & { coffeePassportCard: CoffeePassportProfile });
        }

        if (data.recommendations.length > 0) {
          chatbotIntentService.trackRecommendationShown(
            data.recommendations.slice(0, 3).map((product) => product.id), language, currentRegion.code, 'opening-personalization',
          );
          nextMessages.push({
            role: 'model',
            text: isAr ? 'موصى بها لك:' : 'Recommended For You:',
            products: data.recommendations.slice(0, 3),
            timestamp: new Date(),
          });
        }

        if (hasIncompleteQuiz) {
          nextMessages.push({
            role: 'model',
            text: isAr
              ? data.quizStatus?.progressLabelAr || 'لديك اختبار قهوة غير مكتمل. يمكنك المتابعة من حيث توقفت.'
              : data.quizStatus?.progressLabelEn || 'You have an unfinished coffee quiz. Continue where you left off.',
            timestamp: new Date(),
          });
        }

        nextMessages.push(buildOpeningActionMessage(isAr, hasIncompleteQuiz, hasProfileData, !!passportProfile));
        setMessages(nextMessages);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void loadOpenPersonalization();
    return () => {
      cancelled = true;
    };
  }, [currentRegion.code, isAr, isAuthenticated, language, isOpen, user]);

  useEffect(() => {
    const updateViewportVars = () => {
      const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
      const viewportWidth = window.visualViewport?.width ?? window.innerWidth;
      const viewportOffsetTop = window.visualViewport?.offsetTop ?? 0;
      document.documentElement.style.setProperty('--chatbot-viewport-height', `${viewportHeight}px`);
      document.documentElement.style.setProperty('--chatbot-viewport-width', `${viewportWidth}px`);
      document.documentElement.style.setProperty('--chatbot-viewport-offset-top', `${viewportOffsetTop}px`);
      setIsMobileViewport(window.matchMedia('(max-width: 640px)').matches);
    };

    updateViewportVars();
    window.visualViewport?.addEventListener('resize', updateViewportVars);
    window.visualViewport?.addEventListener('scroll', updateViewportVars);
    window.addEventListener('resize', updateViewportVars);
    window.addEventListener('orientationchange', updateViewportVars);

    return () => {
      window.visualViewport?.removeEventListener('resize', updateViewportVars);
      window.visualViewport?.removeEventListener('scroll', updateViewportVars);
      window.removeEventListener('resize', updateViewportVars);
      window.removeEventListener('orientationchange', updateViewportVars);
    };
  }, []);

  useEffect(() => {
    if (!isOpen || !isMobileViewport) return;

    const previousOverflow = document.body.style.overflow;
    const previousOverscrollBehavior = document.body.style.overscrollBehavior;
    document.body.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';

    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.overscrollBehavior = previousOverscrollBehavior;
    };
  }, [isMobileViewport, isOpen]);

  const appendFallbackResponse = useCallback(async (messageText: string) => {
    try {
      const fallback = await getFallbackChatResponse(messageText, language, currentRegion.code);
      if (!fallback) return false;

      if (fallback.needsClarification) {
        setMessages((prev) => [
          ...prev,
          {
            role: 'model',
            text: fallback.text,
            openingActions: [
              { key: 'clarify-find', label: isAr ? 'اختر قهوتي' : 'Find my coffee', intent: '__assistant_find_coffee__', primary: true },
              { key: 'clarify-support', label: isAr ? 'تواصل مع الدعم' : 'Contact support', intent: '__assistant_contact_support__' },
            ],
            timestamp: new Date(),
          },
        ]);
        chatbotIntentService.trackUnknown({ customerId: isAuthenticated ? user?.id : undefined, message: messageText, language, confidenceScore: 0 });
        awaitingRephraseRef.current = true;
        return true;
      }

      setMessages((prev) => [
        ...prev,
        {
          role: 'model',
          text: fallback.text,
          products: fallback.products.length > 0 ? fallback.products : undefined,
          timestamp: new Date(),
        },
      ]);
      if (fallback.products.length > 0) {
        chatbotIntentService.trackRecommendationShown(fallback.products.map((product) => product.id), language, currentRegion.code, messageText);
      } else if (NO_PRODUCTS_RESPONSE_PATTERN.test(fallback.text)) {
        chatbotIntentService.trackUnknown({ customerId: isAuthenticated ? user?.id : undefined, message: messageText, language, confidenceScore: 0 });
        personalizationService.trackEvent({
          eventType: 'CHATBOT_NO_RESULT', customerId: isAuthenticated ? user?.id : undefined,
          searchTerm: messageText, language, country: currentRegion.code, source: 'chatbot',
          metadata: { chatbotMessage: messageText, confidenceScore: 0 },
        });
        awaitingRephraseRef.current = true;
      }
      return true;
    } catch {
      return false;
    }
  }, [language, currentRegion.code, isAuthenticated, user?.id, isAr]);

  const addCartReadyItems = useCallback(async (
    items: Array<{ productId: number; productVariantId: number | null; quantity: number }>,
    sources = new Map<string, { name?: string; image?: string | null; price?: number; tastingNotes?: string; variantName?: string }>(),
  ) => {
    let added = 0;
    for (const item of items) {
      const source = sources.get(`${item.productId}-${item.productVariantId ?? ''}`) ?? sources.get(`${item.productId}`);
      const cartItem = await personalizationService.buildCartItem(item, source);
      if (!cartItem) continue;
      addToCart(cartItem, item.quantity || 1);
      chatbotIntentService.trackAddToCart(item.productId, language, currentRegion.code, { cartReady: true });
      added += 1;
    }

    if (added > 0) {
      openCart();
      setMessages((prev) => [...prev, { role: 'model', text: localizedText('cartAdded'), timestamp: new Date() }]);
    }
  }, [addToCart, currentRegion.code, language, localizedText, openCart]);

  const startQuiz = useCallback(async () => {
    setIsLoading(true);
    try {
      if (!personalizationService.isEnabled()) {
        setQuizSessionId(LOCAL_QUIZ_SESSION_ID);
        setQuizQuestions(LOCAL_QUIZ_QUESTIONS);
        setQuizIndex(0);
        setLocalQuizAnswers([]);
        setMessages((prev) => [
          ...prev,
          {
            role: 'model',
            text: localizedText('quizStart'),
            quizQuestion: LOCAL_QUIZ_QUESTIONS[0],
            timestamp: new Date(),
          },
        ]);
        return;
      }

      const quiz = await personalizationService.startCoffeeQuiz({
        customerId: isAuthenticated ? user?.id : undefined,
        language,
        country: currentRegion.code,
      });
      const firstQuestion = quiz.questions[0];
      setQuizSessionId(quiz.quizSessionId);
      setQuizQuestions(quiz.questions);
      setQuizIndex(0);
      setMessages((prev) => [
        ...prev,
        {
          role: 'model',
          text: localizedText('quizStart'),
          quizQuestion: firstQuestion,
          timestamp: new Date(),
        },
      ]);
    } catch {
      setMessages((prev) => [...prev, { role: 'model', text: localizedText('genericError'), timestamp: new Date() }]);
    } finally {
      setIsLoading(false);
    }
  }, [currentRegion.code, isAuthenticated, language, localizedText, user]);

  const continueQuiz = useCallback(async () => {
    const nextQuestion = openingQuizStatus?.nextQuestion;
    const nextSessionId = openingQuizStatus?.quizSessionId;

    if (nextQuestion && nextSessionId) {
      setQuizSessionId(nextSessionId);
      setQuizQuestions([nextQuestion]);
      setQuizIndex(0);
      setMessages((prev) => [
        ...prev,
        {
          role: 'model',
          text: isAr ? nextQuestion.textAr : nextQuestion.textEn,
          quizQuestion: nextQuestion,
          timestamp: new Date(),
        },
      ]);
      return;
    }

    await startQuiz();
  }, [isAr, openingQuizStatus, startQuiz]);

  const handleQuizAnswer = useCallback(async (questionKey: string, option: CoffeeQuizOption) => {
    if (!quizSessionId) return;

    const selectedLabel = isAr ? option.labelAr : option.labelEn;
    setMessages((prev) => [...prev, { role: 'user', text: selectedLabel, timestamp: new Date() }]);
    setIsLoading(true);

    try {
      if (quizSessionId === LOCAL_QUIZ_SESSION_ID) {
        const nextAnswers = [...localQuizAnswers, option.value];
        const nextIndex = quizIndex + 1;
        const nextQuestion = quizQuestions[nextIndex];
        setLocalQuizAnswers(nextAnswers);

        if (nextQuestion) {
          setQuizIndex(nextIndex);
          setMessages((prev) => [
            ...prev,
            { role: 'model', text: isAr ? nextQuestion.textAr : nextQuestion.textEn, quizQuestion: nextQuestion, timestamp: new Date() },
          ]);
          return;
        }

        const prompt = buildLocalQuizSearchPrompt(nextAnswers);
        const usedFallback = await appendFallbackResponse(prompt);
        if (!usedFallback) {
          setMessages((prev) => [...prev, { role: 'model', text: localizedText('quizDone'), timestamp: new Date() }]);
        }
        setQuizSessionId(null);
        setQuizQuestions([]);
        setQuizIndex(0);
        setLocalQuizAnswers([]);
        return;
      }

      await personalizationService.answerCoffeeQuiz(quizSessionId, questionKey, option.value);
      const nextIndex = quizIndex + 1;
      const nextQuestion = quizQuestions[nextIndex];

      if (nextQuestion) {
        setQuizIndex(nextIndex);
        setMessages((prev) => [
          ...prev,
          { role: 'model', text: isAr ? nextQuestion.textAr : nextQuestion.textEn, quizQuestion: nextQuestion, timestamp: new Date() },
        ]);
        return;
      }

      const recommendations = await personalizationService.completeCoffeeQuiz(quizSessionId);
      if (recommendations.products.length > 0) {
        chatbotIntentService.trackRecommendationShown(
          recommendations.products.map((product) => product.id), language, currentRegion.code, 'coffee-quiz',
        );
      }
      setMessages((prev) => [
        ...prev,
        {
          role: 'model',
          text: `${isAr ? recommendations.titleAr || recommendations.title : recommendations.title}\n\n${isAr ? recommendations.summaryAr || recommendations.summary || localizedText('quizDone') : recommendations.summary || localizedText('quizDone')}`,
          products: recommendations.products,
          timestamp: new Date(),
        },
      ]);
    } catch {
      setMessages((prev) => [...prev, { role: 'model', text: localizedText('genericError'), timestamp: new Date() }]);
    } finally {
      setIsLoading(false);
    }
  }, [appendFallbackResponse, currentRegion.code, isAr, language, localQuizAnswers, localizedText, quizIndex, quizQuestions, quizSessionId]);

  const createBundle = useCallback(async (messageText: string) => {
    setIsLoading(true);
    try {
      const bundle = await personalizationService.createBundle({
        customerId: isAuthenticated ? user?.id : undefined,
        language,
        country: currentRegion.code,
        message: messageText,
      });
      setMessages((prev) => [
        ...prev,
        { role: 'model', text: localizedText('bundleIntro'), bundle, timestamp: new Date() },
      ]);
    } catch {
      setMessages((prev) => [...prev, { role: 'model', text: localizedText('genericError'), timestamp: new Date() }]);
    } finally {
      setIsLoading(false);
    }
  }, [currentRegion.code, isAuthenticated, language, localizedText, user]);

  const handleBundleRefine = useCallback(async (bundle: AIBundleResponse, action: string) => {
    setMessages((prev) => [...prev, { role: 'user', text: action, timestamp: new Date() }]);
    setIsLoading(true);
    try {
      const refined = await personalizationService.refineBundle(bundle.bundleId, getBundleRefinementPrompt(action), language);
      setMessages((prev) => [
        ...prev,
        { role: 'model', text: localizedText('bundleIntro'), bundle: refined, timestamp: new Date() },
      ]);
    } catch {
      setMessages((prev) => [...prev, { role: 'model', text: localizedText('genericError'), timestamp: new Date() }]);
    } finally {
      setIsLoading(false);
    }
  }, [language, localizedText]);

  const handleBundleAddToCart = useCallback(async (bundle: AIBundleResponse) => {
    const cartItems = await personalizationService.addBundleToCart(bundle.bundleId).catch(() => []);
    const sources = new Map<string, { name?: string; image?: string | null; price?: number; tastingNotes?: string; variantName?: string }>();

    bundle.products.forEach((product) => {
      const key = `${product.productId}-${product.productVariantId ?? ''}`;
      sources.set(key, {
        name: isAr ? product.nameAr || product.nameEn : product.nameEn,
        image: product.image,
        price: product.priceValue,
        tastingNotes: isAr ? product.roleAr || product.roleEn : product.roleEn,
      });
      sources.set(`${product.productId}`, sources.get(key)!);
    });

    const allowedProductIds = new Set(bundle.products.map((product) => product.productId));
    await addCartReadyItems(cartItems.filter((item) => allowedProductIds.has(item.productId)), sources);
  }, [addCartReadyItems, isAr]);

  const handleReorderAction = useCallback(async (suggestion: SmartReorderSuggestion, action: 'reorder' | 'snooze' | 'dismiss') => {
    setIsLoading(true);
    try {
      if (action === 'reorder') {
        const items = await personalizationService.reorder(suggestion.suggestionId, user?.id);
        const sources = new Map<string, { name?: string; image?: string | null; price?: number }>();
        sources.set(`${suggestion.productId}-${suggestion.productVariantId ?? ''}`, {
          name: isAr ? suggestion.nameAr || suggestion.nameEn : suggestion.nameEn,
          image: suggestion.image,
        });
        await addCartReadyItems(items, sources);
      } else if (action === 'snooze') {
        await personalizationService.snoozeReorder(suggestion.suggestionId, user?.id);
        setMessages((prev) => [...prev, { role: 'model', text: localizedText('reorderSnoozed'), timestamp: new Date() }]);
      } else {
        await personalizationService.dismissReorder(suggestion.suggestionId, user?.id);
        setMessages((prev) => [...prev, { role: 'model', text: localizedText('reorderDismissed'), timestamp: new Date() }]);
      }
    } catch {
      setMessages((prev) => [...prev, { role: 'model', text: localizedText('genericError'), timestamp: new Date() }]);
    } finally {
      setIsLoading(false);
    }
  }, [addCartReadyItems, isAr, localizedText, user]);

  // Phase 2A: deterministic price / availability / brewing answers for a named product.
  // Product facts come from Phase 1 search and the catalog; stock is reduced to in_stock/out_of_stock.
  // The user bubble has already been added by handleSend.
  const runProductIntent = useCallback(async (actionName: ChatbotAssistantAction, productQuery: string, messageText: string) => {
    const kind: ProductLookupKind = actionName === 'lookup_product_price'
      ? 'price'
      : actionName === 'lookup_product_availability' ? 'availability' : 'brewing';
    const region = currentRegion.code;
    setIsLoading(true);

    try {
      const result = await runProductLookup<ChatProduct>(kind, productQuery, isAr, {
        search: async (query) => (await executeTool('search_products', { query, pageSize: 5 }, region)).products,
        getVariants: (productId) => mcpService.getProductVariants(productId, { region }),
        getProduct: (productId) => mcpService.getProduct({ id: productId }, { region }),
        formatPrice: (value) => formatRegionalPrice(value, region, isAr),
      });

      setMessages((prev) => [...prev, {
        role: 'model',
        text: result.text,
        products: result.products.length > 0 ? result.products : undefined,
        openingActions: result.products.length > 0 ? undefined : [
          { key: 'lookup-best', label: isAr ? 'تسوق الأكثر مبيعاً' : 'Shop best sellers', intent: '__assistant_best_sellers__', primary: true },
          { key: 'lookup-support', label: isAr ? 'تواصل مع الدعم' : 'Contact support', intent: '__assistant_contact_support__' },
        ],
        timestamp: new Date(),
      }]);

      if (result.products.length > 0) {
        chatbotIntentService.trackRecommendationShown(result.products.map((product) => product.id), language, region, messageText);
      } else if (result.status === 'not_found') {
        chatbotIntentService.trackUnknown({ customerId: isAuthenticated ? user?.id : undefined, message: messageText, language, confidenceScore: 0 });
        awaitingRephraseRef.current = true;
      }
    } catch {
      setMessages((prev) => [...prev, { role: 'model', text: localizedText('genericError'), timestamp: new Date() }]);
    } finally {
      setIsLoading(false);
    }
  }, [currentRegion.code, isAr, isAuthenticated, language, localizedText, user?.id]);

  const handleSend = useCallback(async (text?: string) => {    const messageText = (text ?? input).trim();
    if (!messageText || isLoading) return;

    if (awaitingRephraseRef.current) {
      personalizationService.trackEvent({
        eventType: 'CHATBOT_USER_REPHRASED', customerId: isAuthenticated ? user?.id : undefined,
        searchTerm: messageText, language, country: currentRegion.code, source: 'chatbot',
        metadata: { chatbotMessage: messageText },
      });
      awaitingRephraseRef.current = false;
    }

    personalizationService.trackEvent({
      eventType: 'chatbot_message',
      customerId: isAuthenticated ? user?.id : undefined,
      language,
      country: currentRegion.code,
      source: 'chatbot',
      metadata: { message: messageText },
    });
    if (GIFT_PATTERN.test(messageText)) {
      personalizationService.trackEvent({
        eventType: 'gift_interest',
        customerId: isAuthenticated ? user?.id : undefined,
        language,
        country: currentRegion.code,
        source: 'chatbot',
      });
    }
    if (WHOLESALE_PATTERN.test(messageText)) {
      personalizationService.trackEvent({
        eventType: 'wholesale_interest',
        customerId: isAuthenticated ? user?.id : undefined,
        language,
        country: currentRegion.code,
        source: 'chatbot',
      });
    }

    if (UNKNOWN_COFFEE_PATTERN.test(messageText)) {
      setInput('');
      setMessages((prev) => [...prev, { role: 'user', text: messageText, timestamp: new Date() }]);
      await startQuiz();
      return;
    }

    if (DELIVERY_TIME_PATTERN.test(messageText)) {
      setInput('');
      setMessages((prev) => [
        ...prev,
        { role: 'user', text: messageText, timestamp: new Date() },
        { role: 'model', text: buildDeliveryTimeMessage(currentRegion.code, isAr), timestamp: new Date() },
      ]);
      return;
    }

    if (personalizationService.isEnabled() && BUNDLE_PATTERN.test(messageText)) {
      setInput('');
      setMessages((prev) => [...prev, { role: 'user', text: messageText, timestamp: new Date() }]);
      await createBundle(toBundlePrompt(messageText));
      return;
    }

    const routed = await chatbotAssistantService.resolve(messageText, language);
    // Only actions with a handler here are acted on; anything else continues down the pipeline without a user bubble.
    const plan = planAssistantAction(routed);
    if (routed && plan.kind !== 'passthrough') {
      setInput('');
      setMessages((prev) => [...prev, { role: 'user', text: messageText, timestamp: new Date() }]);

      const routedText = isAr ? routed.replyAr : routed.replyEn;
      const routedActions = routed.quickActions.map((action) => ({
        key: `assistant-${action.id}`,
        label: isAr ? action.labelAr : action.labelEn,
        intent: `__assistant_${action.id}__`,
      }));

      if (routed.requiresAuthentication && !isAuthenticated) {
        setMessages((prev) => [...prev, {
          role: 'model',
          text: `${routedText}\n\n${isAr ? 'يرجى تسجيل الدخول للمتابعة.' : 'Please sign in to continue.'}`,
          openingActions: [{
            key: 'assistant-sign-in',
            label: isAr ? 'تسجيل الدخول' : 'Sign in',
            intent: '__assistant_sign_in__',
            primary: true,
          }, ...routedActions.filter((action) => action.intent === '__assistant_contact_support__')],
          timestamp: new Date(),
        }]);
        return;
      }

      if (routed.action === 'start_quiz') {
        await startQuiz();
        return;
      }
      if (routed.action === 'build_bundle') {
        await createBundle(toBundlePrompt(messageText));
        return;
      }
      if (routed.action === 'contact_support') {
        const supportPrefix = buildSupportPrefix(routed.intent, isAr);
        const contactText = buildContactMessage(currentRegion.code, isAr);
        setMessages((prev) => [...prev, { role: 'model', text: supportPrefix ? `${supportPrefix}\n\n${contactText}` : contactText, timestamp: new Date() }]);
        return;
      }
      if (routed.action === 'show_delivery_info') {
        setMessages((prev) => [...prev, {
          role: 'model',
          text: buildDeliveryTimeMessage(currentRegion.code, isAr),
          openingActions: [{ key: 'delivery-support', label: isAr ? 'تواصل مع الدعم' : 'Contact support', intent: '__assistant_contact_support__' }],
          timestamp: new Date(),
        }]);
        return;
      }
      if (routed.action === 'show_store_hours') {
        setMessages((prev) => [...prev, {
          role: 'model',
          text: buildHoursMessage(currentRegion.code, isAr),
          openingActions: [
            { key: 'hours-location', label: isAr ? 'موقعنا' : 'Our location', intent: '__assistant_store_location__' },
            { key: 'hours-support', label: isAr ? 'تواصل مع الدعم' : 'Contact support', intent: '__assistant_contact_support__' },
          ],
          timestamp: new Date(),
        }]);
        return;
      }
      if (routed.action === 'show_store_location') {
        setMessages((prev) => [...prev, {
          role: 'model',
          text: buildLocationMessage(currentRegion.code, isAr),
          openingActions: [
            { key: 'location-hours', label: isAr ? 'ساعات العمل' : 'Opening hours', intent: '__assistant_store_hours__' },
            { key: 'location-support', label: isAr ? 'تواصل مع الدعم' : 'Contact support', intent: '__assistant_contact_support__' },
          ],
          timestamp: new Date(),
        }]);
        return;
      }
      if (plan.kind === 'product') {
        await runProductIntent(plan.action, plan.productQuery, messageText);
        return;
      }
      if (routed.action === 'show_passport') {
        setIsLoading(true);
        try {
          const passport = await coffeePassportService.getProfile();
          setMessages((prev) => [...prev, {
            role: 'model', text: routedText, coffeePassportCard: passport ?? undefined,
            openingActions: routedActions, timestamp: new Date(),
          }]);
        } finally {
          setIsLoading(false);
        }
        return;
      }
      if (routed.action === 'show_reorders') {
        setIsLoading(true);
        try {
          const result = await personalizationService.getSmartReorderSuggestions({
            customerId: user?.id,
            language,
            country: currentRegion.code,
          });
          const suggestion = result?.suggestions?.[0];
          setMessages((prev) => [...prev, {
            role: 'model', text: suggestion ? routedText : (isAr ? 'لا توجد طلبات معتادة جاهزة لإعادة الطلب الآن.' : 'None of your usual coffees need reordering right now.'),
            reorderSuggestion: suggestion,
            openingActions: suggestion ? undefined : [
              { key: 'reorder-orders', label: isAr ? 'تصفح الطلبات السابقة' : 'Browse previous orders', intent: '__assistant_view_orders__', primary: true },
              { key: 'reorder-best', label: isAr ? 'تسوق الأكثر مبيعاً' : 'Shop best sellers', intent: '__assistant_best_sellers__' },
            ],
            timestamp: new Date(),
          }]);
        } finally {
          setIsLoading(false);
        }
        return;
      }
      if (routed.action === 'track_order') {
        setMessages((prev) => [...prev, {
          role: 'model',
          text: isAr
            ? 'اختر طلباً بأمان من صفحة طلباتك لعرض حالته ومعلومات التوصيل.'
            : 'Choose an order securely from My Orders to view its status and delivery details.',
          openingActions: [{ key: 'assistant-orders', label: isAr ? 'عرض طلباتي' : 'View my orders', intent: '__assistant_view_orders__', primary: true }],
          timestamp: new Date(),
        }]);
        return;
      }
      if (routed.action === 'recommend_products') {
        setIsLoading(true);
        const usedFallback = await appendFallbackResponse(messageText);
        if (!usedFallback) {
          setMessages((prev) => [...prev, { role: 'model', text: routedText, openingActions: routedActions, timestamp: new Date() }]);
        }
        setIsLoading(false);
        return;
      }

      // Every handled action returns above; this keeps the user bubble single even if a handler is ever missing.
      setMessages((prev) => [...prev, { role: 'model', text: routedText, openingActions: routedActions, timestamp: new Date() }]);
      return;
    }

    const resolvedIntent = await chatbotIntentService.resolve(messageText, language);
    if (resolvedIntent?.matched && resolvedIntent.intentCode === 'GRIND_OPTION') {
      setInput('');
      setMessages((prev) => [
        ...prev,
        { role: 'user', text: messageText, timestamp: new Date() },
        { role: 'model', text: isAr ? GRIND_OPTION_RESPONSE.ar : GRIND_OPTION_RESPONSE.en, timestamp: new Date() },
      ]);
      return;
    }

    // A matched intent without product search terms has nothing to search for; the normal conversational path continues.
    if (resolvedIntent?.matched && (resolvedIntent.productSearchTerms?.length ?? 0) > 0) {
      setInput('');
      setMessages((prev) => [...prev, { role: 'user', text: messageText, timestamp: new Date() }]);
      setIsLoading(true);
      try {
        const resolvedResponse = await getResolvedIntentChatResponse(resolvedIntent.productSearchTerms, language, currentRegion.code);
        setMessages((prev) => [...prev, {
          role: 'model',
          text: resolvedResponse.text,
          products: resolvedResponse.products.length > 0 ? resolvedResponse.products : undefined,
          timestamp: new Date(),
        }]);

        if (resolvedResponse.products.length > 0) {
          chatbotIntentService.trackRecommendationShown(
            resolvedResponse.products.map((product) => product.id), language, currentRegion.code, messageText,
          );
        } else {
          chatbotIntentService.trackUnknown({
            customerId: isAuthenticated ? user?.id : undefined,
            message: messageText,
            language,
            detectedIntent: resolvedIntent.intentCode,
            confidenceScore: resolvedIntent.confidenceScore,
          });
          personalizationService.trackEvent({
            eventType: 'CHATBOT_NO_RESULT', customerId: isAuthenticated ? user?.id : undefined,
            searchTerm: messageText, language, country: currentRegion.code, source: 'chatbot',
            metadata: {
              chatbotMessage: messageText,
              confidenceScore: resolvedIntent.confidenceScore,
              intentCode: resolvedIntent.intentCode,
              productSearchTerms: resolvedIntent.productSearchTerms,
            },
          });
          awaitingRephraseRef.current = true;
        }
      } catch {
        setMessages((prev) => [...prev, { role: 'model', text: localizedText('genericError'), timestamp: new Date() }]);
      } finally {
        setIsLoading(false);
      }
      return;
    }

    if (FRUITY_COFFEE_PATTERN.test(messageText)) {
      setInput('');
      setMessages((prev) => [...prev, { role: 'user', text: messageText, timestamp: new Date() }]);
      setIsLoading(true);

      const usedFallback = await appendFallbackResponse(messageText);
      if (!usedFallback) {
        setMessages((prev) => [
          ...prev,
          { role: 'model', text: isAr ? '\u0625\u0644\u064a\u0643 \u0628\u0639\u0636 \u0627\u0644\u0627\u0642\u062a\u0631\u0627\u062d\u0627\u062a \u0627\u0644\u0645\u0646\u0627\u0633\u0628\u0629:' : 'Here are some suitable suggestions:', timestamp: new Date() },
        ]);
      }

      setIsLoading(false);
      return;
    }

    if (Date.now() < retryAfter) {
      setInput('');
      setMessages((prev) => [...prev, { role: 'user', text: messageText, timestamp: new Date() }]);
      setIsLoading(true);

      const usedFallback = await appendFallbackResponse(messageText);
      if (!usedFallback) {
        setMessages((prev) => [
          ...prev,
          { role: 'model', text: localizedText('busy'), timestamp: new Date() },
        ]);
      }

      setIsLoading(false);
      return;
    }

    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text: messageText, timestamp: new Date() }]);
    setIsLoading(true);

    try {
      const { text: responseText, products } = await session.sendMessage(
        messageText,
        currentRegion.code,
        buildProfileContext(profile, isAr),
        language,
      );

      if (products.length === 0 && NO_PRODUCTS_RESPONSE_PATTERN.test(responseText)) {
        const usedFallback = await appendFallbackResponse(messageText);
        if (usedFallback) return;
      }

      if (products.length > 0) {
        chatbotIntentService.trackRecommendationShown(products.map((product) => product.id), language, currentRegion.code, messageText);
      } else if (NO_PRODUCTS_RESPONSE_PATTERN.test(responseText)) {
        chatbotIntentService.trackUnknown({ customerId: isAuthenticated ? user?.id : undefined, message: messageText, language, confidenceScore: 0 });
        personalizationService.trackEvent({
          eventType: 'CHATBOT_NO_RESULT', customerId: isAuthenticated ? user?.id : undefined,
          searchTerm: messageText, language, country: currentRegion.code, source: 'chatbot',
          metadata: { chatbotMessage: messageText, confidenceScore: 0 },
        });
        awaitingRephraseRef.current = true;
      }

      setMessages((prev) => [
        ...prev,
        { role: 'model', text: responseText, products: products.length > 0 ? products : undefined, timestamp: new Date() },
      ]);
    } catch (err) {
      if (err instanceof ToolLoopLimitError) {
        setMessages((prev) => [...prev, {
          role: 'model',
          text: buildToolLimitMessage(isAr, false),
          openingActions: [
            { key: 'limit-support', label: isAr ? 'تواصل مع الدعم' : 'Contact support', intent: '__assistant_contact_support__', primary: true },
            { key: 'limit-find', label: isAr ? 'اختر قهوتي' : 'Find my coffee', intent: '__assistant_find_coffee__' },
          ],
          timestamp: new Date(),
        }]);
        chatbotIntentService.trackUnknown({ customerId: isAuthenticated ? user?.id : undefined, message: messageText, language, confidenceScore: 0 });
        return;
      }

      const errorText = String(err);
      const isKeyError = errorText.includes('GEMINI_API_KEY_NOT_SET');
      const isRateLimitError = errorText.includes('429') || errorText.toLowerCase().includes('quota');
      const isBusyError =
        isRateLimitError ||
        errorText.includes('503') ||
        errorText.toLowerCase().includes('service unavailable') ||
        errorText.toLowerCase().includes('overloaded');

      if (isBusyError) {
        setRetryAfter(Date.now() + RATE_LIMIT_COOLDOWN_MS);
        const usedFallback = await appendFallbackResponse(messageText);
        if (!usedFallback) {
          setMessages((prev) => [
            ...prev,
            { role: 'model', text: localizedText('busy'), timestamp: new Date() },
          ]);
        }
        return;
      }

      const usedFallback = await appendFallbackResponse(messageText);
      if (!usedFallback) {
        setMessages((prev) => [
          ...prev,
          {
            role: 'model',
            text: isKeyError ? localizedText('keyMissing') : localizedText('genericError'),
            timestamp: new Date(),
          },
        ]);
      }
    } finally {
      setIsLoading(false);
    }
  }, [
    appendFallbackResponse,
    createBundle,
    currentRegion.code,
    input,
    isAr,
    isAuthenticated,
    isLoading,
    language,
    localizedText,
    profile,
    retryAfter,
    runProductIntent,
    startQuiz,
    user,
  ]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleReset = useCallback(() => {
    session.reset();
    setQuizSessionId(null);
    setQuizQuestions([]);
    setQuizIndex(0);
    setLocalQuizAnswers([]);
    openPersonalizationLoadedRef.current = false;
    setMessages([
      { role: 'model', text: isAr ? WELCOME_MESSAGES.ar : WELCOME_MESSAGES.en, timestamp: new Date() },
      buildOpeningActionMessage(isAr, false, false),
    ]);
  }, [isAr]);

  const handleSupportClick = useCallback(() => {
    setMessages((prev) => [
      ...prev,
      {
        role: 'model',
        text: buildContactMessage(currentRegion.code, isAr),
        timestamp: new Date(),
      },
    ]);
  }, [currentRegion.code, isAr]);

  const handleOpeningAction = useCallback(async (intent: string) => {
    const display = {
      buildBundle: isAr ? AR_QUICK_TEXT.buildBundle : 'Build my bundle',
      espresso: isAr ? AR_QUICK_TEXT.espresso : 'Espresso',
      fruity: isAr ? AR_QUICK_TEXT.fruity : 'Fruity',
      gifts: isAr ? '\u0647\u062f\u0627\u064a\u0627 \u0642\u0647\u0648\u0629' : 'Coffee gifts',
      capsules: isAr ? AR_QUICK_TEXT.capsules : 'Capsules',
      wholesale: isAr ? AR_QUICK_TEXT.wholesale : 'Wholesale',
    };

    const runBundleIntent = async (displayText: string, backendPrompt: string) => {
      setMessages((prev) => [...prev, { role: 'user', text: displayText, timestamp: new Date() }]);
      await createBundle(backendPrompt);
    };

    if (intent === '__assistant_sign_in__') {
      window.location.href = `${regionPrefix}/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`;
      return;
    }

    if (intent === '__assistant_view_orders__' || intent === '__assistant_track_order__') {
      window.location.href = `${regionPrefix}/my-account?tab=orders`;
      return;
    }

    if (intent === '__assistant_best_sellers__') {
      await handleSend(isAr ? 'الأكثر مبيعاً' : 'Best sellers');
      return;
    }

    if (intent === '__assistant_view_passport__') {
      window.location.href = `${regionPrefix}/my-account?tab=coffee-passport`;
      return;
    }

    if (intent === '__assistant_contact_support__') {
      handleSupportClick();
      return;
    }

    if (intent === '__assistant_store_location__') {
      setMessages((prev) => [...prev, { role: 'model', text: buildLocationMessage(currentRegion.code, isAr), timestamp: new Date() }]);
      return;
    }

    if (intent === '__assistant_store_hours__') {
      setMessages((prev) => [...prev, { role: 'model', text: buildHoursMessage(currentRegion.code, isAr), timestamp: new Date() }]);
      return;
    }

    if (intent === '__assistant_delivery_info__') {
      setMessages((prev) => [...prev, { role: 'model', text: buildDeliveryTimeMessage(currentRegion.code, isAr), timestamp: new Date() }]);
      return;
    }

    if (intent === '__assistant_start_quiz__' || intent === '__assistant_find_coffee__') {
      await startQuiz();
      return;
    }

    if (intent === '__assistant_build_bundle__' || intent === '__assistant_set_budget__' || intent === '__assistant_gift_bundle__') {
      await runBundleIntent(display.buildBundle, intent === '__assistant_gift_bundle__' ? 'Coffee gift bundle' : 'Build my bundle');
      return;
    }

    if (intent === '__assistant_smart_reorder__') {
      await handleSend(isAr ? 'أعد طلبي المعتاد' : 'Reorder my usual');
      return;
    }

    if (intent === '__assistant_view_recommendations__') {
      await handleSend(isAr ? 'اعرض ترشيحات القهوة' : 'Show coffee recommendations');
      return;
    }

    if (intent === '__start_quiz__') {
      await startQuiz();
      return;
    }

    if (intent === '__continue_quiz__') {
      await continueQuiz();
      return;
    }

    if (intent === '__view_passport__') {
      // Navigate to Coffee Passport page or show full profile
      window.location.href = '/my-account?tab=coffee-passport';
      return;
    }

    if (intent === '__build_bundle__') {
      await runBundleIntent(display.buildBundle, 'Build my bundle');
      return;
    }

    if (intent === '__espresso__') {
      await runBundleIntent(display.espresso, 'Espresso coffee bundle');
      return;
    }

    if (intent === '__gifts__') {
      await runBundleIntent(display.gifts, 'Coffee gifts bundle');
      return;
    }

    if (intent === '__capsules__') {
      await runBundleIntent(display.capsules, 'Coffee capsules bundle');
      return;
    }

    if (intent === '__wholesale__') {
      await runBundleIntent(display.wholesale, 'Wholesale coffee bundle');
      return;
    }

    if (intent === '__fruity__') {
      await handleSend(isAr ? '\u0642\u0647\u0648\u0629 \u0628\u0646\u0643\u0647\u0627\u062a \u0641\u0627\u0643\u0647\u064a\u0629' : 'Fruity coffee');
      return;
    }

    if (intent === '__contact__') {
      handleSupportClick();
      return;
    }

    await handleSend(intent);
  }, [continueQuiz, createBundle, currentRegion.code, handleSend, handleSupportClick, isAr, regionPrefix, startQuiz]);

  const suggestions = useMemo(() => (isAr ? QUICK_SUGGESTIONS.ar : QUICK_SUGGESTIONS.en), [isAr]);
  const showSuggestions = messages.length <= 1 && !isLoading;
  const isSendDisabled = !input.trim() || isLoading;
  const reduceMotion = useReducedMotion() ?? false;
  // Phone product pages are already busy (photo controls + buy panel), so the launcher only shows there from lg up.
  const isProductPage = /^(?:\/[a-z]{2})?\/(?:products|shop\/product)\/[^/]+\/?$/.test(useLocation().pathname);
  const launcherClass = isProductPage
    ? 'hidden lg:flex bottom-8 size-16'
    : 'flex bottom-[calc(6.25rem+env(safe-area-inset-bottom))] size-16 md:bottom-8';

  return (
    <>
      <AnimatePresence>
        {!isOpen && (
          <motion.button
            key="chat-button"
            type="button"
            initial={reduceMotion ? { opacity: 0 } : { scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { scale: 0.6, opacity: 0 }}
            whileHover={reduceMotion ? undefined : { scale: 1.04, y: -2 }}
            whileTap={reduceMotion ? undefined : { scale: 0.94 }}
            transition={{ type: 'spring', damping: 24, stiffness: 360 }}
            onClick={() => { setIsOpen(true); setIsMinimized(false); }}
            className={`fixed ${launcherClass} z-50 items-center justify-center rounded-full bg-white/90 shadow-2xl shadow-rose-900/10 ring-1 ring-rose-100 backdrop-blur transition-colors hover:bg-white outline-none focus-visible:ring-2 focus-visible:ring-[#c69c6d] focus-visible:ring-offset-2`}
            style={{ [isAr ? 'left' : 'right']: isProductPage ? '0.75rem' : '1.25rem' }}
            aria-label={isAr ? 'افتح مساعد سبيريت هب' : 'Open SpiritHub AI'}
          >
                        <img src={CHATBOT_LOGO} alt="" loading="lazy" decoding="async" className={`relative z-10 object-contain drop-shadow-sm ${isProductPage ? 'size-8 lg:size-12' : 'size-12'}`} />
                        <span className="absolute bottom-1 end-1 z-20 flex size-3 items-center justify-center rounded-full bg-white shadow-sm">
                          <span className="size-2 rounded-full bg-emerald-400" />
                        </span>
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="chat-panel"
            role="dialog"
            aria-label={assistantTitle}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.97 }}
            transition={{ type: 'spring', damping: 30, stiffness: 340 }}
            className={`chatbot-panel flex flex-col overflow-hidden bg-white shadow-[0_24px_64px_-16px_rgba(28,25,23,0.45)] ring-1 ring-stone-900/[0.06]${isMinimized ? ' chatbot-panel--minimized' : ''}`}
            style={{
              bottom: !isMobileViewport ? (isMinimized ? '5.5rem' : '2rem') : 'auto',
              [isAr ? 'left' : 'right']: isMobileViewport ? 'max(8px, env(safe-area-inset-left))' : '1rem',
              [isAr ? 'right' : 'left']: isMobileViewport ? 'max(8px, env(safe-area-inset-right))' : 'auto',
              top: isMobileViewport && isOpen && !isMinimized ? 'calc(var(--chatbot-viewport-offset-top, 0px) + max(8px, env(safe-area-inset-top)))' : 'auto',
              width: isMobileViewport ? 'calc(var(--chatbot-viewport-width, 100vw) - max(8px, env(safe-area-inset-left)) - max(8px, env(safe-area-inset-right)))' : 'min(400px, calc(100vw - 2rem))',
              height: isMinimized
                ? 68
                : isMobileViewport
                  ? 'calc(var(--chatbot-viewport-height, 100dvh) - max(8px, env(safe-area-inset-top)) - max(8px, env(safe-area-inset-bottom)))'
                  : 'min(640px, calc(100dvh - 7rem))',
              transition: 'height 0.25s cubic-bezier(0.4,0,0.2,1)',
              borderRadius: isMobileViewport ? '24px' : '28px',
              transformOrigin: isAr ? 'bottom left' : 'bottom right',
            }}
            dir={isAr ? 'rtl' : 'ltr'}
          >
            {/* Header: espresso band, like the mobile drawer */}
            <div className="relative flex h-[68px] flex-shrink-0 items-center justify-between gap-3 bg-stone-950 px-4 text-white">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_140%_at_0%_0%,rgba(198,156,109,0.22),transparent_55%)] rtl:bg-[radial-gradient(120%_140%_at_100%_0%,rgba(198,156,109,0.22),transparent_55%)]"
              />
              <div className="relative flex min-w-0 items-center gap-3">
                <div className="relative flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-white p-1.5">
                  <img src={CHATBOT_LOGO} alt="" loading="lazy" decoding="async" className="h-full w-full object-contain" />
                  <span className="absolute -bottom-0.5 -end-0.5 size-3 rounded-full bg-emerald-400 ring-2 ring-stone-950" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-semibold leading-tight">{assistantTitle}</p>
                  <p className="mt-0.5 truncate text-[12px] leading-tight text-white/55">
                    {isAr ? 'متصل · يرد فورًا' : 'Online · replies instantly'}
                  </p>
                </div>
              </div>

              <div className="relative flex items-center gap-0.5">
                {[
                  { key: 'reset', label: isAr ? 'محادثة جديدة' : 'New chat', icon: <RotateCcw className="size-[18px]" />, onClick: handleReset, show: true },
                  { key: 'min', label: isAr ? (isMinimized ? 'توسيع' : 'تصغير') : (isMinimized ? 'Expand' : 'Minimize'), icon: <Minimize2 className="size-[18px]" />, onClick: () => setIsMinimized((m) => !m), show: !isMobileViewport },
                  { key: 'close', label: isAr ? 'إغلاق' : 'Close', icon: <X className="size-5" />, onClick: () => setIsOpen(false), show: true },
                ].filter((b) => b.show).map((b) => (
                  <button
                    key={b.key}
                    type="button"
                    onClick={b.onClick}
                    aria-label={b.label}
                    title={b.label}
                    className="inline-flex size-9 items-center justify-center rounded-full text-white/70 outline-none transition-colors duration-200 hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-[#c69c6d]"
                  >
                    {b.icon}
                  </button>
                ))}
              </div>
            </div>

            {!isMinimized && (
              <>
                <div
                  ref={messagesContainerRef}
                  className="chatbot-messages flex-1 overflow-y-auto overscroll-contain bg-[#faf8f6] py-4"
                  style={{ minHeight: 0 }}
                  role="log"
                  aria-live="polite"
                >
                  <div className="flex flex-col gap-1.5">
                    {messages.map((message, index) => (
                      <ChatMessageComponent
                        key={index}
                        message={message}
                        regionPrefix={regionPrefix}
                        language={language}
                        onQuizAnswer={handleQuizAnswer}
                        onBundleRefine={handleBundleRefine}
                        onBundleAddToCart={handleBundleAddToCart}
                        onReorderAction={handleReorderAction}
                        onOpeningAction={handleOpeningAction}
                      />
                    ))}

                    {isLoading && <TypingIndicator language={language} />}
                  </div>

                  {showSuggestions && (
                    <div className="flex flex-wrap gap-2 pe-4 ps-[3.625rem] pt-3">
                      {suggestions.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => handleSend(s)}
                          className="h-9 max-w-full truncate rounded-full bg-white px-3.5 text-[13px] font-medium text-stone-700 ring-1 ring-stone-200/80 transition-colors hover:bg-stone-50 hover:text-stone-900 hover:ring-stone-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c69c6d]"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="chatbot-input flex-shrink-0 border-t border-stone-100 bg-white px-3 pt-2.5">
                  <div className="flex items-end gap-2">
                    <div className="flex min-w-0 flex-1 rounded-[22px] bg-stone-100 ring-1 ring-transparent transition-[background-color,box-shadow] duration-200 focus-within:bg-white focus-within:shadow-[0_0_0_4px_rgba(198,156,109,0.15)] focus-within:ring-[#c69c6d]/60">
                      <textarea
                        ref={inputRef}
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder={localizedText('placeholder')}
                        aria-label={localizedText('placeholder')}
                        disabled={isLoading}
                        rows={1}
                        className="chatbot-input-field w-full resize-none bg-transparent px-4 py-3 text-base leading-6 text-stone-900 outline-none placeholder:text-stone-400 disabled:opacity-60"
                        style={{ maxHeight: 120 }}
                        onInput={(e) => {
                          const el = e.currentTarget;
                          el.style.height = 'auto';
                          el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
                        }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSend()}
                      disabled={isSendDisabled}
                      className="inline-flex size-12 flex-shrink-0 items-center justify-center rounded-full bg-stone-900 text-white outline-none transition-[background-color,transform] duration-200 hover:bg-stone-800 focus-visible:ring-2 focus-visible:ring-[#c69c6d] focus-visible:ring-offset-2 active:scale-[0.94] disabled:pointer-events-none disabled:bg-stone-200 disabled:text-stone-400 motion-reduce:active:scale-100"
                      aria-label={isAr ? 'إرسال' : 'Send'}
                    >
                      {/* Flex, not inline, so no baseline gap; the 1px nudge
                          centres the plane's visual weight (it leans up-right).
                          The flip mirrors the nudge too in RTL. */}
                      <span className={`flex items-center justify-center ${isAr ? '-scale-x-100' : ''}`}>
                        <AnimatedIcon name="send" className="size-5 -translate-x-px translate-y-px" />
                      </span>
                    </button>
                  </div>

                  {/* Trust line: one readable row instead of two cramped tiles */}
                  <div className="flex items-center justify-center gap-4 py-2 text-[12px] text-stone-500">
                    {TRUST_ITEMS.map((item) => {
                      const Icon = item.icon;
                      const isSupport = item.enTitle === 'Customer support';
                      const content = (
                        <>
                          <Icon className="size-3.5 text-[#8b6f47]" strokeWidth={2} />
                          <span className="font-medium text-stone-600">{isAr ? item.arTitle : item.enTitle}</span>
                        </>
                      );
                      return isSupport ? (
                        <button
                          key={item.enTitle}
                          type="button"
                          onClick={handleSupportClick}
                          title={isAr ? item.arSubtitle : item.enSubtitle}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-1 transition-colors hover:bg-stone-100 hover:text-stone-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c69c6d]"
                        >
                          {content}
                        </button>
                      ) : (
                        <span key={item.enTitle} title={isAr ? item.arSubtitle : item.enSubtitle} className="inline-flex items-center gap-1.5 whitespace-nowrap px-2 py-1">
                          {content}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

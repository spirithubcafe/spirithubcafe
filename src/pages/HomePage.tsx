import React, { Suspense, lazy, useEffect, useMemo, useRef } from 'react';
import { Compass, Coffee, Truck } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { ProfessionalHeroSlider } from '../components/layout/ProfessionalHeroSlider';
import { TrustBadgesBar } from '../components/sections/TrustBadgesBar';
import { Seo } from '../components/seo/Seo';
import { useApp } from '../hooks/useApp';
import { homepageContainerClassName, homepageSectionClassName } from '../components/sections/homepageSectionSpacing';
import { CuratedBundlesSection, CustomBundleBuilder } from './homePageSections';

const BestSellers = lazy(() => import('@/components/sections/BestSellers').then((m) => ({ default: m.BestSellers })));
const SustainabilitySection = lazy(() => import('../components/sections/SustainabilitySection').then((m) => ({ default: m.SustainabilitySection })));
const FeaturedProducts = lazy(() => import('../components/sections/FeaturedProducts').then((m) => ({ default: m.FeaturedProducts })));
const CoffeeSelectionSection = lazy(() => import('../components/sections/CoffeeSelectionSection').then((m) => ({ default: m.CoffeeSelectionSection })));
const UnifiedCategoriesSection = lazy(() => import('../components/sections/UnifiedCategoriesSection').then((m) => ({ default: m.UnifiedCategoriesSection })));
const GoogleReviewsSection = lazy(() => import('@/components/sections/GoogleReviewsSection').then((m) => ({ default: m.GoogleReviewsSection })));
const InstagramSection = lazy(() => import('@/components/sections/InstagramSection').then((m) => ({ default: m.InstagramSection })));
const ProducerHomepageSection = lazy(() => import('@/components/sections/ProducerHomepageSection').then((m) => ({ default: m.ProducerHomepageSection })));
const SHOW_EDITORIAL_CONTENT = import.meta.env.VITE_SHOW_HOME_EDITORIAL === 'true';
// Mount deferred sections about one screen before they scroll into view so their
// data and final height settle off-screen; mounting at the viewport edge made the
// page grow under the visitor's finger (very visible on iOS, which has no scroll
// anchoring). Viewport-relative and kept below one screen so nothing mounts during
// the initial load, preserving the deferred-loading mobile performance budget.
const DEFERRED_SECTION_ROOT_MARGIN = '0px 0px 75% 0px';
// Height each deferred group takes once mounted, measured per breakpoint in EN and
// AR at 360-1440px (the section skeletons match the loaded sections). Reserving it
// keeps the page at its final length before they mount: the old 60vh/40vh boxes
// left it ~4,800px short on phones, so a quick flick reached the footer and the
// groups then mounted above it, pushing the view away (CLS ~1 without scroll
// anchoring, as on iOS).
const PRODUCT_SECTIONS_SPACE = 'h-[4000px] sm:h-[5200px] md:h-[4000px] lg:h-[2300px] xl:h-[2420px]';
const CAROUSEL_SECTIONS_SPACE = 'h-[1550px] sm:h-[1850px] md:h-[1830px] lg:h-[1590px] xl:h-[1620px]';
// Fallbacks of the two server-rendered sections: first loads hydrate them directly
// (see homePageSections.ts), so these only show on client-side navigation.
const BUNDLE_BUILDER_SPACE = 'h-[444px] sm:h-[440px] md:h-[380px] lg:h-[320px] xl:h-[306px]';
const CURATED_BUNDLES_SPACE = 'h-[850px] sm:h-[1120px] md:h-[1260px] lg:h-[630px] xl:h-[655px]';

interface HomePageProps {
  showProductSections: boolean;
  setShowProductSections: React.Dispatch<React.SetStateAction<boolean>>;
  showCarouselSections: boolean;
  setShowCarouselSections: React.Dispatch<React.SetStateAction<boolean>>;
}

const HomePage: React.FC<HomePageProps> = ({
  showProductSections,
  setShowProductSections,
  showCarouselSections,
  setShowCarouselSections,
}) => {
  const { language, fetchProducts, fetchCategories } = useApp();
  const location = useLocation();
  const productLoadRef = useRef<HTMLDivElement | null>(null);
  const carouselLoadRef = useRef<HTMLDivElement | null>(null);
  const regionPrefix = location.pathname.startsWith('/sa') ? '/sa' : '/om';

  useEffect(() => {
    const revealSections = () => setShowProductSections(true);

    if (typeof window === 'undefined') {
      return;
    }

    const target = productLoadRef.current;

    let observer: IntersectionObserver | null = null;
    if (target && 'IntersectionObserver' in window) {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            revealSections();
            observer?.disconnect();
          }
        },
        { rootMargin: DEFERRED_SECTION_ROOT_MARGIN }
      );

      observer.observe(target);
    } else {
      revealSections();
    }

    return () => {
      observer?.disconnect();
    };
  }, [setShowProductSections]);

  useEffect(() => {
    if (typeof window === 'undefined' || showCarouselSections) {
      return;
    }

    const revealCarousels = () => setShowCarouselSections(true);
    const target = carouselLoadRef.current;

    if (!target) {
      return;
    }

    if (!('IntersectionObserver' in window)) {
      revealCarousels();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          revealCarousels();
          observer.disconnect();
        }
      },
      { rootMargin: DEFERRED_SECTION_ROOT_MARGIN }
    );

    observer.observe(target);

    return () => {
      observer.disconnect();
    };
  }, [setShowCarouselSections, showCarouselSections]);

  useEffect(() => {
    if (showProductSections) {
      void fetchProducts(true);
    }
  }, [fetchProducts, showProductSections]);

  useEffect(() => {
    if (showCarouselSections) {
      void fetchCategories(true);
    }
  }, [fetchCategories, showCarouselSections]);

  const seoCopy = useMemo(
    () =>
      language === 'ar'
        ? {
            title: 'قهوة مختصة طازجة في عمان والسعودية',
            description:
              'اطلب قهوة مختصة طازجة من سبيريت هب روستري، مع حبوب محمصة بعناية، قهوة فلتر، وكبسولات مختارة وتوصيل سريع في عمان والسعودية.',
          }
        : {
            title: 'Fresh Specialty Coffee in Oman & Saudi Arabia',
            description:
              'Shop fresh specialty coffee from SpiritHub Roastery, including roasted beans, filter coffee, and capsules with fast delivery across Oman and Saudi Arabia.',
          },
    [language]
  );

  const editorialCopy = useMemo(
    () =>
      language === 'ar'
        ? {
            intro:
              'سبيريت هب روستري محمصة قهوة مختصة تخدم عملاء القهوة في عمان والسعودية بتجربة تجمع بين التحميص اليومي، الاختيار الدقيق للمحاصيل، والتوصيل السريع. نقدم حبوب قهوة طازجة، خيارات فلتر، وكبسولات مخصصة لعشاق الجودة والنكهات الواضحة.',
            about:
              'نركز في سبيريت هب على تقديم قهوة مختصة محمصة بعناية داخل المنطقة حتى يصل المنتج بأفضل نضارة ممكنة. نختار محاصيل مميزة من مزارع معروفة، ثم نبني لكل قهوة بروفايل تحميص يناسب الإسبريسو أو الفلتر أو الاستخدام اليومي في المنزل والمكتب.',
            collections:
              'يمكنك استكشاف تشكيلات تشمل القهوة المخصصة للإسبريسو، محاصيل سنجل أوريجن، أكياس الدريب، والكبسولات. كل مجموعة مصممة لتناسب تفضيلات مختلفة من حيث القوام، الحلاوة، والوضوح، مع وصف يساعدك على اختيار القهوة المناسبة بسهولة.',
            delivery:
              'نخدم العملاء في مسقط ومختلف مناطق عمان، كما نوصل إلى السعودية مع تجربة شراء واضحة وصفحات منتجات غنية بالمعلومات. هذا يساعد الزائر ومحركات البحث على فهم نوع المنتجات، طريقة الاستخدام، ومزايا كل صنف قبل الطلب.',
            whyTitle: 'لماذا يختار العملاء سبيريت هب؟',
            whyPoints: [
              'تحميص طازج ومراقبة دقيقة للجودة',
              'محاصيل مختارة ونكهات واضحة ومفصلة',
              'توصيل سريع داخل عمان والسعودية',
              'خيارات مناسبة للإسبريسو والفلتر والكبسولات',
            ],
            linksTitle: 'روابط مهمة داخل الموقع',
            links: [
              { label: 'تسوق جميع المنتجات', to: `${regionPrefix}/products` },
              { label: 'المتجر', to: `${regionPrefix}/shop` },
              { label: 'من نحن', to: `${regionPrefix}/about` },
              { label: 'الأسئلة الشائعة', to: `${regionPrefix}/faq` },
              { label: 'اتصل بنا', to: `${regionPrefix}/contact` },
            ],
            sections: {
              aboutTitle: 'عن سبيريت هب روستري',
              collectionTitle: 'تشكيلات القهوة المختصة',
              serviceTitle: 'التوصيل وتجربة التسوق',
            },
          }
        : {
            intro:
              'SpiritHub Roastery is a specialty coffee brand serving coffee drinkers across Oman and Saudi Arabia with fresh roasting, curated beans, and a refined online shopping experience. We focus on clean flavour profiles, transparent sourcing, and coffee collections built for everyday brewing as well as premium gifting.',
            about:
              'Our roastery works with carefully selected lots and roast profiles designed for espresso, filter coffee, and modern specialty coffee menus. By roasting locally and shipping quickly, we help customers enjoy fresher coffee with more clarity, sweetness, and consistency in every cup.',
            collections:
              'The collection includes roasted coffee beans, single-origin releases, espresso blends, drip bags, capsules, and seasonal highlights. Each product page is designed to explain origin, flavour notes, roast style, and how the coffee fits different brewing preferences so customers can choose with confidence.',
            delivery:
              'We support shoppers in Muscat and across Oman while also serving Saudi Arabia with a clear regional shopping flow, strong product information, and fast delivery. This gives both customers and search engines a better understanding of what we sell, who we serve, and why the brand is relevant in the regional specialty coffee market.',
            whyTitle: 'Why Choose SpiritHub Roastery?',
            whyPoints: [
              'Fresh local roasting for better flavour and consistency',
              'Curated specialty coffee from respected farms and producers',
              'Fast delivery across Oman and Saudi Arabia',
              'Coffee formats for espresso, filter, drip bags, and capsules',
            ],
            linksTitle: 'Explore More Inside SpiritHub',
            links: [
              { label: 'Shop all products', to: `${regionPrefix}/products` },
              { label: 'Browse the shop', to: `${regionPrefix}/shop` },
              { label: 'About the roastery', to: `${regionPrefix}/about` },
              { label: 'Read our FAQ', to: `${regionPrefix}/faq` },
              { label: 'Contact SpiritHub', to: `${regionPrefix}/contact` },
            ],
            sections: {
              aboutTitle: 'About SpiritHub Roastery',
              collectionTitle: 'Our Specialty Coffee Collection',
              serviceTitle: 'Delivery, Experience, and Regional Reach',
            },
          },
    [language, regionPrefix]
  );

  const homeFaqs = useMemo(
    () =>
      language === 'ar'
        ? [
            {
              id: 'hq1',
              question: 'ما أنواع القهوة المختصة التي تقدمها سبيريت هب روستري؟',
              answer:
                'تقدم سبيريت هب روستري مجموعة واسعة تشمل الحبوب المحمصة الطازجة، خلطات الإسبريسو، محاصيل السنجل أوريجن، أكياس الدريب، والكبسولات المتوافقة. جميع القهوات مختارة بعناية من مزارع موثوقة ومحمصة في عُمان للحصول على أقصى قدر من النضارة.',
            },
            {
              id: 'hq2',
              question: 'إلى أين توصل سبيريت هب القهوة المختصة؟',
              answer:
                'نوصل في جميع أنحاء عُمان بما في ذلك مسقط والمحافظات المجاورة، وكذلك إلى المملكة العربية السعودية. شحننا السريع يضمن وصول قهوتك طازجة تمامًا.',
            },
            {
              id: 'hq3',
              question: 'ما مدى نضارة قهوة سبيريت هب؟',
              answer:
                'تُحمَّص قهوتنا محلياً في عُمان وتُشحن عادةً خلال أيام من التحميص. نحمص بكميات صغيرة لضمان أفضل نكهة وعطر. نوصي بالتخمير خلال أربعة إلى ستة أسابيع من تاريخ التحميص.',
            },
            {
              id: 'hq4',
              question: 'ما أساليب التخمير المتاحة في سبيريت هب؟',
              answer:
                'نوفر قهوة لجميع طرق التخمير: ماكينات الإسبريسو، في-60 بور أوفر، إيروبريس، فرنش بريس، ماكينات الدريب، وأنظمة الكبسولات. تتضمن كل صفحة منتج أدلة التخمير الموصى بها.',
            },
          ]
        : [
            {
              id: 'hq1',
              question: 'What specialty coffee does SpiritHub Roastery offer?',
              answer:
                'SpiritHub Roastery offers freshly roasted whole beans, espresso blends, single-origin releases, drip bags, and compatible capsules. All coffees are carefully sourced from reputable farms and roasted in Oman for maximum freshness.',
            },
            {
              id: 'hq2',
              question: 'Where does SpiritHub deliver specialty coffee?',
              answer:
                'We deliver across Oman — including Muscat and all governorates — and to Saudi Arabia. Our fast shipping ensures your coffee arrives at peak freshness.',
            },
            {
              id: 'hq3',
              question: 'How fresh is the coffee from SpiritHub?',
              answer:
                'Coffee is roasted locally in Oman and typically shipped within days of roasting. We roast in small batches for the best possible flavour and aroma. We recommend brewing within four to six weeks of the roast date.',
            },
            {
              id: 'hq4',
              question: 'What brewing formats are available at SpiritHub?',
              answer:
                'We carry coffee for all major brewing methods: espresso machines, V60 pour-over, AeroPress, French press, drip machines, and capsule systems. Every product page includes recommended brew guides.',
            },
          ],
    [language]
  );

  const structuredData = useMemo(
    () => ({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      dateModified: '2026-05-24',
      mainEntity: homeFaqs.map((faq) => ({
        '@type': 'Question',
        name: faq.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: faq.answer,
        },
      })),
    }),
    [homeFaqs]
  );

  const editorialSections = useMemo(
    () => [
      {
        title: editorialCopy.sections.aboutTitle,
        body: editorialCopy.about,
        Icon: Coffee,
      },
      {
        title: editorialCopy.sections.collectionTitle,
        body: editorialCopy.collections,
        Icon: Compass,
      },
      {
        title: editorialCopy.sections.serviceTitle,
        body: editorialCopy.delivery,
        Icon: Truck,
      },
    ],
    [editorialCopy.about, editorialCopy.collections, editorialCopy.delivery, editorialCopy.sections.aboutTitle, editorialCopy.sections.collectionTitle, editorialCopy.sections.serviceTitle]
  );

  return (
    <>
      <Seo
        title={seoCopy.title}
        description={seoCopy.description}
        image="/logo.png"
        keywords={[
          'specialty coffee Oman',
          'coffee roastery Muscat',
          'Spirit Hub Cafe',
          'سبيريت هب',
          'قهوة مختصة',
        ]}
        structuredData={structuredData}
      />
      <ProfessionalHeroSlider />
      <TrustBadgesBar />

      <section className={homepageSectionClassName('bg-white')}>
        <div className={homepageContainerClassName()}>
          <Suspense fallback={<div className={BUNDLE_BUILDER_SPACE} aria-hidden="true" />}>
            <CustomBundleBuilder />
          </Suspense>
        </div>
      </section>

      <Suspense fallback={<div className={CURATED_BUNDLES_SPACE} aria-hidden="true" />}>
        <CuratedBundlesSection />
      </Suspense>

      <div ref={productLoadRef}>
        {showProductSections ? (
          <Suspense fallback={<div className={PRODUCT_SECTIONS_SPACE} aria-hidden="true" />}>
            <BestSellers />
            <SustainabilitySection />
            <FeaturedProducts />
            <CoffeeSelectionSection />
          </Suspense>
        ) : (
          <div className={PRODUCT_SECTIONS_SPACE} aria-hidden="true" />
        )}
      </div>

      <div ref={carouselLoadRef}>
        {showCarouselSections ? (
          <Suspense fallback={<div className={CAROUSEL_SECTIONS_SPACE} aria-hidden="true" />}>
            <UnifiedCategoriesSection />
            <GoogleReviewsSection />
            <ProducerHomepageSection />
            <InstagramSection />
          </Suspense>
        ) : (
          <div className={CAROUSEL_SECTIONS_SPACE} aria-hidden="true" />
        )}
      </div>

      {/* Keep FAQ/schema in <Seo>; avoid hydrating a large invisible editorial DOM block. */}
      {SHOW_EDITORIAL_CONTENT && (
      <section className="sr-only" aria-label={editorialCopy.sections.aboutTitle}>
        <h2>{editorialCopy.sections.aboutTitle}</h2>
        <p>{editorialCopy.intro}</p>

        {editorialSections.map(({ title, body }) => (
          <article key={title}>
            <h3>{title}</h3>
            <p>{body}</p>
          </article>
        ))}

        <div>
          <h3>{editorialCopy.whyTitle}</h3>
          <ul>
            {editorialCopy.whyPoints.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </div>

        <p>
          {language === 'ar' ? (
            <>
              {'قهوتنا محمصة وفق معايير '}
              <a href="https://sca.coffee" target="_blank" rel="noopener noreferrer">
                رابطة القهوة المختصة (SCA)
              </a>
              {'، مع تقييم دقيق للجودة باستخدام '}
              <a href="https://sca.coffee/research/protocols-best-practices" target="_blank" rel="noopener noreferrer">
                بروتوكولات التذوق المعتمدة
              </a>
              {'.'}
            </>
          ) : (
            <>
              {'Our coffees are roasted to '}
              <a href="https://sca.coffee" target="_blank" rel="noopener noreferrer">
                Specialty Coffee Association (SCA)
              </a>
              {' standards, with quality-graded lots assessed by our certified '}
              <a href="https://sca.coffee/research/protocols-best-practices" target="_blank" rel="noopener noreferrer">
                Q Graders
              </a>
              {' using SCA cupping protocols.'}
            </>
          )}
        </p>

        <nav aria-label={editorialCopy.linksTitle}>
          <h3>{editorialCopy.linksTitle}</h3>
          <ul>
            {editorialCopy.links.map((link) => (
              <li key={link.to}>
                <Link to={link.to}>{link.label}</Link>
              </li>
            ))}
          </ul>
        </nav>

        <section aria-label={language === 'ar' ? 'الأسئلة الشائعة' : 'Frequently Asked Questions'}>
          <h2>{language === 'ar' ? 'الأسئلة الشائعة' : 'Frequently Asked Questions'}</h2>
          {homeFaqs.map((faq) => (
            <article key={faq.id}>
              <h3>{faq.question}</h3>
              <p>{faq.answer}</p>
            </article>
          ))}
          <Link to={`${regionPrefix}/faq`}>
            {language === 'ar' ? 'عرض جميع الأسئلة الشائعة' : 'View all FAQs'}
          </Link>
        </section>
      </section>
      )}
     
    </>
  );
};

export default HomePage;

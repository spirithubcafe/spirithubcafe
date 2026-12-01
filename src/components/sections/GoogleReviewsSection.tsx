import React, { useEffect, useMemo, useState } from 'react';
import { MapPin, Star } from 'lucide-react';
import { AnimatedIcon } from '@/components/icons/AnimatedIcon';
import useEmblaCarousel from 'embla-carousel-react';
import { googleReviewsService, type GoogleReviewsData } from '@/services/googleReviewsService';
import { Skeleton } from '@/components/ui/skeleton';
import { homepageContainerClassName, homepageSectionClassName } from './homepageSectionSpacing';

const MAX_PREVIEW_LENGTH = 72;

const ARABIC_TEXT_REGEX = /[\u0600-\u06FF]/;

const formatReviewDateLabel = (timeValue: number | undefined, isArabic: boolean): string | null => {
  if (typeof timeValue !== 'number' || Number.isNaN(timeValue) || timeValue <= 0) {
    return null;
  }

  const epochMs = timeValue < 1_000_000_000_000 ? timeValue * 1000 : timeValue;
  const date = new Date(epochMs);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return new Intl.DateTimeFormat(isArabic ? 'ar' : 'en-GB', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
};

const getReviewLocation = (review: unknown): string | null => {
  if (!review || typeof review !== 'object') {
    return null;
  }

  const record = review as Record<string, unknown>;
  const location = record.location;
  return typeof location === 'string' && location.trim().length > 0 ? location.trim() : null;
};

const GoogleGIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
    <path fill="#4285F4" d="M21.805 12.24c0-.71-.064-1.39-.182-2.04H12v3.86h5.5a4.7 4.7 0 0 1-2.04 3.08v2.56h3.3c1.94-1.78 3.045-4.41 3.045-7.46Z" />
    <path fill="#34A853" d="M12 22c2.76 0 5.08-.92 6.77-2.5l-3.3-2.56c-.92.62-2.1.99-3.47.99-2.67 0-4.93-1.8-5.74-4.22H2.86v2.65A10 10 0 0 0 12 22Z" />
    <path fill="#FBBC05" d="M6.26 13.72A5.98 5.98 0 0 1 5.94 12c0-.6.1-1.19.32-1.72V7.63H2.86A10 10 0 0 0 2 12c0 1.61.39 3.13 1.08 4.37l3.18-2.65Z" />
    <path fill="#EA4335" d="M12 6.06c1.5 0 2.84.52 3.9 1.52l2.92-2.93C17.07 2.99 14.75 2 12 2A10 10 0 0 0 2.86 7.63l3.4 2.65c.81-2.42 3.07-4.22 5.74-4.22Z" />
  </svg>
);

const StarRow: React.FC<{ rating: number; size?: number }> = ({ rating, size = 16 }) => {
  const rounded = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <div className="flex items-center gap-0.5" aria-label={`${rounded} out of 5 stars`}>
      {Array.from({ length: 5 }).map((_, idx) => (
        <Star
          key={`star-${idx}`}
          size={size}
          className={idx < rounded ? 'fill-[#C99A3D] text-[#C99A3D]' : 'text-[#e4dccf]'}
          strokeWidth={1.8}
          aria-hidden="true"
        />
      ))}
    </div>
  );
};

const ReviewAvatar: React.FC<{ name: string; src?: string }> = ({ name, src }) => {
  const [failed, setFailed] = useState(false);
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('') || '?';

  if (!src || failed) {
    return (
      <div
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[rgba(93,67,45,0.10)] bg-[#f7efe2] text-[11px] font-semibold text-[#5a4e43] shadow-[inset_0_1px_0_rgba(255,255,255,0.55)]"
        aria-label={name}
      >
        {initials}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      className="h-10 w-10 shrink-0 rounded-full object-cover"
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
};

const ReviewText: React.FC<{ text: string; isArabic: boolean }> = ({ text, isArabic }) => {
  const [expanded, setExpanded] = useState(false);
  const body = text.trim();

  if (!body) return null;

  const isLong = body.length > MAX_PREVIEW_LENGTH;
  const preview = isLong ? `${body.slice(0, MAX_PREVIEW_LENGTH).trimEnd()}...` : body;
  const isArabicReview = ARABIC_TEXT_REGEX.test(body);

  return (
    <div className={isArabic ? 'text-right' : 'text-left'}>
      <p
        dir={isArabicReview ? 'rtl' : 'ltr'}
        className={`text-[15px] leading-[1.6] lg:text-[14px] lg:leading-[1.55] text-[#3B2A20] ${
          isArabicReview ? 'text-right' : 'text-left'
        }`}
        style={{ unicodeBidi: 'plaintext' }}
      >
        “{expanded ? body : preview}”
      </p>
      {isLong && (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className={`mt-2 text-xs font-semibold tracking-[0.02em] text-[#7a6655] underline underline-offset-4 transition-colors hover:text-[#4e4035] ${isArabic ? 'text-right' : 'uppercase'}`}
        >
          {expanded ? (isArabic ? 'عرض أقل' : 'Read Less') : (isArabic ? 'اقرأ المزيد' : 'Read More')}
        </button>
      )}
    </div>
  );
};

export const GoogleReviewsSection: React.FC = () => {
  const [payload, setPayload] = useState<GoogleReviewsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [scrollSnaps, setScrollSnaps] = useState<number[]>([]);
  const [emblaRef, emblaApi] = useEmblaCarousel({
    align: 'start',
    containScroll: 'trimSnaps',
    dragFree: false,
    skipSnaps: false,
  });

  const isArabic =
    typeof document !== 'undefined' &&
    (document.documentElement.dir === 'rtl' || document.documentElement.lang?.toLowerCase().startsWith('ar'));

  const updateScrollState = React.useCallback(() => {
    if (!emblaApi) return;
    setCanScrollPrev(emblaApi.canScrollPrev());
    setCanScrollNext(emblaApi.canScrollNext());
    setSelectedIndex(emblaApi.selectedScrollSnap());
  }, [emblaApi]);

  const scrollByPage = React.useCallback((direction: 'left' | 'right') => {
    if (!emblaApi) return;
    if (direction === 'left') {
      emblaApi.scrollPrev();
      return;
    }
    emblaApi.scrollNext();
  }, [emblaApi]);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const data = await googleReviewsService.getReviews();
        if (!mounted) return;
        setPayload(data);
        setIsError(!data);
      } catch {
        if (!mounted) return;
        setIsError(true);
        setPayload(null);
      } finally {
        if (mounted) setIsLoading(false);
      }
    };
    void load();
    return () => {
      mounted = false;
    };
  }, []);

  const cards = useMemo(() => payload?.reviews ?? [], [payload]);
  const hasWrittenReviews = cards.some((review) => typeof review.text === 'string' && review.text.trim().length > 0);
  const formattedRatingsCount = useMemo(() => {
    const count = payload?.userRatingsTotal ?? 0;
    if (!isArabic) return String(count);
    return new Intl.NumberFormat('ar').format(count);
  }, [isArabic, payload?.userRatingsTotal]);

  useEffect(() => {
    if (!emblaApi) return;
    const handleReInit = () => {
      setScrollSnaps(emblaApi.scrollSnapList());
      updateScrollState();
    };
    setScrollSnaps(emblaApi.scrollSnapList());
    updateScrollState();
    emblaApi.on('select', updateScrollState);
    emblaApi.on('reInit', handleReInit);

    return () => {
      emblaApi.off('select', updateScrollState);
      emblaApi.off('reInit', handleReInit);
    };
  }, [emblaApi, updateScrollState]);

  useEffect(() => {
    emblaApi?.reInit();
    updateScrollState();
  }, [cards.length, emblaApi, updateScrollState]);

  useEffect(() => {
    if (!emblaApi || cards.length === 0) return;
    emblaApi.scrollTo(0, true);
    updateScrollState();
  }, [cards.length, emblaApi, updateScrollState]);

  if (!isLoading && (!payload || cards.length === 0)) return null;

  return (
    <section className={homepageSectionClassName('bg-[#fbfbf9]')} dir={isArabic ? 'rtl' : 'ltr'}>
      <div className={homepageContainerClassName()}>
        <div
          className="relative overflow-hidden rounded-3xl bg-stone-950 ring-1 ring-white/5 lg:min-h-[396px]"
          style={{ direction: isArabic ? 'rtl' : 'ltr' }}
        >
          <img
            src="/images/slides/rwanda-farm-spirithub-coffee.webp"
            alt=""
            width={2000}
            height={1333}
            loading="lazy"
            decoding="async"
            className={`pointer-events-none absolute inset-0 h-full w-full object-cover object-[18%_center] ${isArabic ? 'lg:-scale-x-100' : ''}`}
          />
          <div className="pointer-events-none absolute inset-0 bg-black/75" aria-hidden="true" />

          {/* One layout for loading and loaded: only data-dependent parts swap for
              same-size placeholders, so the section never resizes when reviews arrive. */}
            <div className="relative grid grid-cols-[minmax(0,1fr)] lg:min-h-[396px] lg:grid-cols-[37%_63%]">
              <div className="px-6 py-8 sm:px-8 sm:py-9 lg:flex lg:flex-col lg:justify-center lg:px-8 lg:py-7">
                <div className="max-w-[400px]">
                  <div className="space-y-5">
                    <div className="space-y-4">
                      <div className="space-y-3">
                        <p className={`flex h-5 items-center gap-2 text-[12px] font-semibold text-[#e3c196] ${isArabic ? '' : 'uppercase tracking-[0.18em]'}`}>
                          <span className="size-1.5 rounded-full bg-[#c69c6d]" aria-hidden="true" />
                          {isArabic ? 'حب عملائنا' : 'Customer Love'}
                        </p>
                        <h2
                          className={`text-2xl leading-[1.05] text-[#fffdf8] sm:text-4xl lg:text-[2rem] xl:text-[2.25rem] ${
                            isArabic ? 'max-w-[11ch] font-semibold' : 'max-w-[350px] font-semibold tracking-[-0.02em]'
                          }`}
                        >
                          {isArabic ? 'ماذا يقول عملاؤنا' : 'What Our Friends Are Saying'}
                        </h2>
                        <p className="max-w-sm text-[15px] leading-7 text-white/88 sm:text-[16px] lg:text-[15px] lg:leading-6">
                          {isArabic
                            ? 'استمع إلى آراء مجتمعنا في عُمان والسعودية ومن جميع أنحاء المنطقة.'
                            : 'Hear from our community in Oman, Saudi Arabia and around the world.'}
                        </p>
                      </div>

                      {isLoading ? (
                        <Skeleton className="h-12 w-[220px] rounded-full bg-white/20 sm:w-[248px] lg:h-11 lg:w-[224px]" />
                      ) : payload?.reviewWriteUrl && (
                        <a
                          href={payload.reviewWriteUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-white/18 bg-white px-5 py-3 text-sm font-semibold text-[#2d2a23] shadow-[0_12px_28px_rgba(0,0,0,0.16)] transition-transform hover:-translate-y-0.5 hover:bg-[#fffaf3] sm:min-w-[248px] lg:min-h-[44px] lg:min-w-[224px] lg:py-2.5"
                        >
                          <GoogleGIcon className="h-4 w-4 shrink-0" />
                          {isArabic ? 'قيّمنا على Google' : 'Review Us on Google'}
                          <AnimatedIcon name="chevron-right" className={`size-4 ${isArabic ? 'rotate-180' : ''}`} />
                        </a>
                      )}
                    </div>

                    {/* Both states reserve the row's tallest case: the review count wraps to two lines in narrow panels. */}
                    {isLoading ? (
                      <div className="flex min-h-[51px] items-center lg:min-h-[45px]">
                        <Skeleton className="h-10 w-48 bg-white/20 lg:h-[2.2rem]" />
                      </div>
                    ) : (
                    <div className="flex min-h-[51px] items-center gap-3 text-white lg:min-h-[45px]">
                      <span className="text-[2.5rem] font-bold leading-none lg:text-[2.2rem]">{payload?.rating.toFixed(1)}</span>
                      <StarRow rating={payload?.rating ?? 0} size={16} />
                      <span className="text-[17px] text-white/84 lg:text-[15px]">
                        {isArabic
                          ? `(${formattedRatingsCount} مراجعة)`
                          : `(${payload?.userRatingsTotal ?? 0} reviews)`}
                      </span>
                    </div>
                    )}
                  </div>
                </div>
              </div>

              <div
                className={`relative min-w-0 px-4 py-6 sm:px-6 sm:py-7 lg:ps-7 lg:pe-6 lg:py-6 xl:ps-[54px] ${isArabic ? 'reviews-rtl' : ''}`}
              >
                <div className="reviews-stage flex h-full min-h-[293px] flex-col justify-center lg:min-h-[309px] xl:min-h-[267px]">
                  <div className="relative flow-root lg:static">
                    <button
                      type="button"
                      onClick={() => scrollByPage('left')}
                      disabled={!canScrollPrev}
                      aria-label={isArabic ? 'التمرير لليسار' : 'Scroll left'}
                      className={`gr-nav gr-nav-left ${!isLoading && !hasWrittenReviews ? 'gr-nav-compact' : ''}`}
                    >
                      <AnimatedIcon name="chevron-left" className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollByPage('right')}
                      disabled={!canScrollNext}
                      aria-label={isArabic ? 'التمرير لليمين' : 'Scroll right'}
                      className={`gr-nav gr-nav-right ${!isLoading && !hasWrittenReviews ? 'gr-nav-compact' : ''}`}
                    >
                      <AnimatedIcon name="chevron-right" className="size-4" />
                    </button>
                    <div ref={emblaRef} className="reviews-viewport -mb-6 -mt-4 overflow-hidden pb-6 pt-4">
                    <div className={`reviews-rail flex items-stretch pb-1 ${isLoading || hasWrittenReviews ? 'min-h-[258px] lg:min-h-[279px] xl:min-h-[237px]' : ''}`}>
                      {isLoading && Array.from({ length: 3 }).map((_, idx) => (
                        <div key={`review-skeleton-${idx}`} className="reviews-slide min-w-0 shrink-0" aria-hidden="true">
                          <article className="review-card flex h-full flex-col rounded-xl border border-stone-100 bg-white/95 p-5 lg:p-[18px] shadow-sm">
                            <div className={`flex items-start gap-2.5 ${isArabic ? 'flex-row-reverse' : ''}`}>
                              <div className="-mt-1 w-9 shrink-0 font-serif text-[56px] font-bold leading-none text-[#d8c4a7] lg:w-8 lg:text-[48px]">
                                “
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className={`flex pt-1 ${isArabic ? 'justify-end' : ''}`}>
                                  <StarRow rating={0} size={14} />
                                </div>
                                <div className="mt-3 min-h-[124px] space-y-2.5 lg:min-h-[158px] xl:min-h-[116px]">
                                  <Skeleton className="h-4 w-full bg-[#efe6d8]" />
                                  <Skeleton className="h-4 w-5/6 bg-[#efe6d8]" />
                                  <Skeleton className="h-4 w-2/3 bg-[#efe6d8]" />
                                </div>
                              </div>
                            </div>
                            <div className={`mt-auto flex items-start gap-3 pt-4 lg:pt-3 ${isArabic ? 'flex-row-reverse' : ''}`}>
                              <Skeleton className="size-[46px] shrink-0 rounded-full bg-[#efe6d8] lg:size-10" />
                              <div className="min-h-[41px] space-y-2 pt-1">
                                <Skeleton className="h-3.5 w-28 bg-[#efe6d8]" />
                                <Skeleton className="h-3 w-20 bg-[#efe6d8]" />
                              </div>
                            </div>
                          </article>
                        </div>
                      ))}
                      {cards.map((review, index) => {
                        const displayDate =
                          formatReviewDateLabel(review.time, isArabic) ||
                          review.relativeTimeDescription ||
                          (isArabic ? 'مراجعة على Google' : 'Google review');

                        const reviewLocation = getReviewLocation(review);
                        const hasText = typeof review.text === 'string' && review.text.trim().length > 0;

                        return (
                          <div
                            key={`${review.authorName}-${review.time}-${index}`}
                            className="reviews-slide flex min-w-0 shrink-0 items-center"
                          >
                            <article className={`review-card flex w-full flex-col rounded-xl border border-stone-100 bg-white/95 p-5 lg:p-[18px] shadow-sm ${hasText ? 'h-full' : ''}`}>
                              <div className={`flex items-start gap-2.5 ${isArabic ? 'flex-row-reverse' : ''}`}>
                                {hasText && (
                                  <div className="-mt-1 w-9 shrink-0 font-serif text-[56px] font-bold leading-none text-[#d8c4a7] lg:w-8 lg:text-[48px]" aria-hidden="true">
                                    “
                                  </div>
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className={`flex pt-1 ${isArabic ? 'justify-end' : ''}`}>
                                    <StarRow rating={review.rating} size={14} />
                                  </div>
                                  {hasText && (
                                    <div className="mt-3 min-h-[124px] lg:min-h-[158px] xl:min-h-[116px]">
                                      <ReviewText text={review.text} isArabic={isArabic} />
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div className={`mt-auto flex items-start gap-3 pt-4 lg:pt-3 ${isArabic ? 'flex-row-reverse text-right' : ''}`}>
                                <div className="[&>div]:h-[46px] [&>div]:w-[46px] [&>img]:h-[46px] [&>img]:w-[46px] lg:[&>div]:h-10 lg:[&>div]:w-10 lg:[&>img]:h-10 lg:[&>img]:w-10">
                                  <ReviewAvatar name={review.authorName} src={review.profilePhotoUrl} />
                                </div>
                                <div className="min-w-0">
                                  <h3 className="truncate text-[14px] font-semibold text-[#2B211B]">{review.authorName}</h3>
                                  <p className="mt-1 text-xs text-[#6f6053]">{displayDate}</p>
                                  {reviewLocation ? (
                                    <div className={`mt-1.5 flex items-center gap-1.5 text-[12px] text-[#6f6053] ${isArabic ? 'justify-end' : ''}`}>
                                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#C99A3D]" />
                                      <span>{reviewLocation}</span>
                                    </div>
                                  ) : null}
                                </div>
                              </div>
                            </article>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  </div>

                  {/* Always reserves the dots row; snaps are only known after Embla measures. */}
                  <div className="mt-[23px] flex h-2 items-center justify-center gap-2 lg:mt-[18px]">
                      {scrollSnaps.length > 1 && scrollSnaps.map((_, index) => (
                        <button
                          key={`review-dot-${index}`}
                          type="button"
                          aria-label={isArabic ? `الانتقال إلى المراجعة ${index + 1}` : `Go to review ${index + 1}`}
                          aria-pressed={selectedIndex === index}
                          onClick={() => emblaApi?.scrollTo(index)}
                          className={`h-2 rounded-full transition-all ${
                            selectedIndex === index ? 'w-5 bg-amber-400' : 'w-2 bg-white/30 hover:bg-white/50'
                          }`}
                        />
                      ))}
                  </div>
                </div>
              </div>
            </div>
        </div>

        {!isLoading && isError && (
          <p className="mt-4 text-center text-sm text-[#5c6f66]">
            {isArabic ? 'المراجعات غير متاحة مؤقتًا.' : 'Reviews are temporarily unavailable.'}
          </p>
        )}
      </div>

      <style>{`
        .reviews-viewport {
          cursor: grab;
        }

        .reviews-viewport:active {
          cursor: grabbing;
        }

        .reviews-rail {
          direction: ltr;
          margin-left: -10px;
        }

        .reviews-slide {
          flex: 0 0 calc(100% - 10px);
          margin-left: 10px;
        }

        .gr-nav {
          position: absolute;
          top: 50%;
          z-index: 20;
          display: inline-flex;
          height: 42px;
          width: 42px;
          flex-shrink: 0;
          align-items: center;
          justify-content: center;
          border-radius: 999px;
          border: 1px solid rgba(125, 100, 72, 0.22);
          background: rgba(255, 255, 255, 0.97);
          color: #5d4b3d;
          box-shadow: 0 14px 30px rgba(76, 57, 36, 0.14);
          transform: translateY(-50%);
          transition: transform 0.2s ease, background-color 0.2s ease, color 0.2s ease;
        }

        .gr-nav:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .gr-nav:not(:disabled):hover {
          background: #ffffff;
          color: #35291f;
          transform: translateY(-50%) scale(1.04);
        }

        .gr-nav-left {
          left: 10px;
        }

        .gr-nav-right {
          right: 10px;
        }

        @media (min-width: 1024px) {
          .gr-nav-compact {
            top: calc(50% - 15px);
          }
        }

        @media (max-width: 639px) {
          .reviews-rail {
            margin-left: -10px;
          }

          .reviews-slide {
            flex-basis: calc(88% - 10px);
            margin-left: 10px;
          }

          .gr-nav {
            height: 44px;
            width: 44px;
          }
        }

        @media (min-width: 640px) {
          .reviews-slide {
            flex-basis: calc(62% - 10px);
          }
        }

        @media (min-width: 768px) {
          .reviews-slide {
            flex-basis: calc(49% - 10px);
          }
        }

        @media (min-width: 1024px) {
          .reviews-slide {
            flex-basis: calc(35.2% - 10px);
          }

          /* Column padding: start 28px, end 24px; arrow is 38px wide, so offset = padding - 19px */
          .gr-nav {
            height: 38px;
            width: 38px;
          }

          .gr-nav-left {
            left: 9px;
          }

          .gr-nav-right {
            right: 5px;
          }

          .reviews-rtl .gr-nav-left {
            left: 5px;
          }

          .reviews-rtl .gr-nav-right {
            right: 9px;
          }
        }

        @media (min-width: 1280px) {
          .reviews-slide {
            flex-basis: calc(33.333% - 10px);
          }

          /* xl column padding: start 54px, end 24px */
          .gr-nav-left {
            left: 35px;
          }

          .gr-nav-right {
            right: 5px;
          }

          .reviews-rtl .gr-nav-left {
            left: 5px;
          }

          .reviews-rtl .gr-nav-right {
            right: 35px;
          }
        }
      `}</style>
    </section>
  );
};

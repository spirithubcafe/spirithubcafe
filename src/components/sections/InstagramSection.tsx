import React, { useCallback, useEffect, useState } from 'react';
import { Play } from 'lucide-react';
import useEmblaCarousel from 'embla-carousel-react';
import { AnimatedIcon } from '../icons/AnimatedIcon';
import { REGION_INFO } from '../../config/regionInfo';
import { useApp } from '../../hooks/useApp';
import { useRegion } from '../../hooks/useRegion';
import {
  parsePinnedPermalinks,
  selectInstagramPosts,
  type InstagramPost,
} from '../../lib/instagramFeed.ts';
import { HOMEPAGE_CONTAINER, homepageSectionClassName } from './homepageSectionSpacing';
import { HomeSectionHeader } from './HomeSectionHeader';

const POST_COUNT = 8;
const CAROUSEL_OPTIONS = { align: 'start', containScroll: 'trimSnaps', dragFree: true } as const;
// Latest posts, live, from the official Instagram Graph API (api/instagram/feed.js).
const LIVE_FEED_URL = '/api/instagram/feed?postLimit=25';
const FALLBACK_PROFILE = 'https://www.instagram.com/spirithubcafe/';

type FeedState = { status: 'loading' | 'ready' | 'failed'; posts: InstagramPost[] };

function useInstagramPosts(): FeedState {
  const [state, setState] = useState<FeedState>({ status: 'loading', posts: [] });

  useEffect(() => {
    const controller = new AbortController();
    fetch(LIVE_FEED_URL, { headers: { Accept: 'application/json' }, signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload: { data?: { posts?: unknown } } | null) => {
        const posts = selectInstagramPosts(payload?.data?.posts, {
          limit: POST_COUNT,
          pinnedPermalinks: parsePinnedPermalinks(import.meta.env.VITE_INSTAGRAM_PINNED_PERMALINKS),
        });
        setState(posts.length > 0 ? { status: 'ready', posts } : { status: 'failed', posts: [] });
      })
      .catch((error: unknown) => {
        if ((error as Error).name !== 'AbortError') setState({ status: 'failed', posts: [] });
      });
    return () => controller.abort();
  }, []);

  return state;
}

type InstagramSlideProps = { post: InstagramPost; isArabic: boolean };

const InstagramSlide: React.FC<InstagramSlideProps> = ({ post, isArabic }) => (
  <a
    href={post.permalink}
    target="_blank"
    rel="noopener noreferrer"
    className="instagram-card group relative min-w-0 shrink-0 overflow-hidden rounded-xl bg-[#dedbd5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#69736f] focus-visible:ring-offset-2 focus-visible:ring-offset-[#fbfbf9]"
    aria-label={isArabic ? 'فتح منشور إنستغرام' : 'Open Instagram post'}
  >
    <img
      src={post.imageUrl}
      alt={post.title || (isArabic ? 'منشور على إنستغرام' : 'Instagram post')}
      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
      loading="lazy"
      decoding="async"
      width={252}
      height={420}
    />
    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/28 via-black/8 to-transparent opacity-80 transition-opacity duration-300 group-hover:opacity-100" />
    {post.mediaType === 'VIDEO' && (
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/15">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white">
          <Play className="h-5 w-5 fill-white" />
        </span>
      </div>
    )}
  </a>
);

export const InstagramSection: React.FC = () => {
  const { language } = useApp();
  const { currentRegion } = useRegion();
  const isArabic = language === 'ar';
  const feed = useInstagramPosts();
  const [emblaRef, emblaApi] = useEmblaCarousel(CAROUSEL_OPTIONS);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);

  const updateScrollState = useCallback(() => {
    if (!emblaApi) return;
    setCanScrollPrev(emblaApi.canScrollPrev());
    setCanScrollNext(emblaApi.canScrollNext());
  }, [emblaApi]);

  useEffect(() => {
    if (!emblaApi) return;
    updateScrollState();
    emblaApi.on('select', updateScrollState);
    emblaApi.on('reInit', updateScrollState);
    return () => {
      emblaApi.off('select', updateScrollState);
      emblaApi.off('reInit', updateScrollState);
    };
  }, [emblaApi, updateScrollState]);

  useEffect(() => {
    emblaApi?.reInit();
    updateScrollState();
  }, [feed.status, feed.posts.length, emblaApi, updateScrollState]);

  const profileUrl = REGION_INFO[currentRegion.code]?.social.instagram || FALLBACK_PROFILE;
  const handle = `@${profileUrl.split('/').filter(Boolean).pop()}`;

  return (
    <section className={homepageSectionClassName('bg-white')} dir={isArabic ? 'rtl' : 'ltr'}>
      <div className={HOMEPAGE_CONTAINER}>
        <HomeSectionHeader
          eyebrow={isArabic ? 'تابعونا' : 'Follow Along'}
          title={isArabic ? 'زوروا إنستغرامنا' : 'Visit Our Instagram'}
          action={{ label: `${isArabic ? 'تابعنا' : 'Follow'} ${handle}`, to: profileUrl, external: true }}
        />

        {/* Skeleton cards use the same aspect ratio and width as the loaded slides, so nothing
            moves when posts arrive. If the feed is unavailable, only the header remains. */}
        {feed.status !== 'failed' && (
          <div className="relative" aria-busy={feed.status === 'loading'}>
            <div className="ig-edge ig-edge-left" />
            <div className="ig-edge ig-edge-right" />
            {feed.status === 'ready' && (
              <>
                <button
                  type="button"
                  onClick={() => emblaApi?.scrollPrev()}
                  disabled={!canScrollPrev}
                  aria-label={isArabic ? 'التمرير لليسار' : 'Scroll left'}
                  className="ig-nav ig-nav-left"
                >
                  <AnimatedIcon name="chevron-left" className="size-4 sm:size-5" />
                </button>
                <button
                  type="button"
                  onClick={() => emblaApi?.scrollNext()}
                  disabled={!canScrollNext}
                  aria-label={isArabic ? 'التمرير لليمين' : 'Scroll right'}
                  className="ig-nav ig-nav-right"
                >
                  <AnimatedIcon name="chevron-right" className="size-4 sm:size-5" />
                </button>
              </>
            )}

            <div ref={emblaRef} className="instagram-viewport overflow-hidden">
              <div className="instagram-strip flex pb-2">
                {feed.status === 'loading'
                  ? Array.from({ length: POST_COUNT }).map((_, index) => (
                      <div
                        key={`instagram-skeleton-${index}`}
                        className="instagram-card relative min-w-0 shrink-0 overflow-hidden rounded-xl bg-[#dfddd8] animate-pulse"
                        aria-hidden="true"
                      />
                    ))
                  : feed.posts.map((post) => (
                      <InstagramSlide key={post.id} post={post} isArabic={isArabic} />
                    ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <style>{`
        .instagram-viewport {
          cursor: grab;
        }

        .instagram-viewport:active {
          cursor: grabbing;
        }

        .instagram-strip {
          direction: ltr;
          margin-left: -8px;
        }

        .instagram-card {
          flex: 0 0 clamp(140px, 17.2vw, 208px);
          margin-left: 8px;
          aspect-ratio: 3 / 4;
        }

        .ig-edge {
          pointer-events: none;
          position: absolute;
          top: 0;
          z-index: 10;
          display: none;
          height: 100%;
          width: 32px;
        }

        .ig-edge-left {
          left: 0;
          background: linear-gradient(90deg, rgba(255, 255, 255, 0.96), rgba(255, 255, 255, 0));
        }

        .ig-edge-right {
          right: 0;
          background: linear-gradient(270deg, rgba(255, 255, 255, 0.96), rgba(255, 255, 255, 0));
        }

        .ig-nav {
          position: absolute;
          top: 50%;
          transform: translateY(-50%);
          z-index: 20;
          height: 40px;
          width: 40px;
          border: 1px solid rgba(77, 91, 84, 0.18);
          border-radius: 999px;
          background: rgba(255, 253, 249, 0.97);
          color: #445250;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 14px 28px rgba(28, 27, 25, 0.14);
          backdrop-filter: blur(10px);
          transition: all 0.2s ease;
        }

        .ig-nav:hover:not(:disabled) {
          background: #fffdf9;
          transform: translateY(-50%) scale(1.03);
        }

        .ig-nav:disabled {
          opacity: 0.35;
          cursor: not-allowed;
        }

        .ig-nav-left {
          left: -10px;
        }

        .ig-nav-right {
          right: -10px;
        }

        @media (max-width: 640px) {
          .instagram-card {
            flex-basis: calc((100% - 16px) / 3);
          }

          .ig-nav {
            height: 32px;
            width: 32px;
          }

          .ig-nav-left {
            left: 2px;
          }

          .ig-nav-right {
            right: 2px;
          }
        }

        @media (min-width: 768px) {
          .ig-edge {
            display: block;
          }
        }
      `}</style>
    </section>
  );
};

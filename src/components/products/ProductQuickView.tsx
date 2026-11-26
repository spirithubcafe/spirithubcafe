import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import * as RadioGroup from '@radix-ui/react-radio-group';
import { ShoppingCart, X, Coffee, Star, Loader2, Flame, RotateCw, BarChart3, MapPin, Wheat, ClipboardList, ChevronDown, ChevronLeft, ChevronRight, Minus, Plus, Check } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { 
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Textarea } from '../ui/textarea';
import { useCart } from '../../hooks/useCart';
import { useRegion } from '../../hooks/useRegion';
import { useAuth } from '../../hooks/useAuth';
import { formatPrice } from '../../lib/regionUtils';
import { OmaniRialPrice } from '../ui/OmaniRialPrice';
import type { Product } from '../../contexts/AppContextDefinition';
import type { Product as ApiProduct, ProductReview, ProductReviewCreateDto, ProductVariant } from '../../types/product';
import { handleImageError, getProductImageUrl, resolveProductImageUrls } from '../../lib/imageUtils';
import { productService } from '../../services/productService';
import { productReviewService } from '../../services/productReviewService';
import { toast } from 'sonner';
import { getVariantStock, clampQuantity } from '../../lib/stockUtils';
import { personalizationService } from '../../services/personalizationService';

interface ProductQuickViewProps {
  product: Product;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const ProductQuickView: React.FC<ProductQuickViewProps> = ({
  product,
  open,
  onOpenChange,
}) => {
  const { i18n, t } = useTranslation();
  const navigate = useNavigate();
  const isArabic = i18n.language === 'ar';
  const { addToCart, openCart } = useCart();
  const { currentRegion } = useRegion();
  const { isAuthenticated, user } = useAuth();
  const [quantity, setQuantity] = useState(1);
  const [fullProduct, setFullProduct] = useState<ApiProduct | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<number | null>(null);
  const [hasNoActiveVariants, setHasNoActiveVariants] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [isZooming, setIsZooming] = useState(false);
  const [canReview, setCanReview] = useState<boolean | null>(null);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [isReviewsDialogOpen, setIsReviewsDialogOpen] = useState(false);
  const [reviewForm, setReviewForm] = useState<ProductReviewCreateDto>({
    productId: 0,
    rating: 5,
    title: '',
    content: '',
    customerName: '',
    customerEmail: '',
  });

  const renderPrice = (value: number) =>
    currentRegion.code === 'om'
      ? <OmaniRialPrice amount={value} isArabic={isArabic} />
      : formatPrice(value, currentRegion.code, isArabic);

  // Fetch full product details when modal opens
  useEffect(() => {
    if (open && product.id) {
      let cancelled = false;
      setLoading(true);
      setLoadError(false);
      setFullProduct(null);
      setSelectedVariantId(null);
      setHasNoActiveVariants(false);
      const fetchProduct = async () => {
        try {
          const result = await productService.getById(Number(product.id));
          if (cancelled) return;
          if (!result || result.id !== Number(product.id)) {
            throw new Error('Product details did not match the requested product');
          }
          const activeVariants = (result.variants ?? []).filter(
            (variant) => variant.isActive !== false,
          );
          const sanitized: ApiProduct = {
            ...result,
            variants: activeVariants,
          };

          setFullProduct(sanitized);
          setHasNoActiveVariants((result.variants?.length ?? 0) > 0 && activeVariants.length === 0);
          const defaultVariant =
            activeVariants.find((variant) => variant.isDefault) ?? activeVariants[0] ?? null;
          setSelectedVariantId(defaultVariant ? defaultVariant.id : null);
        } catch (error) {
          if (!cancelled) {
            console.error('Failed to load product details', error);
            setLoadError(true);
          }
        } finally {
          if (!cancelled) setLoading(false);
        }
      };
      fetchProduct();
      return () => { cancelled = true; };
    }
  }, [open, product.id, loadAttempt]);

  useEffect(() => {
    if (!open) {
      setIsReviewsDialogOpen(false);
    }
  }, [open]);

  useEffect(() => {
    if (!fullProduct) return;
    setReviewForm((prev) => ({
      ...prev,
      productId: fullProduct.id,
      rating: 5,
      title: '',
      content: '',
      customerName: isAuthenticated ? (user?.displayName || user?.username || '') : prev.customerName,
      customerEmail: isAuthenticated ? '' : prev.customerEmail,
    }));
    setIsReviewsDialogOpen(false);
    setCanReview(null);
  }, [fullProduct, isAuthenticated, user?.displayName, user?.username]);

  useEffect(() => {
    let cancelled = false;

    const checkCanReview = async () => {
      if (!fullProduct) return;

      // If user isn't authenticated, allow the form and let API enforce.
      if (!isAuthenticated) {
        setCanReview(true);
        return;
      }

      try {
        const allowed = await productReviewService.canReview(fullProduct.id);
        if (!cancelled) setCanReview(Boolean(allowed));
      } catch {
        if (!cancelled) setCanReview(true);
      }
    };

    checkCanReview();
    return () => {
      cancelled = true;
    };
  }, [fullProduct, isAuthenticated]);

  const selectedVariant = fullProduct?.variants?.find(
    (variant) => variant.id === selectedVariantId
  );

  const isProductActive = fullProduct?.id === Number(product.id) && fullProduct.isActive !== false;

  // Minimal guard: treat variant as out of stock when stockQuantity is 0 or less
  const isVariantOutOfStock = selectedVariant ? (selectedVariant.stockQuantity ?? 0) <= 0 : false;
  const isInStock = isProductActive && !isVariantOutOfStock && !hasNoActiveVariants;

  // Effective stock ceiling for the selected variant
  const variantStock = getVariantStock(selectedVariant);
  const maxQty = variantStock ?? 10;

  // Reset quantity when variant changes so it doesn't exceed new variant's stock
  useEffect(() => {
    setQuantity((prev) => clampQuantity(prev, variantStock));
  }, [selectedVariantId, variantStock]);

  // Get product images
  const images = useMemo(() => {
    if (!fullProduct) {
      return [product.image || getProductImageUrl(undefined)];
    }
    return resolveProductImageUrls(fullProduct as ApiProduct & Record<string, unknown>);
  }, [fullProduct, product.image]);

  const isUfoDripProduct = (item?: ApiProduct | null): boolean => {
    const name = (item?.name || product.name || '').toLowerCase();
    const slug = (item?.slug || product.slug || '').toLowerCase();
    return name.includes('ufo drip') || slug.includes('ufo-drip');
  };

  const isCapsuleProduct = (item?: ApiProduct | null): boolean => {
    const name = (item?.name || product.name || '').toLowerCase();
    const slug = (item?.slug || product.slug || '').toLowerCase();
    const category = (item?.category?.name || '').toLowerCase();
    return name.includes('capsule') || slug.includes('capsule') || category.includes('capsule');
  };

  const resolveVariantLabel = (variant: ProductVariant): string => {
    if (isUfoDripProduct(fullProduct)) {
      return '7 PCS';
    }
    if (isCapsuleProduct(fullProduct)) {
      return isArabic ? '10 كبسولات' : '10 PCS';
    }
    // Display "1kg" instead of "1000g" for better UX, but keep actual weight as 1000g for Aramex
    if (variant.weight && variant.weightUnit) {
      if (variant.weight === 1000 && variant.weightUnit.toLowerCase() === 'g') {
        return '1kg';
      }
      return `${variant.weight}${variant.weightUnit}`;
    }
    return `Option ${variant.id}`;
  };

  const resolvePrice = (): number => {
    if (selectedVariant) {
      const discount = selectedVariant.discountPrice;
      const regular = selectedVariant.price;
      if (discount && discount > 0) {
        return discount;
      }
      if (regular) {
        return regular;
      }
    }
    return product.price || 0;
  };

  const currentPrice = resolvePrice();
  const hideVariantPrice = isUfoDripProduct(fullProduct) || isCapsuleProduct(fullProduct);

  const approvedReviewStats = useMemo(() => {
    const reviews = (fullProduct?.reviews ?? []) as ProductReview[];
    if (reviews.length === 0) {
      return null;
    }

    const approved = reviews.filter((review) => review.isApproved);
    if (approved.length === 0) {
      return { averageRating: 0, totalReviews: 0 };
    }

    const sum = approved.reduce((acc, r) => acc + (Number(r.rating) || 0), 0);
    return {
      averageRating: sum / approved.length,
      totalReviews: approved.length,
    };
  }, [fullProduct?.reviews]);

  const averageRating = approvedReviewStats?.averageRating ?? fullProduct?.averageRating ?? 0;

  const handleAddToCart = () => {
    // Runtime guard: prevent adding an out-of-stock variant
    if (!isInStock || currentPrice <= 0) return;
    const variantKey = selectedVariant ? `-${selectedVariant.id}` : '';
    const cartId = `${product.id}${variantKey}`;
    const variantLabel = selectedVariant ? resolveVariantLabel(selectedVariant) : '';
    const cartName = variantLabel ? `${product.name} - ${variantLabel}` : product.name;
    
    // Parse productId from string ID
    const productId = parseInt(product.id, 10);

    // Clamp quantity to available stock
    const safeQty = clampQuantity(quantity, variantStock);

  // Determine variant id to always include: prefer selectedVariant, then selectedVariantId, then first variant, else null
  const resolvedVariantId: number | null = (selectedVariant && selectedVariant.id) ?? (selectedVariantId ?? (fullProduct?.variants && fullProduct.variants.length > 0 ? fullProduct.variants[0].id : null));

    addToCart({
      id: cartId,
      productId: isNaN(productId) ? 0 : productId,
      productVariantId: resolvedVariantId ?? null,
      name: cartName,
      price: currentPrice,
      image: product.image,
      tastingNotes: product.tastingNotes,
      variantName: variantLabel || undefined,
      weight: selectedVariant?.weight,
      weightUnit: selectedVariant?.weightUnit,
      maxStock: variantStock,
    }, safeQty);
    personalizationService.trackEvent({
      eventType: 'add_to_cart',
      productId: isNaN(productId) ? 0 : productId,
      language: i18n.language,
      country: currentRegion.code,
      source: 'product_quick_view',
      metadata: { productVariantId: resolvedVariantId },
    });

    openCart();
    onOpenChange(false);
  };

  const handleViewFullDetails = () => {
    onOpenChange(false);
    // Small delay to ensure modal closes before navigation
    setTimeout(() => {
      navigate(`/${currentRegion.code}/products/${product.slug || product.id}`);
    }, 100);
  };

  // Phone layout: collapsible sections, swipeable photo, and the facts list.
  const [isMobileInfoOpen, setIsMobileInfoOpen] = useState(false);
  const [isMobileSizeOpen, setIsMobileSizeOpen] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const handlePhotoTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    const touch = event.touches[0];
    touchStartRef.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
  };
  const handlePhotoTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const touch = event.changedTouches[0];
    if (!start || !touch || images.length < 2) return;
    const dx = touch.clientX - start.x;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(touch.clientY - start.y)) return;
    const forward = dx < 0 ? !isArabic : isArabic;
    setCurrentImageIndex((index) => (index + (forward ? 1 : images.length - 1)) % images.length);
  };

  const mobileNotes = fullProduct
    ? (isArabic
        ? (fullProduct.tastingNotesAr || fullProduct.notesAr || fullProduct.tastingNotes || fullProduct.notes)
        : (fullProduct.tastingNotes || fullProduct.notes || fullProduct.tastingNotesAr || fullProduct.notesAr))
    : product.tastingNotes;
  const mobileFacts: { key: string; label: string; value: string; wide?: boolean }[] = [];
  if (fullProduct) {
    const add = (key: string, label: string, value: string | null | undefined, wide = false) => {
      if (value) mobileFacts.push({ key, label, value: String(value), wide });
    };
    add('roast', isArabic ? 'التحميص' : 'Roast', isArabic && fullProduct.roastLevelAr ? fullProduct.roastLevelAr : fullProduct.roastLevel);
    add('process', isArabic ? 'المعالجة' : 'Process', isArabic && fullProduct.processAr ? fullProduct.processAr : fullProduct.process);
    add('variety', isArabic ? 'الصنف' : 'Variety', isArabic && fullProduct.varietyAr ? fullProduct.varietyAr : fullProduct.variety);
    add('altitude', isArabic ? 'الارتفاع' : 'Altitude', fullProduct.altitude ? `${fullProduct.altitude} ${isArabic ? 'م' : 'masl'}` : null);
    add('farm', isArabic ? 'المزرعة' : 'Farm', isArabic && fullProduct.farmAr ? fullProduct.farmAr : fullProduct.farm);
    add('uses', isArabic ? 'الاستخدامات' : 'Best for', isArabic && fullProduct.usesAr ? fullProduct.usesAr : fullProduct.uses, true);
  }
  const chooseSizeLabel = isArabic ? 'اختر الحجم' : 'Choose size';

  const decreaseQuantity = () => {
    setQuantity((prev) => Math.max(1, prev - 1));
  };

  const increaseQuantity = () => {
    setQuantity((prev) => {
      const ceiling = maxQty;
      if (prev >= ceiling) {
        toast.warning(`Only ${ceiling} available`);
        return prev;
      }
      return Math.min(ceiling, prev + 1);
    });
  };

  const handleClose = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    onOpenChange(false);
  };

  const handleThumbnailClick = (index: number) => (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setCurrentImageIndex(index);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    e.currentTarget.style.setProperty('--zoom-origin', `${x}% ${y}%`);
  };

  const handleMouseEnter = () => {
    setIsZooming(true);
  };

  const handleMouseLeave = () => {
    setIsZooming(false);
  };

  const handleOpenReviews = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!fullProduct) return;
    setIsReviewsDialogOpen(true);
  };

  const submitReview = async () => {
    if (!fullProduct) return;

    const rating = Number(reviewForm.rating);
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      toast.error(isArabic ? 'الرجاء اختيار تقييم من 1 إلى 5' : 'Please choose a rating from 1 to 5');
      return;
    }
    if (!reviewForm.content || reviewForm.content.trim().length < 10) {
      toast.error(isArabic ? 'اكتب مراجعة أطول (10 أحرف على الأقل)' : 'Please write a longer review (at least 10 characters)');
      return;
    }
    if (!isAuthenticated) {
      if (!reviewForm.customerName || reviewForm.customerName.trim().length < 2) {
        toast.error(isArabic ? 'الرجاء كتابة الاسم' : 'Please enter your name');
        return;
      }
    }

    try {
      setReviewSubmitting(true);
      await productReviewService.create({
        productId: fullProduct.id,
        rating,
        title: reviewForm.title?.trim() || undefined,
        content: reviewForm.content.trim(),
        customerName: isAuthenticated ? (user?.displayName || user?.username) : (reviewForm.customerName?.trim() || undefined),
        customerEmail: isAuthenticated ? undefined : (reviewForm.customerEmail?.trim() || undefined),
      });

      toast.success(
        isArabic
          ? 'شكراً لك! مراجعتك قيد المراجعة للموافقة.'
          : 'Thanks! Your review is pending approval.'
      );

      setReviewForm((prev) => ({
        ...prev,
        rating: 5,
        title: '',
        content: '',
        customerName: isAuthenticated ? (user?.displayName || user?.username || '') : prev.customerName,
        customerEmail: isAuthenticated ? '' : prev.customerEmail,
      }));

      setIsReviewsDialogOpen(false);
    } catch (err: any) {
      console.error('Failed to submit review', err);
      toast.error(err?.response?.data?.message || err?.message || (isArabic ? 'تعذر إرسال المراجعة' : 'Failed to submit review'));
    } finally {
      setReviewSubmitting(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        mobileFullScreen
        className="max-sm:h-auto sm:w-full sm:max-w-4xl sm:max-h-[94vh] overflow-hidden p-0 rounded-2xl bg-white shadow-2xl border border-gray-200/80"
        scrollClassName="max-sm:h-auto max-sm:max-h-[calc(100dvh-2rem)]"
        showCloseButton={false}
        floatingAction={
          <button
            onClick={handleClose}
            type="button"
            className="absolute top-3 end-3 z-30 grid size-11 md:top-2 md:end-2 md:size-auto place-items-center rounded-full bg-white/90 shadow-lg backdrop-blur-sm transition-colors hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 md:bg-white md:p-1.5"
            aria-label={isArabic ? 'إغلاق' : 'Close'}
          >
            <X className="h-4 w-4 text-gray-700" />
          </button>
        }
      >
          <DialogHeader className="sr-only">
            <DialogTitle>{isArabic ? 'عرض سريع للمنتج' : 'Product Quick View'}</DialogTitle>
            <DialogDescription>{t('products.quickView.description')}</DialogDescription>
          </DialogHeader>
          {loading || (!loadError && fullProduct?.id !== Number(product.id)) ? (
            <div className="flex justify-center py-16">
              <Loader2 className="w-10 h-10 animate-spin text-amber-600" />
            </div>
          ) : loadError ? (
            <div role="alert" className="flex flex-col items-center gap-4 px-8 py-16 text-center">
              <p className="text-sm text-stone-700">{t('products.quickView.loadError')}</p>
              <Button type="button" onClick={() => { setLoading(true); setLoadAttempt((attempt) => attempt + 1); }} className="bg-[#6B4423] text-white hover:bg-[#5a3a1e]">
                {t('products.quickView.retry')}
              </Button>
            </div>
          ) : (
            <div 
              className="flex flex-col md:grid md:grid-cols-2 gap-0 relative overflow-clip md:overflow-visible bg-white md:divide-x divide-gray-200"
              onClick={(e) => e.stopPropagation()}
            >
            {/* Phones: blurred copy of the photo behind the glass details panel */}
            <img
              src={images[currentImageIndex]}
              alt=""
              aria-hidden="true"
              decoding="async"
              className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-2xl md:hidden"
            />
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-linear-to-b from-transparent to-gray-50 md:hidden" />

            {/* Product Image */}
            <div className="relative overflow-hidden bg-[#fbf8f3] p-0 md:p-3">
              <div 
                className="relative md:rounded-xl overflow-hidden cursor-zoom-in h-[42vh] md:h-auto md:aspect-square w-full touch-pan-y"
                onMouseMove={handleMouseMove}
                onMouseEnter={handleMouseEnter}
                onMouseLeave={handleMouseLeave}
                onTouchStart={handlePhotoTouchStart}
                onTouchEnd={handlePhotoTouchEnd}
              >
                <img
                  src={images[currentImageIndex]}
                  alt={product.name}
                  width={400}
                  height={400}
                  fetchPriority="high"
                  decoding="async"
                  className={`absolute inset-0 w-full h-full object-cover transition-transform duration-200 ${
                    isZooming ? 'scale-150' : 'scale-100'
                  } zoom-origin-var`}
                  onError={(event) => handleImageError(event, '/images/products/default-product.webp')}
                />
                {images.length > 1 ? (
                  <>
                    <div dir="ltr" className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 justify-between px-1.5 md:hidden">
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setCurrentImageIndex((i) => (i + (isArabic ? 1 : images.length - 1)) % images.length); }}
                        aria-label={isArabic ? 'الصورة التالية' : 'Previous image'}
                        className="group pointer-events-auto grid size-11 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                      >
                        <span className="grid size-8 place-items-center rounded-full bg-white/65 text-stone-950 shadow-sm backdrop-blur-sm transition-colors group-hover:bg-white/80 motion-reduce:transition-none">
                          <ChevronLeft className="size-4" />
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setCurrentImageIndex((i) => (i + (isArabic ? images.length - 1 : 1)) % images.length); }}
                        aria-label={isArabic ? 'الصورة السابقة' : 'Next image'}
                        className="group pointer-events-auto grid size-11 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                      >
                        <span className="grid size-8 place-items-center rounded-full bg-white/65 text-stone-950 shadow-sm backdrop-blur-sm transition-colors group-hover:bg-white/80 motion-reduce:transition-none">
                          <ChevronRight className="size-4" />
                        </span>
                      </button>
                    </div>
                    <div className="absolute inset-x-0 bottom-5 flex justify-center md:hidden">
                      <div className="relative flex max-w-full items-center overflow-x-auto">
                        <span aria-hidden="true" className="pointer-events-none absolute inset-x-1 top-1/2 h-5 -translate-y-1/2 rounded-full bg-black/20 backdrop-blur-sm" />
                        {images.map((_, index) => (
                          <button
                            key={index}
                            type="button"
                            onClick={handleThumbnailClick(index)}
                            aria-label={isArabic ? `الصورة ${index + 1}` : `Image ${index + 1}`}
                            aria-current={currentImageIndex === index}
                            className="relative grid h-11 w-6 shrink-0 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
                          >
                            <span className={`h-1 rounded-full shadow-[0_1px_3px_rgba(0,0,0,0.65)] transition-all duration-200 motion-reduce:transition-none ${currentImageIndex === index ? 'w-3 bg-white' : 'w-1 bg-white/75'}`} />
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                ) : null}
              </div>

              {/* Thumbnail Gallery */}
              {images.length > 1 && (
                <div className="hidden md:block bg-white p-2 md:p-3 border-t border-gray-200 -mx-2 -mb-2 mt-2 md:-mx-3 md:-mb-3 md:mt-3">
                  <div className="flex flex-wrap gap-1.5 md:gap-2">
                    {images.map((image, index) => (
                      <button
                        key={index}
                        type="button"
                        onClick={handleThumbnailClick(index)}
                        className={`relative h-11 w-11 md:h-16 md:w-16 rounded-lg overflow-hidden shrink-0 border-2 transition-all ${
                          currentImageIndex === index
                            ? 'border-amber-500 ring-2 ring-amber-300 shadow-md'
                            : 'border-gray-300 hover:border-amber-400'
                        }`}
                      >
                        <img
                          src={image}
                          alt={`${product.name} thumbnail ${index + 1}`}
                          width={64}
                          height={64}
                          loading="eager"
                          decoding="sync"
                          fetchPriority="high"
                          className="h-full w-full object-cover"
                          onError={(event) => handleImageError(event, '/images/products/default-product.webp')}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            {/* Phones: glass details panel (matches the product page). Info and size collapse; price, quantity and cart stay visible. */}
            <div className="md:hidden isolate relative z-10 -mt-6 rounded-t-3xl bg-white/60 px-5 pt-5 pb-4 space-y-4 shadow-[0_-6px_24px_rgba(0,0,0,0.08)] ring-1 ring-white/60 backdrop-blur-xl backdrop-saturate-150">
              <div>
                <span aria-hidden="true" className="mobile-product-card-pattern pointer-events-none absolute inset-0 -z-10 rounded-t-3xl opacity-75" />
                <h2 className="text-xl font-bold leading-snug text-stone-900">{product.name}</h2>
                {mobileNotes ? <p className="mt-1 text-sm text-stone-600">{mobileNotes}</p> : null}
                <div className="mt-2 flex items-center gap-2 text-xs text-stone-600">
                  <button
                    type="button"
                    onClick={handleOpenReviews}
                    aria-label={isArabic ? 'إضافة مراجعة' : 'Add review'}
                    className="-my-2 inline-flex min-h-9 items-center gap-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                  >
                    <Star aria-hidden="true" className={`size-4 ${averageRating > 0 ? 'fill-current text-yellow-400' : 'text-stone-300'}`} />
                    <span className="font-semibold text-stone-800">
                      {averageRating > 0 ? averageRating.toFixed(1) : (isArabic ? 'كن أول من يقيّم' : 'Be the first to review')}
                    </span>
                  </button>
                  <span aria-hidden="true">·</span>
                  <span className={`font-medium ${isInStock ? 'text-green-700' : 'text-red-700'}`}>
                    {isInStock ? (isArabic ? 'متوفر في المخزون' : 'In Stock') : (isArabic ? 'غير متوفر' : 'Out of Stock')}
                  </span>
                </div>
              </div>

              {mobileFacts.length > 0 ? (
                <div className="border-t border-stone-300/60">
                  <button
                    type="button"
                    onClick={() => setIsMobileInfoOpen((value) => !value)}
                    aria-expanded={isMobileInfoOpen}
                    aria-controls="qv-mobile-info"
                    className="flex min-h-12 w-full items-center gap-3 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-600"
                  >
                    <span className="text-sm font-semibold text-stone-900">{isArabic ? 'معلومات القهوة' : 'Coffee information'}</span>
                    <span className="ms-auto min-w-0 truncate text-xs text-stone-500">
                      {isMobileInfoOpen ? '' : mobileFacts.slice(0, 2).map((fact) => fact.value).join(' · ')}
                    </span>
                    <ChevronDown aria-hidden="true" className={`size-4 shrink-0 text-stone-500 transition-transform duration-200 motion-reduce:transition-none ${isMobileInfoOpen ? 'rotate-180' : ''}`} />
                  </button>
                  <div
                    id="qv-mobile-info"
                    inert={!isMobileInfoOpen}
                    className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${isMobileInfoOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
                  >
                    <div className="overflow-hidden">
                      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 pb-3">
                        {mobileFacts.map((fact) => (
                          <div key={fact.key} className={`min-w-0 ${fact.wide ? 'col-span-2' : ''}`}>
                            <dt className="text-[11px] font-medium uppercase tracking-wide text-stone-500">{fact.label}</dt>
                            <dd className="mt-0.5 text-sm font-semibold leading-snug text-stone-900">{fact.value}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  </div>
                </div>
              ) : null}

              {fullProduct?.variants && fullProduct.variants.length > 0 ? (
                <div className="-mt-4 border-t border-stone-300/60">
                  <button
                    type="button"
                    onClick={() => setIsMobileSizeOpen((value) => !value)}
                    aria-expanded={isMobileSizeOpen}
                    aria-controls="qv-mobile-size"
                    className="flex min-h-12 w-full items-center gap-3 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-600"
                  >
                    <span className="text-sm font-semibold text-stone-900">{chooseSizeLabel}</span>
                    {selectedVariant && !isMobileSizeOpen ? (
                      <span className="ms-auto rounded-lg bg-[#6B4423] px-2.5 py-1 text-xs font-semibold text-white">
                        {resolveVariantLabel(selectedVariant)}
                      </span>
                    ) : null}
                    <ChevronDown aria-hidden="true" className={`size-4 shrink-0 text-stone-500 transition-transform duration-200 motion-reduce:transition-none ${selectedVariant && !isMobileSizeOpen ? '' : 'ms-auto'} ${isMobileSizeOpen ? 'rotate-180' : ''}`} />
                  </button>
                  <div
                    id="qv-mobile-size"
                    inert={!isMobileSizeOpen}
                    className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${isMobileSizeOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
                  >
                    <div className="overflow-hidden">
                      <RadioGroup.Root
                        aria-label={chooseSizeLabel}
                        dir={isArabic ? 'rtl' : 'ltr'}
                        value={selectedVariantId === null ? undefined : String(selectedVariantId)}
                        onValueChange={(value) => setSelectedVariantId(Number(value))}
                        className="flex flex-wrap gap-2 p-0.5 pb-3"
                      >
                        {fullProduct.variants.map((variant) => {
                          const isSelected = selectedVariant?.id === variant.id;
                          const variantOutOfStock = (variant.stockQuantity ?? 0) <= 0;
                          return (
                            <RadioGroup.Item
                              key={variant.id}
                              value={String(variant.id)}
                              className={`relative inline-flex h-11 min-w-20 items-center justify-center rounded-full border px-8 text-sm font-semibold transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
                                isSelected ? 'border-[#6B4423] bg-[#6B4423] text-white shadow-sm' : 'border-stone-300 bg-white/70 text-stone-700 hover:border-stone-400 hover:bg-white'
                              } ${variantOutOfStock ? 'opacity-50 line-through' : ''}`}
                            >
                              <Check aria-hidden="true" className={`absolute start-3 size-3.5 ${isSelected ? '' : 'invisible'}`} />
                              {resolveVariantLabel(variant)}
                            </RadioGroup.Item>
                          );
                        })}
                      </RadioGroup.Root>
                      {isUfoDripProduct(fullProduct) || isCapsuleProduct(fullProduct) ? (
                        <p className="pb-3 text-xs text-stone-500">
                          {isUfoDripProduct(fullProduct)
                            ? (isArabic ? '7 أكياس تقطير فردية · علب قابلة لإعادة التدوير' : '7 single-serve drip filters · 100% recyclable boxes')
                            : (isArabic ? '10 كبسولات قهوة · ألمنيوم قابل لإعادة التدوير' : '10 coffee capsules · 100% recyclable aluminium')}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="-mt-4 flex items-end justify-between gap-3 border-t border-stone-300/60 pt-4">
                <div className="min-w-0">
                  {selectedVariant?.discountPrice && selectedVariant.discountPrice > 0 && selectedVariant.discountPrice < selectedVariant.price ? (
                    <span className="block text-xs text-stone-500 line-through">{renderPrice(selectedVariant.price * quantity)}</span>
                  ) : null}
                  <span className="block text-2xl font-bold leading-tight text-stone-900">
                    {currentPrice > 0 ? renderPrice(currentPrice * quantity) : (isArabic ? 'قريباً' : 'Soon')}
                  </span>
                </div>
                <div role="group" aria-label={isArabic ? 'الكمية' : 'Quantity'} className="flex h-11 shrink-0 items-center rounded-xl border border-stone-300 bg-white/70">
                  <button
                    type="button"
                    onClick={decreaseQuantity}
                    disabled={quantity <= 1}
                    aria-label={isArabic ? 'تقليل الكمية' : 'Decrease quantity'}
                    className="grid size-11 place-items-center rounded-s-xl text-stone-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-600 disabled:text-stone-300"
                  >
                    <Minus aria-hidden="true" className="size-4" />
                  </button>
                  <span aria-live="polite" className="w-7 text-center text-base font-semibold tabular-nums text-stone-900">{quantity}</span>
                  <button
                    type="button"
                    onClick={increaseQuantity}
                    disabled={quantity >= maxQty}
                    aria-label={isArabic ? 'زيادة الكمية' : 'Increase quantity'}
                    className="grid size-11 place-items-center rounded-e-xl text-stone-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-600 disabled:text-stone-300"
                  >
                    <Plus aria-hidden="true" className="size-4" />
                  </button>
                </div>
              </div>

              <Button
                type="button"
                onClick={handleAddToCart}
                disabled={currentPrice <= 0 || !isInStock}
                className="h-12 w-full gap-2 rounded-xl bg-[#6B4423] text-base font-semibold text-white hover:bg-[#5a3a1e]"
              >
                <ShoppingCart aria-hidden="true" className="size-5" />
                {!isInStock ? (isArabic ? 'غير متوفر' : 'Out of Stock') : (isArabic ? 'إضافة للسلة' : 'Add to Cart')}
              </Button>

              <div className="space-y-1">
                <button
                  type="button"
                  onClick={handleViewFullDetails}
                  className="mx-auto flex min-h-10 items-center gap-1 rounded-md px-2 text-sm font-semibold text-[#6B4423] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                >
                  {isArabic ? 'عرض التفاصيل الكاملة' : 'View full coffee details'}
                </button>

                <p className="text-center text-xs italic text-stone-500">
                  {isArabic ? 'محمص طازج أسبوعياً في عمان' : 'Roasted fresh weekly in Oman'}
                </p>
              </div>
            </div>

            {/* Product Details */}
            <div className="hidden md:flex flex-col p-3 md:p-5 space-y-2 md:space-y-4 bg-white">
              {/* Product Name and Reviews */}
              <div>
                <h2 className="text-base md:text-2xl font-bold text-gray-900 mb-1 md:mb-2 leading-tight">{product.name}</h2>
                
                {/* Reviews */}
                {averageRating > 0 ? (
                  <button
                    type="button"
                    onClick={handleOpenReviews}
                    className="flex items-center gap-2 text-left hover:opacity-90"
                    aria-label={isArabic ? 'إضافة مراجعة' : 'Add review'}
                  >
                    <div className="flex gap-0.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className={`w-3 h-3 md:w-3.5 md:h-3.5 ${
                            star <= averageRating
                              ? 'text-yellow-400 fill-current'
                              : 'text-gray-300'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-[10px] md:text-xs text-gray-600 underline-offset-2 hover:underline">
                      ({averageRating.toFixed(1)})
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleOpenReviews}
                    className="flex items-center gap-2 text-left hover:opacity-90"
                    aria-label={isArabic ? 'إضافة مراجعة' : 'Add review'}
                  >
                    <div className="flex gap-0.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star key={star} className="w-3 h-3 md:w-3.5 md:h-3.5 text-gray-300" />
                      ))}
                    </div>
                    <span className="text-[10px] md:text-xs text-gray-400 underline-offset-2 hover:underline">(0.0)</span>
                  </button>
                )}
              </div>

              {/* Coffee Information - Compact Grid on Mobile */}
              {fullProduct && (fullProduct.roastLevel || fullProduct.process || fullProduct.variety || fullProduct.altitude || fullProduct.farm || fullProduct.tastingNotes || fullProduct.notes || fullProduct.uses) && (
                <div className="text-[11px] md:text-xs rounded-lg border border-gray-200 bg-white p-2.5 md:p-3 shadow-[0_1px_0_rgba(0,0,0,0.02)] space-y-1 md:space-y-1.5">
                  <div className="grid grid-cols-2 gap-x-2 gap-y-1 md:gap-y-1.5">
                    {fullProduct.roastLevel && (
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Flame className="w-3.5 h-3.5 text-amber-600/70 shrink-0" />
                        <span className="truncate">
                          <span className="text-gray-500">{isArabic ? 'التحميص: ' : 'Roast: '}</span>
                          <span className="font-semibold text-gray-900">
                            {isArabic && fullProduct.roastLevelAr ? fullProduct.roastLevelAr : fullProduct.roastLevel}
                          </span>
                        </span>
                      </div>
                    )}
                    {fullProduct.process && (
                      <div className="flex items-center gap-1.5 min-w-0">
                        <RotateCw className="w-3.5 h-3.5 text-amber-600/70 shrink-0" />
                        <span className="truncate">
                          <span className="text-gray-500">{isArabic ? 'المعالجة: ' : 'Process: '}</span>
                          <span className="font-semibold text-gray-900">
                            {isArabic && fullProduct.processAr ? fullProduct.processAr : fullProduct.process}
                          </span>
                        </span>
                      </div>
                    )}
                    {fullProduct.variety && (
                      <div className="flex items-center gap-1.5 min-w-0">
                        <BarChart3 className="w-3.5 h-3.5 text-amber-600/70 shrink-0" />
                        <span className="truncate">
                          <span className="text-gray-500">{isArabic ? 'الصنف: ' : 'Variety: '}</span>
                          <span className="font-semibold text-gray-900">
                            {isArabic && fullProduct.varietyAr ? fullProduct.varietyAr : fullProduct.variety}
                          </span>
                        </span>
                      </div>
                    )}
                    {fullProduct.altitude && (
                      <div className="flex items-center gap-1.5 min-w-0">
                        <MapPin className="w-3.5 h-3.5 text-amber-600/70 shrink-0" />
                        <span className="truncate">
                          <span className="text-gray-500">{isArabic ? 'الارتفاع: ' : 'Altitude: '}</span>
                          <span className="font-semibold text-gray-900">
                            {fullProduct.altitude} {isArabic ? 'م' : 'masl'}
                          </span>
                        </span>
                      </div>
                    )}
                    {fullProduct.farm && (
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Wheat className="w-3.5 h-3.5 text-amber-600/70 shrink-0" />
                        <span className="truncate">
                          <span className="text-gray-500">{isArabic ? 'المزرعة: ' : 'Farm: '}</span>
                          <span className="font-semibold text-gray-900">
                            {isArabic && fullProduct.farmAr ? fullProduct.farmAr : fullProduct.farm}
                          </span>
                        </span>
                      </div>
                    )}
                  </div>
                  {(fullProduct.notes || fullProduct.notesAr || fullProduct.tastingNotes || fullProduct.tastingNotesAr) && (
                    <div className="flex items-start gap-1.5 pt-1 border-t border-gray-100">
                      <ClipboardList className="w-3.5 h-3.5 text-amber-600/70 shrink-0 mt-0.5" />
                      <span className="leading-snug">
                        <span className="text-gray-500">{isArabic ? 'ملاحظات: ' : 'Notes: '}</span>
                        <span className="font-semibold text-gray-900">
                          {isArabic 
                            ? (fullProduct.tastingNotesAr || fullProduct.notesAr || fullProduct.tastingNotes || fullProduct.notes)
                            : (fullProduct.tastingNotes || fullProduct.notes || fullProduct.tastingNotesAr || fullProduct.notesAr)}
                        </span>
                      </span>
                    </div>
                  )}
                  {(fullProduct.uses || fullProduct.usesAr) && (
                    <div className="flex items-start gap-1.5">
                      <Coffee className="w-3.5 h-3.5 text-amber-600/70 shrink-0 mt-0.5" />
                      <span className="leading-snug">
                        <span className="text-gray-500">{isArabic ? 'الاستخدامات: ' : 'Uses: '}</span>
                        <span className="font-semibold text-gray-900">
                          {isArabic && fullProduct.usesAr ? fullProduct.usesAr : fullProduct.uses}
                        </span>
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Price, Size and Quantity - Compact Unified Section */}
              <div className="bg-linear-to-br from-amber-50 to-orange-50 border border-amber-200 rounded-lg p-2.5 md:p-3 space-y-1 md:space-y-2">
                {/* Header: Select size + price */}
                <div className="flex items-center justify-between gap-2 flex-wrap py-0.5 border-b border-amber-200/50 pb-1 md:pb-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Coffee className="w-3.5 md:w-4 h-3.5 md:h-4 text-amber-700/70 shrink-0" />
                    <div className="flex flex-col min-w-0">
                      <span className="text-xs md:text-sm text-gray-700 font-semibold">
                        {isArabic ? 'اختر الحجم' : 'Choose Size'}
                      </span>
                      {fullProduct && isUfoDripProduct(fullProduct) ? (
                        <span className="text-[10px] text-emerald-700">
                          {isArabic
                            ? '♻️ علب يو إف أو دريب قابلة لإعادة التدوير'
                            : '♻️ UFO Drip Boxes – 100% recyclable'}
                        </span>
                      ) : fullProduct && isCapsuleProduct(fullProduct) ? (
                        <span className="text-[10px] text-emerald-700">
                          {isArabic
                            ? '♻️ كبسولات ألمنيوم قابلة لإعادة التدوير'
                            : '♻️ Aluminium capsules – 100% recyclable'}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {selectedVariant?.discountPrice && selectedVariant.discountPrice < selectedVariant.price && (
                      <span className="text-xs text-gray-400 line-through">
                        {renderPrice(selectedVariant.price)}
                      </span>
                    )}
                    <span className="text-lg md:text-xl font-bold text-amber-900">
                      {currentPrice > 0
                        ? renderPrice(currentPrice * quantity)
                        : isArabic
                          ? 'قريباً'
                          : 'Soon'}
                    </span>
                  </div>
                </div>

                {/* Size/Variant Selection - Optimized */}
                {fullProduct?.variants && fullProduct.variants.length > 0 && (
                  <div className="space-y-1 pt-1">
                    <label className="sr-only">{isArabic ? 'اختر الحجم' : 'Choose Size'}</label>
                    <div className="flex gap-1.5 md:gap-2 flex-wrap">
                      {fullProduct.variants.map((variant) => {
                        const variantPrice = variant.discountPrice && variant.discountPrice > 0 
                          ? variant.discountPrice 
                          : variant.price;
                        const label = resolveVariantLabel(variant);
                        const isSelected = selectedVariant?.id === variant.id;
                        const hasDiscount = variant.discountPrice && variant.discountPrice > 0 && variant.discountPrice < variant.price;
                        const variantOutOfStock = (variant.stockQuantity ?? 0) <= 0;
                        const isUfoDrip = isUfoDripProduct(fullProduct);
                        const isCapsule = isCapsuleProduct(fullProduct);

                        return (
                          <button
                            key={variant.id}
                            type="button"
                            onClick={() => setSelectedVariantId(variant.id)}
                            className={`rounded-lg flex-1 basis-[86px] min-w-[86px] shadow-sm ${
                              isUfoDrip || isCapsule
                                ? 'px-2 md:px-3 py-1 md:py-1.5 bg-[#6B4423] text-white border border-[#6B4423] cursor-default'
                                : `px-2 md:px-3 py-1 md:py-2 transition-all duration-200 ${
                                    isSelected
                                      ? 'bg-[#6B4423] hover:bg-[#5a3a1e] text-white shadow-md scale-[1.02]'
                                      : 'bg-white hover:bg-amber-50 text-amber-900 border border-amber-200 hover:border-amber-400 hover:shadow'
                                  }`
                            } ${variantOutOfStock ? 'opacity-60' : ''}`}
                          >
                            <div className="flex flex-col items-center">
                              <span className="text-xs font-semibold leading-tight">{label}</span>
                              {isUfoDrip ? (
                                <span className="text-[10px] text-white/80">
                                  {isArabic ? '(7 أكياس تقطير فردية)' : '(7 single-serve drip filters)'}
                                </span>
                              ) : isCapsule ? (
                                <span className="text-[10px] text-white/80">
                                  {isArabic ? '(10 كبسولات قهوة)' : '(10 coffee capsules)'}
                                </span>
                              ) : null}
                              {!hideVariantPrice && (
                                <div className="flex flex-col items-center mt-0.5">
                                  <div className="flex items-center gap-1">
                                    {hasDiscount && (
                                      <span className={`text-[10px] line-through ${isSelected ? 'text-white/70' : 'text-amber-600/60'}`}>
                                        {renderPrice(variant.price)}
                                      </span>
                                    )}
                                    <span className={`text-[11px] font-semibold ${isSelected ? 'text-white' : 'text-[#6B4423]'}`}>
                                      {renderPrice(variantPrice)}
                                    </span>
                                  </div>
                                </div>
                              )}
                              {variantOutOfStock && (
                                <span className="text-[10px] text-red-600 font-semibold mt-1">
                                  {isArabic ? 'نفد المخزون' : 'Out of Stock'}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Quantity - More compact */}
                <div className="border-t border-amber-200/50 mt-1 pt-1 space-y-1">
                  <span className="text-[11px] font-bold text-gray-700">
                    {isArabic ? 'الكمية' : 'Quantity'}
                  </span>
                  <div className="flex items-center gap-1.5 md:gap-2">
                    <div className="flex items-center h-10 md:h-11 border-2 border-amber-300 rounded-lg bg-amber-100/60 overflow-hidden">
                      <button
                        type="button"
                        onClick={decreaseQuantity}
                        className="h-10 md:h-11 w-9 md:w-11 text-base font-extrabold text-amber-900 hover:text-[#6B4423] hover:bg-amber-200/60 transition-transform duration-150 active:scale-95 disabled:text-gray-400 disabled:hover:bg-transparent disabled:cursor-not-allowed"
                        disabled={quantity <= 1}
                        aria-label={isArabic ? 'تقليل الكمية' : 'Decrease quantity'}
                      >
                        –
                      </button>
                      <input
                        type="number"
                        value={quantity}
                        onChange={(e) => {
                          const val = parseInt(e.target.value) || 1;
                          setQuantity(clampQuantity(val, variantStock));
                        }}
                        className="h-10 md:h-11 w-9 md:w-12 text-sm md:text-base font-bold text-gray-900 text-center border-x border-amber-200 focus:outline-none focus:bg-amber-100/60 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        min="1"
                        max={maxQty}
                        aria-label={isArabic ? 'الكمية' : 'Quantity'}
                      />
                      <button
                        type="button"
                        onClick={increaseQuantity}
                        className="h-10 md:h-11 w-9 md:w-11 text-base font-extrabold text-amber-900 hover:text-[#6B4423] hover:bg-amber-200/60 transition-transform duration-150 active:scale-95 disabled:text-gray-400 disabled:hover:bg-transparent disabled:cursor-not-allowed"
                        disabled={quantity >= maxQty}
                        aria-label={isArabic ? 'زيادة الكمية' : 'Increase quantity'}
                      >
                        +
                      </button>
                    </div>

                    <Button
                      onClick={handleAddToCart}
                      disabled={currentPrice <= 0 || !isInStock}
                      className="flex-1 h-10 md:h-11 bg-[#6B4423] hover:bg-[#5a3a1e] text-white text-xs md:text-sm font-semibold flex items-center justify-center whitespace-nowrap shadow-md hover:shadow-lg transition-all duration-200"
                    >
                      <ShoppingCart className="w-3.5 h-3.5 md:w-4 md:h-4 ltr:mr-1 rtl:ml-1 md:ltr:mr-1.5 md:rtl:ml-1.5" />
                      {!isInStock ? (isArabic ? 'غير متوفر' : 'Out of Stock') : (isArabic ? 'إضافة للسلة' : 'Add to Cart')}
                    </Button>
                  </div>
                </div>
                <Button
                  onClick={handleViewFullDetails}
                  variant="outline"
                  className="w-full border-2 border-[#6B4423] text-[#6B4423] hover:bg-amber-50 h-9 md:h-11 text-xs md:text-sm font-semibold flex items-center justify-center transition-all duration-200"
                >
                  {isArabic ? 'عرض التفاصيل' : 'Coffee Details'}
                </Button>
              </div>

              {/* Roasted Fresh in Oman Text */}
              <div className="text-center border-t border-amber-200/50 pt-2">
                <p className="text-xs text-gray-400 italic">
                  {isArabic ? 'محمص طازج أسبوعياً في عمان' : 'Roasted fresh weekly in Oman'}
                </p>
              </div>
            </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={isReviewsDialogOpen} onOpenChange={setIsReviewsDialogOpen}>
        <DialogContent className="max-w-md p-0 overflow-hidden">
          <div className="bg-white">
            <div className="flex items-center gap-3 px-5 pt-5">
              <div className="flex-1">
                <DialogHeader>
                  <DialogTitle className="text-base">
                    {isArabic ? 'إرسال مراجعتك' : 'Send your review'}
                  </DialogTitle>
                </DialogHeader>
                <p className="text-xs text-muted-foreground">
                  {isArabic ? fullProduct?.nameAr ?? fullProduct?.name : fullProduct?.name}
                </p>
              </div>
            </div>

            <div className="px-5 pb-5">
              {canReview === false ? (
                <div className="mt-4 text-sm text-gray-600">
                  {isArabic
                    ? 'لا يمكنك إضافة مراجعة لهذا المنتج حالياً.'
                    : "You can't review this product right now."}
                </div>
              ) : (
                <div className="mt-4 grid gap-4">
                  <div className="grid grid-cols-5 gap-2">
                    {[1, 2, 3, 4, 5].map((value) => {
                      const selected = (reviewForm.rating ?? 5) === value;
                      return (
                        <button
                          key={value}
                          type="button"
                          onClick={() => setReviewForm((prev) => ({ ...prev, rating: value }))}
                          className={`rounded-xl border px-2 py-3 text-center transition ${
                            selected
                              ? 'bg-[#6B4423] text-white border-[#6B4423] shadow'
                              : 'bg-white text-gray-700 border-gray-200 hover:border-[#6B4423]'
                          }`}
                          aria-label={isArabic ? `تقييم ${value}` : `Rate ${value}`}
                        >
                          <Star className={`mx-auto h-5 w-5 ${selected ? 'text-white' : 'text-gray-400'}`} />
                          <div className="mt-1 text-xs font-semibold">{value}</div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="text-center">
                    <div className="text-3xl font-semibold text-gray-800">
                      {reviewForm.rating ?? 5}
                    </div>
                    <div className="mx-auto mt-1 h-0.5 w-16 rounded bg-gray-200" />
                  </div>

                  {!isAuthenticated ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">
                          {isArabic ? 'الاسم' : 'Name'}
                        </label>
                        <Input
                          value={reviewForm.customerName ?? ''}
                          onChange={(e) => setReviewForm((prev) => ({ ...prev, customerName: e.target.value }))}
                          placeholder={isArabic ? 'اسمك' : 'Your name'}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">
                          {isArabic ? 'البريد الإلكتروني (اختياري)' : 'Email (optional)'}
                        </label>
                        <Input
                          value={reviewForm.customerEmail ?? ''}
                          onChange={(e) => setReviewForm((prev) => ({ ...prev, customerEmail: e.target.value }))}
                          placeholder={isArabic ? 'example@email.com' : 'example@email.com'}
                        />
                      </div>
                    </div>
                  ) : null}

                  <div>
                    <Textarea
                      value={reviewForm.content ?? ''}
                      onChange={(e) => setReviewForm((prev) => ({ ...prev, content: e.target.value }))}
                      rows={4}
                      placeholder={isArabic ? 'تعليق اختياري' : 'Optional comment'}
                      className="rounded-xl"
                    />
                  </div>

                  <Button
                    type="button"
                    onClick={submitReview}
                    disabled={reviewSubmitting}
                    className="w-full rounded-full bg-[#6B4423] hover:bg-[#5a3a1e] text-white"
                  >
                    {reviewSubmitting ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        {isArabic ? 'جاري الإرسال...' : 'Submitting...'}
                      </span>
                    ) : (
                      <>{isArabic ? 'إرسال المراجعة' : 'Submit review'}</>
                    )}
                  </Button>
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

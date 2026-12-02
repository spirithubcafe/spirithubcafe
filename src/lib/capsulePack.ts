// This is a display label for the verified sellable SKU, not a capsule
// count or shipping weight. Do not infer contents from the box count.
export function getCapsulePackCopy(
  variant: { variantSku?: string | null } | null | undefined,
  isArabic: boolean,
) {
  const isCollection = variant?.variantSku?.trim().toUpperCase() === 'SH-CAP-COLLECTION-12BX-STD';

  if (isCollection) {
    const label = isArabic ? '١٢ علبة' : '12 boxes';
    return {
      label,
      subtitle: isArabic ? '(تشكيلة كبسولات)' : '(Capsule collection)',
      packFact: label,
    };
  }

  return {
    label: isArabic ? '10 كبسولات' : '10 PCS',
    subtitle: isArabic ? '(10 كبسولات قهوة)' : '(10 coffee capsules)',
    packFact: isArabic
      ? '10 كبسولات قهوة · ألمنيوم قابل لإعادة التدوير'
      : '10 coffee capsules · 100% recyclable aluminium',
  };
}

import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { getProduct, getProducts, getReviews } from '@/lib/strapi';
import { ProductVariantSection } from '@/components/shop/ProductVariantSection';
import { ProductUsageBadges } from '@/components/shop/ProductUsageBadges';
import { ProductBadges } from '@/components/shop/ProductBadges';
import { ProductInfoSections } from '@/components/shop/ProductInfoSections';
import { Separator } from '@/components/ui/separator';
import { Container } from '@/components/ui/Container';
import { STRAPI_URL } from '@/lib/constants';
import { getProductUrl } from '@/lib/utils';
import {
  buildPageMetadata,
  buildProductJsonLd,
  getCanonicalUrl,
  stripHtml,
} from '@/lib/seo';
import { FacebookViewContent } from '@/components/tracking/FacebookViewContent';
import { GaViewItem } from '@/components/tracking/GaViewItem';

export const revalidate = 3600;

interface ProductPageProps {
  params: Promise<{ category: string; slug: string }>;
  /** `?objem=1000ml` — variant links from the Heureka/Zboží feeds (see variantUrl in lib/feeds.ts). */
  searchParams?: Promise<{ objem?: string | string[] }>;
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { category, slug } = await params;
  const product = await getProduct(slug).catch(() => null);
  if (!product) return { title: 'Produkt nenalezen' };
  return buildPageMetadata({
    title: product.seo?.metaTitle ?? product.name,
    description:
      product.seo?.metaDescription ??
      (product.description ? stripHtml(product.description).slice(0, 160) : undefined),
    // One canonical URL per product: its own category, whatever path it was reached by.
    path: product.seo?.canonicalURL ?? getProductUrl(slug, product.category?.slug ?? category),
    ogImage: product.seo?.metaImage ?? product.images?.[0] ?? null,
  });
}

export async function generateStaticParams() {
  const res = await getProducts({ pageSize: 100 }).catch(() => ({ data: [] }));
  return res.data
    .filter((p) => p.category?.slug)
    .map((p) => ({ category: p.category!.slug, slug: p.slug }));
}

export default async function ProductPage({ params, searchParams }: ProductPageProps) {
  const { category: categorySlug, slug } = await params;
  const objemParam = (await searchParams)?.objem;
  const initialVolume = Array.isArray(objemParam) ? objemParam[0] : objemParam;
  const [product, allReviews] = await Promise.all([
    getProduct(slug, 'cs'),
    getReviews(),
  ]);
  if (!product) notFound();

  // The route matches any first segment (/pro-kazdeho/x, /foo/x …). Send those to the
  // product's real category so Google sees one URL per product, keeping ?objem=.
  if (product.category?.slug && product.category.slug !== categorySlug) {
    const query = initialVolume ? `?objem=${encodeURIComponent(initialVolume)}` : '';
    permanentRedirect(`${getProductUrl(product.slug, product.category.slug)}${query}`);
  }

  const mainImage = product.images?.[0];
  const imageUrl = mainImage?.url
    ? mainImage.url.startsWith('http')
      ? mainImage.url
      : `${STRAPI_URL}${mainImage.url}`
    : null;

  const parentCategory = product.category?.parent;
  const category = product.category;

  const breadcrumbItems = [
    { name: 'Úvod', url: getCanonicalUrl('/') },
    ...(parentCategory
      ? [{ name: parentCategory.name, url: getCanonicalUrl(`/${parentCategory.slug}`) }]
      : []),
    ...(category
      ? [{ name: category.name, url: getCanonicalUrl(`/${category.slug}`) }]
      : []),
    { name: product.name, url: getCanonicalUrl(`/${categorySlug}/${product.slug}`) },
  ];

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: breadcrumbItems.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: item.url,
    })),
  };

  return (
    <Container className="py-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(buildProductJsonLd(product)) }}
      />

      <nav aria-label="Breadcrumb" className="mb-6">
        <ol className="flex items-center gap-1 text-sm text-muted-foreground flex-wrap">
          <li>
            <Link href="/" className="hover:text-foreground transition-colors">Úvod</Link>
          </li>
          {parentCategory && (
            <>
              <li><ChevronRight className="h-3.5 w-3.5" /></li>
              <li>
                <Link href={`/${parentCategory.slug}`} className="hover:text-foreground transition-colors">
                  {parentCategory.name}
                </Link>
              </li>
            </>
          )}
          {category && (
            <>
              <li><ChevronRight className="h-3.5 w-3.5" /></li>
              <li>
                <Link
                  href={`/${category.slug}`}
                  className="hover:text-foreground transition-colors"
                >
                  {category.name}
                </Link>
              </li>
            </>
          )}
          <li><ChevronRight className="h-3.5 w-3.5" /></li>
          <li className="text-foreground font-medium truncate max-w-50">{product.name}</li>
        </ol>
      </nav>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-12">
        {/* Images */}
        <div className="aspect-square relative bg-muted rounded-lg overflow-hidden">
          <ProductBadges badges={product.badges} variant="overlay" corner="right" />
          {imageUrl ? (
            <Image
              src={imageUrl}
              alt={mainImage?.alternativeText ?? product.name}
              fill
              className="object-cover"
              priority
              sizes="(max-width: 768px) 100vw, 50vw"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-muted-foreground">
              Bez obrázku
            </div>
          )}
        </div>

        {/* Info */}
        <div className="space-y-4">
          <ProductUsageBadges usages={product.usages} />

          <h1 className="text-4xl md:text-6xl font-bold">{product.name}</h1>

          <ProductVariantSection product={product} initialVolume={initialVolume} />

          {product.description && (
            <>
              <Separator />
              <div
                className="prose prose-sm max-w-none text-md md:text-xl"
                dangerouslySetInnerHTML={{ __html: product.description }}
              />
            </>
          )}
        </div>
      </div>

      <ProductInfoSections product={product} allReviews={allReviews} />

      <FacebookViewContent
        contentId={product.slug}
        contentName={product.name}
        contentCategory={category?.name}
        value={product.variants?.[0]?.price ?? product.price}
      />
      <GaViewItem product={product} initialVolume={initialVolume} />
    </Container>
  );
}

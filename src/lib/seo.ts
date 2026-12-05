import type { Metadata } from 'next';
import { getStrapiImageUrl, getProductUrl } from './utils';
import { buildItemId, normalizeVolume } from './item-id';
import { SITE_URL } from './constants';
import type { StrapiImage } from '@/types/strapi';

const SITE_NAME = 'DD Sirup';
const DEFAULT_DESCRIPTION =
  'Prémiové české sirupy z přírodních ingrediencí. Ovocné, bylinné a hřejivé sirupy pro každého i pro barmany.';

export function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
}

export function getCanonicalUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${SITE_URL}${cleanPath}`;
}

export function buildPageMetadata(options: {
  title: string;
  description?: string;
  path: string;
  ogImage?: StrapiImage | null;
  ogType?: 'website' | 'article';
  noIndex?: boolean;
}): Metadata {
  const { title, description, path, ogImage, ogType = 'website', noIndex } = options;
  const canonical = getCanonicalUrl(path);
  const imageUrl = ogImage ? getStrapiImageUrl(ogImage.url) : `${SITE_URL}/og-default.jpg`;
  const desc = description ?? DEFAULT_DESCRIPTION;

  return {
    title,
    description: desc,
    alternates: {
      canonical,
    },
    openGraph: {
      title,
      description: desc,
      url: canonical,
      siteName: SITE_NAME,
      locale: 'cs_CZ',
      type: ogType as 'website',
      ...(imageUrl
        ? {
            images: [
              {
                url: imageUrl,
                width: ogImage?.width ?? 1200,
                height: ogImage?.height ?? 630,
                alt: ogImage?.alternativeText ?? title,
              },
            ],
          }
        : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description: desc,
      ...(imageUrl ? { images: [imageUrl] } : {}),
    },
    ...(noIndex ? { robots: { index: false, follow: false } } : {}),
  };
}

type JsonLdVariant = {
  name: string;
  volume?: string;
  sku?: string;
  price?: number;
  inStock?: boolean;
  ean?: string;
};

function gtinOf(ean?: string): string | undefined {
  const digits = (ean ?? '').replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 14 ? digits : undefined;
}

function offerOf(price: number, url: string, inStock?: boolean) {
  return {
    '@type': 'Offer' as const,
    price,
    priceCurrency: 'CZK',
    // inStock: null/undefined means in stock (see types/product.ts)
    availability:
      inStock === false ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
    itemCondition: 'https://schema.org/NewCondition',
    url,
  };
}

/**
 * Product structured data. Multi-volume products are a ProductGroup with one
 * Product + Offer per volume — the form Google's merchant listings accept
 * (an AggregateOffer has no single price, so Merchant Center's "Found by
 * Google" source reported "Missing product price"). Ids, URLs and GTINs match
 * the Heureka/Zboží/Google feeds: sku = ITEM_ID, url = `?objem=` variant link.
 */
export function buildProductJsonLd(product: {
  name: string;
  slug: string;
  description?: string;
  price: number;
  ean?: string;
  images?: { url: string; alternativeText?: string | null }[];
  variants?: JsonLdVariant[];
  category?: { name: string; slug?: string };
}) {
  const images = (product.images ?? [])
    .map((img) => (img.url ? getStrapiImageUrl(img.url) : null))
    .filter((u): u is string => !!u);
  const productPath = getProductUrl(product.slug, product.category?.slug);
  const productUrl = getCanonicalUrl(productPath);
  const description = product.description
    ? stripHtml(product.description).slice(0, 500)
    : undefined;
  const brand = { '@type': 'Brand', name: SITE_NAME };
  const category = product.category?.name ?? 'Sirupy';

  const variants = (product.variants ?? []).filter((v) => (v.price ?? product.price) > 0);

  if (variants.length <= 1) {
    const v = variants[0];
    return {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.name,
      description,
      image: images.length ? images : undefined,
      sku: buildItemId(product.slug, v?.volume),
      gtin: gtinOf(v ? v.ean : product.ean),
      brand,
      category,
      offers: offerOf(v?.price ?? product.price, productUrl, v?.inStock),
    };
  }

  return {
    '@context': 'https://schema.org',
    '@type': 'ProductGroup',
    '@id': `${productUrl}#product`,
    name: product.name,
    description,
    image: images.length ? images : undefined,
    url: productUrl,
    brand,
    category,
    productGroupID: product.slug,
    variesBy: 'https://schema.org/size',
    hasVariant: variants.map((v) => {
      const vol = normalizeVolume(v.volume);
      const size = v.volume ?? v.name;
      return {
        '@type': 'Product',
        name: `${product.name} ${size}`,
        sku: buildItemId(product.slug, v.volume),
        gtin: gtinOf(v.ean),
        size,
        image: images[0],
        offers: offerOf(
          v.price ?? product.price,
          vol ? `${productUrl}?objem=${encodeURIComponent(vol)}` : productUrl,
          v.inStock
        ),
      };
    }),
  };
}

export function buildLocalBusinessJsonLd(globalInfo: {
  companyName: string;
  email?: string;
  phone?: string;
  phoneHours?: string;
  street?: string;
  city?: string;
  ico?: string;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    '@id': `${SITE_URL}/#localbusiness`,
    name: globalInfo.companyName,
    url: SITE_URL,
    logo: `${SITE_URL}/logo.png`,
    image: `${SITE_URL}/og-default.jpg`,
    email: globalInfo.email ?? undefined,
    telephone: globalInfo.phone ?? undefined,
    address:
      globalInfo.street || globalInfo.city
        ? {
            '@type': 'PostalAddress',
            streetAddress: globalInfo.street ?? undefined,
            addressLocality: globalInfo.city ?? undefined,
            addressCountry: 'CZ',
          }
        : undefined,
    taxID: globalInfo.ico ?? undefined,
    priceRange: '$$',
  };
}

export function buildWebSiteJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: SITE_URL,
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${SITE_URL}/pro-kazdeho?search={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

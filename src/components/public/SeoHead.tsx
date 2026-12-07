import React from 'react';
import { Helmet } from 'react-helmet-async';
import { usePublicData } from '../../context/PublicDataContext';
import { resolveOwnerContact } from '../../data/contact';
import { PROPERTY_FACTS } from '../../data/siteFacts';

interface SeoHeadProps {
  title: string;
  description: string;
  path: string;
  includeLodgingSchema?: boolean;
  faqs?: Array<{ q: string; a: string }>;
}

export function SeoHead({
  title,
  description,
  path,
  includeLodgingSchema = false,
  faqs,
}: SeoHeadProps) {
  const { settings, reviews, rooms } = usePublicData();
  const contact = resolveOwnerContact(settings);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const canonical = `${origin}${path}`;

  const lowestPrice = rooms.length
    ? Math.min(...rooms.map((r) => r.OfferPrice).filter((p) => p > 0))
    : 1038;

  // Add aggregateRating schema ONLY once real approved on-site reviews exist
  const approvedCount = reviews.length;
  const avgOnSiteRating =
    approvedCount > 0
      ? Number((reviews.reduce((sum, r) => sum + r.Rating, 0) / approvedCount).toFixed(1))
      : null;

  const lodgingJsonLd = includeLodgingSchema
    ? {
        '@context': 'https://schema.org',
        '@type': 'LodgingBusiness',
        name: PROPERTY_FACTS.name,
        description: settings.about || PROPERTY_FACTS.tagline,
        url: canonical,
        priceRange: `₹${lowestPrice}+`,
        checkinTime: settings.checkin_time || '12:00',
        checkoutTime: settings.checkout_time || '10:00',
        petsAllowed: false,
        address: {
          '@type': 'PostalAddress',
          addressLocality: 'Ratnagiri',
          addressRegion: 'Maharashtra',
          addressCountry: 'IN',
          ...(settings.address ? { streetAddress: settings.address } : {}),
        },
        telephone: contact.phoneE164,
        ...(approvedCount > 0 && avgOnSiteRating
          ? {
              aggregateRating: {
                '@type': 'AggregateRating',
                ratingValue: avgOnSiteRating,
                reviewCount: approvedCount,
              },
            }
          : {}),
      }
    : null;

  const faqJsonLd =
    faqs && faqs.length > 0
      ? {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: faqs.map((f) => ({
            '@type': 'Question',
            name: f.q,
            acceptedAnswer: {
              '@type': 'Answer',
              text: f.a,
            },
          })),
        }
      : null;

  return (
    <Helmet>
      <title>{title}</title>
      <meta name="description" content={description} />
      {origin && <link rel="canonical" href={canonical} />}
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content="Bhosale Holiday and Stay" />
      {origin && <meta property="og:url" content={canonical} />}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      {lodgingJsonLd && (
        <script type="application/ld+json">{JSON.stringify(lodgingJsonLd)}</script>
      )}
      {faqJsonLd && <script type="application/ld+json">{JSON.stringify(faqJsonLd)}</script>}
    </Helmet>
  );
}

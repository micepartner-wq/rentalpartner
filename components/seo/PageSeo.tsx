import { useEffect, type FC } from 'react';
import { Helmet } from 'react-helmet-async';
import { DEFAULT_OG_IMAGE, toJsonLd } from '../../src/utils/seo';

interface PageSeoProps {
  title: string;
  description: string;
  /** 대표 주소(전체 URL) */
  url: string;
  image?: string;
  type?: 'website' | 'article' | 'product';
  jsonLd?: Record<string, unknown>;
  noindex?: boolean;
}

// index.html 과 빌드 때 미리 넣은 태그는 Helmet 이 관리하지 않아, 그대로 두면 설명·canonical 이 두 개가 된다.
// 이 페이지의 태그를 넣을 때 Helmet 것(data-rh)이 아닌 같은 종류의 태그를 지운다.
const STATIC_SELECTORS = [
  'meta[name="description"]',
  'link[rel="canonical"]',
  'meta[property^="og:url"]',
  'meta[property="og:type"]',
  'meta[property="og:title"]',
  'meta[property="og:description"]',
  'meta[property^="og:image"]',
  'meta[property="twitter:title"]',
  'meta[name="twitter:title"]',
  'meta[name="twitter:description"]',
  'meta[name="twitter:image"]',
].map((selector) => `head ${selector}:not([data-rh])`).join(',');

const LANDING_PATH = typeof window === 'undefined' ? '' : window.location.pathname;

export const PageSeo: FC<PageSeoProps> = ({ title, description, url, image = DEFAULT_OG_IMAGE, type = 'website', jsonLd, noindex }) => {
  const hasJsonLd = Boolean(jsonLd);

  useEffect(() => {
    document.querySelectorAll(STATIC_SELECTORS).forEach((node) => node.remove());
  }, [url]);

  // 미리 넣은 구조화 데이터는 이 페이지가 새로 넣거나, 처음 연 페이지를 벗어났을 때 지운다.
  useEffect(() => {
    if (hasJsonLd || window.location.pathname !== LANDING_PATH) {
      document.querySelectorAll('script[data-static-seo]').forEach((node) => node.remove());
    }
  }, [url, hasJsonLd]);

  // defer={false}: 화면에 보이지 않는 탭에서도 태그가 바로 들어가, 지운 뒤 비어 있는 상태로 남지 않는다.
  return (
    <Helmet defer={false}>
      <title>{title}</title>
      <meta name="description" content={description} />
      <link rel="canonical" href={url} />
      <meta property="og:type" content={type} />
      <meta property="og:url" content={url} />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:image" content={image} />
      <meta property="og:image:alt" content={title} />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={image} />
      {noindex && <meta name="robots" content="noindex, nofollow" />}
      {jsonLd && <script type="application/ld+json">{toJsonLd(jsonLd)}</script>}
    </Helmet>
  );
};

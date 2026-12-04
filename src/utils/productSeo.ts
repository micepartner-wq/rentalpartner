// 상품의 검색용 설명과 구성·옵션 목록. 빌드 스크립트(scripts/generate-route-html.cjs)도 이 파일을 읽으므로 다른 모듈을 import 하지 않는다.

export interface SeoProduct {
    name: string;
    category?: string | null;
    short_description?: string | null;
    description?: string | null;
    basic_components?: Array<{ name?: string; quantity?: number }> | null;
    product_options?: Array<{ name?: string; values?: Array<{ name?: string }> | null }> | null;
}

export interface ProductSpecSection {
    title: string;
    items: string[];
}

const MAX_DESCRIPTION = 160;

export const toPlainText = (value?: string | null): string =>
    String(value || '')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/\s+/g, ' ')
        .trim();

const clean = (value?: string) => String(value || '').trim();

/** 상품에 등록된 구성품과 선택 옵션. 등록되지 않은 사양은 만들어 넣지 않는다. */
export const getProductSpecSections = (product: SeoProduct): ProductSpecSection[] => {
    const sections: ProductSpecSection[] = [];

    const components = (Array.isArray(product.basic_components) ? product.basic_components : [])
        .filter((item) => clean(item?.name))
        .map((item) => (item.quantity ? `${clean(item.name)} ${item.quantity}개` : clean(item.name)));
    if (components.length) sections.push({ title: '기본 구성', items: components });

    (Array.isArray(product.product_options) ? product.product_options : []).forEach((group) => {
        const values = (group?.values || []).map((value) => clean(value?.name)).filter(Boolean);
        if (clean(group?.name) && values.length) sections.push({ title: clean(group.name), items: values });
    });

    return sections;
};

/** 한 줄 소개 → 상세 설명 글 → 상품명·분류·구성 순으로 상품마다 다른 설명문을 만든다. */
export const buildProductSummary = (product: SeoProduct): string => {
    const written = toPlainText(product.short_description) || toPlainText(product.description);
    const specs = getProductSpecSections(product)
        .map((section) => `${section.title}: ${section.items.join(', ')}`)
        .join('. ');
    const text = written || [
        `${product.name} 렌탈.`,
        clean(product.category || '') ? `${clean(product.category || '')} 상품입니다.` : '',
        specs ? `${specs}.` : '',
        '렌탈어때에서 맞춤 견적을 받아보세요.',
    ].filter(Boolean).join(' ');

    return text.length <= MAX_DESCRIPTION ? text : `${text.slice(0, MAX_DESCRIPTION - 1).trim()}…`;
};

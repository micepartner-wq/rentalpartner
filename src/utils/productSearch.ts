export interface SearchableProduct {
    name?: string | null;
    short_description?: string | null;
    category?: string | null;
}

const compact = (value: string) => value.toLowerCase().replace(/\s+/g, '');

/**
 * 카테고리 내 검색. 띄어쓰기와 대소문자를 무시하고, 검색어를 띄어 쓰면 모든 단어가 들어 있는 상품만 남긴다.
 * 상품명, 한 줄 소개, 분류명을 본다. 검색어가 비어 있으면 모두 맞는다.
 */
export const matchesProductSearch = (product: SearchableProduct, query: string): boolean => {
    const terms = query.trim().split(/\s+/).filter(Boolean).map(compact);
    const fields = [product.name, product.short_description, product.category].map(value => compact(value || ''));
    return terms.every(term => fields.some(field => field.includes(term)));
};

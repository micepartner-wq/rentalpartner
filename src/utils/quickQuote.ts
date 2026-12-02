export const QUICK_QUOTE_ETC = '기타 / 잘 모르겠어요';

const BASE_ITEM_NAME = '빠른 견적 문의';

export interface QuickCategorySource {
    id?: string;
    name: string;
    parent_id?: string | null;
    display_order: number;
}

export interface QuickCategoryOption {
    name: string;
    /** 고객이 고르기 쉽게 보여 주는 하위 품목 예시. */
    hint: string;
}

/** 대분류를 표시 순서대로 선택지로 만들고, 마지막에 "기타 / 잘 모르겠어요"를 붙인다. */
export const buildQuickCategoryOptions = (categories: QuickCategorySource[]): QuickCategoryOption[] => {
    const byOrder = (a: QuickCategorySource, b: QuickCategorySource) => a.display_order - b.display_order;
    const roots = categories.filter(category => !category.parent_id && category.name.trim()).sort(byOrder);
    return [
        ...roots.map(root => ({
            name: root.name.trim(),
            hint: root.id
                ? categories.filter(category => category.parent_id === root.id).sort(byOrder)
                    .slice(0, 3).map(category => category.name.trim()).join(', ')
                : '',
        })),
        { name: QUICK_QUOTE_ETC, hint: '상담하면서 정할게요' },
    ];
};

/** 견적의 상품명. 메일 제목·상품명과 관리자 목록에 그대로 보인다. */
export const buildQuickItemName = (selected: string[]): string =>
    selected.length > 0 ? `${BASE_ITEM_NAME} (${selected.join(', ')})` : `${BASE_ITEM_NAME} (상품 미지정)`;

/** 메일·관리자의 "추가 요청사항"에 들어갈 글. 비어 있는 항목은 넣지 않는다. */
export const buildQuickExtraRequest = (selected: string[], needs: string, note: string): string =>
    [
        selected.length > 0 ? `■ 필요 품목: ${selected.join(', ')}` : '',
        needs.trim() ? `■ 필요한 장비·수량\n${needs.trim()}` : '',
        note.trim(),
    ].filter(Boolean).join('\n\n');

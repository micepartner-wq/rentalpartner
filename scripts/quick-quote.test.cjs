const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const load = (relativePath) => {
    const source = ts.transpileModule(
        fs.readFileSync(path.resolve(__dirname, '..', relativePath), 'utf8'),
        { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
    ).outputText;
    const mod = { exports: {} };
    new Function('require', 'module', 'exports', source)(require, mod, mod.exports);
    return mod.exports;
};

const { buildQuickCategoryOptions, buildQuickItemName, buildQuickExtraRequest, QUICK_QUOTE_ETC } = load('src/utils/quickQuote.ts');
const { buildBookingRequestNote, parseBookingRequestNote } = load('src/utils/bookingRequestDetails.ts');

test('대분류만 표시 순서대로 고르고 마지막에 기타를 붙인다', () => {
    const options = buildQuickCategoryOptions([
        { id: 'b', name: 'IT장비', display_order: 2 },
        { id: 'a', name: '사무기기', display_order: 0 },
        { id: 'b1', name: '노트북', parent_id: 'b', display_order: 1 },
        { id: 'b0', name: '모니터', parent_id: 'b', display_order: 0 },
    ]);
    assert.deepEqual(options.map(option => option.name), ['사무기기', 'IT장비', QUICK_QUOTE_ETC]);
    assert.equal(options[1].hint, '모니터, 노트북');
});

test('분류를 못 불러와도 기타 선택지는 남는다', () => {
    assert.deepEqual(buildQuickCategoryOptions([]).map(option => option.name), [QUICK_QUOTE_ETC]);
});

test('선택한 품목이 상품명과 추가 요청사항에 들어가고 저장 형식에서 다시 읽힌다', () => {
    assert.equal(buildQuickItemName(['IT장비', '사무가구']), '빠른 견적 문의 (IT장비, 사무가구)');
    const extra = buildQuickExtraRequest(['IT장비', '사무가구'], '노트북 20대', '오전 반입');
    const note = buildBookingRequestNote({
        customer: { customerName: '홍길동', companyName: 'A', contactPhone: '010', customerEmail: 'a@b.c' },
        site: { siteType: '사무실', elevatorLabel: '있음', referralSource: '네이버' },
        extraRequest: extra,
    });
    const parsed = parseBookingRequestNote(note).extraRequest;
    assert.match(parsed, /■ 필요 품목: IT장비, 사무가구/);
    assert.match(parsed, /노트북 20대/);
    assert.match(parsed, /오전 반입/);
});

test('장비·수량을 비워도 빈 제목이 남지 않는다', () => {
    assert.equal(buildQuickExtraRequest(['TV / 캠'], '  ', ''), '■ 필요 품목: TV / 캠');
});

test('고객이 대괄호 한 줄을 써도 그 아래 글이 사라지지 않는다', () => {
    const note = buildBookingRequestNote({
        customer: { customerName: 'a', companyName: 'b', contactPhone: 'c', customerEmail: 'd' },
        site: { siteType: '사무실', elevatorLabel: '모름' },
        extraRequest: '[책상]\n20개\n\n[의자]\n20개',
    });
    const parsed = parseBookingRequestNote(note).extraRequest;
    for (const text of ['[책상]', '[의자]', '20개']) assert.ok(parsed.includes(text), text);
});

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const transpile = (relativePath) => ts.transpileModule(
    fs.readFileSync(path.resolve(__dirname, '..', relativePath), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
).outputText;

const load = (relativePath) => {
    const mod = { exports: {} };
    new Function('require', 'module', 'exports', transpile(relativePath))(require, mod, mod.exports);
    return mod.exports;
};

// 메일 본문 생성 함수는 내보내지 않으므로, 외부 모듈을 가짜로 바꿔 불러온 뒤 꺼낸다.
const loadMailBuilder = () => {
    const stub = new Proxy(function stubbed() {}, {
        get: (_target, key) => (key === '__esModule' ? false : stub),
        apply: () => stub,
        construct: () => stub,
    });
    const mod = { exports: {} };
    new Function('require', 'module', 'exports', `${transpile('functions/src/index.ts')}\nmodule.exports.build = buildQuoteRequestEmailContent;`)(
        () => stub, mod, mod.exports,
    );
    return mod.exports.build;
};

const { buildQuickCategoryOptions, buildQuickItemName, QUICK_QUOTE_ETC } = load('src/utils/quickQuote.ts');
const { buildBookingRequestNote, parseBookingRequestNote } = load('src/utils/bookingRequestDetails.ts');

const buildNote = (extraRequest) => buildBookingRequestNote({
    customer: { customerName: '홍길동', companyName: 'A', contactPhone: '010', customerEmail: 'a@b.c' },
    site: { siteType: '사무실', elevatorLabel: '있음', referralSource: '네이버' },
    extraRequest,
});

const booking = (item, extraRequest) => ({
    id: '1', product_id: 'p', user_id: 'u', user_email: 'a@b.c',
    start_date: '2026-12-02', end_date: '2026-12-09', total_price: 0, status: 'pending',
    request_note: buildNote(extraRequest),
    quote_items: [{ product_id: 'p', product_quantity: 1, unit_price: 0, total_price: 0, selected_options: [], ...item }],
});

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

test('직접 입력한 글은 메일의 상품 칸에, 추가 요청사항에는 고객이 쓴 요청만 나온다', () => {
    const name = buildQuickItemName(['IT장비', QUICK_QUOTE_ETC]);
    assert.equal(name, '빠른 견적 문의 (IT장비, 기타)');
    const mail = loadMailBuilder()(booking({ product_name: name, custom_request: '노트북 20대\n<b>모니터</b> 3대' }, '오전 반입'), null, null);

    const [, itemBlock, rest] = mail.text.split(/\[요청 상품 목록\]|\[현장 정보\]/);
    assert.match(itemBlock, /직접 입력 내용:\n노트북 20대/);
    assert.doesNotMatch(itemBlock, /선택 옵션/);
    assert.equal(rest.split('[추가 요청사항]\n')[1].split('\n\n')[0], '오전 반입');
    assert.match(mail.html, /직접 입력 내용/);
    assert.ok(mail.html.includes('&lt;b&gt;모니터'), 'HTML 은 이스케이프한다');
});

test('직접 입력이 없으면 상품 칸은 기존처럼 옵션을 보여 주고 요청사항이 비면 "-"다', () => {
    const mail = loadMailBuilder()(booking({ product_name: buildQuickItemName(['가전']) }, ''), null, null);
    assert.match(mail.text, /선택 옵션:\n선택 옵션 없음/);
    assert.match(mail.text, /\[추가 요청사항\]\n-\n/);
    assert.doesNotMatch(mail.html, /직접 입력 내용/);
});

test('고객이 대괄호 한 줄을 써도 그 아래 글이 사라지지 않는다', () => {
    const parsed = parseBookingRequestNote(buildNote('[책상]\n20개\n\n[의자]\n20개')).extraRequest;
    for (const text of ['[책상]', '[의자]', '20개']) assert.ok(parsed.includes(text), text);
});

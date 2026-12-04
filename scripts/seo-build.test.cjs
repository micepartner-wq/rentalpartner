const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8');

const source = ts.transpileModule(read('src/utils/productSeo.ts'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const mod = { exports: {} };
new Function('module', 'exports', source)(mod, mod.exports);
const { buildProductSummary, getProductSpecSections } = mod.exports;

test('소개 글이 있으면 그 글을, 없으면 상품명·분류·구성으로 설명을 만든다', () => {
    assert.equal(buildProductSummary({ name: '책상', short_description: '<b>사이즈 1200</b>' }), '사이즈 1200');
    const summary = buildProductSummary({ name: '임시 사무실 패키지', category: '임시 사무실', basic_components: [{ name: '책상', quantity: 2 }] });
    for (const text of ['임시 사무실 패키지 렌탈.', '임시 사무실 상품입니다.', '기본 구성: 책상 2개']) assert.ok(summary.includes(text), text);
    assert.ok(buildProductSummary({ name: '가'.repeat(300) }).length <= 160);
});

test('등록된 구성품과 옵션만 목록으로 만든다', () => {
    assert.deepEqual(getProductSpecSections({ name: 'p' }), []);
    assert.deepEqual(getProductSpecSections({ name: 'p', product_options: [{ name: '사이즈', values: [{ name: 'W800' }, { name: ' ' }] }, { name: '빈 옵션', values: [] }] }),
        [{ title: '사이즈', items: ['W800'] }]);
});

test('빌드 스크립트의 분류 주소 규칙이 화면과 같다', () => {
    const script = read('scripts/generate-route-html.cjs');
    const body = script.match(/const createCategorySlug = \(name\) => \{[\s\S]*?\n\};/)[0];
    const buildSlug = new Function('DEFAULT_CATEGORY_SLUGS', `${body}\nreturn createCategorySlug;`)({});

    const client = ts.transpileModule(read('src/utils/productCategoryRouting.ts'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    }).outputText;
    const clientModule = { exports: {} };
    new Function('require', 'module', 'exports', client)(() => ({ __esModule: true, default: {} }), clientModule, clientModule.exports);

    for (const name of ['sales desk', 'TV / 캠', '책상/테이블', '의자  (특가)', 'Smart-Office 2']) {
        assert.equal(buildSlug(name), clientModule.exports.createCategorySlug(name), name);
    }
    assert.equal(buildSlug('sales desk'), 'sales-desk');
});

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const source = ts.transpileModule(
    fs.readFileSync(path.resolve(__dirname, '..', 'src/utils/productSearch.ts'), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
).outputText;
const mod = { exports: {} };
new Function('require', 'module', 'exports', source)(require, mod, mod.exports);
const { matchesProductSearch: matches } = mod.exports;

const product = { name: '사무실 파티션 일반형 45T PVC 그레이 원톤', short_description: null, category: '파티션' };

test('띄어쓰기와 대소문자를 무시하고 찾는다', () => {
    assert.ok(matches(product, '파티션일반형'));
    assert.ok(matches(product, 'pvc'));
    assert.ok(matches(product, '45t'));
});

test('여러 단어는 순서와 관계없이 모두 있어야 한다', () => {
    assert.ok(matches(product, '그레이  파티션'));
    assert.ok(!matches(product, '그레이 의자'));
});

test('검색어가 비면 모두 맞고, 없는 말은 맞지 않는다', () => {
    assert.ok(matches(product, '   '));
    assert.ok(!matches(product, '냉장고'));
    assert.ok(!matches({}, '파티션'));
});

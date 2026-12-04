const { test } = require('node:test');
const assert = require('node:assert/strict');
const { checkHtml, checkRobots, checkUrlDrop, sitemapUrls } = require('./seo-check.cjs');

const url = 'https://rentalpartner.kr/cs';
const page = ({ head = '', body = '<h1>고객센터</h1>' } = {}) => `<head><title>고객센터</title>
<meta name="description" content="설명" /><link rel="canonical" href="${url}" />
<meta property="og:title" content="고객센터" />${head}</head><body>${body}</body>`;

test('정상 페이지는 통과한다', () => {
    assert.deepEqual(checkHtml(page(), { url }), []);
    assert.deepEqual(checkHtml(page({ head: '<script>const a = undefined; "<h1>"</script>' }), { url }), []);
});

test('태그 중복·누락, 빈 값, noindex, http 주소를 잡는다', () => {
    const broken = [
        page({ head: '<meta name="description" content="옛 설명" />' }),
        page({ body: '<h1>a</h1><h1>b</h1>' }),
        page({ body: '' }),
        page({ body: '<h1> </h1>' }),
        page({ body: '<h1>undefined 렌탈</h1>' }),
        page({ body: '<h1>a</h1><img src="http://example.com/a.png">' }),
        page({ head: '<meta name="robots" content="noindex" />' }),
    ];
    for (const html of broken) assert.ok(checkHtml(html, { url }).length > 0, html);
    assert.ok(checkHtml(page(), { url: 'https://rentalpartner.kr/notice' }).length > 0);
});

test('사이트 전체 차단과 주소 급감을 잡는다', () => {
    const sitemap = 'Sitemap: https://rentalpartner.kr/sitemap.xml';
    assert.deepEqual(checkRobots(`User-agent: *\nDisallow: /admin/\n${sitemap}`), []);
    assert.ok(checkRobots(`User-agent: *\nDisallow: /\n${sitemap}`).length > 0);

    const live = sitemapUrls(Array.from({ length: 10 }, (_, i) => `<loc>https://rentalpartner.kr/products/0000000${i}-0000-0000-0000-000000000000</loc>`).join(''));
    assert.deepEqual(checkUrlDrop(live.slice(0, 9), live), []);
    assert.ok(checkUrlDrop(live.slice(0, 2), live).length > 0);
});

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));

function pngSize(url) {
    const image = fs.readFileSync(path.join(root, url.pathname.slice(1)));
    assert.equal(image.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    return `${image.readUInt32BE(16)}x${image.readUInt32BE(20)}`;
}

test('tab, touch and manifest links resolve to the same local assets across app routes', () => {
    for (const rel of ['icon', 'apple-touch-icon', 'manifest']) {
        const tag = html.match(new RegExp(`<link\\b[^>]*\\brel="${rel}"[^>]*>`));
        assert.ok(tag, `Missing ${rel}`);
        const href = tag[0].match(/\bhref="([^"]+)"/)[1];
        for (const route of ['/', '/index.html?event=stage-1', '/schedule', '/schedule/', '/events/stage-1']) {
            const url = new URL(href, `https://mytdu.app${route}`);
            assert.equal(url.origin, 'https://mytdu.app');
            assert.equal(url.pathname, rel === 'manifest' ? '/manifest.json' : '/icons/TDUlogo.png');
            if (rel !== 'manifest') {
                const size = pngSize(url);
                const declared = tag[0].match(/\bsizes="([^"]+)"/);
                if (declared) assert.equal(declared[1], size);
            }
        }
    }
});

test('manifest icons declare their actual PNG dimensions and are available in the offline asset list', () => {
    const worker = fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8');
    assert.ok(manifest.icons.length > 0);
    for (const icon of manifest.icons) {
        const url = new URL(icon.src, 'https://mytdu.app/manifest.json');
        assert.equal(url.origin, 'https://mytdu.app');
        assert.equal(icon.type, 'image/png');
        assert.equal(icon.sizes, pngSize(url));
        assert.ok(icon.purpose.split(' ').includes('any'));
        assert.ok(worker.includes(`'.${url.pathname}'`), `Missing precache for ${icon.src}`);
    }
});

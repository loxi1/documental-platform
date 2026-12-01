const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

// Render the actual component with a resolved preview; no network or signed tickets.
function renderPreview(contentType, storageProvider, filename) {
  const states = [{ contentType, storageProvider, filename, signedUrl: 'https://api.example.test/preview' }, false, null];
  const exports = {};
  const source = fs.readFileSync(__dirname + '/PreviewDocumento.tsx', 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021,
  } }).outputText;
  vm.runInNewContext(code, { exports, require(name) {
    if (name === 'react') return { ...React, useEffect() {}, useState() { return [states.shift(), () => {}]; } };
    if (name === 'react/jsx-runtime') return require(name);
    if (name === 'lucide-react') return { ExternalLink: () => null, FileText: () => null, Loader2: () => null };
    if (name === '@/services/documentos-preview') return { getDocumentoArchivoPreviewUrl() { throw Error('Unexpected request'); } };
    if (name === '@/lib/utils') return { cn: (...classes) => classes.filter(Boolean).join(' ') };
    throw Error('Unexpected import: ' + name);
  } });
  return renderToStaticMarkup(React.createElement(exports.PreviewDocumento, { archivoId: 663 }));
}

for (const [mime, ext] of [['image/png', 'png'], ['image/jpeg', 'jpg'], ['image/jpeg', 'jpeg']]) {
  test(`NAS ${ext} uses anonymous CORS for the existing image renderer`, () => {
    const html = renderPreview(mime, 'nas', 'documento.' + ext);
    assert.match(html, /<img[^>]+crossOrigin="anonymous"/i);
    assert.doesNotMatch(html, /<iframe|use-credentials/);
    assert.match(html, />Abrir/);
  });
  test(`R2 ${ext} preserves the original signed image request`, () => {
    const html = renderPreview(mime, 'r2', 'documento.' + ext);
    assert.match(html, /<img /);
    assert.doesNotMatch(html, /crossorigin|<iframe/i);
  });
}
for (const provider of ['nas', 'r2']) {
  test(`${provider} PDF keeps the existing iframe and signed URL`, () => {
    const html = renderPreview('application/pdf', provider, 'documento.pdf');
    assert.match(html, /<iframe[^>]+src="https:\/\/api.example.test\/preview"/);
    assert.doesNotMatch(html, /<img|crossorigin/i);
  });
}

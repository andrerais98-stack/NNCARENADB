import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ImgbbUploadError,
  isSafeHttpsImageUrl,
  uploadImageToImgbb,
  validateImageFile,
} from './imgbbUpload.ts';

function makeDummyFile(sizeBytes: number, type = 'image/png', name = 'proof.png'): File {
  const bytes = new Uint8Array(sizeBytes);
  return new File([bytes], name, { type });
}

test('validateImageFile rejects oversized and non-image files', () => {
  const tooBig = makeDummyFile(6 * 1024 * 1024, 'image/png');
  const errBig = validateImageFile(tooBig, 5 * 1024 * 1024);
  assert.ok(errBig instanceof ImgbbUploadError);
  assert.equal(errBig.code, 'FILE_TOO_LARGE');

  const wrongType = makeDummyFile(1024, 'application/pdf', 'doc.pdf');
  const errType = validateImageFile(wrongType);
  assert.ok(errType instanceof ImgbbUploadError);
  assert.equal(errType.code, 'INVALID_FILE_TYPE');

  const emptyFile = makeDummyFile(0, 'image/png');
  const errEmpty = validateImageFile(emptyFile);
  assert.ok(errEmpty instanceof ImgbbUploadError);
  assert.equal(errEmpty.code, 'EMPTY_FILE');
});

test('isSafeHttpsImageUrl enforces https protocol and length bounds', () => {
  assert.equal(isSafeHttpsImageUrl('https://i.ibb.co/abc123/bukti.png'), true);
  assert.equal(isSafeHttpsImageUrl('http://i.ibb.co/abc123/bukti.png'), false);
  assert.equal(isSafeHttpsImageUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpsImageUrl(''), false);
});

test('uploadImageToImgbb sends FormData via POST to ImgBB endpoint and returns data.url', async () => {
  let capturedUrl = '';
  let capturedMethod = '';
  let capturedHasImage = false;

  const mockFetch: typeof fetch = async (input, init) => {
    capturedUrl = String(input);
    capturedMethod = init?.method ?? '';
    if (init?.body instanceof FormData) {
      capturedHasImage = init.body.get('image') instanceof File;
    }
    return new Response(
      JSON.stringify({
        success: true,
        status: 200,
        data: {
          url: 'https://i.ibb.co/sample123/bukti-transfer.png',
          display_url: 'https://i.ibb.co/sample123/bukti-transfer.png',
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  const file = makeDummyFile(2048, 'image/png', 'bukti.png');
  const result = await uploadImageToImgbb(file, {
    apiKey: 'test-key-xyz',
    fetchImpl: mockFetch,
  });

  assert.equal(capturedUrl, 'https://api.imgbb.com/1/upload?key=test-key-xyz');
  assert.equal(capturedMethod, 'POST');
  assert.equal(capturedHasImage, true);
  assert.equal(result.url, 'https://i.ibb.co/sample123/bukti-transfer.png');
});

test('uploadImageToImgbb handles missing key and network failures cleanly', async () => {
  const file = makeDummyFile(1024, 'image/jpeg', 'logo.jpg');

  await assert.rejects(
    () => uploadImageToImgbb(file, { apiKey: '' }),
    (err: unknown) => err instanceof ImgbbUploadError && err.code === 'MISSING_API_KEY'
  );

  const failingFetch: typeof fetch = async () => {
    throw new TypeError('Failed to fetch');
  };

  await assert.rejects(
    () => uploadImageToImgbb(file, { apiKey: 'test-key', fetchImpl: failingFetch }),
    (err: unknown) => err instanceof ImgbbUploadError && err.code === 'NETWORK_ERROR'
  );
});

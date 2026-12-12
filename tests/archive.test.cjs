'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { deflateRawSync } = require('node:zlib');
require('../archive.js');
const { read, isArchive } = globalThis.MangaArchive;

// ZIP fixtures are assembled by hand; zlib supplies only the raw deflate payload.
function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeZip(entries, options = {}) {
  const locals = [];
  const directory = [];
  let offset = 0;
  for (const entry of entries) {
    const rawName = entry.rawName || Buffer.from(entry.name, 'utf8');
    const localName = entry.localName || rawName;
    const data = Buffer.from(entry.data || '');
    const method = entry.method ?? 0;
    const compressed = entry.compressed || (method === 8 ? deflateRawSync(data) : data);
    const size = entry.size ?? data.length;
    const compressedSize = entry.compressedSize ?? compressed.length;
    const checksum = entry.crc ?? crc32(data);
    const flags = (entry.flags ?? 0x0800) | (entry.descriptor ? 8 : 0);
    const extra = entry.extra || Buffer.alloc(0);
    const localExtra = entry.localExtra || extra;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(entry.localFlags ?? flags, 6);
    local.writeUInt16LE(entry.localMethod ?? method, 8);
    local.writeUInt32LE(entry.localCrc ?? (entry.descriptor ? 0 : checksum), 14);
    local.writeUInt32LE(entry.localCompressedSize ?? (entry.descriptor ? 0 : compressedSize), 18);
    local.writeUInt32LE(entry.localSize ?? (entry.descriptor ? 0 : size), 22);
    local.writeUInt16LE(localName.length, 26);
    local.writeUInt16LE(localExtra.length, 28);
    let descriptor = Buffer.alloc(0);
    if (entry.descriptor) {
      const signatureSize = entry.descriptor === 'unsigned' ? 0 : 4;
      descriptor = Buffer.alloc(signatureSize + 12);
      if (signatureSize) descriptor.writeUInt32LE(0x08074b50, 0);
      descriptor.writeUInt32LE(checksum, signatureSize);
      descriptor.writeUInt32LE(compressedSize, signatureSize + 4);
      descriptor.writeUInt32LE(size, signatureSize + 8);
    }
    const record = Buffer.concat([local, localName, localExtra, compressed, descriptor]);
    locals.push(record);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(flags, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(compressedSize, 20);
    central.writeUInt32LE(size, 24);
    central.writeUInt16LE(rawName.length, 28);
    central.writeUInt16LE(extra.length, 30);
    central.writeUInt16LE(entry.disk ?? 0, 34);
    central.writeUInt32LE(entry.externalAttributes ?? 0, 38);
    central.writeUInt32LE(entry.offset ?? offset, 42);
    directory.push(Buffer.concat([central, rawName, extra]));
    offset += record.length;
  }
  const centralData = Buffer.concat(directory);
  const comment = Buffer.from(options.comment || '');
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(options.disk ?? 0, 4);
  end.writeUInt16LE(options.centralDisk ?? 0, 6);
  end.writeUInt16LE(options.diskCount ?? entries.length, 8);
  end.writeUInt16LE(options.count ?? entries.length, 10);
  end.writeUInt32LE(options.centralSize ?? centralData.length, 12);
  end.writeUInt32LE(options.centralOffset ?? offset, 16);
  end.writeUInt16LE(comment.length, 20);
  return Buffer.concat([...locals, centralData, end, comment]);
}

function asFile(data) {
  return {
    name: 'comic.cbz',
    size: data.length,
    async arrayBuffer() {
      return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
    }
  };
}

function centralOffset(zip) {
  return zip.readUInt32LE(zip.length - 6);
}

function abortCheck(error) {
  assert.equal(error.name, 'AbortError');
  assert.match(error.message, /取消/);
  return true;
}

test('isArchive recognises ZIP and CBZ case-insensitively', () => {
  for (const name of ['book.zip', '漫画.CBZ', 'part.one.ZiP']) assert.equal(isArchive(name), true);
  for (const name of ['book.rar', 'book.zip.exe', 'cbz', '', null, 42]) assert.equal(isArchive(name), false);
});

test('stored images use natural path ordering, MIME types, filtering and monotonic progress', async () => {
  const zip = makeZip([
    { name: '10.jpg', data: 'ten' },
    { name: 'chapter10/1.avif', data: 'avif' },
    { name: '__MACOSX/._1.jpg', data: 'resource' },
    { name: 'chapter2/10.webp', data: 'webp' },
    { name: 'chapter2/2.gif', data: 'gif' },
    { name: '02.png', data: 'two' },
    { name: 'cover.bmp', data: 'bmp' },
    { name: '1.JPEG', data: 'one' },
    { name: 'pages\\12.JPG', data: 'twelve' },
    { name: 'pages/2.jpg', data: 'page two' },
    { name: '.hidden.jpg', data: 'hidden' },
    { name: 'chapter/.hidden/1.jpg', data: 'hidden folder' },
    { name: 'notes.txt', data: 'text' },
    { name: 'folder.png/', data: '' },
    { name: 'fake.constructor', data: 'not an image' },
    { name: 'fake.__proto__', data: 'not an image' }
  ], { comment: 'A valid ZIP comment' });
  const progress = [];
  const result = await read(asFile(zip), { onProgress: value => progress.push(value) });
  assert.deepEqual(result.map(item => item.name), [
    '1.JPEG', '02.png', '10.jpg', 'chapter2/2.gif', 'chapter2/10.webp',
    'chapter10/1.avif', 'cover.bmp', 'pages/2.jpg', 'pages/12.JPG'
  ]);
  assert.deepEqual(await Promise.all(result.map(item => item.blob.text())), [
    'one', 'two', 'ten', 'gif', 'webp', 'avif', 'bmp', 'page two', 'twelve'
  ]);
  assert.deepEqual(result.map(item => item.blob.type), [
    'image/jpeg', 'image/png', 'image/jpeg', 'image/gif', 'image/webp',
    'image/avif', 'image/bmp', 'image/jpeg', 'image/jpeg'
  ]);
  assert.ok(result.every(item => item.blob instanceof Blob));
  assert.deepEqual(progress, Array.from({ length: 10 }, (_, current) => ({ current, total: 9 })));
});

test('deflate-raw extracts original bytes and verifies CRC32', async () => {
  const data = Buffer.from('123456789');
  assert.equal(crc32(data), 0xcbf43926);
  const result = await read(asFile(makeZip([{ name: '漫画/1.png', data, method: 8 }])));
  assert.equal(result[0].name, '漫画/1.png');
  assert.deepEqual(Buffer.from(await result[0].blob.arrayBuffer()), data);
});

test('real File input and empty stored/deflated image entries are supported', async () => {
  const zip = makeZip([
    { name: '1.png', data: '' }, { name: '2.png', data: '', method: 8 }
  ]);
  const result = await read(new File([zip], 'empty-pages.cbz'));
  assert.deepEqual(result.map(item => item.blob.size), [0, 0]);
});

for (const descriptor of ['signed', 'unsigned']) {
  test(`stored and deflate accept ${descriptor} 32-bit data descriptors`, async () => {
    const result = await read(asFile(makeZip([
      { name: '1.png', data: 'stored descriptor', descriptor },
      { name: '2.png', data: 'deflate descriptor', method: 8, descriptor }
    ])));
    assert.deepEqual(await Promise.all(result.map(item => item.blob.text())), [
      'stored descriptor', 'deflate descriptor'
    ]);
  });
}

test('filenames support standard CP437 and the Unicode Path extra field', async () => {
  const rawName = Buffer.from('legacy.jpg');
  const unicodeName = Buffer.from('漫画/第2页.jpg', 'utf8');
  const extra = Buffer.alloc(9 + unicodeName.length);
  extra.writeUInt16LE(0x7075, 0);
  extra.writeUInt16LE(5 + unicodeName.length, 2);
  extra[4] = 1;
  extra.writeUInt32LE(crc32(rawName), 5);
  unicodeName.copy(extra, 9);
  const result = await read(asFile(makeZip([
    { name: 'unused', rawName: Buffer.from([0x82, 0x2e, 0x6a, 0x70, 0x67]), flags: 0, data: 'cp437' },
    { name: 'unused', rawName, flags: 0, extra, data: 'unicode' }
  ])));
  assert.ok(result.some(item => item.name === 'é.jpg'));
  assert.ok(result.some(item => item.name === '漫画/第2页.jpg'));
});

test('invalid, truncated and non-ZIP files report readable Chinese errors', async () => {
  const zip = makeZip([{ name: '1.jpg', data: 'image' }]);
  for (const invalid of [Buffer.from('not a zip'), zip.subarray(0, zip.length - 1), Buffer.alloc(30)]) {
    await assert.rejects(read(asFile(invalid)), /ZIP|中央目录/);
  }
  await assert.rejects(read(null), /请选择/);
  await assert.rejects(read({ arrayBuffer: async () => Buffer.from('invalid return type') }), /二进制数据/);
  await assert.rejects(read({ arrayBuffer: async () => { throw new Error('disk error'); } }), /无法读取/);
});

test('central directory signatures, bounds and counts are checked', async () => {
  const base = makeZip([{ name: '1.jpg', data: 'image' }]);
  const badSignature = Buffer.from(base);
  badSignature.writeUInt32LE(0, centralOffset(base));
  const badOffset = Buffer.from(base);
  badOffset.writeUInt32LE(base.length, base.length - 6);
  const badCount = makeZip([{ name: '1.jpg', data: 'image' }], { count: 2, diskCount: 2 });
  for (const zip of [badSignature, badOffset, badCount]) {
    await assert.rejects(read(asFile(zip)), /文件头|长度|数量|偏移/);
  }
});

test('local headers, filenames, flags, lengths and extra field bounds are checked', async () => {
  const cases = [
    { name: '1.jpg', localName: Buffer.from('2.jpg'), data: 'image' },
    { name: '1.jpg', localFlags: 0, data: 'image' },
    { name: '1.jpg', localMethod: 8, data: 'image' },
    { name: '1.jpg', localSize: 999, data: 'image' },
    { name: '1.jpg', extra: Buffer.from([0x34, 0x12, 0xff, 0xff]), data: 'image' }
  ];
  for (const entry of cases) {
    await assert.rejects(read(asFile(makeZip([entry]))), /不一致|长度/);
  }
  const badLocal = makeZip([{ name: '1.jpg', data: 'image' }]);
  badLocal.writeUInt32LE(0, 0);
  await assert.rejects(read(asFile(badLocal)), /本地文件头/);
  const badName = makeZip([{ name: 'unused', rawName: Buffer.from([0xff, 0x2e, 0x70, 0x6e, 0x67]), data: 'x' }]);
  await assert.rejects(read(asFile(badName)), /UTF-8/);
});

test('overlapping local entries are rejected', async () => {
  const zip = makeZip([
    { name: '1.jpg', data: 'one' },
    { name: '1.jpg', data: 'one', offset: 0 }
  ]);
  await assert.rejects(read(asFile(zip)), /重叠/);
});

test('stored length mismatches and invalid data descriptors are rejected', async () => {
  await assert.rejects(read(asFile(makeZip([{ name: '1.jpg', data: 'image', size: 1 }]))), /长度/);
  const zip = makeZip([{ name: '1.jpg', data: 'image', descriptor: 'signed' }]);
  const descriptorOffset = 30 + Buffer.byteLength('1.jpg') + Buffer.byteLength('image');
  zip.writeUInt32LE(0, descriptorOffset + 8);
  await assert.rejects(read(asFile(zip)), /描述符/);
});

test('encrypted archives including strong and masked-header encryption are rejected', async () => {
  for (const flag of [0x0001, 0x0040, 0x2000]) {
    await assert.rejects(read(asFile(makeZip([{ name: '1.jpg', data: 'image', flags: 0x0800 | flag }]))), /加密/);
  }
  const localOnly = makeZip([{ name: '1.jpg', data: 'image', localFlags: 0x0801 }]);
  await assert.rejects(read(asFile(localOnly)), /加密/);
});

test('multi-volume ZIPs are rejected in either EOCD or central entries', async () => {
  for (const options of [{ disk: 1 }, { centralDisk: 1 }, { diskCount: 0 }]) {
    await assert.rejects(read(asFile(makeZip([{ name: '1.jpg', data: 'image' }], options))), /多卷/);
  }
  await assert.rejects(read(asFile(makeZip([{ name: '1.jpg', data: 'image', disk: 1 }]))), /多卷/);
});

test('ZIP64 markers, sizes and extra fields are rejected', async () => {
  const normal = [{ name: '1.jpg', data: 'image' }];
  for (const options of [
    { count: 0xffff, diskCount: 0xffff }, { centralOffset: 0xffffffff }, { centralSize: 0xffffffff }
  ]) await assert.rejects(read(asFile(makeZip(normal, options))), /ZIP64/);
  await assert.rejects(read(asFile(makeZip([{ ...normal[0], size: 0xffffffff }]))), /ZIP64/);
  await assert.rejects(read(asFile(makeZip([{ ...normal[0], extra: Buffer.from([1, 0, 0, 0]) }]))), /ZIP64/);
  await assert.rejects(read(asFile(makeZip([{ ...normal[0], localExtra: Buffer.from([1, 0, 0, 0]) }]))), /ZIP64/);
});

test('unsupported compression methods are rejected', async () => {
  await assert.rejects(read(asFile(makeZip([{ name: '1.jpg', data: 'image', method: 12 }]))), /压缩方式/);
});

test('CRC32 failures are detected for stored and deflated images', async () => {
  const stored = makeZip([{ name: '1.jpg', data: 'image' }]);
  stored[30 + Buffer.byteLength('1.jpg')] ^= 0xff;
  await assert.rejects(read(asFile(stored)), /CRC32/);
  const deflated = makeZip([{ name: '1.jpg', data: 'image', method: 8, crc: 0 }]);
  await assert.rejects(read(asFile(deflated)), /CRC32/);
});

test('invalid deflate data and actual output length mismatches are rejected', async () => {
  const invalid = makeZip([{ name: '1.jpg', method: 8, compressed: Buffer.from([0xff, 0xff]), data: 'image' }]);
  await assert.rejects(read(asFile(invalid)), /解压失败/);
  const compressed = deflateRawSync(Buffer.from('image'));
  for (const payload of [compressed.subarray(0, compressed.length - 1), Buffer.concat([compressed, Buffer.from([0])])]) {
    const badStream = makeZip([{ name: '1.jpg', data: 'image', method: 8, compressed: payload }]);
    await assert.rejects(read(asFile(badStream)), /解压失败/);
  }
  for (const size of [1, 99]) {
    const mismatch = makeZip([{ name: '1.jpg', data: 'image', method: 8, size }]);
    await assert.rejects(read(asFile(mismatch)), /解压长度/);
  }
});

test('archives without eligible images report a Chinese error', async () => {
  for (const entries of [[], [
    { name: 'readme.txt', data: 'text' },
    { name: '__MACOSX/cover.jpg', data: 'ignored' },
    { name: '.hidden.png', data: 'ignored' },
    { name: 'folder/.hidden/1.jpg', data: 'ignored' }
  ]]) await assert.rejects(read(asFile(makeZip(entries))), /没有可阅读的图片/);
});

test('archive input size is limited before reading', async () => {
  let called = false;
  await assert.rejects(read({
    size: 512 * 1024 * 1024 + 1,
    async arrayBuffer() { called = true; return new ArrayBuffer(0); }
  }), /512 MiB/);
  assert.equal(called, false);
});

test('individual image size and compression ratio are limited before decompression', async () => {
  await assert.rejects(read(asFile(makeZip([{
    name: 'large.jpg', method: 8, data: 'x', size: 128 * 1024 * 1024 + 1
  }]))), /128 MiB/);
  await assert.rejects(read(asFile(makeZip([{
    name: 'bomb.png', method: 8, data: Buffer.alloc(4096)
  }]))), /压缩比/);
});

test('combined image size is limited even when each image is within limits', async () => {
  const zip = makeZip(Array.from({ length: 5 }, (_, index) => ({
    name: `${index}.png`, method: 8, data: '',
    compressed: Buffer.alloc(700000), size: 128 * 1024 * 1024
  })));
  await assert.rejects(read(asFile(zip)), /总大小/);
});

test('image count is limited to 5000', async () => {
  const zip = makeZip(Array.from({ length: 5001 }, (_, index) => ({ name: `${index}.jpg`, data: '' })));
  await assert.rejects(read(asFile(zip)), /5000/);
});

test('already-aborted reads never request file bytes', async () => {
  const controller = new AbortController();
  controller.abort();
  let called = false;
  await assert.rejects(read({
    async arrayBuffer() { called = true; return new ArrayBuffer(0); }
  }, { signal: controller.signal }), abortCheck);
  assert.equal(called, false);
});

test('abort interrupts a pending arrayBuffer operation', async () => {
  const controller = new AbortController();
  const pending = read({ arrayBuffer: () => new Promise(() => {}) }, { signal: controller.signal });
  await Promise.resolve();
  controller.abort();
  await assert.rejects(pending, abortCheck);
});

test('abort from progress rejects without reporting additional images', async () => {
  const controller = new AbortController();
  const progress = [];
  await assert.rejects(read(asFile(makeZip([
    { name: '1.jpg', data: 'one' }, { name: '2.jpg', data: 'two' }
  ])), {
    signal: controller.signal,
    onProgress(value) {
      progress.push(value.current);
      if (value.current === 1) controller.abort();
    }
  }), abortCheck);
  assert.deepEqual(progress, [0, 1]);
});

test('abort yields to the event loop during a large stored CRC check', async () => {
  const controller = new AbortController();
  const zip = makeZip([{ name: '1.jpg', data: Buffer.alloc(2 * 1024 * 1024, 0x5a) }]);
  let timer;
  try {
    await assert.rejects(read(asFile(zip), {
      signal: controller.signal,
      onProgress(value) {
        if (value.current === 0) timer = setTimeout(() => controller.abort(), 0);
      }
    }), abortCheck);
  } finally {
    clearTimeout(timer);
  }
});

test('abort interrupts streaming deflate extraction', async () => {
  const data = Buffer.alloc(2 * 1024 * 1024);
  let random = 0x12345678;
  for (let index = 0; index < data.length; index += 1) {
    random ^= random << 13;
    random ^= random >>> 17;
    random ^= random << 5;
    data[index] = random & 255;
  }
  const zip = makeZip([{ name: '1.jpg', data, method: 8 }]);
  const controller = new AbortController();
  let timer;
  try {
    await assert.rejects(read(asFile(zip), {
      signal: controller.signal,
      onProgress(value) {
        if (value.current === 0) timer = setTimeout(() => controller.abort(), 0);
      }
    }), abortCheck);
  } finally {
    clearTimeout(timer);
  }
});

test('stored works without DecompressionStream and deflate reports browser support clearly', async () => {
  const original = globalThis.DecompressionStream;
  try {
    globalThis.DecompressionStream = undefined;
    assert.equal((await read(asFile(makeZip([{ name: '1.png', data: 'image' }])))).length, 1);
    await assert.rejects(read(asFile(makeZip([{ name: '1.png', data: 'image', method: 8 }]))), /浏览器.*deflate-raw/);
    globalThis.DecompressionStream = class UnsupportedDecompressionStream {
      constructor() { throw new TypeError('unsupported format'); }
    };
    await assert.rejects(read(asFile(makeZip([{ name: '1.png', data: 'image', method: 8 }]))), /浏览器.*deflate-raw/);
  } finally {
    globalThis.DecompressionStream = original;
  }
});

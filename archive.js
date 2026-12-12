/* Offline ZIP/CBZ image reader. Load as a classic browser script. */
(function (root) {
  'use strict';

  // Limits apply before decompression, and output lengths are checked again while streaming.
  var MAX_ARCHIVE_BYTES = 512 * 1024 * 1024;
  var MAX_IMAGE_BYTES = 128 * 1024 * 1024;
  var MAX_TOTAL_BYTES = 512 * 1024 * 1024;
  var MAX_IMAGES = 5000;
  var MAX_COMPRESSION_RATIO = 200;
  var CRC_CHUNK_BYTES = 64 * 1024;
  var YIELD_BYTES = 1024 * 1024;
  var MIME_TYPES = {
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
    webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', bmp: 'image/bmp'
  };
  var CP437 =
    'ÇüéâäàåçêëèïîìÄÅ' + 'ÉæÆôöòûùÿÖÜ¢£¥₧ƒ' +
    'áíóúñÑªº¿⌐¬½¼¡«»' + '░▒▓│┤╡╢╖╕╣║╗╝╜╛┐' +
    '└┴┬├─┼╞╟╚╔╩╦╠═╬╧' + '╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀' +
    'αßΓπΣσµτΦΘΩδ∞φε∩' + '≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ ';
  var CRC_TABLE = new Uint32Array(256);
  for (var tableIndex = 0; tableIndex < 256; tableIndex += 1) {
    var tableValue = tableIndex;
    for (var bit = 0; bit < 8; bit += 1) {
      tableValue = (tableValue >>> 1) ^ ((tableValue & 1) ? 0xedb88320 : 0);
    }
    CRC_TABLE[tableIndex] = tableValue >>> 0;
  }
  var collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

  function fail(message) {
    var error = new Error(message);
    error.name = 'ArchiveError';
    throw error;
  }

  function abortError() {
    var error = new Error('已取消读取漫画文件。');
    error.name = 'AbortError';
    return error;
  }

  function checkAbort(signal) {
    if (signal && signal.aborted) throw abortError();
  }

  function waitFor(promise, signal) {
    if (!signal) return promise;
    checkAbort(signal);
    return new Promise(function (resolve, reject) {
      function onAbort() {
        signal.removeEventListener('abort', onAbort);
        reject(abortError());
      }
      signal.addEventListener('abort', onAbort, { once: true });
      Promise.resolve(promise).then(function (value) {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      }, function (error) {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      });
      if (signal.aborted) onAbort();
    });
  }

  async function yieldTask(signal) {
    checkAbort(signal);
    await waitFor(new Promise(function (resolve) { setTimeout(resolve, 0); }), signal);
    checkAbort(signal);
  }

  function crcUpdate(crc, bytes) {
    for (var i = 0; i < bytes.length; i += 1) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
    }
    return crc;
  }

  function crc32(bytes) {
    return (crcUpdate(0xffffffff, bytes) ^ 0xffffffff) >>> 0;
  }

  async function consumeCrc(bytes, state, signal) {
    for (var offset = 0; offset < bytes.length; offset += CRC_CHUNK_BYTES) {
      checkAbort(signal);
      var chunk = bytes.subarray(offset, offset + CRC_CHUNK_BYTES);
      state.value = crcUpdate(state.value, chunk);
      state.sinceYield += chunk.length;
      if (state.sinceYield >= YIELD_BYTES) {
        state.sinceYield = 0;
        await yieldTask(signal);
      }
    }
  }

  function requireRange(offset, length, end) {
    if (offset < 0 || length < 0 || offset > end || length > end - offset) {
      fail('ZIP 文件的头部或数据长度无效，文件可能已损坏或被截断。');
    }
  }

  function rejectEncryption(flags) {
    if (flags & 0x2041) fail('不支持加密的 ZIP/CBZ，请先解密后再打开。');
  }

  function readExtras(bytes, view, start, length) {
    var end = start + length;
    var unicodePath = null;
    for (var offset = start; offset < end;) {
      requireRange(offset, 4, end);
      var tag = view.getUint16(offset, true);
      var size = view.getUint16(offset + 2, true);
      offset += 4;
      requireRange(offset, size, end);
      if (tag === 0x0001) fail('不支持 ZIP64 格式，请使用普通 ZIP/CBZ 文件。');
      if (tag === 0x7075 && size >= 5 && bytes[offset] === 1) {
        unicodePath = {
          crc: view.getUint32(offset + 1, true),
          bytes: bytes.subarray(offset + 5, offset + size)
        };
      }
      offset += size;
    }
    return unicodePath;
  }

  function decodeUtf8(bytes) {
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch (error) {
      fail('ZIP 中的文件名不是有效的 UTF-8 编码。');
    }
  }

  function decodeName(rawName, flags, unicodePath) {
    var name;
    if (flags & 0x0800) {
      name = decodeUtf8(rawName);
    } else if (unicodePath && unicodePath.crc === crc32(rawName)) {
      name = decodeUtf8(unicodePath.bytes);
    } else {
      name = '';
      for (var i = 0; i < rawName.length; i += 1) {
        name += rawName[i] < 128 ? String.fromCharCode(rawName[i]) : CP437[rawName[i] - 128];
      }
    }
    if (!name || name.indexOf('\0') !== -1) fail('ZIP 中包含无效的文件名。');
    return name.replace(/\\/g, '/');
  }

  function imageType(name, externalAttributes) {
    if (name.endsWith('/') || (externalAttributes & 0x10)) return null;
    // Ignore hidden files and hidden directories, including macOS resource forks.
    var parts = name.split('/');
    if (parts.some(function (part) {
      return part.startsWith('.') || part.toLowerCase() === '__macosx';
    })) return null;
    var extension = /\.([^.\/]+)$/.exec(name);
    if (!extension) return null;
    var suffix = extension[1].toLowerCase();
    return Object.prototype.hasOwnProperty.call(MIME_TYPES, suffix) ? MIME_TYPES[suffix] : null;
  }

  function equalBytes(left, right) {
    if (left.length !== right.length) return false;
    for (var i = 0; i < left.length; i += 1) {
      if (left[i] !== right[i]) return false;
    }
    return true;
  }

  function validateLocal(entry, bytes, view, centralOffset) {
    var offset = entry.localOffset;
    requireRange(offset, 30, centralOffset);
    if (view.getUint32(offset, true) !== 0x04034b50) {
      fail('ZIP 的本地文件头无效，文件可能已损坏。');
    }
    var flags = view.getUint16(offset + 6, true);
    rejectEncryption(flags);
    var localCrc = view.getUint32(offset + 14, true);
    var localCompressed = view.getUint32(offset + 18, true);
    var localSize = view.getUint32(offset + 22, true);
    var nameLength = view.getUint16(offset + 26, true);
    var extraLength = view.getUint16(offset + 28, true);
    if (localCompressed === 0xffffffff || localSize === 0xffffffff) {
      fail('不支持 ZIP64 格式，请使用普通 ZIP/CBZ 文件。');
    }
    if (flags !== entry.flags || view.getUint16(offset + 8, true) !== entry.method ||
        nameLength !== entry.rawName.length) {
      fail('ZIP 的本地文件头与中央目录不一致。');
    }
    requireRange(offset + 30, nameLength + extraLength, centralOffset);
    if (!equalBytes(bytes.subarray(offset + 30, offset + 30 + nameLength), entry.rawName)) {
      fail('ZIP 的本地文件名与中央目录不一致。');
    }
    readExtras(bytes, view, offset + 30 + nameLength, extraLength);
    if (entry.flags & 0x0008) {
      if ((localCrc !== 0 && localCrc !== entry.crc) ||
          (localCompressed !== 0 && localCompressed !== entry.compressedSize) ||
          (localSize !== 0 && localSize !== entry.size)) {
        fail('ZIP 的数据描述信息与中央目录不一致。');
      }
    } else if (localCrc !== entry.crc || localCompressed !== entry.compressedSize || localSize !== entry.size) {
      fail('ZIP 的本地长度或 CRC32 与中央目录不一致。');
    }
    entry.dataOffset = offset + 30 + nameLength + extraLength;
    requireRange(entry.dataOffset, entry.compressedSize, centralOffset);
    entry.endOffset = entry.dataOffset + entry.compressedSize;
    if (entry.flags & 0x0008) {
      var descriptor = entry.endOffset;
      var signed = descriptor + 16 <= centralOffset && view.getUint32(descriptor, true) === 0x08074b50 &&
        view.getUint32(descriptor + 4, true) === entry.crc &&
        view.getUint32(descriptor + 8, true) === entry.compressedSize &&
        view.getUint32(descriptor + 12, true) === entry.size;
      var unsigned = descriptor + 12 <= centralOffset && view.getUint32(descriptor, true) === entry.crc &&
        view.getUint32(descriptor + 4, true) === entry.compressedSize &&
        view.getUint32(descriptor + 8, true) === entry.size;
      if (!signed && !unsigned) fail('ZIP 的数据描述符无效或长度不一致。');
      entry.endOffset += signed ? 16 : 12;
    }
  }

  async function parseArchive(bytes, signal) {
    var view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (bytes.length < 22) fail('不是有效的 ZIP/CBZ 文件，或文件已损坏。');
    var eocd = -1;
    var lastPossible = bytes.length - 22;
    var firstPossible = Math.max(0, lastPossible - 65535);
    for (var pos = lastPossible; pos >= firstPossible; pos -= 1) {
      if (view.getUint32(pos, true) === 0x06054b50 &&
          pos + 22 + view.getUint16(pos + 20, true) === bytes.length) {
        eocd = pos;
        break;
      }
    }
    if (eocd < 0) fail('找不到完整的 ZIP 中央目录，文件可能已损坏或被截断。');
    var disk = view.getUint16(eocd + 4, true);
    var centralDisk = view.getUint16(eocd + 6, true);
    var diskCount = view.getUint16(eocd + 8, true);
    var count = view.getUint16(eocd + 10, true);
    var centralSize = view.getUint32(eocd + 12, true);
    var centralOffset = view.getUint32(eocd + 16, true);
    if (count === 0xffff || diskCount === 0xffff || centralSize === 0xffffffff || centralOffset === 0xffffffff ||
        (eocd >= 20 && view.getUint32(eocd - 20, true) === 0x07064b50)) {
      fail('不支持 ZIP64 格式，请使用普通 ZIP/CBZ 文件。');
    }
    if (disk !== 0 || centralDisk !== 0 || diskCount !== count) {
      fail('不支持多卷 ZIP，请将漫画合并为单个 ZIP/CBZ 文件。');
    }
    requireRange(centralOffset, centralSize, eocd);
    if (centralOffset + centralSize !== eocd || count > Math.floor(centralSize / 46)) {
      fail('ZIP 中央目录的偏移、长度或文件数量无效。');
    }
    var entries = [];
    var offset = centralOffset;
    for (var i = 0; i < count; i += 1) {
      checkAbort(signal);
      requireRange(offset, 46, eocd);
      if (view.getUint32(offset, true) !== 0x02014b50) fail('ZIP 中央目录的文件头无效。');
      var flags = view.getUint16(offset + 8, true);
      var method = view.getUint16(offset + 10, true);
      var compressedSize = view.getUint32(offset + 20, true);
      var size = view.getUint32(offset + 24, true);
      var nameLength = view.getUint16(offset + 28, true);
      var extraLength = view.getUint16(offset + 30, true);
      var commentLength = view.getUint16(offset + 32, true);
      var startDisk = view.getUint16(offset + 34, true);
      var localOffset = view.getUint32(offset + 42, true);
      rejectEncryption(flags);
      if (compressedSize === 0xffffffff || size === 0xffffffff || localOffset === 0xffffffff || startDisk === 0xffff) {
        fail('不支持 ZIP64 格式，请使用普通 ZIP/CBZ 文件。');
      }
      if (startDisk !== 0) fail('不支持多卷 ZIP，请使用单个完整的 ZIP/CBZ 文件。');
      if (method !== 0 && method !== 8) fail('不支持此 ZIP 压缩方式，仅支持 stored 和 deflate。');
      if (!nameLength) fail('ZIP 中包含空文件名。');
      requireRange(offset + 46, nameLength + extraLength + commentLength, eocd);
      var rawName = bytes.subarray(offset + 46, offset + 46 + nameLength);
      var unicodePath = readExtras(bytes, view, offset + 46 + nameLength, extraLength);
      var name = decodeName(rawName, flags, unicodePath);
      if (method === 0 && compressedSize !== size) fail('ZIP 中 stored 文件的压缩前后长度不一致。');
      entries.push({
        name: name, rawName: rawName, flags: flags, method: method,
        compressedSize: compressedSize, size: size, crc: view.getUint32(offset + 16, true),
        localOffset: localOffset, index: i,
        type: imageType(name, view.getUint32(offset + 38, true))
      });
      offset += 46 + nameLength + extraLength + commentLength;
      if ((i + 1) % 256 === 0) await yieldTask(signal);
    }
    if (offset !== eocd) fail('ZIP 中央目录的实际长度与记录不一致。');
    for (var localIndex = 0; localIndex < entries.length; localIndex += 1) {
      checkAbort(signal);
      validateLocal(entries[localIndex], bytes, view, centralOffset);
      if ((localIndex + 1) % 256 === 0) await yieldTask(signal);
    }
    var physicalOrder = entries.slice().sort(function (left, right) { return left.localOffset - right.localOffset; });
    for (var physicalIndex = 1; physicalIndex < physicalOrder.length; physicalIndex += 1) {
      if (physicalOrder[physicalIndex].localOffset < physicalOrder[physicalIndex - 1].endOffset) {
        fail('ZIP 中的文件数据相互重叠，无法安全读取。');
      }
    }
    return entries;
  }

  async function extractStored(entry, bytes, signal) {
    var data = bytes.subarray(entry.dataOffset, entry.endOffset);
    var state = { value: 0xffffffff, sinceYield: 0 };
    // endOffset may include a data descriptor, which is not part of the image.
    data = data.subarray(0, entry.compressedSize);
    await consumeCrc(data, state, signal);
    checkAbort(signal);
    if (((state.value ^ 0xffffffff) >>> 0) !== entry.crc) {
      fail('图片“' + entry.name + '”的 CRC32 校验失败，文件可能已损坏。');
    }
    return new Blob([data], { type: entry.type });
  }

  async function extractDeflated(entry, bytes, signal) {
    if (typeof DecompressionStream !== 'function') {
      fail('当前浏览器不支持 ZIP 的 deflate-raw 解压，请使用新版浏览器或 stored 格式的漫画。');
    }
    var inflater;
    try {
      inflater = new DecompressionStream('deflate-raw');
    } catch (error) {
      fail('当前浏览器不支持 deflate-raw 解压，请使用新版浏览器或 stored 格式的漫画。');
    }
    var compressed = bytes.subarray(entry.dataOffset, entry.dataOffset + entry.compressedSize);
    var reader = new Blob([compressed]).stream().pipeThrough(inflater).getReader();
    var chunks = [];
    var size = 0;
    var state = { value: 0xffffffff, sinceYield: 0 };
    function cancelReader() {
      try { Promise.resolve(reader.cancel()).catch(function () {}); } catch (error) { /* Already released. */ }
    }
    if (signal) signal.addEventListener('abort', cancelReader, { once: true });
    try {
      while (true) {
        checkAbort(signal);
        var result = await waitFor(reader.read(), signal);
        checkAbort(signal);
        if (result.done) break;
        size += result.value.byteLength;
        if (size > entry.size || size > MAX_IMAGE_BYTES) {
          fail('图片“' + entry.name + '”的解压长度超出记录或安全限制。');
        }
        await consumeCrc(result.value, state, signal);
        chunks.push(result.value);
      }
      if (size !== entry.size) fail('图片“' + entry.name + '”的实际解压长度与记录不一致。');
      if (((state.value ^ 0xffffffff) >>> 0) !== entry.crc) {
        fail('图片“' + entry.name + '”的 CRC32 校验失败，文件可能已损坏。');
      }
      return new Blob(chunks, { type: entry.type });
    } catch (error) {
      cancelReader();
      if (signal && signal.aborted) throw abortError();
      if (error && (error.name === 'AbortError' || error.name === 'ArchiveError')) throw error;
      fail('图片“' + entry.name + '”解压失败，压缩数据可能已损坏。');
    } finally {
      if (signal) signal.removeEventListener('abort', cancelReader);
      try { reader.releaseLock(); } catch (error) { /* A canceled read may still be settling. */ }
    }
  }

  async function read(file, options = {}) {
    options = options || {};
    var onProgress = options.onProgress;
    var signal = options.signal;
    if (!file || typeof file.arrayBuffer !== 'function') fail('请选择有效的 ZIP/CBZ 漫画文件。');
    if (onProgress !== undefined && typeof onProgress !== 'function') fail('读取进度回调必须是函数。');
    if (signal && (typeof signal.aborted !== 'boolean' || typeof signal.addEventListener !== 'function' ||
        typeof signal.removeEventListener !== 'function')) fail('取消信号无效，请传入 AbortSignal。');
    checkAbort(signal);
    if (typeof file.size === 'number' && file.size > MAX_ARCHIVE_BYTES) {
      fail('漫画压缩包超过 512 MiB 的安全大小限制。');
    }
    var buffer;
    try {
      buffer = await waitFor(Promise.resolve().then(function () {
        checkAbort(signal);
        return file.arrayBuffer();
      }), signal);
    } catch (error) {
      if (signal && signal.aborted) throw abortError();
      if (error && error.name === 'AbortError') throw error;
      fail('无法读取漫画文件，请重新选择本地 ZIP/CBZ 文件。');
    }
    checkAbort(signal);
    if (Object.prototype.toString.call(buffer) !== '[object ArrayBuffer]') {
      fail('读取文件失败：arrayBuffer() 没有返回有效的二进制数据。');
    }
    if (buffer.byteLength > MAX_ARCHIVE_BYTES) fail('漫画压缩包超过 512 MiB 的安全大小限制。');
    var bytes = new Uint8Array(buffer);
    var entries = await parseArchive(bytes, signal);
    checkAbort(signal);
    var images = entries.filter(function (entry) { return !!entry.type; });
    if (!images.length) fail('压缩包中没有可阅读的图片（支持 JPG、PNG、WebP、GIF、AVIF 和 BMP）。');
    if (images.length > MAX_IMAGES) fail('漫画图片数量超过 5000 张的安全限制。');
    var totalBytes = 0;
    for (var i = 0; i < images.length; i += 1) {
      var entry = images[i];
      if (entry.size > MAX_IMAGE_BYTES) fail('单张图片超过 128 MiB 的安全大小限制。');
      totalBytes += entry.size;
      if (totalBytes > MAX_TOTAL_BYTES) fail('图片解压总大小超过 512 MiB 的安全限制。');
      if (entry.size > entry.compressedSize * MAX_COMPRESSION_RATIO) {
        fail('图片压缩比超过 200 倍的安全限制，可能是异常压缩包。');
      }
    }
    images.sort(function (left, right) {
      return collator.compare(left.name, right.name) || left.index - right.index;
    });
    if (onProgress) onProgress({ current: 0, total: images.length });
    checkAbort(signal);
    var output = [];
    for (var imageIndex = 0; imageIndex < images.length; imageIndex += 1) {
      checkAbort(signal);
      var image = images[imageIndex];
      var blob = image.method === 0 ? await extractStored(image, bytes, signal) :
        await extractDeflated(image, bytes, signal);
      checkAbort(signal);
      output.push({ name: image.name, blob: blob });
      if (onProgress) onProgress({ current: imageIndex + 1, total: images.length });
      checkAbort(signal);
      if (imageIndex + 1 < images.length) await yieldTask(signal);
    }
    return output;
  }

  root.MangaArchive = Object.freeze({
    read: read,
    isArchive: function (fileName) {
      return typeof fileName === 'string' && /\.(?:zip|cbz)$/i.test(fileName);
    }
  });
})(globalThis);

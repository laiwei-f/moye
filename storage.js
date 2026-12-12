/* Local-only library persistence. No network calls or third-party dependencies. */
(() => {
  'use strict';
  const DB_NAME = 'moye-local-library';
  let db = null;
  let initialization = null;
  let invalidated = false;
  const memoryBooks = new Map();
  const memoryPages = new Map();
  const store = {
    persistent: false,
    warning: '',
    init() {
      if (initialization) return initialization;
      initialization = new Promise(resolve => {
        if (!globalThis.indexedDB) {
          store.warning = '此浏览器不提供本地数据库，本次书库仅在当前窗口中保留。';
          resolve(store);
          return;
        }
        let settled = false;
        let request;
        const finish = warning => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (warning) store.warning = warning;
          resolve(store);
        };
        const timer = setTimeout(() => finish('本地数据库暂不可用，本次书库仅在当前窗口中保留。请关闭其他墨页窗口后重试。'), 7000);
        try { request = indexedDB.open(DB_NAME, 1); }
        catch { finish('浏览器阻止了本地数据库，本次书库仅在当前窗口中保留。'); return; }
        request.onupgradeneeded = () => {
          const database = request.result;
          database.createObjectStore('books', { keyPath: 'id' });
          const pages = database.createObjectStore('pages', { keyPath: 'id' });
          pages.createIndex('bookId', 'bookId', { unique: false });
        };
        request.onsuccess = () => {
          if (settled) { request.result.close(); return; }
          db = request.result;
          store.persistent = true;
          db.onversionchange = () => {
            db.close();
            db = null;
            store.persistent = false;
            invalidated = true;
            store.warning = '书库数据库已在其他窗口更新，请刷新页面后继续使用。';
            globalThis.dispatchEvent(new CustomEvent('moye-storage-invalidated', { detail: store.warning }));
          };
          finish();
        };
        request.onerror = () => finish('无法打开本地数据库，本次书库仅在当前窗口中保留。');
        request.onblocked = () => finish('其他墨页窗口阻止了数据库打开，本次书库仅在当前窗口中保留。');
      });
      return initialization;
    },
    async list() {
      await store.init();
      if (invalidated) throw new Error(store.warning);
      if (!db) return [...memoryBooks.values()].map(book => structuredClone(book));
      return new Promise((resolve, reject) => {
        const request = db.transaction('books').objectStore('books').getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(storageError(request.error));
      });
    },
    async getPages(bookId) {
      await store.init();
      if (invalidated) throw new Error(store.warning);
      if (!db) return structuredClone(memoryPages.get(bookId) || []);
      return new Promise((resolve, reject) => {
        const request = db.transaction('pages').objectStore('pages').index('bookId').getAll(bookId);
        request.onsuccess = () => resolve(request.result.sort((a, b) => a.index - b.index).map(({ name, blob }) => ({ name, blob })));
        request.onerror = () => reject(storageError(request.error));
      });
    },
    async saveBook(book, pages = [], { signal } = {}) {
      await store.init();
      if (invalidated) throw new Error(store.warning);
      signal?.throwIfAborted();
      if (!db) {
        memoryBooks.set(book.id, structuredClone(book));
        memoryPages.set(book.id, structuredClone(pages));
        return;
      }
      return new Promise((resolve, reject) => {
        const tx = db.transaction(['books', 'pages'], 'readwrite');
        const onAbort = () => { try { tx.abort(); } catch {} };
        const cleanup = () => signal?.removeEventListener('abort', onAbort);
        tx.oncomplete = () => { cleanup(); resolve(); };
        tx.onabort = () => { cleanup(); reject(signal?.aborted ? new DOMException('已取消导入', 'AbortError') : storageError(tx.error)); };
        tx.onerror = () => {};
        signal?.addEventListener('abort', onAbort, { once: true });
        if (signal?.aborted) { onAbort(); return; }
        tx.objectStore('books').put(book);
        const pageStore = tx.objectStore('pages');
        pages.forEach((page, index) => pageStore.put({ id: `${book.id}:${index}`, bookId: book.id, index, name: page.name, blob: page.blob }));
      });
    },
    async saveMeta(book) {
      await store.init();
      if (invalidated) throw new Error(store.warning);
      if (!db) { memoryBooks.set(book.id, structuredClone(book)); return; }
      return new Promise((resolve, reject) => {
        const tx = db.transaction('books', 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(storageError(tx.error));
        tx.onerror = () => {};
        tx.objectStore('books').put(book);
      });
    },
    async removeBook(bookId) {
      await store.init();
      if (invalidated) throw new Error(store.warning);
      if (!db) { memoryBooks.delete(bookId); memoryPages.delete(bookId); return; }
      return new Promise((resolve, reject) => {
        const tx = db.transaction(['books', 'pages'], 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(storageError(tx.error));
        tx.onerror = () => {};
        tx.objectStore('books').delete(bookId);
        const request = tx.objectStore('pages').index('bookId').openKeyCursor(IDBKeyRange.only(bookId));
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) return;
          tx.objectStore('pages').delete(cursor.primaryKey);
          cursor.continue();
        };
      });
    }
  };
  function storageError(error) {
    if (error?.name === 'QuotaExceededError') return new Error('浏览器存储空间不足。请移除不需要的漫画，或在浏览器设置中释放空间后重试。');
    return new Error(`本地保存失败：${error?.message || '请检查浏览器的站点存储权限后重试。'}`);
  }
  globalThis.MangaStore = store;
})();

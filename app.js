/* 墨页 — dependency-free, local-only comic reader. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const icon = name => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const collator = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' });
  const imagePattern = /\.(?:jpe?g|png|webp|gif|avif|bmp)$/i;
  const MAX_BYTES = 512 * 1024 * 1024;
  const MAX_PAGES = 5000;
  const coverURLs = new Map();
  const preferences = readPreference();
  const state = {
    books: [], nav: 'all', filter: 'all', genre: '', search: '', sort: 'added',
    layout: readLocal('moye-layout') === 'list' ? 'list' : 'grid',
    importController: null, detailId: null, confirmResolve: null,
    reader: { book: null, pages: [], urls: [], index: 0, mode: preferences.mode, direction: preferences.direction, zoom: 0, observer: null, openToken: 0 }
  };
  let progressTimer;
  let hintTimer;
  let dragCounter = 0;
  let searchTimer;
  let destroyed = false;

  function readLocal(key) { try { return localStorage.getItem(key); } catch { return null; } }
  function writeLocal(key, value) { try { localStorage.setItem(key, value); } catch {} }
  function readPreference() {
    let value = {};
    try { value = JSON.parse(localStorage.getItem('moye-preferences') || '{}') || {}; } catch {}
    return {
      theme: value.design === 'neon' && value.theme === 'dark' ? 'dark' : 'light',
      design: 'neon',
      mode: ['single', 'double', 'scroll'].includes(value.mode) ? value.mode : 'single',
      direction: value.direction === 'rtl' ? 'rtl' : 'ltr',
      background: ['ink', 'gray', 'paper'].includes(value.background) ? value.background : 'ink'
    };
  }
  function savePreferences() { writeLocal('moye-preferences', JSON.stringify(preferences)); }
  function report(error) {
    if (error?.name === 'AbortError') return;
    console.error(error);
    toast(error?.message || '操作未完成，请重试。', true, 7000);
  }
  function on(target, type, handler, options) {
    const element = typeof target === 'string' ? $(target) : target;
    element.addEventListener(type, event => {
      try { Promise.resolve(handler(event)).catch(report); } catch (error) { report(error); }
    }, options);
  }
  function toast(message, error = false, duration = 4000) {
    const element = document.createElement('div');
    element.className = `toast${error ? ' error' : ''}`;
    element.innerHTML = `${icon(error ? 'help' : 'check')}<span>${escapeHTML(message)}</span><button aria-label="关闭提示">×</button>`;
    element.querySelector('button').onclick = () => element.remove();
    $('toast-container').append(element);
    setTimeout(() => element.remove(), duration);
  }
  function showDialog(id) {
    closeSidebar();
    const dialog = $(id);
    if (!dialog.open) dialog.showModal();
  }
  function closeDialog(id) { if ($(id).open) $(id).close(); }
  function closeSidebar() {
    const wasOpen = $('sidebar').classList.contains('open');
    $('sidebar').classList.remove('open');
    $('sidebar-scrim').classList.remove('visible');
    $('mobile-menu').setAttribute('aria-expanded', 'false');
    if (wasOpen && window.matchMedia('(max-width: 750px)').matches) $('mobile-menu').focus({ preventScroll: true });
  }
  function currentBook(id) { return state.books.find(book => book.id === id); }
  function progress(book) { return book.completed ? 100 : book.lastReadAt ? Math.min(100, Math.round((book.pageIndex + 1) / book.pageCount * 100)) : 0; }
  function isFinished(book) { return !!book.completed; }
  function coverURL(book) {
    if (!coverURLs.has(book.id)) coverURLs.set(book.id, URL.createObjectURL(book.cover));
    return coverURLs.get(book.id);
  }
  function formatSize(bytes) { return bytes < 1048576 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / 1048576).toFixed(1)} MB`; }
  function genreColor(genre) { return ({ '奇幻': '#8571d5', '日常': '#d29852', '科幻': '#6a87e6', '治愈': '#9b88cd', '其他': '#d07a9d', '未分类': '#8b96ab' })[genre] || '#8b96ab'; }

  async function seedDemos(force = false) {
    if (!globalThis.MangaDemo?.books?.length) return 0;
    if (!force && readLocal('moye-demo-seeded')) return 0;
    const existing = new Set(state.books.map(book => book.id));
    let added = 0;
    for (const [index, demo] of MangaDemo.books.entries()) {
      const id = `demo:${demo.id}`;
      if (existing.has(id)) continue;
      const now = Date.now();
      const read = !force && [0, 1, 3].includes(index);
      const book = {
        id, demoId: demo.id, demo: true, title: demo.title, author: demo.author, genre: demo.genre,
        description: demo.description, accent: demo.accent, cover: new Blob([demo.cover], { type: 'image/svg+xml' }),
        pageCount: demo.pages.length, pageIndex: read ? (index === 0 ? 1 : index === 3 ? 2 : 0) : 0,
        lastReadAt: read ? now - (index === 0 ? 600000 : 86400000 * index) : 0,
        createdAt: now - index * 1000, favorite: [0, 5].includes(index), completed: false, size: 0
      };
      await MangaStore.saveBook(book);
      state.books.push(book);
      added++;
    }
    writeLocal('moye-demo-seeded', '1');
    return added;
  }

  function renderLibrary() {
    $('nav-total').textContent = state.books.length;
    $('nav-recent').textContent = state.books.filter(book => book.lastReadAt).length;
    $('nav-favorites').textContent = state.books.filter(book => book.favorite).length;
    $('discovery-note').textContent = state.books.length ? `${state.books.length} 个故事，等你偶然遇见。` : '导入一本漫画，让旅程开始。';
    $$('.nav-item[data-nav]').forEach(button => {
      const active = button.dataset.nav === state.nav && !state.genre;
      button.classList.toggle('active', active);
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    const genres = [...new Set(state.books.map(book => book.genre || '未分类'))].sort(collator.compare);
    $('genre-count').textContent = genres.length;
    $('genre-nav').innerHTML = genres.map(genre => `<button class="genre-item${state.genre === genre ? ' active' : ''}" data-genre="${escapeHTML(genre)}"><span class="genre-dot" style="--dot-color:${genreColor(genre)}"></span><span>${escapeHTML(genre)}</span><span>${state.books.filter(book => (book.genre || '未分类') === genre).length}</span></button>`).join('');
    const title = state.genre || ({ all: '我的书架', recent: '最近阅读', favorites: '我的收藏' })[state.nav];
    $('shelf-title').textContent = title;
    $('breadcrumb-current').textContent = title;
    $$('.filter-tab').forEach(button => {
      const active = button.dataset.filter === state.filter;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    $('grid-view').classList.toggle('active', state.layout === 'grid');
    $('list-view').classList.toggle('active', state.layout === 'list');
    $('grid-view').setAttribute('aria-pressed', state.layout === 'grid');
    $('list-view').setAttribute('aria-pressed', state.layout === 'list');
    $('book-grid').classList.toggle('list-layout', state.layout === 'list');
    let books = state.books.filter(book => {
      if (state.nav === 'recent' && !book.lastReadAt) return false;
      if (state.nav === 'favorites' && !book.favorite) return false;
      if (state.genre && book.genre !== state.genre) return false;
      if (state.filter === 'reading' && (!book.lastReadAt || isFinished(book))) return false;
      if (state.filter === 'unread' && book.lastReadAt) return false;
      if (state.filter === 'finished' && !isFinished(book)) return false;
      if (state.search && !`${book.title} ${book.author} ${book.genre}`.toLocaleLowerCase().includes(state.search.toLocaleLowerCase())) return false;
      return true;
    });
    const sort = state.nav === 'recent' && state.sort === 'added' ? 'read' : state.sort;
    books.sort((a, b) => {
      if (sort === 'title') return collator.compare(a.title, b.title);
      if (sort === 'read') return (b.lastReadAt || 0) - (a.lastReadAt || 0);
      if (sort === 'progress') return progress(b) - progress(a);
      return b.createdAt - a.createdAt;
    });
    $('book-count').textContent = `${books.length} 部作品`;
    $('book-grid').innerHTML = books.map((book, index) => {
      const percent = progress(book);
      const status = isFinished(book) ? '已读完' : book.lastReadAt ? `读至第 ${book.pageIndex + 1} 页` : '尚未开始';
      return `<article class="book-card" data-book-id="${escapeHTML(book.id)}" style="animation-delay:${Math.min(index, 12) * 22}ms"><button class="book-cover-button" data-action="read" aria-label="阅读 ${escapeHTML(book.title)}"><img src="${coverURL(book)}" alt="${escapeHTML(book.title)}封面" loading="lazy">${book.demo ? '<span class="cover-label">原创示例</span>' : isFinished(book) ? '<span class="cover-label finished">已读完</span>' : ''}<span class="cover-play"><span>${icon('book')}${book.lastReadAt ? '继续阅读' : '开始阅读'}</span></span></button><button class="favorite-toggle${book.favorite ? ' active' : ''}" data-action="favorite" aria-label="${book.favorite ? '取消收藏' : '收藏'} ${escapeHTML(book.title)}" aria-pressed="${!!book.favorite}">${icon('heart')}</button><div class="book-info"><div class="book-title-line"><button class="book-title-button" data-action="read" title="${escapeHTML(book.title)}">${escapeHTML(book.title)}</button><button class="book-more" data-action="detail" aria-label="${escapeHTML(book.title)}的详情">${icon('more')}</button></div><div class="book-meta"><span>${escapeHTML(book.author || '未知作者')}</span><span class="meta-dot"></span><span>${escapeHTML(book.genre || '未分类')}</span></div><div class="book-progress-row"><span class="${book.lastReadAt ? 'is-reading' : ''}">${status}</span><span>${book.pageCount} 页</span></div><div class="book-progress-track" aria-label="阅读进度 ${percent}%"><span style="width:${percent}%"></span></div></div></article>`;
    }).join('');
    $('empty-state').hidden = books.length > 0;
    const filtered = state.search || state.genre || state.nav !== 'all' || state.filter !== 'all';
    $('empty-title').textContent = filtered ? (state.nav === 'favorites' && !state.search ? '喜欢的故事，值得留下。' : '这里还没有找到故事') : '故事，从这里开始';
    $('empty-description').textContent = filtered ? (state.nav === 'favorites' && !state.search ? '点击漫画封面上的爱心，把喜欢的漫画加入收藏。' : '试试其他关键词，或者换一个筛选条件。') : '将漫画文件夹或 ZIP / CBZ 拖到这里，建立你的私人书架。';
    $('empty-import').hidden = !!filtered;
    $('reset-filters').hidden = !filtered;
    renderHero();
  }

  function renderHero() {
    const sorted = [...state.books].sort((a, b) => (b.lastReadAt || 0) - (a.lastReadAt || 0));
    const book = sorted[0];
    const hasBook = !!book;
    $('continue-button').dataset.bookId = book?.id || '';
    $('continue-button').innerHTML = `${book?.lastReadAt ? '继续阅读' : hasBook ? '开始阅读' : '导入漫画'}${icon('arrow')}`;
    $('hero-title').textContent = book?.title || '为下一段故事，翻开一页。';
    $('hero-description').textContent = book?.description || (hasBook ? `${book.author || '未知作者'} · ${book.pageCount} 页，等待你慢慢翻开。` : '导入你喜欢的漫画，把喧嚣暂时留在故事之外。');
    $('hero-eyebrow-text').textContent = book?.lastReadAt ? '上次读到这里' : '故事，等待开始';
    document.querySelector('.hero-demo-label').hidden = !book?.demo;
    $('hero-progress').hidden = !hasBook;
    $('hero-progress-fill').style.width = `${book ? progress(book) : 0}%`;
    $('hero-page-label').textContent = hasBook ? `第 ${book.pageIndex + 1} 页 / 共 ${book.pageCount} 页` : '';
    document.querySelector('.hero-books').hidden = !hasBook;
    if (hasBook) {
      $('hero-cover-front').src = coverURL(book);
      $('hero-cover-back').src = coverURL(sorted.find(other => other.id !== book.id) || book);
    } else {
      $('hero-cover-front').removeAttribute('src');
      $('hero-cover-back').removeAttribute('src');
    }
  }

  async function updateBook(book, patch) {
    const previous = Object.fromEntries(Object.keys(patch).map(key => [key, book[key]]));
    Object.assign(book, patch);
    try { await MangaStore.saveMeta({ ...book }); }
    catch (error) {
      for (const key of Object.keys(patch)) if (book[key] === patch[key]) book[key] = previous[key];
      throw error;
    }
    return book;
  }
  async function toggleFavorite(id) {
    const book = currentBook(id);
    if (!book) return;
    await updateBook(book, { favorite: !book.favorite });
    renderLibrary();
    if (state.reader.book?.id === id) updateReaderFavorite();
    toast(book.favorite ? '已放进我的收藏。' : '已取消收藏。', false, 1800);
  }
  function resetFilters() {
    state.nav = 'all'; state.genre = ''; state.filter = 'all'; state.search = '';
    $('search-input').value = '';
    renderLibrary();
  }

  function openDetail(id) {
    const book = currentBook(id);
    if (!book) return;
    state.detailId = id;
    $('detail-cover').src = coverURL(book);
    $('detail-title').value = book.title;
    $('detail-author').value = book.author || '';
    $('detail-genre').value = book.genre || '未分类';
    if (!$('detail-genre').value) $('detail-genre').value = '其他';
    $('detail-info').textContent = `${book.pageCount} 页 · ${book.demo ? '内置原创漫画' : formatSize(book.size)} · ${book.lastReadAt ? `读至第 ${book.pageIndex + 1} 页` : '尚未开始'}`;
    $('detail-description').textContent = book.description || '一个等待被翻开的故事。';
    $('detail-demo-note').textContent = book.demo ? '示例素材为原创 SVG，可自由体验阅读功能。' : '漫画副本与阅读进度均保存在此浏览器。';
    showDialog('book-dialog');
  }
  function confirmAction(title, description) {
    $('confirm-title').textContent = title;
    $('confirm-description').textContent = description;
    showDialog('confirm-dialog');
    return new Promise(resolve => { state.confirmResolve = resolve; });
  }
  function resolveConfirm(result) {
    closeDialog('confirm-dialog');
    state.confirmResolve?.(result);
    state.confirmResolve = null;
  }

  // Import uses File objects and IndexedDB only. File names never become HTML.
  async function importFiles(files, folderName = '') {
    if (state.importController) { toast('请等待当前导入完成。'); return; }
    const all = [...files].filter(file => !/(?:^|\/)\.[^/]+|(?:^|\/)__MACOSX(?:\/|$)/.test(file.webkitRelativePath || file.relativePath || file.name));
    const archives = all.filter(file => MangaArchive.isArchive(file.name));
    const images = all.filter(file => imagePattern.test(file.name));
    if (!images.length && !archives.length) {
      toast('没有找到支持的漫画。请选择图片文件夹或 ZIP / CBZ；RAR / CBR 和 PDF 请先转换。', true, 7000);
      return;
    }
    const groups = new Map();
    for (const file of images) {
      const path = file.webkitRelativePath || file.relativePath || file.name;
      const parent = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
      if (!groups.has(parent)) groups.set(parent, []);
      groups.get(parent).push(file);
    }
    const jobs = archives.map(file => ({ archive: file, title: file.name.replace(/\.(?:zip|cbz)$/i, '') }));
    for (const [path, group] of groups) {
      jobs.push({ images: group, title: path.split('/').pop() || folderName || (group.length === 1 ? group[0].name.replace(/\.[^.]+$/, '') : '未命名漫画') });
    }
    const controller = new AbortController();
    state.importController = controller;
    closeDialog('import-dialog');
    $('import-progress').value = 0;
    $('import-status').textContent = '正在整理故事…';
    $('import-detail').textContent = `${jobs.length} 部漫画等待导入`;
    $('cancel-import').disabled = false;
    showDialog('progress-dialog');
    let added = 0;
    let skipped = 0;
    const errors = [];
    try {
      for (let index = 0; index < jobs.length; index++) {
        controller.signal.throwIfAborted();
        const job = jobs[index];
        $('import-status').textContent = `正在导入 ${index + 1} / ${jobs.length}`;
        $('import-detail').textContent = job.title;
        try {
          let pages;
          let size;
          let fingerprint;
          if (job.archive) {
            size = job.archive.size;
            if (size > MAX_BYTES) throw new Error('压缩包超过 512 MB，请按卷拆分后导入。');
            // The full source digest avoids treating different same-named editions as duplicates.
            fingerprint = await fingerprintFile(job.archive, controller.signal);
            if (state.books.some(book => book.fingerprint === fingerprint)) { skipped++; continue; }
            pages = await MangaArchive.read(job.archive, {
              signal: controller.signal,
              onProgress: ({ current, total }) => {
                $('import-progress').value = ((index + current / Math.max(total, 1)) / jobs.length) * 100;
                $('import-detail').textContent = `${job.title} · 解析 ${current} / ${total} 页`;
              }
            });
          } else {
            if (job.images.length > MAX_PAGES) throw new Error('单本漫画最多支持 5000 页，请按章节拆分。');
            size = job.images.reduce((sum, file) => sum + file.size, 0);
            if (size > MAX_BYTES) throw new Error('单本图片超过 512 MB，请按章节拆分后导入。');
            if (job.images.some(file => file.size > 128 * 1024 * 1024)) throw new Error('有图片超过 128 MB，请缩小后导入。');
            job.images.sort((a, b) => collator.compare(a.webkitRelativePath || a.relativePath || a.name, b.webkitRelativePath || b.relativePath || b.name));
            fingerprint = await fingerprintImages(job.images, controller.signal);
            if (state.books.some(book => book.fingerprint === fingerprint)) { skipped++; continue; }
            pages = job.images.map(file => ({ name: file.name, blob: file }));
          }
          controller.signal.throwIfAborted();
          if (!pages.length) throw new Error('没有找到可阅读的图片。');
          const cover = await makeCover(pages[0].blob, controller.signal);
          controller.signal.throwIfAborted();
          const book = {
            id: `local:${crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`}`,
            title: job.title.slice(0, 100), author: '未知作者', genre: '未分类', description: '',
            cover, pageCount: pages.length, pageIndex: 0, createdAt: Date.now(), lastReadAt: 0,
            favorite: false, completed: false, demo: false, size, fingerprint
          };
          await MangaStore.saveBook(book, pages, { signal: controller.signal });
          state.books.unshift(book);
          added++;
        } catch (error) {
          if (error.name === 'AbortError') throw error;
          errors.push(`${job.title}：${error.message}`);
        }
        $('import-progress').value = ((index + 1) / jobs.length) * 100;
        await new Promise(resolve => requestAnimationFrame(resolve));
      }
    } catch (error) {
      if (error.name === 'AbortError') toast(`已取消导入，已保存的 ${added} 部漫画会保留。`);
      else report(error);
    } finally {
      state.importController = null;
      closeDialog('progress-dialog');
      if (added) resetFilters(); else renderLibrary();
      if (added || skipped) toast(`${added ? `已添加 ${added} 部漫画。` : ''}${skipped ? ` ${skipped} 部相同文件已跳过。` : ''}`, false, 5000);
      if (errors.length) toast(`${errors.slice(0, 2).join('；')}${errors.length > 2 ? `；另有 ${errors.length - 2} 部未导入。` : ''}`, true, 10000);
      $('folder-input').value = ''; $('file-input').value = '';
    }
  }
  function abortable(promise, signal) {
    signal?.throwIfAborted();
    if (!signal) return promise;
    return new Promise((resolve, reject) => {
      const cancel = () => { signal.removeEventListener('abort', cancel); reject(new DOMException('已取消导入', 'AbortError')); };
      signal.addEventListener('abort', cancel, { once: true });
      Promise.resolve(promise).then(value => { signal.removeEventListener('abort', cancel); resolve(value); }, error => { signal.removeEventListener('abort', cancel); reject(error); });
    });
  }
  async function fingerprintFile(file, signal) {
    signal.throwIfAborted();
    const buffer = await abortable(file.arrayBuffer(), signal);
    if (globalThis.crypto?.subtle) {
      const digest = await abortable(crypto.subtle.digest('SHA-256', buffer), signal);
      signal.throwIfAborted();
      return 'sha256:' + [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
    }
    // Content-based fallback for environments without Web Crypto.
    const bytes = new Uint8Array(buffer);
    let a = 0x811c9dc5, b = 0x9e3779b9;
    for (let index = 0; index < bytes.length; index++) {
      a = Math.imul(a ^ bytes[index], 0x01000193);
      b = Math.imul(b ^ bytes[index], 0x85ebca6b);
      if (index % 1048576 === 0) { signal.throwIfAborted(); await new Promise(resolve => setTimeout(resolve, 0)); }
    }
    signal.throwIfAborted();
    return `content:${bytes.length}:${(a >>> 0).toString(16)}:${(b >>> 0).toString(16)}`;
  }
  async function fingerprintImages(files, signal) {
    const parts = [];
    for (let index = 0; index < files.length; index++) {
      signal.throwIfAborted();
      parts.push(`${files[index].name}:${await fingerprintFile(files[index], signal)}`);
      if (index % 10 === 0) await new Promise(resolve => setTimeout(resolve, 0));
    }
    return `images:${await fingerprintFile(new Blob([parts.join('\n')]), signal)}`;
  }
  async function makeCover(blob, signal) {
    const url = URL.createObjectURL(blob);
    try {
      const image = new Image();
      image.src = url;
      await abortable(image.decode(), signal);
      if (!image.naturalWidth || !image.naturalHeight) throw new Error('empty image');
      if (image.naturalWidth * image.naturalHeight > 120000000) throw new Error('图片尺寸过大，请缩小后导入。');
      const canvas = document.createElement('canvas');
      const ratio = Math.min(1, 480 / image.naturalWidth, 720 / image.naturalHeight);
      canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      return await new Promise((resolve, reject) => canvas.toBlob(result => result ? resolve(result) : reject(new Error('无法生成漫画封面。')), 'image/webp', .85));
    } catch (error) {
      if (error.name === 'AbortError' || error.message.includes('尺寸过大')) throw error;
      throw new Error('第一张图片无法显示，请检查图片是否损坏或格式是否受浏览器支持。');
    } finally { URL.revokeObjectURL(url); }
  }
  async function droppedFiles(dataTransfer) {
    const items = [...(dataTransfer.items || [])].filter(item => item.kind === 'file');
    const files = [];
    async function walk(entry, parent = '') {
      if (files.length > 10000) throw new Error('一次最多导入 10000 个文件，请分批添加。');
      if (entry.isFile) {
        const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
        Object.defineProperty(file, 'relativePath', { value: parent + file.name });
        files.push(file);
      } else if (entry.isDirectory) {
        const reader = entry.createReader();
        while (true) {
          const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
          if (!batch.length) break;
          for (const child of batch) await walk(child, `${parent}${entry.name}/`);
        }
      }
    }
    const entries = items.map(item => typeof item.webkitGetAsEntry === 'function' ? item.webkitGetAsEntry() : null);
    // Capture File objects before the drag event's data store becomes unavailable.
    const fallback = [...(dataTransfer.files || [])];
    if (entries.some(Boolean)) {
      for (const [index, entry] of entries.entries()) {
        if (entry) await walk(entry);
        else if (fallback[index]) files.push(fallback[index]);
      }
    } else files.push(...fallback);
    return files;
  }

  // Reader object URLs live only for the open book and are revoked on close.
  async function openReader(id) {
    const book = currentBook(id);
    if (!book) return;
    closeSidebar();
    if (state.reader.closing) await state.reader.closing;
    if (state.reader.book) await closeReader(false);
    const reader = state.reader;
    const token = ++reader.openToken;
    reader.book = book;
    reader.mode = preferences.mode;
    reader.direction = preferences.direction;
    reader.zoom = 0;
    reader.index = Math.max(0, Math.min(book.pageCount - 1, book.pageIndex || 0));
    $('reader').hidden = false;
    $('library-app').inert = true;
    document.body.style.overflow = 'hidden';
    $('reader').dataset.background = preferences.background;
    $('reader-title').textContent = book.title;
    $('reader-subtitle').textContent = `${book.author || '未知作者'} · ${book.demo ? '原创示例' : '本地漫画'}`;
    $('reader-loading').hidden = false;
    $('reader-pages').replaceChildren();
    $('reader-mode').value = reader.mode;
    $('reader-direction').value = reader.direction;
    $('zoom-reset').textContent = '适应';
    $('thumbnail-panel').hidden = true;
    $('reader').classList.remove('thumbnails-open');
    $('toggle-thumbnails').classList.remove('active');
    $('toggle-thumbnails').setAttribute('aria-pressed', 'false');
    updateReaderFavorite();
    try {
      let pages;
      if (book.demo) {
        const demo = MangaDemo.books.find(item => item.id === book.demoId);
        if (!demo) throw new Error('此示例已更新，请重新添加演示漫画。');
        pages = demo.pages.map((svg, index) => ({ name: `${index + 1}.svg`, blob: new Blob([svg], { type: 'image/svg+xml' }) }));
      } else pages = await MangaStore.getPages(book.id);
      if (token !== reader.openToken) return;
      reader.pages = pages;
      if (!reader.pages.length) throw new Error('漫画图片已丢失，请移除后重新导入。');
      reader.urls = reader.pages.map(page => URL.createObjectURL(page.blob));
      reader.index = Math.min(reader.index, reader.urls.length - 1);
      $('page-total').textContent = reader.urls.length;
      $('page-number').max = reader.urls.length;
      $('page-slider').max = reader.urls.length;
      $('thumbnail-count').textContent = `${reader.urls.length} 页`;
      $('thumbnail-list').innerHTML = reader.urls.map((url, index) => `<button class="thumbnail-button" data-page="${index}" aria-label="跳转第 ${index + 1} 页"><img src="${url}" alt="第 ${index + 1} 页缩略图" loading="lazy"><span>${String(index + 1).padStart(2, '0')}</span></button>`).join('');
      $('reader-loading').hidden = true;
      renderPages();
      markProgress();
      updateReaderControls();
      $('reader-viewport').focus({ preventScroll: true });
      $('reader-hint').classList.remove('faded');
      clearTimeout(hintTimer);
      hintTimer = setTimeout(() => $('reader-hint').classList.add('faded'), 4500);
    } catch (error) {
      if (token === reader.openToken) { await closeReader(); throw error; }
    }
  }
  function closeReader(showLibrary = true) {
    const reader = state.reader;
    if (reader.closing) return reader.closing;
    ++reader.openToken;
    reader.observer?.disconnect(); reader.observer = null;
    clearTimeout(progressTimer);
    clearTimeout(hintTimer);
    reader.closing = (async () => {
      try { if (reader.book && reader.urls.length) await saveProgress(); }
      catch (error) { report(error); }
      finally {
        reader.book = null;
        reader.urls.forEach(URL.revokeObjectURL);
        reader.urls = []; reader.pages = [];
        $('reader-pages').replaceChildren();
        $('thumbnail-list').replaceChildren();
        $('reader').hidden = true;
        $('library-app').inert = false;
        document.body.style.overflow = '';
        document.title = '墨页 · 本地漫画阅读器';
        if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
        if (showLibrary) { renderLibrary(); $('continue-button').focus({ preventScroll: true }); }
      }
    })().finally(() => { reader.closing = null; });
    return reader.closing;
  }
  function pageElement(index, lazy = false) {
    const page = document.createElement('div');
    page.className = 'reader-page'; page.dataset.page = index;
    const image = document.createElement('img');
    image.src = state.reader.urls[index];
    image.alt = `${state.reader.book.title} · 第 ${index + 1} 页`;
    image.draggable = false;
    image.width = 900; image.height = 1280;
    if (lazy) image.loading = 'lazy';
    image.decoding = 'async';
    image.addEventListener('error', () => {
      image.hidden = true;
      const error = document.createElement('div');
      error.className = 'page-error';
      error.textContent = `第 ${index + 1} 页无法显示。图片可能已损坏，或此浏览器不支持该格式。`;
      page.append(error);
    }, { once: true });
    const badge = document.createElement('span');
    badge.className = 'page-number-badge'; badge.textContent = index + 1;
    page.append(image, badge);
    return page;
  }
  function renderPages() {
    const reader = state.reader;
    if (!reader.book || !reader.urls.length) return;
    reader.observer?.disconnect(); reader.observer = null;
    const container = $('reader-pages');
    container.className = `reader-pages ${reader.mode}-mode${reader.zoom ? ' zoomed' : ''}`;
    container.style.setProperty('--page-width', `${900 * (reader.zoom || 1)}px`);
    container.replaceChildren();
    $('reader-viewport').scrollTop = 0;
    $('reader-viewport').scrollLeft = 0;
    if (reader.mode === 'scroll') {
      const fragment = document.createDocumentFragment();
      reader.urls.forEach((_, index) => fragment.append(pageElement(index, Math.abs(index - reader.index) > 1)));
      container.append(fragment);
      const target = container.children[reader.index];
      const token = reader.openToken;
      requestAnimationFrame(() => {
        if (token !== reader.openToken || !target?.isConnected || reader.mode !== 'scroll') return;
        target.scrollIntoView({ block: 'start' });
        observeScrollPages();
      });
    } else {
      const indexes = [reader.index];
      if (reader.mode === 'double' && reader.index + 1 < reader.urls.length) indexes.push(reader.index + 1);
      if (reader.direction === 'rtl') indexes.reverse();
      indexes.forEach(index => container.append(pageElement(index)));
      // Decode the next page ahead of time without retaining extra image elements.
      const next = reader.index + (reader.mode === 'double' ? 2 : 1);
      if (next < reader.urls.length) { const preload = new Image(); preload.src = reader.urls[next]; }
    }
    updateReaderControls();
  }
  function observeScrollPages() {
    if (state.reader.mode !== 'scroll' || !state.reader.book) return;
    let scheduled = false;
    state.reader.observer = new IntersectionObserver(() => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        if (!state.reader.book || state.reader.mode !== 'scroll') return;
        const viewport = $('reader-viewport').getBoundingClientRect();
        const anchor = viewport.top + Math.min(180, viewport.height * .3);
        let bestIndex = state.reader.index;
        let closest = Infinity;
        for (const page of $('reader-pages').children) {
          const rect = page.getBoundingClientRect();
          if (rect.bottom < viewport.top || rect.top > viewport.bottom) continue;
          const distance = rect.top <= anchor && rect.bottom >= anchor ? 0 : Math.abs(rect.top - anchor);
          if (distance < closest) { closest = distance; bestIndex = Number(page.dataset.page); }
        }
        const scroller = $('reader-viewport');
        const atBottom = scroller.scrollHeight > scroller.clientHeight + 2 && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 3;
        if (atBottom) bestIndex = state.reader.urls.length - 1;
        if (bestIndex !== state.reader.index) {
          state.reader.index = bestIndex;
          markProgress();
          updateReaderControls();
        }
      });
    }, { root: $('reader-viewport'), threshold: [0, .1, .25, .5, .75, 1] });
    [...$('reader-pages').children].forEach(page => state.reader.observer.observe(page));
  }
  function navigateTo(index) {
    const reader = state.reader;
    if (!reader.book || !reader.urls.length) return;
    const next = Math.max(0, Math.min(reader.urls.length - 1, Math.trunc(index)));
    if (!Number.isFinite(next)) return;
    reader.index = next;
    if (reader.mode === 'scroll') {
      $('reader-pages').children[next]?.scrollIntoView({ block: 'start', behavior: 'instant' });
    } else renderPages();
    markProgress(); updateReaderControls();
  }
  function turnPage(delta) {
    const reader = state.reader;
    if (!reader.book || !reader.urls.length) return;
    const step = reader.mode === 'double' ? 2 : 1;
    if (delta > 0 && reader.index + step >= reader.urls.length) {
      if (reader.index < reader.urls.length - 1 && reader.mode !== 'double') navigateTo(reader.urls.length - 1);
      else toast('已到最后一页，好故事下次继续。', false, 2200);
      return;
    }
    if (delta < 0 && reader.index === 0) return;
    navigateTo(reader.index + step * delta);
  }
  function markProgress() {
    const reader = state.reader;
    if (!reader.book || !reader.urls.length) return;
    const finalVisible = reader.mode === 'double' ? reader.index + 1 >= reader.urls.length - 1 : reader.index >= reader.urls.length - 1;
    Object.assign(reader.book, { pageIndex: reader.index, lastReadAt: Date.now(), completed: !!finalVisible });
    clearTimeout(progressTimer);
    progressTimer = setTimeout(() => saveProgress().catch(report), 250);
  }
  async function saveProgress() {
    if (state.reader.book) await MangaStore.saveMeta({ ...state.reader.book });
  }
  function updateReaderControls() {
    const reader = state.reader;
    if (!reader.book) return;
    $('page-number').value = reader.index + 1;
    $('page-slider').value = reader.index + 1;
    const first = reader.index === 0;
    const last = reader.index + (reader.mode === 'double' ? 1 : 0) >= reader.urls.length - 1;
    $('toolbar-prev').disabled = first;
    $('toolbar-next').disabled = last;
    $('page-prev').disabled = reader.direction === 'rtl' ? last : first;
    $('page-next').disabled = reader.direction === 'rtl' ? first : last;
    $('page-prev').hidden = reader.mode === 'scroll';
    $('page-next').hidden = reader.mode === 'scroll';
    $('page-prev').setAttribute('aria-label', reader.direction === 'rtl' ? '下一页' : '上一页');
    $('page-next').setAttribute('aria-label', reader.direction === 'rtl' ? '上一页' : '下一页');
    $$('#thumbnail-list .thumbnail-button').forEach(button => button.classList.toggle('active', Number(button.dataset.page) === reader.index));
    document.title = `${reader.book.title} · ${reader.index + 1}/${reader.urls.length} — 墨页`;
  }
  function updateReaderFavorite() {
    const favorite = !!state.reader.book?.favorite;
    $('reader-favorite').classList.toggle('favorite-active', favorite);
    $('reader-favorite').setAttribute('aria-label', favorite ? '取消收藏漫画' : '收藏漫画');
    $('reader-favorite').setAttribute('aria-pressed', favorite);
  }
  function changeZoom(delta) {
    if (!state.reader.book) return;
    const reader = state.reader;
    if (delta === 0) reader.zoom = 0;
    else reader.zoom = Math.max(.4, Math.min(2.5, Math.round(((reader.zoom || 1) + delta) * 10) / 10));
    $('zoom-reset').textContent = reader.zoom ? `${Math.round(reader.zoom * 100)}%` : '适应';
    const viewport = $('reader-viewport');
    const previousTop = viewport.scrollTop;
    const previousHeight = viewport.scrollHeight;
    const container = $('reader-pages');
    container.classList.toggle('zoomed', !!reader.zoom);
    container.style.setProperty('--page-width', `${900 * (reader.zoom || 1)}px`);
    if (reader.mode === 'scroll') {
      const relative = previousHeight ? previousTop / previousHeight : 0;
      requestAnimationFrame(() => { viewport.scrollTop = viewport.scrollHeight * relative; });
    }
  }
  function toggleThumbnails() {
    const open = $('thumbnail-panel').hidden;
    $('thumbnail-panel').hidden = !open;
    $('reader').classList.toggle('thumbnails-open', open);
    $('toggle-thumbnails').classList.toggle('active', open);
    $('toggle-thumbnails').setAttribute('aria-pressed', open);
    $('toggle-thumbnails').setAttribute('aria-label', open ? '收起缩略图' : '展开缩略图');
    if (open) $$('#thumbnail-list .thumbnail-button')[state.reader.index]?.scrollIntoView({ block: 'nearest' });
  }
  async function toggleFullscreen() {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if ($('reader').requestFullscreen) await $('reader').requestFullscreen();
    else toast('此浏览器不支持全屏，请使用浏览器的全屏按钮。');
  }

  function applyTheme() {
    const dark = preferences.theme === 'dark';
    const label = dark ? '切换到 Neon 晴空' : '切换到 Neon 夜色';
    document.documentElement.dataset.theme = preferences.theme;
    $('settings-theme').value = preferences.theme;
    $('theme-button').title = label;
    $('theme-button').setAttribute('aria-label', label);
    $('theme-button').innerHTML = icon(dark ? 'sun' : 'moon');
    document.querySelector('meta[name="theme-color"]').content = dark ? '#151821' : '#f7f8fc';
  }
  function setupSettings() {
    $('settings-mode').value = preferences.mode;
    $('settings-direction').value = preferences.direction;
    $('settings-background').value = preferences.background;
    $('storage-description').textContent = MangaStore.persistent ? '漫画和进度保存在此浏览器的本地数据库中。' : '当前仅为临时存储，关闭或刷新窗口会丢失导入内容。';
  }

  function bindEvents() {
    ['import-button', 'sidebar-import', 'empty-import', 'dropzone-button'].forEach(id => on(id, 'click', () => showDialog('import-dialog')));
    on('continue-button', 'click', event => event.currentTarget.dataset.bookId ? openReader(event.currentTarget.dataset.bookId) : showDialog('import-dialog'));
    on('random-read', 'click', () => {
      if (!state.books.length) { showDialog('import-dialog'); return; }
      const unread = state.books.filter(book => !book.completed && !book.lastReadAt);
      const pool = unread.length ? unread : state.books.filter(book => book.id !== $('continue-button').dataset.bookId);
      const candidates = pool.length ? pool : state.books;
      return openReader(candidates[Math.floor(Math.random() * candidates.length)].id);
    });
    on('choose-folder', 'click', () => $('folder-input').click());
    on('choose-files', 'click', () => $('file-input').click());
    on('folder-input', 'change', event => importFiles(event.target.files));
    on('file-input', 'change', event => importFiles(event.target.files));
    on('cancel-import', 'click', () => { state.importController?.abort(); $('cancel-import').disabled = true; $('import-detail').textContent = '正在取消，已保存的漫画会保留…'; });
    on('progress-dialog', 'cancel', event => { event.preventDefault(); state.importController?.abort(); });
    $$('[data-close-dialog]').forEach(button => on(button, 'click', () => button.closest('dialog').close()));
    $$('dialog:not(#progress-dialog)').forEach(dialog => on(dialog, 'click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) {
        if (dialog.id === 'confirm-dialog') resolveConfirm(false); else dialog.close();
      }
    }));
    on('confirm-cancel', 'click', () => resolveConfirm(false));
    on('confirm-ok', 'click', () => resolveConfirm(true));
    on('confirm-dialog', 'cancel', () => resolveConfirm(false));
    on(document.querySelector('.brand'), 'click', event => { event.preventDefault(); resetFilters(); closeSidebar(); });
    $$('[data-nav]').forEach(button => on(button, 'click', () => { state.nav = button.dataset.nav; state.genre = ''; state.filter = 'all'; renderLibrary(); closeSidebar(); }));
    on('genre-nav', 'click', event => {
      const button = event.target.closest('[data-genre]');
      if (!button) return;
      state.genre = state.genre === button.dataset.genre ? '' : button.dataset.genre;
      state.nav = 'all'; state.filter = 'all'; renderLibrary(); closeSidebar();
    });
    $$('[data-filter]').forEach(button => on(button, 'click', () => { state.filter = button.dataset.filter; renderLibrary(); }));
    on('search-input', 'input', event => {
      const value = event.target.value.trim();
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { state.search = value; renderLibrary(); }, 120);
    });
    on('sort-select', 'change', event => { state.sort = event.target.value; renderLibrary(); });
    ['grid', 'list'].forEach(layout => on(`${layout}-view`, 'click', () => { state.layout = layout; writeLocal('moye-layout', layout); renderLibrary(); }));
    on('reset-filters', 'click', resetFilters);
    on('book-grid', 'click', event => {
      const action = event.target.closest('[data-action]');
      const card = action?.closest('[data-book-id]');
      if (!card) return;
      if (action.dataset.action === 'read') return openReader(card.dataset.bookId);
      if (action.dataset.action === 'favorite') return toggleFavorite(card.dataset.bookId);
      if (action.dataset.action === 'detail') openDetail(card.dataset.bookId);
    });
    on('settings-button', 'click', () => { setupSettings(); showDialog('settings-dialog'); });
    ['help-button', 'reader-help'].forEach(id => on(id, 'click', () => showDialog('help-dialog')));
    on('theme-button', 'click', () => { preferences.theme = preferences.theme === 'dark' ? 'light' : 'dark'; applyTheme(); savePreferences(); });
    on('settings-theme', 'change', event => { preferences.theme = event.target.value; applyTheme(); savePreferences(); });
    ['mode', 'direction', 'background'].forEach(key => on(`settings-${key}`, 'change', event => {
      preferences[key] = event.target.value; savePreferences();
      if (key === 'background') $('reader').dataset.background = preferences.background;
    }));
    on('restore-demo', 'click', async () => { const added = await seedDemos(true); renderLibrary(); toast(added ? `已添加 ${added} 部原创演示漫画。` : '原创演示漫画都已在书架上。'); });
    on('mobile-menu', 'click', () => {
      $('sidebar').classList.add('open');
      $('sidebar-scrim').classList.add('visible');
      $('mobile-menu').setAttribute('aria-expanded', 'true');
      document.querySelector('.navigation .nav-item.active, .navigation .nav-item').focus({ preventScroll: true });
    });
    on('sidebar-scrim', 'click', closeSidebar);
    on('book-form', 'submit', async event => {
      event.preventDefault();
      const book = currentBook(state.detailId);
      if (!book) return;
      const title = $('detail-title').value.trim();
      if (!title) { $('detail-title').focus(); toast('给这个故事起个名字吧。', true); return; }
      await updateBook(book, { title, author: $('detail-author').value.trim() || '未知作者', genre: $('detail-genre').value });
      closeDialog('book-dialog'); renderLibrary(); toast('漫画信息已保存。');
    });
    on('detail-reset', 'click', async () => {
      const book = currentBook(state.detailId);
      if (!book) return;
      await updateBook(book, { lastReadAt: 0, pageIndex: 0, completed: false });
      closeDialog('book-dialog'); renderLibrary(); toast('已标记为未读。');
    });
    on('detail-delete', 'click', async () => {
      const book = currentBook(state.detailId);
      if (!book) return;
      const confirmed = await confirmAction('从书架移除？', `将移除《${book.title}》的本地副本与阅读记录，原始漫画文件不受影响。`);
      if (!confirmed) return;
      await MangaStore.removeBook(book.id);
      state.books = state.books.filter(other => other.id !== book.id);
      if (coverURLs.has(book.id)) { URL.revokeObjectURL(coverURLs.get(book.id)); coverURLs.delete(book.id); }
      closeDialog('book-dialog'); renderLibrary(); toast('已从书架移除。');
    });

    on('reader-back', 'click', () => closeReader().then(() => { document.title = '墨页 · 本地漫画阅读器'; }));
    on('reader-favorite', 'click', () => state.reader.book && toggleFavorite(state.reader.book.id));
    on('reader-fullscreen', 'click', toggleFullscreen);
    on('toggle-thumbnails', 'click', toggleThumbnails);
    on('thumbnail-list', 'click', event => { const button = event.target.closest('[data-page]'); if (button) navigateTo(Number(button.dataset.page)); });
    on('toolbar-prev', 'click', () => turnPage(-1));
    on('toolbar-next', 'click', () => turnPage(1));
    on('page-prev', 'click', () => turnPage(state.reader.direction === 'rtl' ? 1 : -1));
    on('page-next', 'click', () => turnPage(state.reader.direction === 'rtl' ? -1 : 1));
    on('page-number', 'change', event => navigateTo(Number(event.target.value) - 1));
    on('page-slider', 'input', event => navigateTo(Number(event.target.value) - 1));
    on('reader-mode', 'change', event => {
      state.reader.mode = event.target.value; preferences.mode = event.target.value; savePreferences();
      renderPages(); markProgress();
    });
    on('reader-direction', 'change', event => { state.reader.direction = event.target.value; preferences.direction = event.target.value; savePreferences(); renderPages(); });
    on('zoom-out', 'click', () => changeZoom(-.1));
    on('zoom-in', 'click', () => changeZoom(.1));
    on('zoom-reset', 'click', () => changeZoom(0));
    on('reader-viewport', 'click', event => {
      if (state.reader.mode === 'scroll' || event.target.closest('button') || state.reader.zoom) return;
      const rect = $('reader-viewport').getBoundingClientRect();
      const portion = (event.clientX - rect.left) / rect.width;
      if (portion < .25) turnPage(state.reader.direction === 'rtl' ? 1 : -1);
      else if (portion > .75) turnPage(state.reader.direction === 'rtl' ? -1 : 1);
    });
    let touchStart;
    on('reader-viewport', 'touchstart', event => {
      if (event.touches.length === 1) touchStart = { x: event.touches[0].clientX, y: event.touches[0].clientY };
      else touchStart = null;
    }, { passive: true });
    on('reader-viewport', 'touchend', event => {
      if (!touchStart || state.reader.mode === 'scroll' || state.reader.zoom) return;
      const dx = event.changedTouches[0].clientX - touchStart.x;
      const dy = event.changedTouches[0].clientY - touchStart.y;
      touchStart = null;
      if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.7) turnPage((dx < 0 ? 1 : -1) * (state.reader.direction === 'rtl' ? -1 : 1));
    }, { passive: true });

    on(document, 'keydown', async event => {
      const editing = event.target.matches('input,textarea,select,[contenteditable="true"]');
      const modal = document.querySelector('dialog[open]');
      if (modal) return;
      if (event.key === 'Escape' && state.reader.book) {
        event.preventDefault(); await closeReader(); document.title = '墨页 · 本地漫画阅读器'; return;
      }
      if (editing || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === ' ' && event.target.closest('button,a,[role="button"]')) return;
      if (event.key === '?') { event.preventDefault(); showDialog('help-dialog'); return; }
      if (!state.reader.book) {
        if (event.key === '/') { event.preventDefault(); $('search-input').focus(); }
        if (event.key === 'Escape') closeSidebar();
        return;
      }
      const reader = state.reader;
      if (['ArrowRight', 'ArrowLeft', ' ', 'PageDown', 'PageUp', 'Home', 'End', '+', '=', '-', '0', 'f', 'F', 't', 'T'].includes(event.key)) event.preventDefault();
      if (event.key === 'ArrowRight') turnPage(reader.direction === 'rtl' ? -1 : 1);
      else if (event.key === 'ArrowLeft') turnPage(reader.direction === 'rtl' ? 1 : -1);
      else if (event.key === ' ' || event.key === 'PageDown') turnPage(event.shiftKey ? -1 : 1);
      else if (event.key === 'PageUp') turnPage(-1);
      else if (event.key === 'Home') navigateTo(0);
      else if (event.key === 'End') navigateTo(reader.urls.length - 1);
      else if (event.key === '+' || event.key === '=') changeZoom(.1);
      else if (event.key === '-') changeZoom(-.1);
      else if (event.key === '0') changeZoom(0);
      else if (event.key.toLowerCase() === 'f') await toggleFullscreen();
      else if (event.key.toLowerCase() === 't') toggleThumbnails();
    });
    on(document, 'dragenter', event => {
      if (!event.dataTransfer?.types.includes('Files') || state.reader.book || state.importController) return;
      event.preventDefault(); dragCounter++; $('drop-overlay').hidden = false;
    });
    on(document, 'dragover', event => { if (event.dataTransfer?.types.includes('Files')) { event.preventDefault(); event.dataTransfer.dropEffect = state.reader.book ? 'none' : 'copy'; } });
    on(document, 'dragleave', event => { if (!event.dataTransfer?.types.includes('Files')) return; dragCounter = Math.max(0, dragCounter - 1); if (!dragCounter) $('drop-overlay').hidden = true; });
    on(document, 'drop', async event => {
      event.preventDefault(); dragCounter = 0; $('drop-overlay').hidden = true;
      if (state.reader.book || state.importController) return;
      const files = await droppedFiles(event.dataTransfer);
      await importFiles(files);
    });
    on('reader-viewport', 'scroll', () => {
      const reader = state.reader;
      const viewport = $('reader-viewport');
      if (!reader.book || reader.mode !== 'scroll' || !reader.urls.length) return;
      if (viewport.scrollHeight > viewport.clientHeight + 2 && viewport.scrollTop + viewport.clientHeight >= viewport.scrollHeight - 3 && reader.index !== reader.urls.length - 1) {
        reader.index = reader.urls.length - 1; markProgress(); updateReaderControls();
      }
    }, { passive: true });
    on(window, 'moye-storage-invalidated', event => { setupSettings(); toast(event.detail, true, 12000); });
    on(window, 'blur', () => { dragCounter = 0; $('drop-overlay').hidden = true; });
    on(document, 'visibilitychange', () => { if (document.hidden && state.reader.book) return saveProgress(); });
    on(window, 'pagehide', () => {
      if (state.reader.book) saveProgress().catch(() => {});
      // Do not revoke on BFCache navigation: the restored page retains its images.
    });
    on(window, 'beforeunload', event => {
      if (state.importController) { event.preventDefault(); event.returnValue = ''; }
    });
  }

  async function initialize() {
    applyTheme();
    await MangaStore.init();
    state.books = await MangaStore.list();
    await seedDemos();
    renderLibrary();
    setupSettings();
    bindEvents();
    document.documentElement.dataset.ready = 'true';
    if (MangaStore.warning) toast(MangaStore.warning, true, 12000);
  }
  initialize().catch(error => {
    destroyed = true;
    report(error);
    $('empty-state').hidden = false;
    $('empty-title').textContent = '书库暂时无法打开';
    $('empty-description').textContent = '请刷新页面重试，或使用新版 Edge / Chrome 并允许本地存储。';
  });
})();

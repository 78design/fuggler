class FugglerCatalog {
  constructor() {
    this.api = new TeableAPI(window.FUGGLER_CONFIG);
    this.records = [];
    this.allRecords = [];
    this.filteredRecords = [];
    this.currentSkip = 0;
    this.hasMore = true;
    this.isLoading = false;
    this.activeFilters = {
      series: null,
      style: null,
      status: null
    };
    this.searchQuery = '';
    this.seriesList = [];
    this.styleList = [];
    this.statusList = [];
    this.styleSeriesMap = {};

    this.init();
  }

  async init() {
    this.bindEvents();
    await this.loadAllRecords();
    this.extractFilters();
    this.renderFilterTags();
    this.applyFilters();
  }

  bindEvents() {
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        clearTimeout(this.searchTimeout);
        this.searchTimeout = setTimeout(() => {
          this.searchQuery = e.target.value.trim();
          this.applyFilters();
        }, 300);
      });
    }

    const loadMoreBtn = document.getElementById('loadMoreBtn');
    if (loadMoreBtn) {
      loadMoreBtn.addEventListener('click', () => this.loadMore());
    }

    const modalOverlay = document.getElementById('modalOverlay');
    if (modalOverlay) {
      modalOverlay.addEventListener('click', (e) => {
        if (e.target === modalOverlay) {
          this.closeModal();
        }
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.closeModal();
      }
    });
  }

  async loadAllRecords() {
    this.showLoading(true);
    try {
      this.allRecords = await this.api.getAllRecords();
      this.updateStats();
    } catch (error) {
      console.error('Failed to load records:', error);
      this.showError('加载数据失败，请刷新页面重试');
    } finally {
      this.showLoading(false);
    }
  }

  extractFilters() {
    this.seriesList = this.api.extractSeries(this.allRecords);
    this.styleList = this.api.extractStyles(this.allRecords);
    this.statusList = this.api.extractStatuses(this.allRecords);
    this.buildStyleSeriesMap();
  }

  buildStyleSeriesMap() {
    const map = {};
    this.allRecords.forEach(r => {
      const style = r.fields?.['款式'];
      const series = r.fields?.['系列'];
      if (!style) return;
      if (!map[style]) map[style] = new Set();
      if (series) map[style].add(series);
    });
    this.styleSeriesMap = {};
    Object.keys(map).forEach(style => {
      this.styleSeriesMap[style] = Array.from(map[style]).sort();
    });
  }

  getAvailableSeries() {
    if (this.activeFilters.style && this.styleSeriesMap[this.activeFilters.style]) {
      return this.styleSeriesMap[this.activeFilters.style];
    }
    return this.seriesList;
  }

  renderFilterTags() {
    const styleContainer = document.getElementById('styleFilters');
    const seriesContainer = document.getElementById('seriesFilters');
    const statusContainer = document.getElementById('statusFilters');

    if (styleContainer) {
      let html = this.renderTag('全部款式', null, 'style');
      this.styleList.forEach(s => {
        const count = this.styleSeriesMap[s] ? this.styleSeriesMap[s].length : 0;
        html += this.renderTag(`${s}`, s, 'style');
      });
      styleContainer.innerHTML = html;
    }

    if (seriesContainer) {
      const availableSeries = this.getAvailableSeries();
      let html = this.renderTag('全部系列', null, 'series');
      availableSeries.forEach(s => {
        html += this.renderTag(s, s, 'series');
      });
      seriesContainer.innerHTML = html;

      const seriesRow = document.getElementById('seriesFilterRow');
      if (seriesRow) {
        if (this.activeFilters.style) {
          seriesRow.classList.add('active');
        } else {
          seriesRow.classList.remove('active');
        }
      }
    }

    if (statusContainer) {
      let html = this.renderTag('全部状态', null, 'status');
      this.statusList.forEach(s => {
        html += this.renderTag(s, s, 'status');
      });
      statusContainer.innerHTML = html;
    }

    document.querySelectorAll('.filter-tag').forEach(tag => {
      tag.addEventListener('click', (e) => {
        const filterType = e.target.dataset.filterType;
        const value = e.target.dataset.value === 'null' ? null : e.target.dataset.value;
        this.setFilter(filterType, value);
      });
    });
  }

  renderTag(label, value, filterType) {
    const isActive = this.activeFilters[filterType] === value;
    return `<span class="filter-tag ${isActive ? 'active' : ''}" data-filter-type="${filterType}" data-value="${value}">${label}</span>`;
  }

  setFilter(type, value) {
    if (type === 'style') {
      this.activeFilters.style = value;
      this.activeFilters.series = null;
    } else {
      this.activeFilters[type] = value;
    }
    this.renderFilterTags();
    this.applyFilters();
  }

  applyFilters() {
    this.filteredRecords = this.allRecords.filter(record => {
      const fields = record.fields || {};

      if (this.activeFilters.series && fields['系列'] !== this.activeFilters.series) {
        return false;
      }
      if (this.activeFilters.style && fields['款式'] !== this.activeFilters.style) {
        return false;
      }
      if (this.activeFilters.status && fields['货品状态'] !== this.activeFilters.status) {
        return false;
      }

      if (this.searchQuery) {
        const query = this.searchQuery.toLowerCase();
        const searchable = [
          fields['产品编码'],
          fields['品名'],
          fields['货号'],
          fields['系列'],
          fields['款式']
        ].filter(Boolean).join(' ').toLowerCase();
        if (!searchable.includes(query)) {
          return false;
        }
      }

      return true;
    });

    this.currentSkip = 0;
    this.hasMore = this.filteredRecords.length > window.FUGGLER_CONFIG.PAGE_SIZE;
    this.records = this.filteredRecords.slice(0, window.FUGGLER_CONFIG.PAGE_SIZE);
    this.renderProducts();
    this.updateProductCount();
  }

  loadMore() {
    if (this.isLoading || !this.hasMore) return;

    const nextSkip = this.currentSkip + window.FUGGLER_CONFIG.PAGE_SIZE;
    const nextRecords = this.filteredRecords.slice(nextSkip, nextSkip + window.FUGGLER_CONFIG.PAGE_SIZE);

    if (nextRecords.length === 0) {
      this.hasMore = false;
      this.updateLoadMoreBtn();
      return;
    }

    this.records = [...this.records, ...nextRecords];
    this.currentSkip = nextSkip;
    this.hasMore = this.records.length < this.filteredRecords.length;
    this.renderProducts(true);
    this.updateLoadMoreBtn();
  }

  renderProducts(append = false) {
    const grid = document.getElementById('productGrid');
    if (!grid) return;

    if (!append) {
      grid.innerHTML = '';
    }

    if (this.filteredRecords.length === 0) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column: 1/-1;">
          <div class="empty-icon">🔍</div>
          <div class="empty-title">没有找到相关产品</div>
          <div class="empty-desc">试试其他关键词或筛选条件</div>
        </div>
      `;
      return;
    }

    const startIndex = append ? this.records.length - window.FUGGLER_CONFIG.PAGE_SIZE : 0;
    const recordsToRender = this.records.slice(startIndex);

    recordsToRender.forEach(record => {
      grid.innerHTML += this.renderProductCard(record);
    });

    grid.querySelectorAll('.product-card').forEach(card => {
      card.addEventListener('click', (e) => {
        const recordId = e.currentTarget.dataset.recordId;
        this.openModal(recordId);
      });
    });
  }

  renderProductCard(record) {
    const fields = record.fields || {};
    const imageUrl = this.api.getRecordImage(record, 'sm');
    const status = fields['货品状态'] || '未知';
    const statusClass = this.getStatusClass(status);
    const statusText = this.getStatusText(status);

    return `
      <div class="product-card" data-record-id="${record.id}">
        <div class="product-image-wrap">
          ${imageUrl
            ? `<img src="${imageUrl}" alt="${fields['品名'] || ''}" loading="lazy" onerror="this.parentElement.innerHTML='<div class=\\'product-placeholder\\'>👹</div>'">`
            : '<div class="product-placeholder">👹</div>'
          }
          <span class="product-status ${statusClass}">${statusText}</span>
        </div>
        <div class="product-info">
          <div class="product-name">${fields['品名'] || fields['产品编码'] || '未知产品'}</div>
          <div class="product-meta">
            <span class="product-series">${fields['系列'] || '未分类'}</span>
            <span class="product-style">${fields['款式'] || ''}</span>
          </div>
          ${fields['零售价'] ? `<div class="product-price">¥${fields['零售价']}</div>` : ''}
          ${fields['货号'] ? `<div class="product-sku">${fields['货号']}</div>` : ''}
        </div>
      </div>
    `;
  }

  getStatusClass(status) {
    switch (status) {
      case '正常': return 'status-normal';
      case '绝版': return 'status-discontinued';
      default: return 'status-unknown';
    }
  }

  getStatusText(status) {
    switch (status) {
      case '正常': return '在售';
      case '绝版': return '已绝版';
      default: return '未知';
    }
  }

  updateStats() {
    const totalEl = document.getElementById('totalCount');
    const seriesEl = document.getElementById('seriesCount');
    const discontinuedEl = document.getElementById('discontinuedCount');

    if (totalEl) totalEl.textContent = this.allRecords.length;
    if (seriesEl) seriesEl.textContent = this.seriesList.length || new Set(this.allRecords.map(r => r.fields?.['系列']).filter(Boolean)).size;
    
    const discontinuedCount = this.allRecords.filter(r => r.fields?.['货品状态'] === '绝版').length;
    if (discontinuedEl) discontinuedEl.textContent = discontinuedCount;
  }

  updateProductCount() {
    const countEl = document.getElementById('productCount');
    if (countEl) {
      countEl.textContent = `共 ${this.filteredRecords.length} 款`;
    }
  }

  updateLoadMoreBtn() {
    const btn = document.getElementById('loadMoreBtn');
    if (!btn) return;

    if (!this.hasMore && this.records.length > 0 && this.records.length >= this.filteredRecords.length) {
      btn.textContent = '已加载全部';
      btn.disabled = true;
    } else {
      btn.textContent = '加载更多';
      btn.disabled = false;
    }

    btn.style.display = this.filteredRecords.length === 0 ? 'none' : 'inline-block';
  }

  showLoading(show) {
    const loadingEl = document.getElementById('loading');
    const gridEl = document.getElementById('productGrid');
    if (!loadingEl || !gridEl) return;

    loadingEl.style.display = show ? 'flex' : 'none';
    gridEl.style.display = show ? 'none' : 'grid';
  }

  showError(message) {
    const grid = document.getElementById('productGrid');
    if (grid) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column: 1/-1;">
          <div class="empty-icon">⚠️</div>
          <div class="empty-title">${message}</div>
        </div>
      `;
    }
  }

  openModal(recordId) {
    const record = this.allRecords.find(r => r.id === recordId);
    if (!record) return;

    const fields = record.fields || {};
    const imageUrl = this.api.getRecordImage(record, 'lg');
    const status = fields['货品状态'] || '未知';
    const statusText = this.getStatusText(status);

    const modal = document.getElementById('modalOverlay');
    const modalContent = document.getElementById('modalContent');

    if (!modal || !modalContent) return;

    modalContent.innerHTML = `
      <button class="modal-close" onclick="catalog.closeModal()">×</button>
      <div class="modal-body">
        <div class="modal-image">
          ${imageUrl
            ? `<img src="${imageUrl}" alt="${fields['品名'] || ''}">`
            : '<div class="product-placeholder" style="height:100%">👹</div>'
          }
        </div>
        <div class="modal-details">
          <div class="modal-title">${fields['品名'] || fields['产品编码'] || '未知产品'}</div>
          ${fields['零售价'] ? `<div class="modal-price">¥${fields['零售价']}</div>` : ''}
          <div class="detail-list">
            ${this.renderDetail('货号', fields['货号'])}
            ${this.renderDetail('产品编码', fields['产品编码'])}
            ${this.renderDetail('系列', fields['系列'])}
            ${this.renderDetail('款式', fields['款式'])}
            ${this.renderDetail('货品状态', statusText)}
            ${this.renderDetail('记录ID', record.id)}
          </div>
        </div>
      </div>
    `;

    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  renderDetail(label, value) {
    if (!value) return '';
    return `
      <div class="detail-item">
        <span class="detail-label">${label}</span>
        <span class="detail-value">${value}</span>
      </div>
    `;
  }

  closeModal() {
    const modal = document.getElementById('modalOverlay');
    if (modal) {
      modal.classList.remove('active');
      document.body.style.overflow = '';
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.catalog = new FugglerCatalog();
});

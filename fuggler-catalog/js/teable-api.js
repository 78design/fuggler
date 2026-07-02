class TeableAPI {
  constructor(config) {
    this.baseUrl = config.TEABLE_API_BASE;
    this.token = config.TEABLE_TOKEN;
    this.tableId = config.TABLE_ID;
    this.viewId = config.VIEW_ID;
    this.pageSize = config.PAGE_SIZE;
  }

  async fetchRecords({ skip = 0, take = 24, filter = null, search = null, orderBy = null } = {}) {
    const params = new URLSearchParams();
    params.set('skip', skip);
    params.set('take', take);
    if (this.viewId) params.set('viewId', this.viewId);
    if (filter) params.set('filter', JSON.stringify(filter));
    if (search) params.set('search', JSON.stringify([search]));
    if (orderBy) params.set('orderBy', JSON.stringify(orderBy));

    const url = `${this.baseUrl}/table/${this.tableId}/record?${params.toString()}`;
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${this.token}`,
        'Content-Type': 'application/json'
      }
    });

    if (!response.ok) {
      throw new Error(`API Error: ${response.status}`);
    }

    return await response.json();
  }

  async getAllRecords() {
    const allRecords = [];
    let skip = 0;
    const batchSize = 200;

    while (true) {
      const data = await this.fetchRecords({ skip, take: batchSize });
      const records = data.records || [];
      allRecords.push(...records);

      if (records.length < batchSize) break;
      skip += batchSize;
    }

    return allRecords;
  }

  getRecordImage(record, size = 'lg') {
    const images = record.fields?.['产品图片'];
    if (!images || !Array.isArray(images) || images.length === 0) {
      return null;
    }
    const img = images[0];
    if (size === 'sm') return img.smThumbnailUrl || img.presignedUrl;
    return img.lgThumbnailUrl || img.presignedUrl;
  }

  extractSeries(records) {
    const seriesSet = new Set();
    records.forEach(r => {
      const s = r.fields?.['系列'];
      if (s) seriesSet.add(s);
    });
    return Array.from(seriesSet).sort();
  }

  extractStyles(records) {
    const styleSet = new Set();
    records.forEach(r => {
      const s = r.fields?.['款式'];
      if (s) styleSet.add(s);
    });
    return Array.from(styleSet).sort();
  }

  extractStatuses(records) {
    const statusSet = new Set();
    records.forEach(r => {
      const s = r.fields?.['货品状态'];
      if (s) statusSet.add(s);
    });
    return Array.from(statusSet).sort();
  }
}

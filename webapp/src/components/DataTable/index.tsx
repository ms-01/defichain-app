import React, { useEffect, useMemo, useState } from 'react';
import { Badge, Button, Card, CardBody, Input, Table } from 'reactstrap';
import {
  MdArrowDownward,
  MdArrowUpward,
  MdClear,
  MdExpandLess,
  MdExpandMore,
  MdFilterList,
  MdUnfoldMore,
} from 'react-icons/md';
import { I18n } from '../../utils/i18n';
import Loader from '../Loader';
import PaginationComponent from '../Pagination';
import {
  ColumnFilterOption,
  ColumnFilterValue,
  DataTableColumn,
  DataTableProps,
  NumberRangeFilterValue,
  SortState,
} from './types';
import styles from './DataTable.module.scss';

export * from './types';

const DEFAULT_PAGE_SIZES = [10, 25, 50, 100];

const isRangeValue = (v: ColumnFilterValue | undefined): v is NumberRangeFilterValue =>
  Boolean(v && typeof v === 'object');

const hasActiveFilterValue = (v: ColumnFilterValue | undefined): boolean => {
  if (!v) return false;
  if (typeof v === 'string') return v.trim().length > 0;
  return Boolean(v.min?.trim() || v.max?.trim());
};

const getAlignClass = (align?: 'left' | 'center' | 'right'): string => {
  if (align === 'right') return styles.alignRight;
  if (align === 'center') return styles.alignCenter;
  return '';
};

function DataTable<T>({
  data,
  columns,
  rowKey,
  defaultSort = null,
  defaultPageSize = 25,
  pageSizeOptions = DEFAULT_PAGE_SIZES,
  isLoading = false,
  emptyMessage,
  emptyAction,
  footerNote,
  locale = 'en',
  showColumnFilters = false,
  searchableText,
  searchPlaceholder,
  renderExpandedRow,
  testIdPrefix = 'datatable',
  serverPagination,
}: DataTableProps<T>) {
  const [sortState, setSortState] = useState<SortState | null>(defaultSort);
  const [filters, setFilters] = useState<Record<string, ColumnFilterValue>>({});
  const [quickSearch, setQuickSearch] = useState<string>('');
  const [filtersVisible, setFiltersVisible] = useState<boolean>(showColumnFilters);
  const [pageSize, setPageSize] = useState<number>(defaultPageSize);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});

  const hasAnyFilterableColumn = useMemo(
    () => columns.some((c) => Boolean(c.filterType)),
    [columns]
  );

  const activeFilterCount = useMemo(
    () => Object.values(filters).filter(hasActiveFilterValue).length,
    [filters]
  );

  const derivedSelectOptions = useMemo(() => {
    const map: Record<string, ColumnFilterOption[]> = {};
    for (const col of columns) {
      if (col.filterType !== 'select') continue;
      if (col.filterOptions && col.filterOptions.length > 0) {
        map[col.key] = col.filterOptions;
      } else {
        const uniq = new Set<string>();
        for (const row of data) {
          const val = col.filterValue
            ? String(col.filterValue(row) ?? '').trim()
            : '';
          if (val) uniq.add(val);
        }
        map[col.key] = Array.from(uniq)
          .sort()
          .map((v) => ({ value: v, label: v }));
      }
    }
    return map;
  }, [columns, data]);

  const filteredData = useMemo(() => {
    const quick = quickSearch.trim().toLowerCase();
    if (activeFilterCount === 0 && !quick) return data;
    return data.filter((row) => {
      if (quick && searchableText) {
        if (!searchableText(row).toLowerCase().includes(quick)) {
          return false;
        }
      }
      for (const col of columns) {
        if (!col.filterType) continue;
        const fv = filters[col.key];
        if (!hasActiveFilterValue(fv)) continue;
        const raw = col.filterValue ? col.filterValue(row) : '';

        if (col.filterType === 'text' && typeof fv === 'string') {
          const q = fv.trim().toLowerCase();
          if (!String(raw ?? '').toLowerCase().includes(q)) {
            return false;
          }
        } else if (col.filterType === 'select' && typeof fv === 'string') {
          if (String(raw ?? '') !== fv) {
            return false;
          }
        } else if (col.filterType === 'numberRange' && isRangeValue(fv)) {
          const num = Number(raw);
          if (!Number.isFinite(num)) return false;
          if (fv.min !== undefined && fv.min.trim() !== '') {
            const minVal = Number(fv.min);
            if (Number.isFinite(minVal) && num < minVal) return false;
          }
          if (fv.max !== undefined && fv.max.trim() !== '') {
            const maxVal = Number(fv.max);
            if (Number.isFinite(maxVal) && num > maxVal) return false;
          }
        }
      }
      return true;
    });
  }, [data, columns, filters, activeFilterCount, quickSearch, searchableText]);

  const sortedData = useMemo(() => {
    if (!sortState) return filteredData;
    const col = columns.find((c) => c.key === sortState.key);
    if (!col || !col.sortable) return filteredData;

    const dir = sortState.direction === 'asc' ? 1 : -1;
    return [...filteredData].sort((a, b) => {
      const va = col.sortValue ? col.sortValue(a) : col.filterValue ? col.filterValue(a) : '';
      const vb = col.sortValue ? col.sortValue(b) : col.filterValue ? col.filterValue(b) : '';
      if (typeof va === 'number' && typeof vb === 'number') {
        const na = Number.isFinite(va) ? va : -Infinity;
        const nb = Number.isFinite(vb) ? vb : -Infinity;
        return (na - nb) * dir;
      }
      return String(va).localeCompare(String(vb), undefined, { numeric: true }) * dir;
    });
  }, [filteredData, columns, sortState]);

  useEffect(() => {
    setCurrentPage(1);
  }, [filters, quickSearch, sortState, pageSize, data.length]);

  const isServerPaginated = Boolean(serverPagination);
  const activePageSize = serverPagination ? serverPagination.pageSize : pageSize;
  const totalRows = serverPagination
    ? serverPagination.totalRows
    : sortedData.length;
  const pagesCount = Math.max(1, Math.ceil(totalRows / activePageSize));
  const safePage = serverPagination
    ? Math.max(1, Math.min(serverPagination.currentPage, pagesCount))
    : Math.min(currentPage, pagesCount);
  const startIndex = (safePage - 1) * activePageSize;
  const pagedRows = useMemo(
    () =>
      isServerPaginated
        ? sortedData
        : sortedData.slice(startIndex, startIndex + activePageSize),
    [isServerPaginated, sortedData, startIndex, activePageSize]
  );

  const handleToggleSort = (col: DataTableColumn<T>) => {
    if (!col.sortable) return;
    setSortState((prev) => {
      if (!prev || prev.key !== col.key) {
        return { key: col.key, direction: 'desc' };
      }
      if (prev.direction === 'desc') {
        return { key: col.key, direction: 'asc' };
      }
      return null;
    });
  };

  const handleTextOrSelectFilter = (key: string, value: string) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const handleRangeFilter = (
    key: string,
    bound: 'min' | 'max',
    value: string
  ) => {
    setFilters((prev) => {
      const existing = isRangeValue(prev[key]) ? prev[key] : {};
      return { ...prev, [key]: { ...existing, [bound]: value } };
    });
  };

  const handleResetFilters = () => {
    setFilters({});
    setQuickSearch('');
  };

  const hasAnyActiveFilter =
    activeFilterCount > 0 || quickSearch.trim().length > 0;

  const toggleExpand = (key: string) => {
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const localeTag = locale === 'de' ? 'de-DE' : 'en-US';
  const fromRow = totalRows === 0 ? 0 : startIndex + 1;
  const toRow = Math.min(startIndex + activePageSize, totalRows);
  const colSpanTotal = columns.length + (renderExpandedRow ? 1 : 0);

  if (isLoading && data.length === 0) {
    return (
      <Card className={styles.tableCard}>
        <CardBody className={styles.loadingState}>
          <Loader size={32} borderSize={3} color='#ff00af' />
        </CardBody>
      </Card>
    );
  }

  return (
    <Card className={styles.tableCard} data-testid={testIdPrefix}>
      {(hasAnyFilterableColumn || searchableText) && (
        <div className={styles.toolbar}>
          <div className={styles.toolbarGroup}>
            {searchableText && (
              <Input
                bsSize='sm'
                type='search'
                className={styles.quickSearch}
                placeholder={
                  searchPlaceholder ||
                  I18n.t('components.dataTable.filterPlaceholder')
                }
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                data-testid={`${testIdPrefix}-quick-search`}
              />
            )}
            {hasAnyFilterableColumn && (
              <Button
                size='sm'
                color={
                  filtersVisible || activeFilterCount > 0
                    ? 'primary'
                    : 'outline-secondary'
                }
                outline={!filtersVisible && activeFilterCount === 0}
                onClick={() => setFiltersVisible((v) => !v)}
                className={`${styles.filterToggleBtn} d-inline-flex align-items-center gap-1`}
                data-testid={`${testIdPrefix}-toggle-filters`}
              >
                <MdFilterList size={15} />
                <span>{I18n.t('components.dataTable.columnFilters')}</span>
                {activeFilterCount > 0 && (
                  <Badge color='light' className='text-dark ms-1'>
                    {activeFilterCount}
                  </Badge>
                )}
              </Button>
            )}
            {hasAnyActiveFilter && (
              <Button
                size='sm'
                color='link'
                onClick={handleResetFilters}
                className='d-inline-flex align-items-center gap-1 p-0 ms-1'
                data-testid={`${testIdPrefix}-reset-filters`}
              >
                <MdClear size={15} />
                <span>{I18n.t('components.dataTable.resetFilters')}</span>
              </Button>
            )}
          </div>
          <div className='small text-muted' data-testid={`${testIdPrefix}-count`}>
            {`${totalRows.toLocaleString(localeTag)} ${I18n.t(
              'components.dataTable.rows'
            )}`}
          </div>
        </div>
      )}

      <div className={styles.tableWrapper}>
        <Table hover className={styles.table}>
          <thead>
            <tr>
              {renderExpandedRow && <th style={{ width: '32px' }} />}
              {columns.map((col) => {
                const isSorted = sortState?.key === col.key;
                const alignCls = getAlignClass(col.align);
                return (
                  <th
                    key={col.key}
                    style={col.width ? { width: col.width } : undefined}
                    className={`${alignCls} ${
                      col.sortable ? styles.sortableHeader : ''
                    } ${col.headerClassName || ''}`}
                    onClick={() => handleToggleSort(col)}
                    data-testid={`${testIdPrefix}-th-${col.key}`}
                  >
                    <span className={styles.headerInner}>
                      <span>{col.header}</span>
                      {col.sortable &&
                        (isSorted ? (
                          sortState?.direction === 'asc' ? (
                            <MdArrowUpward
                              size={14}
                              className={styles.sortIconActive}
                            />
                          ) : (
                            <MdArrowDownward
                              size={14}
                              className={styles.sortIconActive}
                            />
                          )
                        ) : (
                          <MdUnfoldMore size={14} className={styles.sortIcon} />
                        ))}
                    </span>
                  </th>
                );
              })}
            </tr>

            {hasAnyFilterableColumn && filtersVisible && (
              <tr
                className={styles.filterRow}
                data-testid={`${testIdPrefix}-filter-row`}
              >
                {renderExpandedRow && <th />}
                {columns.map((col) => {
                  const fv = filters[col.key];
                  if (!col.filterType) {
                    return <th key={`filter-${col.key}`} />;
                  }
                  if (col.filterType === 'text') {
                    return (
                      <th key={`filter-${col.key}`}>
                        <Input
                          bsSize='sm'
                          type='search'
                          className={styles.filterInput}
                          placeholder={
                            col.filterPlaceholder ||
                            I18n.t('components.dataTable.filterPlaceholder')
                          }
                          value={typeof fv === 'string' ? fv : ''}
                          onChange={(e) =>
                            handleTextOrSelectFilter(col.key, e.target.value)
                          }
                          data-testid={`${testIdPrefix}-filter-${col.key}`}
                        />
                      </th>
                    );
                  }
                  if (col.filterType === 'select') {
                    const opts = derivedSelectOptions[col.key] || [];
                    return (
                      <th key={`filter-${col.key}`}>
                        <Input
                          bsSize='sm'
                          type='select'
                          className={styles.filterInput}
                          value={typeof fv === 'string' ? fv : ''}
                          onChange={(e) =>
                            handleTextOrSelectFilter(col.key, e.target.value)
                          }
                          data-testid={`${testIdPrefix}-filter-${col.key}`}
                        >
                          <option value=''>
                            {I18n.t('components.dataTable.allOption')}
                          </option>
                          {opts.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </Input>
                      </th>
                    );
                  }
                  const rangeVal = isRangeValue(fv) ? fv : {};
                  return (
                    <th
                      key={`filter-${col.key}`}
                      className={getAlignClass(col.align)}
                    >
                      <div className={styles.rangeGroup}>
                        <Input
                          bsSize='sm'
                          type='number'
                          step='any'
                          className={styles.rangeInput}
                          placeholder={I18n.t('components.dataTable.min')}
                          value={rangeVal.min || ''}
                          onChange={(e) =>
                            handleRangeFilter(col.key, 'min', e.target.value)
                          }
                          data-testid={`${testIdPrefix}-filter-${col.key}-min`}
                        />
                        <Input
                          bsSize='sm'
                          type='number'
                          step='any'
                          className={styles.rangeInput}
                          placeholder={I18n.t('components.dataTable.max')}
                          value={rangeVal.max || ''}
                          onChange={(e) =>
                            handleRangeFilter(col.key, 'max', e.target.value)
                          }
                          data-testid={`${testIdPrefix}-filter-${col.key}-max`}
                        />
                      </div>
                    </th>
                  );
                })}
              </tr>
            )}
          </thead>

          <tbody>
            {pagedRows.length === 0 ? (
              <tr>
                <td colSpan={colSpanTotal} className='text-center py-5'>
                  <div
                    className='text-muted mb-2'
                    data-testid={`${testIdPrefix}-empty`}
                  >
                    {emptyMessage || I18n.t('components.dataTable.empty')}
                  </div>
                  {hasAnyActiveFilter ? (
                    <Button
                      size='sm'
                      color='outline-primary'
                      onClick={handleResetFilters}
                    >
                      {I18n.t('components.dataTable.resetFilters')}
                    </Button>
                  ) : (
                    emptyAction || null
                  )}
                </td>
              </tr>
            ) : (
              pagedRows.map((row) => {
                const key = rowKey(row);
                const isExpanded = Boolean(expandedKeys[key]);
                return (
                  <React.Fragment key={key}>
                    <tr data-testid={`${testIdPrefix}-row-${key}`}>
                      {renderExpandedRow && (
                        <td>
                          <button
                            type='button'
                            className={styles.expandBtn}
                            onClick={() => toggleExpand(key)}
                            aria-label='Toggle details'
                            data-testid={`${testIdPrefix}-expand-${key}`}
                          >
                            {isExpanded ? (
                              <MdExpandLess size={18} />
                            ) : (
                              <MdExpandMore size={18} />
                            )}
                          </button>
                        </td>
                      )}
                      {columns.map((col) => (
                        <td
                          key={col.key}
                          className={`${getAlignClass(col.align)} ${
                            col.className || ''
                          }`}
                        >
                          {col.render(row)}
                        </td>
                      ))}
                    </tr>
                    {renderExpandedRow && isExpanded && (
                      <tr className={styles.expandedRow}>
                        <td colSpan={colSpanTotal}>{renderExpandedRow(row)}</td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </Table>
      </div>

      <div className={styles.footer} data-testid={`${testIdPrefix}-footer`}>
        <div className={styles.footerLeft}>
          <span>
            {serverPagination?.rangeLabel ??
              I18n.t('components.dataTable.showing', {
                from: fromRow.toLocaleString(localeTag),
                to: toRow.toLocaleString(localeTag),
                total: totalRows.toLocaleString(localeTag),
              })}
          </span>
          {footerNote && <span>{footerNote}</span>}
          {(!isServerPaginated || serverPagination?.onPageSizeChange) && (
            <span className='d-inline-flex align-items-center gap-1'>
              <span>{I18n.t('components.dataTable.perPage')}</span>
              <Input
                bsSize='sm'
                type='select'
                className={styles.pageSizeSelect}
                value={activePageSize}
                onChange={(e) => {
                  const nextSize = Number(e.target.value);
                  if (serverPagination?.onPageSizeChange) {
                    serverPagination.onPageSizeChange(nextSize);
                  } else {
                    setPageSize(nextSize);
                  }
                }}
                data-testid={`${testIdPrefix}-page-size`}
              >
                {pageSizeOptions.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </Input>
            </span>
          )}
        </div>

        {pagesCount > 1 && (
          <div className={styles.paginationWrap}>
            <PaginationComponent
              currentPage={safePage}
              pagesCount={pagesCount}
              handlePageClick={(next) => {
                const clamped = Math.max(1, Math.min(pagesCount, next));
                if (serverPagination) {
                  serverPagination.onPageChange(clamped);
                } else {
                  setCurrentPage(clamped);
                }
              }}
            />
          </div>
        )}
      </div>
    </Card>
  );
}

export default DataTable;

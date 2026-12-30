import React from 'react';

export type ColumnFilterType = 'text' | 'select' | 'numberRange';

export type SortDirection = 'asc' | 'desc';

export interface SortState {
  key: string;
  direction: SortDirection;
}

export interface ColumnFilterOption {
  value: string;
  label: string;
}

export interface NumberRangeFilterValue {
  min?: string;
  max?: string;
}

export type ColumnFilterValue = string | NumberRangeFilterValue;

export interface DataTableColumn<T> {
  key: string;
  header: React.ReactNode;
  render: (row: T) => React.ReactNode;
  align?: 'left' | 'center' | 'right';
  width?: string;
  className?: string;
  headerClassName?: string;
  sortable?: boolean;
  sortValue?: (row: T) => string | number;
  filterType?: ColumnFilterType;
  filterPlaceholder?: string;
  filterOptions?: ColumnFilterOption[];
  filterValue?: (row: T) => string | number;
}

export interface ServerPaginationConfig {
  totalRows: number;
  currentPage: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  rangeLabel?: string;
}

export interface DataTableProps<T> {
  data: T[];
  columns: DataTableColumn<T>[];
  rowKey: (row: T) => string;
  defaultSort?: SortState | null;
  defaultPageSize?: number;
  pageSizeOptions?: number[];
  isLoading?: boolean;
  emptyMessage?: React.ReactNode;
  emptyAction?: React.ReactNode;
  footerNote?: React.ReactNode;
  locale?: string;
  showColumnFilters?: boolean;
  searchableText?: (row: T) => string;
  searchPlaceholder?: string;
  renderExpandedRow?: (row: T) => React.ReactNode;
  testIdPrefix?: string;
  serverPagination?: ServerPaginationConfig;
}

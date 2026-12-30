import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  i18nReducer,
  loadTranslations,
  setLocale,
  syncTranslationWithStore,
} from '../../../utils/i18n';
import en from '../../../translations/languages/en.json';
import de from '../../../translations/languages/de.json';
import DataTable, { DataTableColumn } from '../index';

interface RowItem {
  id: string;
  name: string;
  category: string;
  value: number;
}

const sampleRows: RowItem[] = [
  { id: '1', name: 'Alpha', category: 'A', value: 100 },
  { id: '2', name: 'Beta', category: 'B', value: 500 },
  { id: '3', name: 'Gamma', category: 'A', value: 250 },
];

const columns: DataTableColumn<RowItem>[] = [
  {
    key: 'name',
    header: 'Name',
    sortable: true,
    sortValue: (r) => r.name,
    filterType: 'text',
    filterValue: (r) => r.name,
    render: (r) => r.name,
  },
  {
    key: 'category',
    header: 'Category',
    sortable: true,
    sortValue: (r) => r.category,
    filterType: 'select',
    filterValue: (r) => r.category,
    render: (r) => r.category,
  },
  {
    key: 'value',
    header: 'Value',
    align: 'right',
    sortable: true,
    sortValue: (r) => r.value,
    filterType: 'numberRange',
    filterValue: (r) => r.value,
    render: (r) => String(r.value),
  },
];

const renderTable = (
  props: Partial<React.ComponentProps<typeof DataTable<RowItem>>> = {},
  locale = 'en'
) => {
  const store = configureStore({
    reducer: { i18n: i18nReducer },
  });
  syncTranslationWithStore(store);
  store.dispatch(loadTranslations({ en, de }));
  store.dispatch(setLocale(locale));
  return render(
    <Provider store={store}>
      <DataTable<RowItem>
        data={sampleRows}
        columns={columns}
        rowKey={(r) => r.id}
        testIdPrefix='test-dt'
        locale={locale}
        {...props}
      />
    </Provider>
  );
};

describe('DataTable standard component', () => {
  beforeEach(() => {
    setLocale('en');
  });

  it('has matching EN and DE translation keys for components.dataTable', () => {
    const enKeys = Object.keys((en.components as any).dataTable).sort();
    const deKeys = Object.keys((de.components as any).dataTable).sort();
    expect(enKeys.length).toBeGreaterThan(5);
    expect(deKeys).toEqual(enKeys);
  });

  it('filters by quick search, text, select, and numberRange and resets cleanly', () => {
    renderTable({
      showColumnFilters: true,
      searchableText: (r) => `${r.name} ${r.category}`,
    });

    expect(screen.getByTestId('test-dt-row-1')).toBeInTheDocument();
    expect(screen.getByTestId('test-dt-row-2')).toBeInTheDocument();
    expect(screen.getByTestId('test-dt-row-3')).toBeInTheDocument();

    // Quick search
    fireEvent.change(screen.getByTestId('test-dt-quick-search'), {
      target: { value: 'gam' },
    });
    expect(screen.queryByTestId('test-dt-row-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('test-dt-row-3')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('test-dt-reset-filters'));

    // Text filter
    fireEvent.change(screen.getByTestId('test-dt-filter-name'), {
      target: { value: 'bet' },
    });
    expect(screen.queryByTestId('test-dt-row-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('test-dt-row-2')).toBeInTheDocument();

    // Reset filters
    fireEvent.click(screen.getByTestId('test-dt-reset-filters'));
    expect(screen.getByTestId('test-dt-row-1')).toBeInTheDocument();

    // Select filter (auto-derived options A, B)
    fireEvent.change(screen.getByTestId('test-dt-filter-category'), {
      target: { value: 'A' },
    });
    expect(screen.getByTestId('test-dt-row-1')).toBeInTheDocument();
    expect(screen.queryByTestId('test-dt-row-2')).not.toBeInTheDocument();
    expect(screen.getByTestId('test-dt-row-3')).toBeInTheDocument();

    // Number range min + max combined
    fireEvent.change(screen.getByTestId('test-dt-filter-value-min'), {
      target: { value: '200' },
    });
    expect(screen.queryByTestId('test-dt-row-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('test-dt-row-3')).toBeInTheDocument();

    fireEvent.change(screen.getByTestId('test-dt-filter-value-max'), {
      target: { value: '240' },
    });
    expect(screen.getByTestId('test-dt-empty')).toBeInTheDocument();
  });

  it('sorts columns descending then ascending on header clicks', () => {
    renderTable();

    // Click Value header -> desc (500, 250, 100)
    fireEvent.click(screen.getByTestId('test-dt-th-value'));
    let rows = screen.getAllByTestId(/^test-dt-row-/);
    expect(rows.map((r) => r.getAttribute('data-testid'))).toEqual([
      'test-dt-row-2',
      'test-dt-row-3',
      'test-dt-row-1',
    ]);

    // Click again -> asc (100, 250, 500)
    fireEvent.click(screen.getByTestId('test-dt-th-value'));
    rows = screen.getAllByTestId(/^test-dt-row-/);
    expect(rows.map((r) => r.getAttribute('data-testid'))).toEqual([
      'test-dt-row-1',
      'test-dt-row-3',
      'test-dt-row-2',
    ]);
  });

  it('paginates rows, changes page size, toggles filter row, and expands detail rows', () => {
    const manyRows: RowItem[] = Array.from({ length: 15 }, (_, idx) => ({
      id: `r${idx + 1}`,
      name: `Item ${idx + 1}`,
      category: idx % 2 === 0 ? 'A' : 'B',
      value: (idx + 1) * 10,
    }));

    renderTable({
      data: manyRows,
      defaultPageSize: 10,
      renderExpandedRow: (r) => <div data-testid={`detail-${r.id}`}>{r.name}</div>,
    });

    expect(screen.getByTestId('test-dt-row-r1')).toBeInTheDocument();
    expect(screen.queryByTestId('test-dt-row-r11')).not.toBeInTheDocument();

    // Expand row detail
    fireEvent.click(screen.getByTestId('test-dt-expand-r1'));
    expect(screen.getByTestId('detail-r1')).toBeInTheDocument();

    // Toggle filter row visibility (collapsed by default)
    expect(screen.queryByTestId('test-dt-filter-row')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('test-dt-toggle-filters'));
    expect(screen.getByTestId('test-dt-filter-row')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('test-dt-toggle-filters'));
    expect(screen.queryByTestId('test-dt-filter-row')).not.toBeInTheDocument();

    // Change page size to 25 -> row 15 appears
    fireEvent.change(screen.getByTestId('test-dt-page-size'), {
      target: { value: '25' },
    });
    expect(screen.getByTestId('test-dt-row-r15')).toBeInTheDocument();
  });

  it('supports serverPagination mode with custom rangeLabel and page/size callbacks', () => {
    const onPageChange = vi.fn();
    const onPageSizeChange = vi.fn();

    renderTable({
      data: sampleRows,
      pageSizeOptions: [10, 25, 50],
      serverPagination: {
        totalRows: 6564034,
        currentPage: 1,
        pageSize: 10,
        onPageChange,
        onPageSizeChange,
        rangeLabel: '6,564,025 – 6,564,034 of 6,564,034 blocks',
      },
    });

    expect(screen.getByTestId('test-dt-footer')).toHaveTextContent(
      '6,564,025 – 6,564,034 of 6,564,034 blocks'
    );
    fireEvent.change(screen.getByTestId('test-dt-page-size'), {
      target: { value: '25' },
    });
    expect(onPageSizeChange).toHaveBeenCalledWith(25);
  });
});

import React from 'react';
import { Pagination, PaginationItem, PaginationLink } from 'reactstrap';
import {
  MdFirstPage,
  MdChevronLeft,
  MdChevronRight,
  MdLastPage,
} from 'react-icons/md';
import { fetchPageNumbers } from '../../utils/utility';
import { I18n } from '../../utils/i18n';
import styles from './Pagination.module.scss';

interface IPaginationComponentProps {
  currentPage: number;
  pagesCount: number;
  label?: string;
  handlePageClick: (index: number) => void;
  showNextOnly?: boolean;
  disableNext?: boolean;
}

const PaginationComponent: React.FunctionComponent<IPaginationComponentProps> = (
  props: IPaginationComponentProps
) => {
  const paginatedItems = (currentPage: number, pagesCount: number) => {
    return props.showNextOnly ? (
      <PaginationItem key={currentPage} active={true}>
        <PaginationLink onClick={(e) => props.handlePageClick(currentPage)}>
          {currentPage}
        </PaginationLink>
      </PaginationItem>
    ) : (
      fetchPageNumbers(currentPage, pagesCount, 1).map((pageNumber) => (
        <PaginationItem key={pageNumber} active={pageNumber === currentPage}>
          <PaginationLink onClick={(e) => props.handlePageClick(pageNumber)}>
            {pageNumber}
          </PaginationLink>
        </PaginationItem>
      ))
    );
  };

  const disableNextLink = () => {
    if (props.disableNext === undefined) return currentPage >= pagesCount;
    return props.disableNext;
  };

  const { currentPage, pagesCount, label } = props;
  return (
    <div className='d-flex justify-content-between align-items-center mt-3'>
      <div>{label}</div>
      <Pagination className={styles.pagination}>
        {!props.showNextOnly && (
          <PaginationItem disabled={currentPage <= 1}>
            <PaginationLink
              first
              aria-label={I18n.t('components.pagination.first')}
              onClick={(e) => props.handlePageClick(1)}
            >
              <MdFirstPage />
            </PaginationLink>
          </PaginationItem>
        )}
        <PaginationItem disabled={currentPage <= 1}>
          <PaginationLink
            previous
            aria-label={I18n.t('components.pagination.previous')}
            onClick={(e) => props.handlePageClick(currentPage - 1)}
          >
            <MdChevronLeft />
          </PaginationLink>
        </PaginationItem>
        {paginatedItems(currentPage, pagesCount)}
        <PaginationItem disabled={disableNextLink()}>
          <PaginationLink
            next
            aria-label={I18n.t('components.pagination.next')}
            onClick={(e) => props.handlePageClick(currentPage + 1)}
            disabled={props.disableNext}
          >
            <MdChevronRight />
          </PaginationLink>
        </PaginationItem>
        {!props.showNextOnly && (
          <PaginationItem disabled={currentPage >= pagesCount}>
            <PaginationLink
              last
              aria-label={I18n.t('components.pagination.last')}
              onClick={(e) => props.handlePageClick(pagesCount)}
            >
              <MdLastPage />
            </PaginationLink>
          </PaginationItem>
        )}
      </Pagination>
    </div>
  );
};

export default PaginationComponent;

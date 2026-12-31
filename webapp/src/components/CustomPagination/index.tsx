import React from 'react';
import { Pagination, PaginationItem, PaginationLink } from 'reactstrap';
import {
  MdFirstPage,
  MdLastPage,
  MdChevronLeft,
  MdChevronRight,
} from 'react-icons/md';
import { I18n } from '../../utils/i18n';
import styles from './CustomPagination.module.scss';

interface ICustomPaginationComponentProps {
  data: any[];
  currentPage: number;
  pagesCount: number;
  label?: string;
  handlePageClick: (index: number, token: string | undefined) => void;
  showNextOnly?: boolean;
  disableNext?: boolean;
  cancelToken?: any;
}

const CustomPaginationComponent: React.FunctionComponent<ICustomPaginationComponentProps> = (
  props: ICustomPaginationComponentProps
) => {
  const disableNextLink = () => {
    if (props.disableNext === undefined) return currentPage >= pagesCount;
    return props.disableNext;
  };

  const { currentPage, pagesCount, data, label } = props;
  const isLastDisabled =
    disableNextLink() || data.length < 10 || pagesCount <= 0;

  return (
    <div className='d-flex text-right justify-content-between align-items-center mt-3'>
      <div>{label}</div>
      <Pagination className={styles.pagination}>
        {!props.showNextOnly && (
          <PaginationItem disabled={currentPage <= 1}>
            <PaginationLink
              first
              aria-label={I18n.t('components.pagination.first')}
              onClick={(e) => props.handlePageClick(1, props.cancelToken)}
            >
              <MdFirstPage />
            </PaginationLink>
          </PaginationItem>
        )}
        <PaginationItem disabled={currentPage <= 1}>
          <PaginationLink
            previous
            aria-label={I18n.t('components.pagination.previous')}
            onClick={(e) =>
              props.handlePageClick(currentPage - 1, props.cancelToken)
            }
          >
            <MdChevronLeft />
          </PaginationLink>
        </PaginationItem>
        <PaginationItem key={currentPage} active={true}>
          <PaginationLink
            onClick={(e) =>
              props.handlePageClick(currentPage, props.cancelToken)
            }
          >
            {currentPage}
          </PaginationLink>
        </PaginationItem>
        <PaginationItem disabled={disableNextLink() || data.length < 10}>
          <PaginationLink
            next
            aria-label={I18n.t('components.pagination.next')}
            onClick={(e) =>
              props.handlePageClick(currentPage + 1, props.cancelToken)
            }
            disabled={props.disableNext}
          >
            <MdChevronRight />
          </PaginationLink>
        </PaginationItem>
        {!props.showNextOnly && pagesCount > 0 && (
          <PaginationItem disabled={isLastDisabled}>
            <PaginationLink
              last
              aria-label={I18n.t('components.pagination.last')}
              onClick={(e) =>
                props.handlePageClick(pagesCount, props.cancelToken)
              }
            >
              <MdLastPage />
            </PaginationLink>
          </PaginationItem>
        )}
      </Pagination>
    </div>
  );
};

export default CustomPaginationComponent;

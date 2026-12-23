import React from 'react';
import { Button, ModalBody, ModalFooter } from 'reactstrap';
import { connect } from 'react-redux';
import { I18n } from '../../../utils/i18n';
import { closeUpdateApp } from '../reducer';
import openNewTab from '../../../utils/openNewTab';
import { RELEASES_URL, SITE_URL } from '@defi_types/settings';

interface DownloadProgressComponentProps {
  isUpdateError: string;
  closeUpdateApp: () => void;
}

const DownloadProgressComponent = (props: DownloadProgressComponentProps) => {
  const { isUpdateError, closeUpdateApp } = props;
  const onWebsiteClick = () => {
    openNewTab(SITE_URL);
    closeUpdateApp();
  };
  const onGitHubClick = () => {
    openNewTab(RELEASES_URL);
    closeUpdateApp();
  };
  return (
    <>
      <ModalBody>{isUpdateError}</ModalBody>
      <ModalFooter>
        <Button size='sm' color='link' onClick={closeUpdateApp}>
          {I18n.t('alerts.closeBtnLabel')}
        </Button>
        <Button size='sm' color='link' onClick={onWebsiteClick}>
          defichain.live
        </Button>
        <Button size='sm' color='primary' onClick={onGitHubClick}>
          GitHub
        </Button>
      </ModalFooter>
    </>
  );
};

const mapStateToProps = ({ popover }) => ({
  isUpdateError: popover.isUpdateError,
});

const mapDispatchToProps = {
  closeUpdateApp,
};

export default connect(
  mapStateToProps,
  mapDispatchToProps
)(DownloadProgressComponent);

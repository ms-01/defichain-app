import React from 'react';
import { Button, Card, CardBody, Col, Row, TabPane } from 'reactstrap';
import { MINE } from '../../../../constants';
import { I18n } from '../../../../utils/i18n';
import { MasterNodeObject } from '../../masterNodeInterface';
import MineNodeCard from './components/MineNodeCard';

interface MineNodeProps {
  enabledMasternodes: MasterNodeObject[];
  isLoading?: boolean;
  onShowAll?: () => void;
}

const MineNodeList: React.FunctionComponent<MineNodeProps> = (
  props: MineNodeProps
) => {
  const { enabledMasternodes, isLoading, onShowAll } = props;

  return (
    <TabPane tabId={MINE}>
      {!isLoading && enabledMasternodes.length === 0 ? (
        <Card className='mt-4' data-testid='mine-masternodes-empty'>
          <CardBody className='text-center py-5'>
            <p className='mb-2 font-weight-bold'>
              {I18n.t('containers.masterNodes.masterNodesPage.emptyMineTitle')}
            </p>
            <p className='text-muted small mb-3'>
              {I18n.t('containers.masterNodes.masterNodesPage.emptyMineHint')}
            </p>
            {onShowAll && (
              <Button
                color='primary'
                outline
                size='sm'
                onClick={onShowAll}
                data-testid='mine-masternodes-show-all-btn'
              >
                {I18n.t(
                  'containers.masterNodes.masterNodesPage.showAllMasternodes'
                )}
              </Button>
            )}
          </CardBody>
        </Card>
      ) : (
        <Row className='align-items-center'>
          {enabledMasternodes.map((data) => (
            <Col key={data.hash} md='6' className='mt-5'>
              <MineNodeCard
                hash={data.hash}
                owner={data.ownerAuthAddress}
                operator={data.operatorAuthAddress}
                isEnabled={data.isEnabled}
                ownerIsMine={data.ownerIsMine}
                operatorIsMine={data.operatorIsMine}
              />
            </Col>
          ))}
        </Row>
      )}
    </TabPane>
  );
};

export default MineNodeList;

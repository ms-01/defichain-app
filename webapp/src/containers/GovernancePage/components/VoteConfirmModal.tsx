import React, { useEffect, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  ButtonGroup,
  FormGroup,
  Input,
  Label,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
} from 'reactstrap';
import { I18n } from '../../../utils/i18n';
import {
  EligibleVotingMasternode,
  GovProposal,
  VoteDecision,
  VoteResultItem,
} from '../interfaces';
import styles from '../governance.module.scss';

interface VoteConfirmModalProps {
  isOpen: boolean;
  proposal: GovProposal | null;
  eligibleMasternodes: EligibleVotingMasternode[];
  isSubmitting: boolean;
  voteResults: VoteResultItem[];
  voteError: string;
  onClose: () => void;
  onSubmitVote: (
    proposalId: string,
    masternodeIds: string[],
    decision: VoteDecision
  ) => void;
}

const VoteConfirmModal: React.FC<VoteConfirmModalProps> = ({
  isOpen,
  proposal,
  eligibleMasternodes,
  isSubmitting,
  voteResults,
  voteError,
  onClose,
  onSubmitVote,
}) => {
  const [decision, setDecision] = useState<VoteDecision>('yes');
  const [selectedMnIds, setSelectedMnIds] = useState<string[]>([]);
  const [confirmStep, setConfirmStep] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDecision('yes');
      setSelectedMnIds(
        eligibleMasternodes
          .filter((mn) => mn.hasMintedBlocks)
          .map((mn) => mn.hash)
      );
      setConfirmStep(false);
    }
  }, [isOpen, proposal?.proposalId, eligibleMasternodes]);

  if (!proposal) {
    return null;
  }

  const toggleMasternode = (hash: string) => {
    const mn = eligibleMasternodes.find((item) => item.hash === hash);
    if (!mn?.hasMintedBlocks) {
      return;
    }
    setSelectedMnIds((prev) =>
      prev.includes(hash) ? prev.filter((id) => id !== hash) : [...prev, hash]
    );
  };

  const hasAnyUnminted = eligibleMasternodes.some(
    (mn) => !mn.hasMintedBlocks
  );

  const hasSubmitted = voteResults.length > 0 || Boolean(voteError);

  const handleConfirm = () => {
    if (selectedMnIds.length === 0) {
      return;
    }
    if (!confirmStep) {
      setConfirmStep(true);
      return;
    }
    onSubmitVote(proposal.proposalId, selectedMnIds, decision);
  };

  return (
    <Modal isOpen={isOpen} toggle={onClose} centered size='lg'>
      <ModalHeader toggle={onClose}>
        {I18n.t('containers.governance.voteModal.title')}
      </ModalHeader>
      <ModalBody>
        <div className='mb-3'>
          <div className={styles.proposalTitle}>{proposal.title}</div>
          <div className={styles.mono}>{proposal.proposalId}</div>
        </div>

        {!hasSubmitted ? (
          <>
            <FormGroup>
              <Label className='d-block'>
                {I18n.t('containers.governance.voteModal.decisionLabel')}
              </Label>
              <ButtonGroup>
                {(['yes', 'no', 'neutral'] as VoteDecision[]).map((opt) => (
                  <Button
                    key={opt}
                    color={
                      decision === opt
                        ? opt === 'yes'
                          ? 'success'
                          : opt === 'no'
                          ? 'danger'
                          : 'secondary'
                        : 'outline-secondary'
                    }
                    active={decision === opt}
                    disabled={confirmStep || isSubmitting}
                    onClick={() => setDecision(opt)}
                    data-testid={`gov-vote-decision-${opt}`}
                  >
                    {I18n.t(`containers.governance.voteModal.decision.${opt}`)}
                  </Button>
                ))}
              </ButtonGroup>
            </FormGroup>

            <FormGroup>
              <Label className='d-block'>
                {I18n.t('containers.governance.voteModal.masternodesLabel')}
              </Label>
              {eligibleMasternodes.map((mn) => {
                const checked = selectedMnIds.includes(mn.hash);
                return (
                  <div key={mn.hash} className={styles.mnOption}>
                    <div className='d-flex align-items-center gap-2'>
                      <Input
                        type='checkbox'
                        checked={checked}
                        disabled={
                          confirmStep || isSubmitting || !mn.hasMintedBlocks
                        }
                        onChange={() => toggleMasternode(mn.hash)}
                        id={`gov-mn-${mn.hash}`}
                      />
                      <Label
                        htmlFor={`gov-mn-${mn.hash}`}
                        className={`mb-0 ${styles.mono}`}
                      >
                        {mn.hash.slice(0, 12)}...{mn.hash.slice(-8)}
                      </Label>
                    </div>
                    <div>
                      {mn.hasMintedBlocks ? (
                        <Badge color='success'>
                          {I18n.t('containers.governance.voteModal.mintedCount', {
                            count: mn.mintedBlocks,
                          })}
                        </Badge>
                      ) : (
                        <Badge color='warning'>
                          {I18n.t('containers.governance.voteModal.noMintedBlocksBadge')}
                        </Badge>
                      )}
                    </div>
                  </div>
                );
              })}
            </FormGroup>

            {hasAnyUnminted && (
              <Alert color='warning' data-testid='gov-unminted-warning'>
                {I18n.t('containers.governance.voteModal.unmintedWarning')}
              </Alert>
            )}

            {confirmStep && (
              <Alert color='info' data-testid='gov-vote-confirm-summary'>
                {I18n.t('containers.governance.voteModal.confirmSummary', {
                  decision: I18n.t(
                    `containers.governance.voteModal.decision.${decision}`
                  ),
                  count: selectedMnIds.length,
                })}
              </Alert>
            )}
          </>
        ) : (
          <div>
            {voteError && <Alert color='danger'>{voteError}</Alert>}
            {voteResults.map((res) => (
              <Alert
                key={res.masternodeId}
                color={res.txid ? 'success' : 'danger'}
                className='mb-2'
              >
                <div className={styles.mono}>
                  MN {res.masternodeId.slice(0, 12)}...
                  {res.masternodeId.slice(-8)}
                </div>
                {res.txid ? (
                  <div>
                    {I18n.t('containers.governance.voteModal.voteSuccess', {
                      txid: res.txid,
                    })}
                  </div>
                ) : (
                  <div>
                    {I18n.t('containers.governance.voteModal.voteFailure', {
                      error: res.error || 'Unknown error',
                    })}
                  </div>
                )}
              </Alert>
            ))}
          </div>
        )}
      </ModalBody>
      <ModalFooter>
        {!hasSubmitted ? (
          <>
            {confirmStep && (
              <Button
                color='secondary'
                outline
                disabled={isSubmitting}
                onClick={() => setConfirmStep(false)}
              >
                {I18n.t('containers.governance.voteModal.back')}
              </Button>
            )}
            <Button color='secondary' disabled={isSubmitting} onClick={onClose}>
              {I18n.t('containers.governance.voteModal.cancel')}
            </Button>
            <Button
              color='primary'
              disabled={selectedMnIds.length === 0 || isSubmitting}
              onClick={handleConfirm}
              data-testid='gov-vote-submit-btn'
            >
              {isSubmitting
                ? I18n.t('containers.governance.voteModal.submitting')
                : confirmStep
                ? I18n.t('containers.governance.voteModal.confirmVote')
                : I18n.t('containers.governance.voteModal.reviewVote')}
            </Button>
          </>
        ) : (
          <Button color='primary' onClick={onClose}>
            {I18n.t('containers.governance.voteModal.close')}
          </Button>
        )}
      </ModalFooter>
    </Modal>
  );
};

export default VoteConfirmModal;

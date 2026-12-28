import React from 'react';
import { Badge } from 'reactstrap';
import { I18n } from '../../../utils/i18n';
import { SpvStatusSummary } from '../interfaces';
import styles from '../icx.module.scss';

interface HtlcLifecycleStepperProps {
  spv: SpvStatusSummary;
  openHtlcsCount: number;
}

const HtlcLifecycleStepper: React.FC<HtlcLifecycleStepperProps> = ({
  spv,
  openHtlcsCount,
}) => {
  const steps = [
    { key: 'offer', label: I18n.t('containers.icx.stepper.offer') },
    { key: 'dfcHtlc', label: I18n.t('containers.icx.stepper.dfcHtlc') },
    { key: 'btcHtlc', label: I18n.t('containers.icx.stepper.btcHtlc') },
    { key: 'claim', label: I18n.t('containers.icx.stepper.claim') },
  ];

  return (
    <div className={styles.stepperCard} data-testid='icx-htlc-stepper'>
      <div className={styles.stepperHeader}>
        <span className={styles.stepperTitle}>
          {I18n.t('containers.icx.stepper.title')}
        </span>
        <div className={styles.spvStatus}>
          <Badge
            color={spv.connected ? 'success' : 'secondary'}
            data-testid='icx-spv-badge'
          >
            {spv.connected
              ? I18n.t('containers.icx.spv.connected')
              : I18n.t('containers.icx.spv.unavailable')}
          </Badge>
          {spv.available && (
            <span className={styles.spvMeta}>
              {`${spv.currentHeight}/${spv.estimatedHeight} · ${spv.balance} BTC`}
            </span>
          )}
        </div>
      </div>
      <div className={styles.stepperRow}>
        {steps.map((step, idx) => (
          <div key={step.key} className={styles.stepperStep}>
            <span
              className={`${styles.stepIndex} ${
                idx === 1 && openHtlcsCount > 0 ? styles.stepIndexActive : ''
              }`}
            >
              {idx + 1}
            </span>
            <span className={styles.stepLabel}>{step.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default HtlcLifecycleStepper;

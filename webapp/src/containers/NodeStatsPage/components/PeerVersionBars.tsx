import React from 'react';
import { Badge } from 'reactstrap';
import { I18n } from '../../../utils/i18n';
import { PeerVersionBucket } from '../types';
import styles from '../nodeStats.module.scss';

interface PeerVersionBarsProps {
  buckets: PeerVersionBucket[];
}

const PeerVersionBars: React.FC<PeerVersionBarsProps> = ({ buckets }) => {
  return (
    <div className={styles.chartCard} data-testid='peer-version-distribution'>
      <div className={styles.chartHeader}>
        <h3 className={styles.chartTitle}>
          {I18n.t('containers.nodeStats.peerVersionsTitle')}
        </h3>
      </div>
      {buckets.length === 0 ? (
        <div className={styles.chartEmpty}>
          {I18n.t('containers.nodeStats.noPeers')}
        </div>
      ) : (
        <div className={styles.barList}>
          {buckets.map((bucket) => (
            <div key={bucket.subver} className={styles.barRow}>
              <div className={styles.barRowMeta}>
                <span className={styles.barSubver}>
                  {bucket.subver}{' '}
                  <Badge
                    color={bucket.isModern ? 'success' : 'warning'}
                    pill
                  >
                    {bucket.isModern
                      ? I18n.t('containers.nodeStats.versionCurrent')
                      : I18n.t('containers.nodeStats.versionLegacy')}
                  </Badge>
                </span>
                <span>
                  <strong>{bucket.count}</strong> ({bucket.sharePct.toFixed(0)}%)
                </span>
              </div>
              <div className={styles.barTrack}>
                <div
                  className={
                    bucket.isModern ? styles.barFillModern : styles.barFillLegacy
                  }
                  style={{ width: `${Math.max(4, Math.min(100, bucket.sharePct))}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default PeerVersionBars;

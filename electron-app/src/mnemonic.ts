import * as bip39 from 'bip39';
import BIP32Factory from 'bip32';
import * as ecc from 'tiny-secp256k1';

const bip32 = BIP32Factory(ecc);

export default class Mnemonic {
  isValidMnemonic = (mnemonic: string) => {
    return bip39.validateMnemonic(mnemonic);
  };

  createSeed = (mnemonic: string, passphrase: string = '') => {
    const seed: Buffer = bip39.mnemonicToSeedSync(mnemonic, passphrase);
    return seed;
  };

  createRoot = (seed: Buffer, network: any) => {
    return bip32.fromSeed(seed, network);
  };

  getRootPrivateKey = (root: any) => {
    return Buffer.from(root.privateKey).toString('hex');
  };

  getRootPublicKey = (root: any) => {
    return Buffer.from(root.publicKey).toString('hex');
  };

  getPrivateKeyInWIF = (root: any) => {
    return root.toWIF();
  };
}

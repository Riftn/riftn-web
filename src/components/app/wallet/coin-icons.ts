import { BASE_CHAIN_ID, BNB_CHAIN_ID, ETH_CHAIN_ID } from '@/lib/contracts/dhb-token';
import { SOLANA_MAINNET_CHAIN_ID } from '@/lib/chains/solana';
import { ROBINHOOD_CHAIN_ID } from '@/lib/chains/robinhood';
import { ARC_CHAIN_ID } from '@/lib/chains/arc';
import type { WalletChainId } from '@/lib/wallet/tokens';
import dehubCoin from '@/assets/dehub-coin.png';
import bnbLogo from '@/assets/bnb-logo.png';
import ethLogo from '@/assets/eth-logo.png';
import usdtLogo from '@/assets/usdt-logo.png';
import usdcLogo from '@/assets/usdc-logo.png';
import btcLogo from '@/assets/btc-logo.png';
import baseLogo from '@/assets/icons/base-logo.png';
import solLogo from '@/assets/icons/solana-logo.png';
import robinhoodLogo from '@/assets/icons/robinhood-chain-logo.svg';
import arcLogo from '@/assets/icons/arc-logo.png';

export const CHAIN_OPTIONS: { id: WalletChainId; name: string; icon: string }[] = [
  { id: BASE_CHAIN_ID, name: 'Base', icon: baseLogo },
  { id: BNB_CHAIN_ID, name: 'BNB Chain', icon: bnbLogo },
  { id: ETH_CHAIN_ID, name: 'Ethereum', icon: ethLogo },
  { id: ROBINHOOD_CHAIN_ID, name: 'Robinhood', icon: robinhoodLogo },
  { id: ARC_CHAIN_ID, name: 'Arc', icon: arcLogo },
  { id: SOLANA_MAINNET_CHAIN_ID, name: 'Solana', icon: solLogo },
];

export const TOKEN_ICONS: Record<string, string> = {
  DHB: dehubCoin,
  ETH: ethLogo,
  BNB: bnbLogo,
  SOL: solLogo,
  USDT: usdtLogo,
  USDC: usdcLogo,
  BTC: btcLogo,
  WETH: ethLogo,
  WBNB: bnbLogo,
};

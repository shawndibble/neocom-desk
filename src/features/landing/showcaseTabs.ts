import type { ComponentType } from 'react';
import {
  Clones,
  Container,
  Contracts,
  Corporation,
  Industry,
  MailInbox,
  Market,
  MoonMining,
  NavCommunities,
  NavCorpMoons,
  NavCorpSrp,
  NavTravel,
  Orders,
  Planetary,
  Ships,
  Skills,
  Social,
  Wallet,
  type IconProps,
} from '@/components/ui/icons';
import type { TourVideoId } from '@/features/videos/videoCatalog';
import { DESKTOP_SIZE, type Screenshot } from './screenshots';

export interface Feature {
  icon: ComponentType<IconProps>;
  key: string;
  visitorPath?: string;
}

export interface ShowcaseTab {
  id: string;
  shot: Screenshot;
  items: string[];
  features: Feature[];
  videos: TourVideoId[];
}

const desktop = (file: string, key: string): Screenshot => ({ file, key, size: DESKTOP_SIZE });

export const SHOWCASE_TABS: ShowcaseTab[] = [
  {
    id: 'trade',
    shot: desktop('desktop-market', 'market'),
    items: ['cheapest', 'orders', 'courier'],
    features: [
      { icon: Market, key: 'market', visitorPath: '/market/browser' },
      { icon: Orders, key: 'orders' },
      { icon: Wallet, key: 'walletOrders' },
      { icon: Container, key: 'assets' },
      { icon: Contracts, key: 'contracts' },
    ],
    videos: ['evening', 'lpLoot'],
  },
  {
    id: 'build',
    shot: desktop('desktop-industry-jobs', 'industryJobs'),
    items: ['blueprint', 'jobs', 'colony'],
    features: [
      { icon: Industry, key: 'industry' },
      { icon: MoonMining, key: 'miningTax' },
      { icon: Planetary, key: 'planetary' },
    ],
    videos: ['industry', 'pi'],
  },
  {
    id: 'fly',
    shot: desktop('desktop-fitting', 'fitting'),
    items: ['fit', 'route', 'pilot'],
    features: [
      { icon: Skills, key: 'skills' },
      { icon: Ships, key: 'ships', visitorPath: '/ships/fittings' },
      { icon: Clones, key: 'clones' },
      { icon: NavTravel, key: 'travel', visitorPath: '/travel/route' },
    ],
    videos: ['skills', 'undock', 'moving'],
  },
  {
    id: 'corp',
    shot: desktop('desktop-corporation', 'corporation'),
    items: ['board', 'tax', 'share'],
    features: [
      { icon: Corporation, key: 'corp' },
      { icon: NavCorpMoons, key: 'corpTaxBook' },
      { icon: NavCorpSrp, key: 'srp' },
      { icon: NavCommunities, key: 'communities' },
    ],
    videos: ['corp', 'moons', 'communities'],
  },
  {
    id: 'social',
    shot: desktop('desktop-mail', 'mail'),
    items: ['mail', 'calendar', 'contacts'],
    features: [
      { icon: MailInbox, key: 'social' },
      { icon: Social, key: 'contacts' },
    ],
    videos: [],
  },
];

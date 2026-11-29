import { createContext, useContext } from 'react';

export interface PageHeaderSlot {
  element: HTMLElement | null;
  register: (el: HTMLElement) => void;
  unregister: (el: HTMLElement) => void;
}

const EMPTY_SLOT: PageHeaderSlot = {
  element: null,
  register: () => undefined,
  unregister: () => undefined,
};

export const PageHeaderSlotContext = createContext<PageHeaderSlot>(EMPTY_SLOT);
export const PageHeaderTitleSlotContext = createContext<PageHeaderSlot>(EMPTY_SLOT);

export const usePageHeaderSlot = () => useContext(PageHeaderSlotContext);
export const usePageHeaderTitleSlot = () => useContext(PageHeaderTitleSlotContext);

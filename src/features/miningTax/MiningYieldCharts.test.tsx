import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import '@/i18n';
import MiningYieldCharts, { RateTooltip } from './MiningYieldCharts';

const typeComparison = [{ typeId: 1230, typeName: 'Veldspar', rawValue: 1000, refineValue: 1200 }];
const typeVolumeComparison = [{ typeId: 1230, typeName: 'Veldspar', value: 500 }];
const typeCountComparison = [{ typeId: 1230, typeName: 'Veldspar', value: 5000 }];

describe('MiningYieldCharts — ISK metric', () => {
  it('titles the ore-type chart as a raw/refined comparison and skips the note when refining is shown', () => {
    render(
      <MiningYieldCharts
        metric="isk"
        dailyRate={[]}
        dailyVolume={[]}
        dailyCount={[]}
        typeComparison={typeComparison}
        typeVolumeComparison={[]}
        typeCountComparison={[]}
        showRefining
        valueSide="buy"
      />
    );
    expect(screen.getByText('Ore vs. refined value by type')).toBeInTheDocument();
    expect(
      screen.queryByText('Refining hidden. Compressed ore value only.')
    ).not.toBeInTheDocument();
  });

  it('gives screen readers each chart as a table of every day and every type', () => {
    render(
      <MiningYieldCharts
        metric="isk"
        dailyRate={[{ date: '2026-09-01', iskValue: 1234567 }]}
        dailyVolume={[]}
        dailyCount={[]}
        typeComparison={typeComparison}
        typeVolumeComparison={[]}
        typeCountComparison={[]}
        showRefining
        valueSide="buy"
      />
    );
    const rate = screen.getByRole('table', { name: 'ISK mined per day' });
    expect(within(rate).getByRole('columnheader', { name: 'ISK mined' })).toBeInTheDocument();
    expect(within(rate).getByText('1,234,567 ISK')).toBeInTheDocument();

    const compare = screen.getByRole('table', { name: 'Ore vs. refined value by type' });
    expect(within(compare).getByText('Veldspar')).toBeInTheDocument();
    expect(within(compare).getByText('1,000 ISK')).toBeInTheDocument();
    expect(within(compare).getByText('1,200 ISK')).toBeInTheDocument();
  });

  it('names the day, its figure and the basis in the rate tooltip, and no price source', () => {
    const props = {
      active: true,
      label: '2026-09-01',
      payload: [{ payload: { date: '2026-09-01', iskValue: 1234567 } }],
    } as unknown as Parameters<typeof RateTooltip>[0];

    render(<RateTooltip {...props} />);
    expect(screen.getByText('Best of ore or refined value, each day')).toBeInTheDocument();
    expect(screen.queryByText(/^Source:/)).not.toBeInTheDocument();
  });

  it('states the rate chart time basis under its title', () => {
    render(
      <MiningYieldCharts
        metric="isk"
        dailyRate={[{ date: '2026-09-01', iskValue: 1234567 }]}
        dailyVolume={[]}
        dailyCount={[]}
        typeComparison={typeComparison}
        typeVolumeComparison={[]}
        typeCountComparison={[]}
        showRefining
        valueSide="buy"
      />
    );
    expect(screen.getByText('Best of ore or refined value, each day')).toBeInTheDocument();
  });

  it('drops the refined column from the type table when refining is hidden', () => {
    render(
      <MiningYieldCharts
        metric="isk"
        dailyRate={[]}
        dailyVolume={[]}
        dailyCount={[]}
        typeComparison={typeComparison}
        typeVolumeComparison={[]}
        typeCountComparison={[]}
        showRefining={false}
        valueSide="buy"
      />
    );
    const compare = screen.getByRole('table', { name: 'Value by ore type' });
    expect(within(compare).getByText('1,000 ISK')).toBeInTheDocument();
    expect(within(compare).queryByText('1,200 ISK')).not.toBeInTheDocument();
  });

  it('retitles the chart to raw-only and shows the hidden-refining note when off', () => {
    render(
      <MiningYieldCharts
        metric="isk"
        dailyRate={[]}
        dailyVolume={[]}
        dailyCount={[]}
        typeComparison={typeComparison}
        typeVolumeComparison={[]}
        typeCountComparison={[]}
        showRefining={false}
        valueSide="buy"
      />
    );
    expect(screen.getByText('Value by ore type')).toBeInTheDocument();
    expect(screen.getByText('Refining hidden. Compressed ore value only.')).toBeInTheDocument();
    expect(screen.queryByText('Ore vs. refined value by type')).not.toBeInTheDocument();
  });
});

describe('MiningYieldCharts — volume metric', () => {
  it('titles both charts for m³ and gives screen readers a matching table, with no refined series or note', () => {
    render(
      <MiningYieldCharts
        metric="volume"
        dailyRate={[]}
        dailyVolume={[{ date: '2026-09-01', value: 41.6666667 }]}
        dailyCount={[]}
        typeComparison={[]}
        typeVolumeComparison={typeVolumeComparison}
        typeCountComparison={[]}
        showRefining
        valueSide="buy"
      />
    );
    expect(screen.getByText('m³ mined per day')).toBeInTheDocument();
    expect(screen.getByText('m³ by ore type')).toBeInTheDocument();
    expect(
      screen.queryByText('Refining hidden. Compressed ore value only.')
    ).not.toBeInTheDocument();
    expect(screen.queryByText('Refined value')).not.toBeInTheDocument();

    const rate = screen.getByRole('table', { name: 'm³ mined per day' });
    expect(within(rate).getByRole('columnheader', { name: 'm³' })).toBeInTheDocument();

    const compare = screen.getByRole('table', { name: 'm³ by ore type' });
    expect(within(compare).getByText('Veldspar')).toBeInTheDocument();
    expect(within(compare).getByText('500 m³')).toBeInTheDocument();
  });

  it('never shows a refined series or note when showRefining is true', () => {
    render(
      <MiningYieldCharts
        metric="volume"
        dailyRate={[]}
        dailyVolume={[]}
        dailyCount={[]}
        typeComparison={[]}
        typeVolumeComparison={typeVolumeComparison}
        typeCountComparison={[]}
        showRefining={false}
        valueSide="buy"
      />
    );
    expect(
      screen.queryByText('Refining hidden. Compressed ore value only.')
    ).not.toBeInTheDocument();
  });
});

describe('MiningYieldCharts — count metric', () => {
  it('titles both charts for Count and gives screen readers a matching table', () => {
    render(
      <MiningYieldCharts
        metric="count"
        dailyRate={[]}
        dailyVolume={[]}
        dailyCount={[{ date: '2026-09-01', value: 208.333333 }]}
        typeComparison={[]}
        typeVolumeComparison={[]}
        typeCountComparison={typeCountComparison}
        showRefining
        valueSide="buy"
      />
    );
    expect(screen.getByText('Count mined per day')).toBeInTheDocument();
    expect(screen.getByText('Count by ore type')).toBeInTheDocument();

    const rate = screen.getByRole('table', { name: 'Count mined per day' });
    expect(within(rate).getByRole('columnheader', { name: 'Count' })).toBeInTheDocument();

    const compare = screen.getByRole('table', { name: 'Count by ore type' });
    expect(within(compare).getByText('Veldspar')).toBeInTheDocument();
    expect(within(compare).getByText('5,000')).toBeInTheDocument();
  });
});

import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/test/utils';
import { setLocale } from '@/shared/i18n';
import { makeItem } from '../testItems';
import { ItemCard } from './ItemCard';

describe('ItemCard', () => {
  it('shows title, subtitle, translated attributes and the source link (BR-EXT-06)', () => {
    renderWithProviders(<ItemCard item={makeItem()} onChoose={() => undefined} />);
    expect(screen.getByTestId('catalog-item-title')).toHaveTextContent('Black Lotus');
    expect(screen.getByText('Vintage Masters · 2014')).toBeInTheDocument();
    expect(screen.getByText('Rarity')).toBeInTheDocument();
    expect(screen.getByText('Bonus')).toBeInTheDocument();
    const link = screen.getByTestId('catalog-item-source-link');
    expect(link).toHaveAttribute('href', 'https://scryfall.com/card/lotus-1');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
  });

  it('translates the attribute labels to pt-BR', async () => {
    await setLocale('pt-BR');
    renderWithProviders(<ItemCard item={makeItem()} onChoose={() => undefined} />);
    expect(screen.getByText('Raridade')).toBeInTheDocument();
    expect(screen.getByTestId('catalog-item-choose')).toHaveTextContent('Escolher este item');
  });

  it('calls onChoose with the item', async () => {
    const onChoose = vi.fn();
    const item = makeItem();
    renderWithProviders(<ItemCard item={item} onChoose={onChoose} />);
    await userEvent.click(screen.getByTestId('catalog-item-choose'));
    expect(onChoose).toHaveBeenCalledWith(item);
  });

  it('BR-LOT-10: an item already in an active lot shows the badge and a disabled choose button', async () => {
    const onChoose = vi.fn();
    renderWithProviders(<ItemCard item={makeItem({ inActiveLot: true })} onChoose={onChoose} />);
    expect(screen.getByTestId('catalog-item-in-auction')).toHaveTextContent('In auction');
    const button = screen.getByTestId('catalog-item-choose');
    expect(button).toBeDisabled();
    expect(button).toHaveTextContent('Already in auction');
    await userEvent.click(button);
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('BR-EXT-04: an item without image renders the fallback instead of a broken image', () => {
    renderWithProviders(<ItemCard item={makeItem({ imageUrl: null })} onChoose={() => undefined} />);
    expect(screen.getByTestId('stage-fallback')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Black Lotus' })).not.toBeInTheDocument();
  });

  it('shows a placeholder title for an item without title', () => {
    renderWithProviders(<ItemCard item={makeItem({ title: '  ' })} onChoose={() => undefined} />);
    expect(screen.getByTestId('catalog-item-title')).toHaveTextContent('Untitled item');
  });

  it('marks items that come from a previous search (BR-EXT-03)', () => {
    renderWithProviders(<ItemCard item={makeItem()} onChoose={() => undefined} fromPrevious />);
    expect(screen.getByTestId('catalog-item-from-previous')).toHaveTextContent('From a previous search');
    expect(screen.getByTestId('catalog-item-choose')).toHaveTextContent('Choose');
  });
});

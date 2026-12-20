import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { validateCatalog } from '../data/cards';
import { testCatalog } from '../test/fixtures';
import { AgentCard } from './AgentCard';

describe('illustrative card composition', () => {
  it.each([1, 2])('shows only reachable effect slots for a %i-copy card', (quantity) => {
    const catalog = testCatalog();
    catalog[0] = { ...catalog[0], quantity, values: [4, -1, 2] };
    const result = validateCatalog(
      catalog.map((card, index) =>
        index === 0 ? { ...card, values: card.values.slice(0, quantity) } : card,
      ),
    );
    expect(result.errors).toEqual([]);
    const { container } = render(<AgentCard card={result.cards[0]} />);
    expect(container.querySelectorAll('.agent-card__tier')).toHaveLength(quantity);
    expect(screen.getByText('+4')).toBeVisible();
    expect(screen.queryByText('3rd+')).toBeNull();
    expect(screen.queryByText('2nd') !== null).toBe(quantity === 2);
  });
  it('renders catalog text over decorative artwork and labels all tiers', () => {
    const card = {
      ...testCatalog()[0],
      name: 'Visible Agent',
      imageId: 'td-d-004',
      values: [2, -1, 'WIN'] as [number, number, 'WIN'],
    };
    const { container } = render(
      <AgentCard card={card} config={{ baseUrl: 'https://art.example', folder: 'images' }} tier={1} />,
    );
    expect(screen.getByRole('heading', { name: 'Visible Agent' })).toBeInTheDocument();
    for (const text of ['1st', '2nd', '3rd+', '+2', '-1', 'WIN'])
      expect(screen.getByText(text)).toBeVisible();
    expect(container.querySelector('img')).toHaveAttribute('alt', '');
    expect(container.querySelector('.agent-card__tier--active')).toHaveTextContent('-1');
    expect(container.querySelector('.agent-card')).toHaveStyle({ '--card-color': card.color });
  });
  it('retains all text through both artwork and remote fallback failures', () => {
    const card = { ...testCatalog()[0], imageId: 'td-d-004' };
    const { container } = render(
      <AgentCard card={card} config={{ baseUrl: 'https://art.example', folder: 'images' }} />,
    );
    const image = container.querySelector('img');
    if (!image) throw new Error('Expected artwork image.');
    fireEvent.error(image);
    expect(image).toHaveAttribute('src', 'https://art.example/images/back/default.jpg');
    fireEvent.error(image);
    expect(screen.getByText('Artwork unavailable')).toBeVisible();
    expect(screen.getByRole('heading', { name: card.name })).toBeVisible();
    expect(screen.getByText('3rd+')).toBeVisible();
  });
  it('never reveals card-specific content on a face-down card', () => {
    const { container } = render(
      <AgentCard hidden config={{ baseUrl: 'https://art.example', folder: 'images' }} />,
    );
    expect(screen.getByRole('img', { name: 'Face-down card' })).toBeInTheDocument();
    expect(container.querySelector('.agent-card__name')).toBeNull();
    expect(container.querySelector('.agent-card__tiers')).toBeNull();
    expect(container.querySelector('.agent-card')).not.toHaveAttribute('style');
    expect(container.querySelector('img')).toHaveAttribute(
      'src',
      'https://art.example/images/back/default.jpg',
    );
  });
});

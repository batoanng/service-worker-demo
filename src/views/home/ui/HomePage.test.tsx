import { render, screen } from '@testing-library/react';

import { AppProviders } from '@/app/providers';

import { HomePage } from './HomePage';

describe('HomePage', () => {
  it('renders the generated home page content', () => {
    render(
      <AppProviders>
        <HomePage />
      </AppProviders>
    );

    expect(screen.getByRole('heading', { name: 'Service Worker Demo' })).toBeInTheDocument();
    expect(screen.getByText(/Next\.js with React Query configured/i)).toBeInTheDocument();
    expect(screen.getByText(/single home page so you can continue building from a clean base/i)).toBeInTheDocument();
  });
});

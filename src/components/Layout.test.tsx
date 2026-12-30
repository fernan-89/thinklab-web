import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LanguageProvider } from '../i18n';
import { fakeFetch, jwtWith, ORG, renderWithSession } from '../test-utils';
import { Layout } from './Layout';

describe('Layout', () => {
  it('shows the menu, the product label and the sign-out button in English', () => {
    renderWithSession(<Layout />, fakeFetch(() => undefined).impl);
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Assets' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Cloud inventory' })).toBeInTheDocument();
    expect(screen.getByText('Platform')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
  });

  it('shows all of it in Portuguese, with every one of the 26 links', () => {
    renderWithSession(
      <LanguageProvider initial="pt">
        <Layout />
      </LanguageProvider>,
      fakeFetch(() => undefined).impl,
    );
    expect(screen.getByRole('navigation', { name: 'Principal' }).querySelectorAll('a')).toHaveLength(26);
    expect(screen.getByRole('link', { name: 'Ativos' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Inventário de nuvem' })).toBeInTheDocument();
    expect(screen.getByText('Plataforma')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sair' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Assets' })).not.toBeInTheDocument();
  });

  it('offers the keys of AI assistants to whoever can have one', () => {
    const as = (role: string) => {
      const { unmount } = renderWithSession(<Layout />, fakeFetch(() => undefined).impl, { organisationId: ORG, executor: 'u1', accessToken: jwtWith({ sub: 'u1', tid: ORG, role }) });
      const offered = screen.queryByRole('link', { name: 'AI assistants' }) !== null;
      unmount();
      return offered;
    };
    expect(['ADMIN', 'OPERATOR', 'VIEWER', 'REQUESTER'].map(as)).toEqual([true, true, false, false]);
  });
});
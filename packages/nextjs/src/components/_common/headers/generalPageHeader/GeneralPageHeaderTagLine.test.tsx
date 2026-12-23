import '@testing-library/jest-dom';
import { render } from '@testing-library/react';
import React from 'react';
import { PageContextProvider } from 'store/pageContext';
import { GeneralPageHeaderTagLine } from './GeneralPageHeaderTagLine';

describe('GeneralPageHeaderTagLine', () => {
    it('viser målgruppen når typen samarbeidspartner mangler', () => {
        const { container } = render(
            <PageContextProvider
                content={{ language: 'no', data: { audience: { _selected: 'provider' } } }}
            >
                <GeneralPageHeaderTagLine tagLine={'Slik gjør du det'} />
            </PageContextProvider>
        );

        expect(container).toHaveTextContent('Slik gjør du det — For samarbeidspartnere');
    });
});

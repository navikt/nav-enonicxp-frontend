import { renderHook } from '@testing-library/react';
import { ContentType } from 'types/content-props/_content-common';
import { FormIntermediateStepPageProps } from './FormIntermediateStepPage';
import { useFormIntermediateStepPage } from './useFormIntermediateStepPage';

jest.mock('next/compat/router', () => ({ useRouter: () => null }));

const props = {
    _path: '/start/okonomisk-sosialhjelp',
    type: ContentType.FormIntermediateStepPage,
    displayName: 'Søknad om økonomisk sosialhjelp',
    language: 'nn',
    data: {
        steps: [
            {
                label: 'Last ned papirsøknad',
                nextStep: { _selected: 'internal', internal: {} },
            },
            {
                label: 'Send digitalt',
                nextStep: {
                    _selected: 'external',
                    external: { externalUrl: 'https://www.nav.no/sosialhjelp/soknad' },
                },
            },
        ],
    },
} as FormIntermediateStepPageProps;

describe('useFormIntermediateStepPage', () => {
    it('gir steget ingen lenke når målet for den interne lenken mangler', () => {
        const { result } = renderHook(() => useFormIntermediateStepPage(props));

        expect(result.current.currentStepData.steps).toEqual([
            expect.objectContaining({ label: 'Last ned papirsøknad', href: undefined }),
            expect.objectContaining({
                label: 'Send digitalt',
                href: 'https://www.nav.no/sosialhjelp/soknad',
            }),
        ]);
    });
});

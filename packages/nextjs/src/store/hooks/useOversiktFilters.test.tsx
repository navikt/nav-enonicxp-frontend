import React, { ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createNewStore } from 'store/store';
import { setOmradeFilterAction, setTextFilterAction } from 'store/slices/oversiktFilters';
import { Area } from 'types/areas';
import { useOversiktFilters } from './useOversiktFilters';

const fuseOptions = {
    keys: [
        { name: 'sortTitle', weight: 10 },
        { name: 'title', weight: 10 },
        { name: 'ingress', weight: 8 },
        { name: 'subItems.title', weight: 2 },
        { name: 'subItems.longTitle', weight: 2 },
        { name: 'subItems.ingress', weight: 1 },
        { name: 'subItems.formNumbers', weight: 1 },
    ],
};

const createItem = (field: 'title' | 'longTitle' | 'ingress') => ({
    area: [Area.WORK],
    sortTitle: 'Other',
    title: 'Other',
    ingress: 'Other',
    subItems: [
        {
            title: 'Other',
            longTitle: 'Other',
            ingress: 'Other',
            formNumbers: ['NAV 01-23.45'],
            [field]: 'You can apply for assistance with transportation expenses here',
        },
    ],
});

const renderFilters = (text: string, area = Area.ALL) => {
    const store = createNewStore();
    store.dispatch(setTextFilterAction({ text }));
    store.dispatch(setOmradeFilterAction({ omrade: area }));

    return renderHook(() => useOversiktFilters(), {
        wrapper: ({ children }: { children: ReactNode }) => (
            <Provider store={store}>{children}</Provider>
        ),
    }).result.current;
};

describe('useOversiktFilters', () => {
    test.each(['title', 'longTitle', 'ingress'] as const)(
        'includes matches found only in a low-weight subItems.%s field',
        async (field) => {
            const nestedMatch = createItem(field);
            const titleMatch = { ...createItem('title'), title: 'Transportation' };
            const unrelatedItem = {
                ...createItem('title'),
                subItems: [],
            };
            const { getFilteredList } = renderFilters('transportation');

            const results = await getFilteredList({
                filterableItems: [nestedMatch, unrelatedItem, titleMatch],
                fuseOptions,
            });

            expect(results).toEqual([titleMatch, nestedMatch]);
        }
    );

    test('still restricts text matches to the selected area', async () => {
        const matchingItem = createItem('ingress');
        const otherAreaItem = { ...matchingItem, area: [Area.HEALTH] };
        const { getFilteredList } = renderFilters('transportation', Area.WORK);

        const results = await getFilteredList({
            filterableItems: [otherAreaItem, matchingItem],
            fuseOptions,
        });

        expect(results).toEqual([matchingItem]);
    });

    test('preserves exact form-number searches and their text override', async () => {
        const matchingItem = createItem('ingress');
        const otherFormItem = {
            ...matchingItem,
            subItems: [{ ...matchingItem.subItems[0], formNumbers: ['NAV 01-23.46'] }],
        };
        const { getFilteredList } = renderFilters('012345');

        const results = await getFilteredList({
            filterableItems: [otherFormItem, matchingItem],
            textFilterOverride: 'nav 01-23.45',
            fuseOptions: { keys: ['subItems.formNumbers'], threshold: 0 },
        });

        expect(results).toEqual([matchingItem]);
    });
});

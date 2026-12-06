
'use client';
import { gdpFastRead } from '@/lib/gdpFastRead';


import { gdpCapturePanels, gdpPanelCaptureTicket }
    from '@/lib/gdpPanelSnapshots';

export async function gdpPanelNetworkRead(

    input: string | URL | Request,

    init?: RequestInit

): Promise<Response> {

    const ticket = gdpPanelCaptureTicket();

    const methodForRead = String(
        init?.method ||
        (
            input instanceof Request
                ? input.method
                : 'GET'
        )
    ).toUpperCase();

    const direct = Boolean(

        methodForRead !== 'GET' ||

        input instanceof Request ||

        init?.signal ||

        init?.headers ||

        init?.body ||

        init?.cache === 'no-store' ||

        init?.cache === 'reload' ||

        init?.credentials === 'omit'
    );

    if (!direct) {

        return gdpFastRead(input, init);
    }

    const response = await fetch(input, init);

    const method = String(

        init?.method ||

        (
            input instanceof Request
                ? input.method
                : 'GET'
        )

    ).toUpperCase();

    if (
        method === 'GET' &&
        response.ok &&
        !(input instanceof Request) &&
        !init?.headers &&
        init?.credentials !== 'omit'
    ) {

        void gdpCapturePanels(input, response, ticket);
    }

    return response;
}

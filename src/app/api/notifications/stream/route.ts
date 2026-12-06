
import { withGdpAudit } from '@/lib/gdpAudit';
import { query, execute } from '@/lib/db';

import {
    requireOwnNotifications,
    requireNotificationUser,
    notificationId,
    notificationError,
    formatNotification
} from '@/lib/gdpNotificationSecurity';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

async function handleGET(request: Request) {

    try {

        const userId = await requireOwnNotifications(request);

        const initial = await query(
            'SELECT COALESCE(MAX(id_notification), 0) AS lastId ' +
            'FROM notifications WHERE id_utilisateur = ?',
            [userId]
        );

        let lastId = Number(initial[0]?.lastId || 0);

        const encoder = new TextEncoder();

        let timer: ReturnType<typeof setInterval> | undefined;
        let closed = false;
        let running = false;

        const stop = () => {

            closed = true;

            if (timer) clearInterval(timer);
        };

        const stream = new ReadableStream<Uint8Array>({

            start(controller) {

                const send = (payload: unknown) => {

                    if (!closed) {

                        controller.enqueue(
                            encoder.encode(
                                'data: ' +
                                JSON.stringify(payload) +
                                '\n\n'
                            )
                        );
                    }
                };

                send({ lastId });

                timer = setInterval(async () => {

                    if (closed || running) return;

                    running = true;

                    try {

                        const actor =
                            await requireNotificationUser(request);

                        if (actor !== userId) {

                            throw new Error('Session invalide');
                        }

                        const rows = await query(
                            'SELECT id_notification, type, titre, ' +
                            'message, lien, est_lu, metadata, cree_le ' +
                            'FROM notifications ' +
                            'WHERE id_utilisateur = ? ' +
                            'AND id_notification > ? ' +
                            'ORDER BY id_notification ASC LIMIT 100',
                            [userId, lastId]
                        );

                        for (const row of rows) {

                            if (closed) break;

                            send({
                                type: 'notification',
                                data: formatNotification(row)
                            });

                            lastId = Math.max(
                                lastId,
                                Number(row.id_notification)
                            );
                        }

                        if (!closed && !rows.length) {

                            controller.enqueue(
                                encoder.encode(': heartbeat\n\n')
                            );
                        }

                    } catch {

                        stop();

                        try {
                            controller.close();
                        } catch {}

                    } finally {

                        running = false;
                    }

                }, 5000);

                const abort = () => {

                    stop();

                    try {
                        controller.close();
                    } catch {}
                };

                if (request.signal.aborted) {

                    abort();

                } else {

                    request.signal.addEventListener(
                        'abort',
                        abort,
                        { once: true }
                    );
                }
            },

            cancel() {

                stop();
            }
        });

        return new Response(stream, {
            headers: {
                'Content-Type': 'text/event-stream',
                'Cache-Control': 'private, no-store, no-transform',
                'X-Accel-Buffering': 'no'
            }
        });

    } catch (error) {

        return notificationError(error);
    }
}

async function handlePOST(request: Request) {

    try {

        const userId = await requireNotificationUser(request);

        const body = await request.json();

        const id = notificationId(body.id_notification);

        const result = await execute(
            'UPDATE notifications ' +
            'SET est_lu = 1, lu_le = COALESCE(lu_le, NOW()) ' +
            'WHERE id_notification = ? AND id_utilisateur = ?',
            [id, userId]
        );

        if (!result.affectedRows) {

            return Response.json(
                { error: 'Notification introuvable' },
                { status: 404 }
            );
        }

        return Response.json({ success: true });

    } catch (error) {

        return notificationError(error);
    }
}

export const GET = withGdpAudit(handleGET);
export const POST = withGdpAudit(handlePOST);

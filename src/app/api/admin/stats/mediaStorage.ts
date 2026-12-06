
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { query } from '@/lib/db';

type MediaRow = {

    photo: string | null;

    video: string | null;
};

type MediaResult = {

    count: number;

    files: number;

    bytes: number;

    missing: number;

    external: number;

    inaccessible: number;
};

function emptyResult(): MediaResult {

    return {

        count: 0,

        files: 0,

        bytes: 0,

        missing: 0,

        external: 0,

        inaccessible: 0
    };
}

export async function getReservationMediaStorage() {

    const schema = await query(

        "SELECT COLUMN_NAME AS name " +
        "FROM INFORMATION_SCHEMA.COLUMNS " +
        "WHERE TABLE_SCHEMA=DATABASE() " +
        "AND TABLE_NAME='reservation'"

    ) as {name:string}[];

    const has = (name:string) =>
        schema.some(
            row =>
                row.name.toLowerCase() ===
                name.toLowerCase()
        );

    const photoAvailable =
        has('photoCampagneUrl');

    const videoAvailable =
        has('videoCampagneUrl');

    const photos = emptyResult();

    const videos = emptyResult();

    const media = await query(

        "SELECT " +

        (
            photoAvailable
                ? "photoCampagneUrl"
                : "NULL"
        ) +

        " AS photo, " +

        (
            videoAvailable
                ? "videoCampagneUrl"
                : "NULL"
        ) +

        " AS video FROM reservation"

    ) as MediaRow[];

    const publicRoot = path.resolve(
        process.cwd(),
        'public'
    );

    const uploadsRoot = await fs.realpath(

        path.join(publicRoot,'uploads')

    ).catch(()=>null);

    const seen = new Set<string>();

    function inside(root:string,file:string) {

        const relative =
            path.relative(root,file);

        return (

            relative !== '' &&

            relative !== '..' &&

            !relative.startsWith(
                '..' + path.sep
            ) &&

            !path.isAbsolute(relative)
        );
    }

    async function inspect(

        raw:string|null,

        target:MediaResult

    ) {

        if (
            typeof raw !== 'string' ||
            !raw.trim()
        ) return;

        target.count++;

        let reference = raw.trim();

        // Ne pas telecharger les medias externes.
        // Seules les references locales sont mesurees.

        if (

            /^[a-z][a-z0-9+.-]*:/i.test(
                reference
            ) ||

            reference.startsWith('//')

        ) {

            target.external++;

            return;
        }

        try {

            reference = decodeURIComponent(

                reference.split(/[?#]/)[0]

            );

        } catch {

            target.inaccessible++;

            return;
        }

        reference = reference
            .split(String.fromCharCode(92))
            .join('/');

        if (reference.startsWith('public/')) {

            reference = reference.slice(6);
        }

        reference = reference.replace(
            /^[/]+/,
            ''
        );

        if (!reference.startsWith('uploads/')) {

            target.inaccessible++;

            return;
        }

        if (!uploadsRoot) {

            target.missing++;

            return;
        }

        const candidate = path.resolve(

            publicRoot,

            reference
        );

        if (

            !inside(

                path.join(publicRoot,'uploads'),

                candidate
            )

        ) {

            target.inaccessible++;

            return;
        }

        try {

            const realFile =
                await fs.realpath(candidate);

            if (!inside(uploadsRoot,realFile)) {

                target.inaccessible++;

                return;
            }

            const information =
                await fs.stat(realFile);

            if (!information.isFile()) {

                target.inaccessible++;

                return;
            }

            const identity =
                process.platform === 'win32'
                    ? realFile.toLowerCase()
                    : realFile;

            // Un fichier partage par plusieurs
            // reservations ne consomme qu'une fois
            // son espace disque.

            if (!seen.has(identity)) {

                seen.add(identity);

                target.files++;

                target.bytes += information.size;
            }

        } catch(error) {

            const code = (
                error as NodeJS.ErrnoException
            ).code;

            if (
                code === 'ENOENT' ||
                code === 'ENOTDIR'
            ) {

                target.missing++;

            } else {

                target.inaccessible++;
            }
        }
    }

    // Traitement sequentiel pour ne pas saturer
    // les ressources disque du serveur.

    for (const row of media) {

        await inspect(row.photo,photos);

        await inspect(row.video,videos);
    }

    return {

        photoAvailable,

        videoAvailable,

        photos,

        videos,

        totalBytes:

            photos.bytes +
            videos.bytes,

        totalFiles:

            photos.files +
            videos.files,

        missing:

            photos.missing +
            videos.missing,

        external:

            photos.external +
            videos.external,

        inaccessible:

            photos.inaccessible +
            videos.inaccessible
    };
}
